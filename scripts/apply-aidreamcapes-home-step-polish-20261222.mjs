#!/usr/bin/env node
// Field-level homepage follow-up for site_aidreamcapes:
// replace the three How-it-works step images with existing 9:16 site assets
// so the step cards display full images without cropping.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { assertDatabaseTarget, hasArgument, argumentValue } from "./lib/database-target.mjs";
import { contentHash } from "./lib/aidreamcapes-category-redesign-20261221.mjs";

loadRuntimeEnv();
const args = process.argv.slice(2);
const applying = hasArgument("--apply");
const planning = hasArgument("--plan");
assert(planning || applying, "Use --plan or --apply");
assert(!(planning && applying), "Use either --plan or --apply");
const siteId = "site_aidreamcapes";
const homeSlug = "/";
const manifestPath = new URL("./manifests/aidreamcapes-home-step-polish-20261222.json", import.meta.url);
assertDatabaseTarget({
  expectedTarget: "production",
  requireProductionConfirmation: applying,
  productionConfirmed: args.includes("--confirm=aivideosugc-home-step-polish-20261222") || hasArgument("--confirm-production")
});
const expectedCodeCommit = argumentValue("--code-commit");
if (applying) {
  assert(expectedCodeCommit, "--code-commit=<deployed full commit> is required for apply");
  const deployed = (await fs.readFile(".deployed-commit", "utf8")).trim();
  assert.equal(deployed, expectedCodeCommit, "Deploy the new code commit before applying content updates");
}
function stable(value) {
  if (value === undefined) return '"<undefined>"';
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
}
const hash = (value) => crypto.createHash("sha256").update(stable(value)).digest("hex");
async function protectedHash(tx) {
  const pages = await tx.livePage.findMany({ where: { siteId: "site_dreamshoot" }, orderBy: { id: "asc" }, select: { id: true, contentJson: true } });
  const settings = await tx.themeSettings.findUnique({ where: { siteId: "site_dreamshoot" }, select: { draftJson: true, publishedJson: true } });
  return hash({ pages, settings });
}
const STEP_IMAGES = [
  {
    src: "/ai-image-generation/k1-product-videos-picker-folding-bike-640.webp",
    alt: "Folding bike product photo used to start an AI UGC video",
    width: 640,
    height: 1138
  },
  {
    src: "/ai-image-generation/actors/ari-640.webp",
    alt: "AI presenter Ari selected for a video template",
    width: 640,
    height: 1138
  },
  {
    src: "/assets/sites/site_aidreamcapes/examples/hub-playback/sealed-box-order-unboxing.webp",
    alt: "Finished product video preview ready to review and download",
    width: 720,
    height: 1280
  }
];
function transform(content) {
  const hr = content?.sections?.v2_main?.settings?.data?.homeRedesign;
  assert.equal(hr?.version, 1, "Missing homeRedesign");
  const items = hr.steps?.items;
  assert(Array.isArray(items) && items.length === 3, "Unexpected step item count");
  items.forEach((item, index) => { item.image = { ...STEP_IMAGES[index] }; });
  return content;
}
const db = new PrismaClient();
try {
  const report = await db.$transaction(async (tx) => {
    const beforeProtected = await protectedHash(tx);
    const row = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug: homeSlug } }, select: { id: true, siteId: true, slug: true, contentJson: true, updatedAt: true } });
    assert(row, "Missing homepage LivePage");
    const currentHash = contentHash(row.contentJson);
    if (applying) {
      const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
      assert.equal(manifest.siteId, siteId);
      assert.equal(currentHash, manifest.baseHash, "Online edit detected on homepage; re-plan before applying");
      const next = transform(JSON.parse(JSON.stringify(row.contentJson)));
      const nextHash = contentHash(next);
      assert.equal(nextHash, manifest.expectedHash, "Deterministic step image transform mismatch");
      const result = await tx.livePage.updateMany({ where: { id: row.id, siteId, slug: homeSlug, updatedAt: row.updatedAt }, data: { contentJson: next } });
      assert.equal(result.count, 1, "Concurrent edit detected on homepage");
      const readback = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug: homeSlug } }, select: { contentJson: true } });
      assert.equal(contentHash(readback.contentJson), nextHash, "Readback hash mismatch on homepage");
      const afterProtected = await protectedHash(tx);
      assert.equal(afterProtected, beforeProtected, "MyDreamShoots protection check failed");
      return { ok: true, mode: "apply", siteId, codeCommit: expectedCodeCommit, before: currentHash, after: nextHash, protectedHashBefore: beforeProtected, protectedHashAfter: afterProtected };
    }
    const next = transform(JSON.parse(JSON.stringify(row.contentJson)));
    const expectedHash = contentHash(next);
    const manifest = { siteId, createdAt: new Date().toISOString(), baseHash: currentHash, expectedHash };
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    const afterProtected = await protectedHash(tx);
    assert.equal(afterProtected, beforeProtected, "MyDreamShoots protection check failed");
    return { ok: true, mode: "plan", siteId, manifest: manifestPath.pathname, baseHash: currentHash, expectedHash, images: STEP_IMAGES, protectedHashBefore: beforeProtected, protectedHashAfter: afterProtected };
  }, { isolationLevel: "Serializable", timeout: 120000 });
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db.$disconnect();
}
