#!/usr/bin/env node
// AIVideosUGC blog previous/next — close the loop (2026-11-30).
// Links the last article's "next" back to the first article and the first
// article's "previous" to the last, so every blog page has both neighbours.
// Content-only, two fields, reversible.
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

const CONFIRM_NAME = "aivideosugc-blog-pager-circular-2026-11-30";
const MANIFEST_PATH = new URL("./manifests/aivideosugc-blog-pager-circular-2026-11-30.json", import.meta.url);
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
  const cards = hub?.contentJson?.sections?.v2_main?.settings?.data?.articles;
  assert(Array.isArray(cards) && cards.length >= 2, "Blog hub card list is missing.");
  const first = cards[0];
  const last = cards[cards.length - 1];
  assert.notEqual(first.href, last.href, "Blog hub needs at least two distinct cards.");

  const firstRow = await db.livePage.findFirst({ where: { siteId, slug: first.href }, select: { id: true, contentJson: true, updatedAt: true } });
  const lastRow = await db.livePage.findFirst({ where: { siteId, slug: last.href }, select: { id: true, contentJson: true, updatedAt: true } });
  assert(firstRow && lastRow, "First or last blog row is missing.");

  const firstNext = structuredClone(firstRow.contentJson);
  firstNext.sections.v2_main.settings.data.prev = { href: last.href, title: last.title };
  const lastNext = structuredClone(lastRow.contentJson);
  lastNext.sections.v2_main.settings.data.next = { href: first.href, title: first.title };

  const baseHash = crypto.createHash("sha256").update([
    `${first.href}:${hash(firstRow.contentJson)}`,
    `${last.href}:${hash(lastRow.contentJson)}`
  ].sort().join("\n")).digest("hex");

  const plan = {
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    confirm: CONFIRM_NAME,
    first: { slug: first.href, prev: { href: last.href, title: last.title }, next: firstNext.sections.v2_main.settings.data.next },
    last: { slug: last.href, next: { href: first.href, title: first.title }, prev: lastNext.sections.v2_main.settings.data.prev },
    baseHash
  };
  console.log(JSON.stringify(plan, null, 2));

  if (apply) {
    const provided = argumentValue("--base-hash");
    if (provided) assert.equal(baseHash, provided, "Blog rows changed since the reviewed dry run.");
    const a = await db.livePage.updateMany({ where: { id: firstRow.id, siteId, slug: first.href, updatedAt: firstRow.updatedAt }, data: { contentJson: firstNext } });
    const b = await db.livePage.updateMany({ where: { id: lastRow.id, siteId, slug: last.href, updatedAt: lastRow.updatedAt }, data: { contentJson: lastNext } });
    assert.equal(a.count, 1, "First row changed during apply.");
    assert.equal(b.count, 1, "Last row changed during apply.");
    const readback = await db.livePage.findMany({ where: { siteId, slug: { in: [first.href, last.href] } }, select: { slug: true, contentJson: true } });
    const by = new Map(readback.map((r) => [r.slug, r.contentJson]));
    assert.equal(hash(by.get(first.href)), hash(firstNext));
    assert.equal(hash(by.get(last.href)), hash(lastNext));
    fs.mkdirSync(new URL("./manifests/", import.meta.url), { recursive: true });
    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify({
      date: "2026-11-30",
      siteId,
      target,
      mode: "applied",
      baseHash,
      loop: { first: first.href, last: last.href },
      note: "Closes the previous/next loop. Rollback: delete data.prev on the first article and data.next on the last article."
    }, null, 2)}\n`);
    console.log(JSON.stringify({ ok: true, applied: true, loop: [first.href, last.href] }, null, 2));
  }
} finally {
  await db.$disconnect();
}
