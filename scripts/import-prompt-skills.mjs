#!/usr/bin/env node
/**
 * Import SkillPack v1 files into the site's PromptSkill table.
 *
 * Source of truth is docs/skills/packs/*.md plus manifest.json. The runtime
 * never reads those files: this script is the only bridge into the database.
 *
 *   node scripts/import-prompt-skills.mjs                    # plan (no writes)
 *   node scripts/import-prompt-skills.mjs --slug=post-looks   # plan one skill
 *   node scripts/import-prompt-skills.mjs --apply-local       # write to local DB
 *   DATABASE_TARGET=production DINGYUE_ENV=production \
 *     node scripts/import-prompt-skills.mjs --apply-production
 *
 * Guards:
 *  - manifest isDefault must stay false (Wan3.0 remains the only default).
 *  - the site must pass assertAllowedSite.
 *  - every file must match its manifest sha256 and the 200-60000 char range.
 *  - updates are CAS on updatedAt; a concurrent change aborts the run.
 *  - rows outside the manifest are never modified; the script asserts the rest
 *    of the table is byte-identical afterwards.
 *  - rollback is status='retired', not deletion and not a snapshot restore.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { loadRuntimeEnv } from './load-runtime-env.mjs';
import { assertAllowedSite, assertDatabaseTarget, databaseTargetSummary } from './lib/database-target.mjs';

loadRuntimeEnv();

const PACK_DIR = path.join('docs', 'skills', 'packs');
const MANIFEST_PATH = path.join(PACK_DIR, 'manifest.json');
const MIN_CHARS = 200;
const MAX_CHARS = 60_000;

const args = process.argv.slice(2);
const applyLocal = args.includes('--apply-local');
const applyProduction = args.includes('--apply-production');
const slugFilter = args.find((arg) => arg.startsWith('--slug='))?.slice('--slug='.length)?.trim();

if (applyLocal && applyProduction) {
  console.error('Choose either --apply-local or --apply-production, not both.');
  process.exit(1);
}
const applying = applyLocal || applyProduction;
const mode = applyProduction ? 'production' : applyLocal ? 'local' : 'plan';

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  }
  return value;
}

function tableHash(rows) {
  return crypto.createHash('sha256').update(JSON.stringify(stable(rows))).digest('hex');
}

const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf8'));
const siteId = assertAllowedSite(manifest.siteId);
const entries = (Array.isArray(manifest.skills) ? manifest.skills : []).filter(
  (entry) => !slugFilter || entry.slug === slugFilter
);
if (!entries.length) {
  console.error(slugFilter ? `No manifest entry matches --slug=${slugFilter}` : 'Manifest has no skills.');
  process.exit(1);
}

// ---- load + validate every pack before touching the database ----------------
const planned = [];
for (const entry of entries) {
  if (entry.isDefault) {
    console.error(`${entry.slug}: manifest requests isDefault=true. Imported skills must leave isDefault=false; set the site default explicitly.`);
    process.exit(1);
  }
  const filePath = path.join(PACK_DIR, entry.file);
  const skillMd = await fs.readFile(filePath, 'utf8');
  const chars = [...skillMd].length;
  if (chars < MIN_CHARS || chars > MAX_CHARS) {
    console.error(`${entry.slug}: ${chars} chars outside ${MIN_CHARS}-${MAX_CHARS}; refusing to import.`);
    process.exit(1);
  }
  if (!entry.sha256 || entry.sha256 !== sha256(skillMd)) {
    console.error(`${entry.slug}: sha256 does not match manifest. Run: node scripts/validate-prompt-skills.mjs --write-hashes`);
    process.exit(1);
  }
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(skillMd)?.[1] ?? '';
  const read = (key) => new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(frontmatter)?.[1]?.trim() ?? '';
  const title = read('title');
  const summary = read('summary');
  const version = read('version');
  assert.equal(read('name'), entry.slug, `${entry.slug}: frontmatter name must equal manifest slug`);
  assert.equal(version, entry.version, `${entry.slug}: frontmatter version must equal manifest version`);
  assert.ok(title, `${entry.slug}: frontmatter title is required`);
  planned.push({
    slug: entry.slug,
    rowId: `pskill_${siteId.replace(/^site_/, '')}_${entry.slug.replace(/-/g, '_')}`,
    title,
    summary,
    version,
    skillMd,
    chars
  });
}

if (applyLocal) assertDatabaseTarget({ expectedTarget: 'local' });
if (applyProduction) {
  assertDatabaseTarget({
    expectedTarget: 'production',
    requireProductionConfirmation: true,
    productionConfirmed: true
  });
}

const target = databaseTargetSummary();
const db = new PrismaClient();

try {
  const report = await db.$transaction(
    async (tx) => {
      const site = await tx.site.findUnique({ where: { id: siteId }, select: { id: true, slug: true } });
      assert.ok(site, `site ${siteId} not found in this database`);
      assert.equal(site.slug, 'aidreamcapes');

      const managedSlugs = planned.map((item) => item.slug);
      const beforeRows = await tx.promptSkill.findMany({ orderBy: { id: 'asc' } });
      const beforeOthers = tableHash(beforeRows.filter((row) => !managedSlugs.includes(row.slug) || row.siteId !== siteId));

      const currentDefaults = await tx.promptSkill.findMany({
        where: { siteId, status: 'active', isDefault: true },
        select: { slug: true }
      });

      const operations = [];
      for (const item of planned) {
        const existing = beforeRows.find((row) => row.siteId === siteId && row.slug === item.slug);
        if (!existing) {
          operations.push({
            entity: 'prompt_skill',
            slug: item.slug,
            id: item.rowId,
            action: 'insert',
            version: item.version,
            previousValue: null,
            value: { version: item.version, skillMdChars: item.chars, status: 'active', isDefault: false }
          });
          if (applying) {
            await tx.promptSkill.create({
              data: {
                id: item.rowId,
                siteId,
                slug: item.slug,
                title: item.title,
                summary: item.summary,
                skillMd: item.skillMd,
                version: item.version,
                isDefault: false,
                status: 'active'
              }
            });
          }
          continue;
        }

        const changed =
          existing.skillMd !== item.skillMd ||
          existing.version !== item.version ||
          existing.title !== item.title ||
          (existing.summary ?? '') !== item.summary ||
          existing.status !== 'active';
        if (!changed) {
          operations.push({ entity: 'prompt_skill', slug: item.slug, id: existing.id, action: 'noop', version: item.version });
          continue;
        }

        operations.push({
          entity: 'prompt_skill',
          slug: item.slug,
          id: existing.id,
          action: 'update',
          version: item.version,
          previousValue: {
            version: existing.version,
            skillMdChars: existing.skillMd.length,
            status: existing.status,
            isDefault: existing.isDefault
          },
          value: { version: item.version, skillMdChars: item.chars, status: 'active', isDefault: existing.isDefault }
        });
        if (applying) {
          const result = await tx.promptSkill.updateMany({
            where: { id: existing.id, siteId, slug: item.slug, updatedAt: existing.updatedAt },
            data: {
              title: item.title,
              summary: item.summary,
              skillMd: item.skillMd,
              version: item.version,
              status: 'active'
            }
          });
          assert.equal(result.count, 1, `CAS update failed for ${item.slug}: the row changed concurrently`);
        }
      }

      if (applying) {
        for (const item of planned) {
          const readback = await tx.promptSkill.findUniqueOrThrow({ where: { siteId_slug: { siteId, slug: item.slug } } });
          assert.equal(readback.skillMd, item.skillMd, `${item.slug}: readback skillMd mismatch`);
          assert.equal(readback.version, item.version, `${item.slug}: readback version mismatch`);
          assert.equal(readback.status, 'active', `${item.slug}: readback status mismatch`);
          const beforeRow = beforeRows.find((row) => row.siteId === siteId && row.slug === item.slug);
          assert.equal(readback.isDefault, beforeRow?.isDefault ?? false, `${item.slug}: import must preserve the existing default flag`);
        }
      }

      const afterRows = await tx.promptSkill.findMany({ orderBy: { id: 'asc' } });
      const afterOthers = tableHash(afterRows.filter((row) => !managedSlugs.includes(row.slug) || row.siteId !== siteId));
      if (applying) {
        assert.equal(afterOthers, beforeOthers, 'rows outside the manifest changed unexpectedly');
      }

      const defaultsAfter = await tx.promptSkill.count({ where: { siteId, status: 'active', isDefault: true } });
      assert.ok(defaultsAfter <= 1, `site ${siteId} has ${defaultsAfter} default skills; expected at most 1`);

      return {
        ok: true,
        mode,
        applying,
        siteId,
        target,
        packVersion: manifest.packVersion,
        currentDefaults: currentDefaults.map((row) => row.slug),
        defaultsAfter,
        operations,
        counts: {
          insert: operations.filter((op) => op.action === 'insert').length,
          update: operations.filter((op) => op.action === 'update').length,
          noop: operations.filter((op) => op.action === 'noop').length
        },
        totalOtherRows: afterRows.filter((row) => row.siteId === siteId && !managedSlugs.includes(row.slug)).length,
        historicalStateActivated: false
      };
    },
    { timeout: 60_000 }
  );

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.join('releases', 'aidreamcapes-prompt-skills-import');
  await fs.mkdir(outDir, { recursive: true });
  const outFile = path.join(outDir, `${stamp}-${mode}.json`);
  await fs.writeFile(outFile, `${JSON.stringify(report, null, 2)}\n`);

  console.log(JSON.stringify(report, null, 2));
  console.log('');
  console.log(`${applying ? 'Applied' : 'Planned'} ${planned.length} skill(s) on ${siteId} (${mode}). Report: ${outFile}`);
} finally {
  await db.$disconnect();
}
