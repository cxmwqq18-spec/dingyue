#!/usr/bin/env node
/**
 * Roll out the 10 Higgsfield-local PromptSkills (2026-12-19) for site_aidreamcapes:
 *  - upsert the manifest packs as active rows (content/version/title/summary from docs/skills/packs)
 *  - set higgsfield-ugc-product-local as the only default
 *  - retire (hide) the previous active/default rows without deleting them
 *
 *   node scripts/apply-higgsfield-local-skills.mjs                 # plan (no writes)
 *   node scripts/apply-higgsfield-local-skills.mjs --apply-local
 *   DATABASE_TARGET=production DINGYUE_ENV=production \
 *     node scripts/apply-higgsfield-local-skills.mjs --apply-production \
 *     --confirm=apply-higgsfield-local-skills-2026-12-19
 *
 * CAS on updatedAt; readback assertions; report written to releases/.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { assertAllowedSite, assertDatabaseTarget, databaseTargetSummary } from "./lib/database-target.mjs";

loadRuntimeEnv();

const PACK_DIR = path.join("docs", "skills", "packs");
const MANIFEST_PATH = path.join(PACK_DIR, "manifest.json");
const SITE_ID = "site_aidreamcapes";
const DEFAULT_SLUG = "higgsfield-ugc-product-local";
const CONFIRM_NAME = "apply-higgsfield-local-skills-2026-12-19";
const args = process.argv.slice(2);
const applyLocal = args.includes("--apply-local");
const applyProduction = args.includes("--apply-production");
const confirmed = args.includes(`--confirm=${CONFIRM_NAME}`);

if (applyLocal && applyProduction) throw new Error("Choose either --apply-local or --apply-production.");
const applying = applyLocal || applyProduction;
const mode = applyProduction ? "production" : applyLocal ? "local" : "plan";

assertAllowedSite(SITE_ID);
if (applyLocal) assertDatabaseTarget({ expectedTarget: "local" });
if (applyProduction) {
  assertDatabaseTarget({
    expectedTarget: "production",
    requireProductionConfirmation: true,
    productionConfirmed: confirmed
  });
}

function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  }
  return value;
}

function tableHash(rows) {
  return crypto.createHash("sha256").update(JSON.stringify(stable(rows))).digest("hex");
}

function readFrontmatter(markdown) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1] ?? "";
  const read = (key) => new RegExp(`^${key}:\\s*(.+)$`, "m").exec(block)?.[1]?.trim() ?? "";
  return { name: read("name"), title: read("title"), slug: read("slug"), summary: read("summary"), version: read("version") };
}

const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, "utf8"));
assert.equal(manifest.siteId, SITE_ID, "manifest siteId mismatch");
const planned = [];
for (const entry of manifest.skills) {
  assert.equal(entry.isDefault, false, `${entry.slug}: manifest isDefault must stay false`);
  const filePath = path.join(PACK_DIR, entry.file);
  const skillMd = await fs.readFile(filePath, "utf8");
  const chars = [...skillMd].length;
  assert.ok(chars >= 200 && chars <= 60_000, `${entry.slug}: chars ${chars} outside 200-60000`);
  assert.equal(sha256(skillMd), entry.sha256, `${entry.slug}: sha256 mismatch`);
  const fm = readFrontmatter(skillMd);
  assert.equal(fm.name, entry.slug, `${entry.slug}: frontmatter name mismatch`);
  assert.equal(fm.slug, entry.slug, `${entry.slug}: frontmatter slug mismatch`);
  assert.equal(fm.version, entry.version, `${entry.slug}: frontmatter version mismatch`);
  assert.ok(fm.title && fm.summary, `${entry.slug}: title/summary required`);
  planned.push({
    slug: entry.slug,
    rowId: `pskill_${SITE_ID.replace(/^site_/, "")}_${entry.slug.replace(/-/g, "_")}`,
    title: fm.title,
    summary: fm.summary,
    version: entry.version,
    skillMd,
    chars,
    isDefault: entry.slug === DEFAULT_SLUG
  });
}
assert.ok(planned.some((item) => item.slug === DEFAULT_SLUG), "default skill missing from manifest");
const plannedBySlug = new Map(planned.map((item) => [item.slug, item]));

const target = databaseTargetSummary();
const db = new PrismaClient();
try {
  const report = await db.$transaction(async (tx) => {
    const site = await tx.site.findUnique({ where: { id: SITE_ID }, select: { id: true, slug: true } });
    assert.ok(site, `site ${SITE_ID} not found`);
    assert.equal(site.slug, "aidreamcapes");

    const beforeRows = await tx.promptSkill.findMany({ orderBy: { id: "asc" } });
    const beforeOtherSites = tableHash(beforeRows.filter((row) => row.siteId !== SITE_ID));
    const siteRows = beforeRows.filter((row) => row.siteId === SITE_ID);
    const operations = [];

    // 1) Hide every active/default row that is not in the new manifest.
    for (const row of siteRows) {
      if (plannedBySlug.has(row.slug)) continue;
      if (row.status === "retired" && !row.isDefault) continue;
      operations.push({
        entity: "prompt_skill",
        action: "retire",
        slug: row.slug,
        id: row.id,
        previousValue: { status: row.status, isDefault: row.isDefault },
        value: { status: "retired", isDefault: false }
      });
      if (applying) {
        const result = await tx.promptSkill.updateMany({
          where: { id: row.id, siteId: SITE_ID, slug: row.slug, updatedAt: row.updatedAt },
          data: { status: "retired", isDefault: false }
        });
        assert.equal(result.count, 1, `CAS retire failed for ${row.slug}`);
      }
    }

    // 2) Upsert manifest skills: non-default first, default last.
    const ordered = [...planned.filter((item) => !item.isDefault), ...planned.filter((item) => item.isDefault)];
    for (const item of ordered) {
      const existing = siteRows.find((row) => row.slug === item.slug);
      if (!existing) {
        operations.push({
          entity: "prompt_skill",
          action: "insert",
          slug: item.slug,
          id: item.rowId,
          version: item.version,
          previousValue: null,
          value: { version: item.version, skillMdChars: item.chars, status: "active", isDefault: item.isDefault }
        });
        if (applying) {
          await tx.promptSkill.create({
            data: {
              id: item.rowId,
              siteId: SITE_ID,
              slug: item.slug,
              title: item.title,
              summary: item.summary,
              skillMd: item.skillMd,
              version: item.version,
              isDefault: item.isDefault,
              status: "active"
            }
          });
        }
        continue;
      }
      const changed = existing.skillMd !== item.skillMd
        || existing.version !== item.version
        || existing.title !== item.title
        || (existing.summary ?? "") !== item.summary
        || existing.status !== "active"
        || existing.isDefault !== item.isDefault;
      if (!changed) {
        operations.push({ entity: "prompt_skill", action: "noop", slug: item.slug, id: existing.id, version: item.version });
        continue;
      }
      operations.push({
        entity: "prompt_skill",
        action: "update",
        slug: item.slug,
        id: existing.id,
        version: item.version,
        previousValue: { version: existing.version, skillMdChars: existing.skillMd.length, status: existing.status, isDefault: existing.isDefault },
        value: { version: item.version, skillMdChars: item.chars, status: "active", isDefault: item.isDefault }
      });
      if (applying) {
        const result = await tx.promptSkill.updateMany({
          where: { id: existing.id, siteId: SITE_ID, slug: item.slug, updatedAt: existing.updatedAt },
          data: {
            title: item.title,
            summary: item.summary,
            skillMd: item.skillMd,
            version: item.version,
            status: "active",
            isDefault: item.isDefault
          }
        });
        assert.equal(result.count, 1, `CAS update failed for ${item.slug}`);
      }
    }

    if (applying) {
      const active = await tx.promptSkill.findMany({
        where: { siteId: SITE_ID, status: "active" },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: { slug: true, title: true, summary: true, version: true, skillMd: true, isDefault: true, status: true }
      });
      assert.equal(active.length, planned.length, `expected ${planned.length} active skills, found ${active.length}`);
      assert.equal(active.filter((row) => row.isDefault).length, 1, "exactly one default must be active");
      assert.equal(active[0].slug, DEFAULT_SLUG, "default skill must sort first");
      for (const item of planned) {
        const row = active.find((candidate) => candidate.slug === item.slug);
        assert.ok(row, `${item.slug}: missing after apply`);
        assert.equal(row.version, item.version, `${item.slug}: version readback mismatch`);
        assert.equal(row.title, item.title, `${item.slug}: title readback mismatch`);
        assert.equal(row.summary, item.summary, `${item.slug}: summary readback mismatch`);
        assert.equal(row.skillMd, item.skillMd, `${item.slug}: skillMd readback mismatch`);
        assert.equal(row.isDefault, item.isDefault, `${item.slug}: default readback mismatch`);
        assert.equal(row.status, "active", `${item.slug}: status readback mismatch`);
      }
      const afterRows = await tx.promptSkill.findMany({ orderBy: { id: "asc" } });
      assert.equal(tableHash(afterRows.filter((row) => row.siteId !== SITE_ID)), beforeOtherSites, "rows in other sites changed unexpectedly");
      for (const oldRow of siteRows.filter((row) => !plannedBySlug.has(row.slug))) {
        const readback = await tx.promptSkill.findUniqueOrThrow({ where: { siteId_slug: { siteId: SITE_ID, slug: oldRow.slug } } });
        assert.equal(readback.status, "retired", `${oldRow.slug} should be retired`);
        assert.equal(readback.isDefault, false, `${oldRow.slug} should not be default`);
        assert.equal(readback.skillMd, oldRow.skillMd, `${oldRow.slug} skillMd should be preserved for rollback`);
      }
    }

    return {
      ok: true,
      mode,
      applying,
      siteId: SITE_ID,
      target,
      defaultSlug: DEFAULT_SLUG,
      operations,
      counts: {
        insert: operations.filter((op) => op.action === "insert").length,
        update: operations.filter((op) => op.action === "update").length,
        retire: operations.filter((op) => op.action === "retire").length,
        noop: operations.filter((op) => op.action === "noop").length
      }
    };
  }, { timeout: 60_000 });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const reportDir = path.join("releases", "aidreamcapes-prompt-skills-rollout");
  await fs.mkdir(reportDir, { recursive: true });
  const reportFile = path.join(reportDir, `${stamp}-${mode}.json`);
  await fs.writeFile(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  console.log(`${applying ? "Applied" : "Planned"} Higgsfield-local skills rollout (${mode}): ${reportFile}`);
} finally {
  await db.$disconnect();
}
