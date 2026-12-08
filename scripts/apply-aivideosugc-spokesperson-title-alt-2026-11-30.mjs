#!/usr/bin/env node
// Title + reference-alt correction for the 52 spokesperson video cards.
// URLs, publicSlug, publicAliases, sceneSlug and media files stay unchanged.
// Manifest: scripts/manifests/aivideosugc-spokesperson-title-alt-2026-11-30.json
//
// Dry run:
//   DATABASE_TARGET=production node scripts/apply-aivideosugc-spokesperson-title-alt-2026-11-30.mjs --target=production
// Apply:
//   DATABASE_TARGET=production node scripts/apply-aivideosugc-spokesperson-title-alt-2026-11-30.mjs --target=production --apply --confirm=aivideosugc-spokesperson-title-alt-2026-11-30
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

const CONFIRM_NAME = "aivideosugc-spokesperson-title-alt-2026-11-30";
const SITE_ID = "site_aidreamcapes";
const SLUG = "/ai-video-generation/spokesperson-video";
const siteId = assertAllowedSite(SITE_ID);
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
assertDatabaseTarget({
  expectedTarget: target,
  requireProductionConfirmation: apply,
  productionConfirmed: hasArgument(`--confirm=${CONFIRM_NAME}`)
});

const manifest = JSON.parse(fs.readFileSync(new URL("./manifests/aivideosugc-spokesperson-title-alt-2026-11-30.json", import.meta.url), "utf8"));
assert.equal(manifest.siteId, siteId);
assert.equal(manifest.slug, SLUG);
assert.equal(manifest.changes.length, 52, "Manifest must contain 52 cards.");

function stable(value) {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
}
const hash = (value) => crypto.createHash("sha256").update(stable(value)).digest("hex");

const db = new PrismaClient();
try {
  const row = await db.livePage.findFirst({
    where: { siteId, slug: SLUG },
    select: { id: true, siteId: true, slug: true, title: true, contentJson: true, updatedAt: true }
  });
  assert(row, `LivePage ${SLUG} not found.`);
  const next = structuredClone(row.contentJson);
  const cards = [];
  const visit = (value) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { for (const item of value) visit(item); return; }
    if (typeof value.publicSlug === "string" && typeof value.label === "string" && value.image) cards.push(value);
    for (const item of Object.values(value)) visit(item);
  };
  visit(next);
  const bySlug = new Map();
  for (const card of cards) {
    if (!bySlug.has(card.publicSlug)) bySlug.set(card.publicSlug, []);
    bySlug.get(card.publicSlug).push(card);
  }

  const changed = [];
  const already = [];
  for (const change of manifest.changes) {
    const matches = bySlug.get(change.publicSlug) ?? [];
    assert.equal(matches.length, 1, `${change.publicSlug}: expected one card, found ${matches.length}.`);
    const card = matches[0];
    assert.equal(card.publicSlug, change.publicSlug, `${change.publicSlug}: publicSlug changed unexpectedly.`);
    assert(Array.isArray(card.referenceImages) && card.referenceImages.length > 0, `${change.publicSlug}: referenceImages missing.`);
    const currentAlt = String(card.referenceImages[0].alt ?? "");
    if (card.label === change.newTitle && card.referenceImages.every((ref) => String(ref.alt ?? "") === change.newAlt)) {
      already.push(change.publicSlug);
      continue;
    }
    assert.equal(card.label, change.oldTitle, `${change.publicSlug}: unexpected current title ${card.label}`);
    card.label = change.newTitle;
    card.referenceImages = card.referenceImages.map((ref) => ({ ...ref, alt: change.newAlt }));
    changed.push(change.publicSlug);
  }

  const report = {
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    siteId,
    slug: SLUG,
    confirm: CONFIRM_NAME,
    manifest: { count: manifest.changes.length, titleChanges: changed.length, altErrors: manifest.changes.filter((c) => c.altWasWrong).length, alreadyCurrent: already.length },
    changed,
    baseHash: hash(row.contentJson),
    nextHash: hash(next)
  };
  if (!apply) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const inversePath = `/tmp/${CONFIRM_NAME}-inverse.json`;
    fs.writeFileSync(inversePath, JSON.stringify({ slug: SLUG, beforeTitle: row.title, beforeContentJson: row.contentJson, afterHash: hash(next) }));
    const update = await db.livePage.updateMany({
      where: { id: row.id, siteId, slug: SLUG, updatedAt: row.updatedAt },
      data: { contentJson: next }
    });
    assert.equal(update.count, 1, "Concurrent edit detected; aborting.");
    const readback = await db.livePage.findFirst({ where: { id: row.id, siteId }, select: { contentJson: true } });
    assert.equal(hash(readback?.contentJson), hash(next), "Readback mismatch.");
    report.applied = true;
    report.inverseFile = inversePath;
    console.log(JSON.stringify(report, null, 2));
  }
} finally {
  await db.$disconnect();
}
