#!/usr/bin/env node
// Field-level remediation for the A title-copy and B category batches.
// Titles are changed only on matching media cards; category changes replace the
// card placement path. No whole-page or site generation is performed.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

const CONFIRM = "video-remediation-2026-12-01";
const SITE_ID = "site_aidreamcapes";
const siteId = assertAllowedSite(SITE_ID);
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
assertDatabaseTarget({ expectedTarget: target, requireProductionConfirmation: apply, productionConfirmed: hasArgument(`--confirm=${CONFIRM}`) });
const manifest = JSON.parse(fs.readFileSync(new URL("./manifests/video-remediation-2026-12-01.json", import.meta.url), "utf8"));
assert.equal(manifest.siteId, SITE_ID);

const stable = (value) => {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
};
const hash = (value) => crypto.createHash("sha256").update(stable(value)).digest("hex");

const db = new PrismaClient();
try {
  const pages = await db.livePage.findMany({ where: { siteId }, select: { id: true, slug: true, contentJson: true, updatedAt: true } });
  const matched = { titles: 0, categories: 0, absent: [] };
  const updates = [];
  for (const page of pages) {
    const next = structuredClone(page.contentJson);
    let changed = false;
    const visit = (value) => {
      if (!value || typeof value !== "object") return;
      if (Array.isArray(value)) { value.forEach(visit); return; }
      if (typeof value.publicSlug === "string") {
        const slug = value.publicSlug;
        if (manifest.titles[slug]) {
          let titleChanged = false;
          if (typeof value.title === "string") { value.title = manifest.titles[slug]; titleChanged = true; }
          if (typeof value.label === "string") { value.label = manifest.titles[slug]; titleChanged = true; }
          if (titleChanged) { matched.titles++; changed = true; }
        }
        if (manifest.categories[slug]) {
          const { from, to } = manifest.categories[slug];
          if (Array.isArray(value.placement) && value.placement.includes(from)) {
            value.placement = value.placement.map((item) => item === from ? to : item);
            matched.categories++; changed = true;
          }
        }
      }
      for (const item of Object.values(value)) visit(item);
    };
    visit(next);
    if (changed) updates.push({ page, next });
  }
  const missingTitles = Object.keys(manifest.titles).filter((slug) => !updates.some(({ next }) => JSON.stringify(next).includes(`\"publicSlug\":\"${slug}\"`)));
  const report = {
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    siteId,
    matched,
    pagesChanged: updates.map(({ page }) => page.slug),
    missingTitleCards: missingTitles,
    baseHash: hash(pages.map(({ id, updatedAt, contentJson }) => ({ id, updatedAt, contentJson })))
  };
  if (!apply) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const inverse = [];
    for (const { page, next } of updates) {
      inverse.push({ id: page.id, slug: page.slug, before: page.contentJson, afterHash: hash(next) });
      const result = await db.livePage.updateMany({
        where: { id: page.id, siteId, updatedAt: page.updatedAt },
        data: { contentJson: next }
      });
      assert.equal(result.count, 1, `Concurrent edit detected for ${page.slug}`);
      const readback = await db.livePage.findFirst({ where: { id: page.id, siteId }, select: { contentJson: true } });
      assert.equal(hash(readback?.contentJson), hash(next), `Readback mismatch for ${page.slug}`);
    }
    const inversePath = `/tmp/${CONFIRM}-inverse.json`;
    fs.writeFileSync(inversePath, JSON.stringify({ siteId, inverse }));
    report.applied = true;
    report.inverseFile = inversePath;
    console.log(JSON.stringify(report, null, 2));
  }
} finally {
  await db.$disconnect();
}
