#!/usr/bin/env node
/**
 * 把 PromptSkill 统一成 6 套标准风格（2026-12-17 工作台改版设计稿 AFTER_UNIFIED）。
 *
 * - 旧行改名：沿用原有 skillMd 内容，只改 slug / title / summary / isDefault；
 * - 旧 7 套之外的其它 active 行（如 reel-typography）置为 retired（status 约束只允许 active/retired）；
 * - 幂等：重复运行 0 变更。
 *
 *   node scripts/apply-unified-prompt-styles.mjs            # dry-run
 *   node scripts/apply-unified-prompt-styles.mjs --apply --confirm=apply-unified-prompt-styles-2026-12-17
 */
import { PrismaClient } from "@prisma/client";

const SITE = "site_aidreamcapes";
const CONFIRM_NAME = "apply-unified-prompt-styles-2026-12-17";

const UNIFIED = [
  { slug: "general_product", title: "General Product Video", summary: "Clear all-round showcase of your product in real use.", isDefault: true },
  { slug: "hook_ad", title: "Hook & Convert Ad", summary: "Fast first-second hook, one selling point, and clear CTA.", isDefault: false },
  { slug: "ugc_review", title: "UGC Creator Review", summary: "Authentic phone-shot review with natural first-person tone.", isDefault: false },
  { slug: "product_demo", title: "Product Demo & Details", summary: "Macro textures, step-by-step usage, or before/after proof.", isDefault: false },
  { slug: "voiceover_explainer", title: "Voiceover Explainer", summary: "Off-camera narration paired with clean visual proof.", isDefault: false },
  { slug: "cinematic_launch", title: "Cinematic Launch", summary: "Slow confident camera moves and dramatic studio lighting.", isDefault: false }
];

/** 旧 slug → 新 slug（沿用旧行的 skillMd 内容）。 */
const RENAMES = [
  { from: "wan30-ecommerce", to: "general_product" },
  { from: "ad-campaign", to: "hook_ad" },
  { from: "ugc-creator-video", to: "ugc_review" },
  { from: "product-shot-catalog", to: "product_demo" },
  { from: "faceless-explainer", to: "voiceover_explainer" },
  { from: "post-looks", to: "cinematic_launch" }
];

const apply = process.argv.includes("--apply");
const confirmed = process.argv.includes(`--confirm=${CONFIRM_NAME}`);
if (apply && !confirmed && process.env.DATABASE_TARGET === "production") {
  throw new Error(`Production runs require --confirm=${CONFIRM_NAME}`);
}

const prisma = new PrismaClient();
const rows = await prisma.promptSkill.findMany({ where: { siteId: SITE }, select: { id: true, slug: true, title: true, summary: true, isDefault: true, status: true } });
const bySlug = new Map(rows.map((row) => [row.slug, row]));
const unifiedBySlug = new Map(UNIFIED.map((style) => [style.slug, style]));
const sourceSlugs = new Set(RENAMES.map((rename) => rename.from));
const targetSlugs = new Set(UNIFIED.map((style) => style.slug));

const ops = [];
for (const rename of RENAMES) {
  const source = bySlug.get(rename.from);
  const target = bySlug.get(rename.to);
  const style = unifiedBySlug.get(rename.to);
  if (source && target) {
    console.log(`skip ${rename.from}: both source and target (${rename.to}) exist — resolve manually`);
    continue;
  }
  const row = target ?? source;
  if (!row) { console.log(`skip ${rename.from}: no row found`); continue; }
  const needsUpdate = row.slug !== style.slug || row.title !== style.title || row.summary !== style.summary || row.isDefault !== style.isDefault || row.status !== "active";
  if (needsUpdate) ops.push({ id: row.id, label: `${row.slug} → ${style.slug}`, data: { slug: style.slug, title: style.title, summary: style.summary, isDefault: style.isDefault, status: "active" } });
}

// Ensure any unified style without a mapped row is reported (the built-in general fallback covers general_product only).
for (const style of UNIFIED) {
  if (bySlug.has(style.slug)) continue;
  if (RENAMES.some((rename) => rename.to === style.slug && bySlug.has(rename.from))) continue;
  console.log(`note: no PromptSkill row for ${style.slug} — will fall back to the built-in/DB default style content`);
}

for (const row of rows) {
  if (targetSlugs.has(row.slug) || sourceSlugs.has(row.slug)) continue;
  if (row.status !== "active" && !row.isDefault) continue;
  ops.push({ id: row.id, label: `${row.slug} → retired`, data: { status: "retired", isDefault: false } });
}

console.log(`planned writes: ${ops.length}`);
for (const op of ops) console.log(`  ~ ${op.label}`);
if (apply && ops.length) {
  await prisma.$transaction(ops.map((op) => prisma.promptSkill.update({ where: { id: op.id }, data: op.data })));
  console.log(`applied: ${ops.length}`);
}
await prisma.$disconnect();
