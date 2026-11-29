#!/usr/bin/env node
// AIVideosUGC blog previous/next chain — 2026-11-29.
// Every blog page gets the previous/next pair from the /blog card order, so the
// reader can always move through the archive. Author blocks stay limited to the
// articles that carry them. Content-only, field-level and reversible.
//
//   dry run:  node scripts/apply-aivideosugc-blog-pager-2026-11-29.mjs --target=local
//   apply:    node scripts/apply-aivideosugc-blog-pager-2026-11-29.mjs --target=production --apply --confirm=aivideosugc-blog-pager-2026-11-29
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

const CONFIRM_NAME = "aivideosugc-blog-pager-2026-11-29";
const APPLY_DATE = "2026-11-29";
const MANIFEST_PATH = new URL(`./manifests/aivideosugc-blog-pager-${APPLY_DATE}.json`, import.meta.url);
const BLOG_HUB_SLUG = "/blog";
const siteId = assertAllowedSite("site_aidreamcapes");
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
const confirmed = hasArgument(`--confirm=${CONFIRM_NAME}`);
assertDatabaseTarget({ expectedTarget: target, requireProductionConfirmation: apply, productionConfirmed: confirmed });
if (apply && target === "production") assert(confirmed, `Production update requires --confirm=${CONFIRM_NAME}`);

function stable(value) {
  if (value === undefined) return "undefined";
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
}
const hash = (value) => crypto.createHash("sha256").update(stable(value)).digest("hex");

const db = new PrismaClient();
try {
  const hub = await db.livePage.findFirst({ where: { siteId, slug: BLOG_HUB_SLUG }, select: { contentJson: true } });
  assert(hub, "Blog hub is missing.");
  const allCards = hub.contentJson.sections?.v2_main?.settings?.data?.articles;
  assert(Array.isArray(allCards) && allCards.length >= 2, "Blog hub card list is missing.");

  const allSlugs = allCards.map((card) => card.href);
  const allRows = await db.livePage.findMany({
    where: { siteId, slug: { in: allSlugs } },
    select: { slug: true, contentJson: true }
  });
  const layoutBySlug = new Map(allRows.map((row) => [row.slug, row.contentJson?.sections?.v2_main?.settings?.layout]));
  // The previous/next chain only covers the document article template. The
  // tutorial, press-landing and engineering pages use separate templates that
  // do not render the pager, so linking into them would dead-end.
  const cards = allCards.filter((card) => layoutBySlug.get(card.href) === "blog-document");
  assert.ok(cards.length >= 2, "No blog-document cards found.");

  const slugs = cards.map((card) => card.href);
  const rows = await db.livePage.findMany({
    where: { siteId, slug: { in: slugs } },
    select: { id: true, slug: true, contentJson: true, updatedAt: true }
  });
  const bySlug = new Map(rows.map((row) => [row.slug, row]));
  const missing = slugs.filter((slug) => !bySlug.has(slug));
  assert.equal(missing.length, 0, `Hub cards without a LivePage row: ${missing.join(", ")}`);

  const plans = [];
  const baseParts = [];
  for (let index = 0; index < cards.length; index += 1) {
    const card = cards[index];
    const row = bySlug.get(card.href);
    const prevCard = index > 0 ? cards[index - 1] : undefined;
    const nextCard = index < cards.length - 1 ? cards[index + 1] : undefined;
    const prev = prevCard ? { href: prevCard.href, title: prevCard.title } : undefined;
    const next = nextCard ? { href: nextCard.href, title: nextCard.title } : undefined;
    const nextContent = structuredClone(row.contentJson);
    const data = nextContent.sections?.v2_main?.settings?.data;
    assert(data, `${card.href} has no document data.`);
    const before = { prev: data.prev, next: data.next };
    if (prev) data.prev = prev; else delete data.prev;
    if (next) data.next = next; else delete data.next;
    const changed = hash(before) !== hash({ prev, next });
    plans.push({ slug: card.href, before, nextContent, changed, updatedAt: row.updatedAt, id: row.id });
    baseParts.push(`${card.href}:${hash(row.contentJson)}`);
  }
  const baseHash = crypto.createHash("sha256").update(baseParts.sort().join("\n")).digest("hex");
  const changedCount = plans.filter((plan) => plan.changed).length;
  console.log(JSON.stringify({
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    confirm: CONFIRM_NAME,
    cards: cards.length,
    changed: changedCount,
    first: { slug: slugs[0], prev: plans[0].before.prev ?? null, next: plans[0].nextContent.sections.v2_main.settings.data.next },
    last: { slug: slugs.at(-1), next: null, prev: plans.at(-1).nextContent.sections.v2_main.settings.data.prev },
    baseHash
  }, null, 2));

  if (apply) {
    const provided = argumentValue("--base-hash");
    if (provided) assert.equal(baseHash, provided, "Blog archive changed since the reviewed dry run; refusing to apply.");
    let written = 0;
    for (const plan of plans) {
      if (!plan.changed) continue;
      const update = await db.livePage.updateMany({
        where: { id: plan.id, siteId, slug: plan.slug, updatedAt: plan.updatedAt },
        data: { contentJson: plan.nextContent }
      });
      assert.equal(update.count, 1, `Row changed during apply: ${plan.slug}`);
      written += 1;
    }
    const readback = await db.livePage.findMany({ where: { siteId, slug: { in: slugs } }, select: { slug: true, contentJson: true } });
    const readBySlug = new Map(readback.map((row) => [row.slug, row.contentJson]));
    for (const plan of plans) {
      const data = readBySlug.get(plan.slug).sections.v2_main.settings.data;
      assert.equal(hash(data.prev), hash(plan.nextContent.sections.v2_main.settings.data.prev), `prev readback mismatch: ${plan.slug}`);
      assert.equal(hash(data.next), hash(plan.nextContent.sections.v2_main.settings.data.next), `next readback mismatch: ${plan.slug}`);
    }
    console.log(JSON.stringify({ ok: true, applied: true, written, verified: plans.length }, null, 2));
    fs.mkdirSync(new URL("./manifests/", import.meta.url), { recursive: true });
    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify({
      date: APPLY_DATE,
      siteId,
      target,
      mode: "applied",
      baseHash,
      cards: cards.length,
      written,
      entries: plans.map((plan) => ({ slug: plan.slug, before: plan.before }))
    }, null, 2)}\n`);
    console.log(`manifest: ${MANIFEST_PATH.pathname}`);
  }
} finally {
  await db.$disconnect();
}
