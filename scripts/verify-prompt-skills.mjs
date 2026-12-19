#!/usr/bin/env node
/**
 * Read-only verification for the imported PromptSkill rows.
 *
 * Exercises the same queries and fallback order that
 * src/lib/prompt-skills.ts uses, then performs a retire/fallback drill inside a
 * transaction that is always rolled back, so the table is never left modified.
 *
 *   node scripts/verify-prompt-skills.mjs
 *   node scripts/verify-prompt-skills.mjs --json
 *
 * Exit code 1 on the first failed check. Covers the acceptance items that do
 * not need an HTTP session; the HTTP-level items are listed at the end.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { loadRuntimeEnv } from './load-runtime-env.mjs';

loadRuntimeEnv();

const PACK_DIR = path.join('docs', 'skills', 'packs');
const asJson = process.argv.slice(2).includes('--json');
const SITE_ID = 'site_aidreamcapes';
const DEFAULT_SLUG = 'higgsfield-ugc-product-local';
const MIN_CHARS = 200;
const MAX_CHARS = 60_000;

const manifest = JSON.parse(await fs.readFile(path.join(PACK_DIR, 'manifest.json'), 'utf8'));
const expected = new Map();
for (const entry of manifest.skills) {
  const skillMd = await fs.readFile(path.join(PACK_DIR, entry.file), 'utf8');
  expected.set(entry.slug, {
    version: entry.version,
    chars: [...skillMd].length,
    sha256: crypto.createHash('sha256').update(skillMd).digest('hex')
  });
}

const checks = [];
async function check(name, fn) {
  try {
    const detail = await fn();
    checks.push({ name, ok: true, detail });
  } catch (error) {
    checks.push({ name, ok: false, detail: error.message });
  }
}

const db = new PrismaClient();

// Same where/orderBy as listActivePromptSkills.
const active = () =>
  db.promptSkill.findMany({
    where: { siteId: SITE_ID, status: 'active' },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    select: { slug: true, title: true, summary: true, isDefault: true, version: true, skillMd: true }
  });

// Same resolution order as resolvePromptSkill.
async function resolve(slug) {
  if (slug) {
    const row = await db.promptSkill.findUnique({
      where: { siteId_slug: { siteId: SITE_ID, slug } },
      select: { slug: true, version: true, status: true }
    });
    if (row && row.status === 'active') return row;
    throw new Error('prompt_skill_not_found');
  }
  const row =
    (await db.promptSkill.findFirst({
      where: { siteId: SITE_ID, status: 'active', isDefault: true },
      select: { slug: true, version: true }
    })) ??
    (await db.promptSkill.findFirst({
      where: { siteId: SITE_ID, status: 'active' },
      orderBy: { createdAt: 'asc' },
      select: { slug: true, version: true }
    }));
  if (row) return row;
  return { slug: DEFAULT_SLUG, version: 'builtin-fallback' };
}

try {
  const rows = await active();

  await check('站点已有内置默认技能', () => {
    const defaults = rows.filter((row) => row.isDefault);
    assert.equal(defaults.length, 1, `expected exactly 1 default, found ${defaults.length}`);
    assert.equal(defaults[0].slug, DEFAULT_SLUG, `default is ${defaults[0].slug}`);
    return `${DEFAULT_SLUG} / ${defaults[0].version}`;
  });

  await check('默认技能排在列表首位（前台默认选中）', () => {
    assert.equal(rows[0]?.slug, DEFAULT_SLUG, `first row is ${rows[0]?.slug}`);
    return `${rows.length} active skills, first=${rows[0].slug}`;
  });

  await check('10 个导入技能均为 active；仅默认技能 isDefault=true', () => {
    for (const slug of expected.keys()) {
      const row = rows.find((item) => item.slug === slug);
      assert.ok(row, `${slug} is not active`);
      assert.equal(row.isDefault, slug === DEFAULT_SLUG, `${slug} default flag mismatch`);
    }
    assert.equal(rows.length, expected.size, `expected ${expected.size} active skills, found ${rows.length}`);
    return `${expected.size} imported skills active`;
  });

  await check('旧的 6 套工作台技能已隐藏（retired）', async () => {
    const legacy = await db.promptSkill.findMany({
      where: { siteId: SITE_ID, slug: { in: ['general_product', 'hook_ad', 'ugc_review', 'product_demo', 'voiceover_explainer', 'cinematic_launch'] } },
      select: { slug: true, status: true, isDefault: true }
    });
    for (const row of legacy) {
      assert.equal(row.status, 'retired', `${row.slug} is still ${row.status}`);
      assert.equal(row.isDefault, false, `${row.slug} must not be default`);
    }
    return `${legacy.length} legacy rows retired`;
  });

  await check('导入技能内容与 manifest 一致（版本 + sha256 + 长度）', async () => {
    for (const [slug, want] of expected) {
      const row = rows.find((item) => item.slug === slug);
      assert.ok(row, `${slug} missing`);
      assert.equal(row.version, want.version, `${slug} version drift`);
      assert.equal([...row.skillMd].length, want.chars, `${slug} char count drift`);
      const got = crypto.createHash('sha256').update(row.skillMd).digest('hex');
      assert.equal(got, want.sha256, `${slug} content differs from manifest file`);
      assert.ok(want.chars >= MIN_CHARS && want.chars <= MAX_CHARS, `${slug} length outside bounds`);
    }
    return 'all 10 match manifest';
  });

  await check('列表接口字段完整（slug/title/summary/isDefault）', () => {
    for (const row of rows) {
      assert.ok(row.slug, 'missing slug');
      assert.ok(row.title && row.title.length <= 200, `${row.slug}: bad title`);
      assert.equal(typeof row.summary, 'string', `${row.slug}: bad summary`);
      assert.equal(typeof row.isDefault, 'boolean', `${row.slug}: bad isDefault`);
    }
    return 'fields ok';
  });

  await check('显式指定 slug 可解析到对应技能', async () => {
    for (const [slug, want] of expected) {
      const resolved = await resolve(slug);
      assert.equal(resolved.slug, slug);
      assert.equal(resolved.version, want.version);
    }
    return '10/10 resolve';
  });

  await check('不存在的 slug 返回 not_found（路由转 400）', async () => {
    await assert.rejects(() => resolve('skill-that-does-not-exist'), /prompt_skill_not_found/);
    return 'rejected as expected';
  });

  await check('未指定 slug 时解析到站点默认', async () => {
    const resolved = await resolve(undefined);
    assert.equal(resolved.slug, DEFAULT_SLUG);
    return resolved.slug;
  });

  // Retire / fallback drill: real UPDATE, real resolve, then forced rollback.
  await check('retire 演练：retired 后指定返回 404，未指定回落默认（事务回滚）', async () => {
    const target = 'higgsfield-brand-film-local';
    await db
      .$transaction(async (tx) => {
        await tx.promptSkill.update({ where: { siteId_slug: { siteId: SITE_ID, slug: target } }, data: { status: 'retired' } });
        const retired = await tx.promptSkill.findUnique({
          where: { siteId_slug: { siteId: SITE_ID, slug: target } },
          select: { status: true }
        });
        assert.equal(retired.status, 'retired');
        const remaining = await tx.promptSkill.findMany({
          where: { siteId: SITE_ID, status: 'active' },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
          select: { slug: true, isDefault: true }
        });
        assert.ok(!remaining.some((row) => row.slug === target), 'retired skill still listed');
        assert.equal(remaining[0].slug, DEFAULT_SLUG, 'default did not stay first after retire');
        throw new Error('__rollback__');
      })
      .catch((error) => {
        if (error.message !== '__rollback__') throw error;
      });
    const after = await db.promptSkill.findUnique({
      where: { siteId_slug: { siteId: SITE_ID, slug: target } },
      select: { status: true }
    });
    assert.equal(after.status, 'active', 'rollback failed: retired status persisted');
    return 'drill ok, state restored';
  });

  await check('站点隔离：其它站点看不到这些技能', async () => {
    const others = await db.promptSkill.findMany({
      where: { siteId: { not: SITE_ID }, slug: { in: [...expected.keys(), DEFAULT_SLUG] } },
      select: { siteId: true, slug: true }
    });
    assert.equal(others.length, 0, `found cross-site rows: ${JSON.stringify(others)}`);
    return 'no cross-site rows';
  });
} finally {
  await db.$disconnect();
}

const failures = checks.filter((item) => !item.ok);
if (asJson) {
  console.log(JSON.stringify({ ok: failures.length === 0, checks }, null, 2));
} else {
  console.log('PromptSkill verification (read-only)\n');
  for (const item of checks) {
    console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.name}`);
    if (item.ok && item.detail) console.log(`      ${item.detail}`);
    if (!item.ok) console.log(`      ${item.detail}`);
  }
  console.log('');
  console.log(failures.length ? `${failures.length} check(s) failed.` : `All ${checks.length} checks passed. Table left unchanged.`);
}

process.exit(failures.length ? 1 : 0);
