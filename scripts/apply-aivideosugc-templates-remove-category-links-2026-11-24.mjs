#!/usr/bin/env node
// AIVideosUGC templates list — remove category entry links — 2026-11-24.
// The /templates, /templates/video and /templates/photo pages share one
// LivePage. The four category chips were removed in code; this removes the
// remaining in-page Related Pages links to /industries, /platforms and
// /occasions. The category pages themselves and the site navigation stay.
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

const CONFIRM_NAME = "aivideosugc-templates-remove-category-links-2026-11-24";
const MANIFEST_PATH = new URL("./manifests/aivideosugc-templates-remove-category-links-2026-11-24.json", import.meta.url);
const siteId = assertAllowedSite("site_aidreamcapes");
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
const confirmed = hasArgument(`--confirm=${CONFIRM_NAME}`);
assertDatabaseTarget({ expectedTarget: target, requireProductionConfirmation: apply, productionConfirmed: confirmed });
if (apply && target === "production") assert(confirmed, `Production update requires --confirm=${CONFIRM_NAME}`);

function stable(value) {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
}
function hash(value) {
  return crypto.createHash("sha256").update(stable(value)).digest("hex");
}
function isCategoryLink(href) {
  return typeof href === "string" && /^\/(?:industries|platforms|occasions)(?:\/|$)/.test(href);
}

const db = new PrismaClient();
try {
  const row = await db.livePage.findFirst({
    where: { siteId, slug: "/templates" },
    select: { id: true, contentJson: true, updatedAt: true }
  });
  assert(row, `LivePage /templates does not exist on ${target}.`);
  const next = structuredClone(row.contentJson);
  const data = next.sections?.v2_main?.settings?.data;
  assert(Array.isArray(data?.relatedLinks), "/templates relatedLinks missing.");
  const before = data.relatedLinks.length;
  data.relatedLinks = data.relatedLinks.filter((link) => !isCategoryLink(link?.href));
  const removed = before - data.relatedLinks.length;
  assert.equal(data.relatedLinks.filter((link) => isCategoryLink(link?.href)).length, 0, "Category link remained.");
  const changed = hash(next) !== hash(row.contentJson);

  if (apply) {
    const update = await db.livePage.updateMany({
      where: { id: row.id, siteId, slug: "/templates", updatedAt: row.updatedAt },
      data: { contentJson: next }
    });
    assert.equal(update.count, 1, "Row changed during apply.");
    const readback = await db.livePage.findUnique({ where: { siteId_slug: { siteId, slug: "/templates" } }, select: { contentJson: true } });
    assert.equal(hash(readback?.contentJson), hash(next), "Readback mismatch.");
  }

  fs.mkdirSync(new URL("./manifests/", import.meta.url), { recursive: true });
  const manifest = {
    date: "2026-11-24",
    siteId,
    target,
    mode: apply ? "applied" : "plan",
    slug: "/templates",
    removedCategoryLinks: removed,
    remainingLinks: data.relatedLinks,
    baseHash: hash(row.contentJson),
    nextHash: hash(next),
    note: "Removes category entry links from the shared templates list only; category pages and site navigation stay."
  };
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(JSON.stringify({ ok: true, mode: manifest.mode, target, removedCategoryLinks: removed, changed, baseHash: manifest.baseHash, nextHash: manifest.nextHash, remainingLinks: data.relatedLinks, manifest: MANIFEST_PATH.pathname }, null, 2));
} finally {
  await db.$disconnect();
}
