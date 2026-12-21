#!/usr/bin/env node
// Field-level application for the 2026-12-21 non-home category/tool/actor pages redesign.
// Only LivePage.contentJson rows for site_aidreamcapes are updated; other sites are protected by a hash check.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { assertDatabaseTarget, hasArgument, argumentValue } from "./lib/database-target.mjs";
import { CATEGORY_REDESIGN_SLUGS, contentHash, transformCategoryPage } from "./lib/aidreamcapes-category-redesign-20261221.mjs";

loadRuntimeEnv();
const args = process.argv.slice(2);
const applying = hasArgument("--apply");
const siteId = "site_aidreamcapes";
const manifestPath = new URL("./manifests/aidreamcapes-category-redesign-20261221.json", import.meta.url);
const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
assert.equal(manifest.siteId, siteId);
assertDatabaseTarget({
  expectedTarget: "production",
  requireProductionConfirmation: applying,
  productionConfirmed: args.includes("--confirm=aivideosugc-category-redesign-20261221") || hasArgument("--confirm-production")
});
const expectedCodeCommit = argumentValue("--code-commit");
if (applying) {
  assert(expectedCodeCommit, "--code-commit=<deployed full commit> is required for apply");
  const deployed = (await fs.readFile(".deployed-commit", "utf8")).trim();
  assert.equal(deployed, expectedCodeCommit, "Deploy the new code commit before applying content updates");
}
const db = new PrismaClient();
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
try {
  const report = await db.$transaction(async (tx) => {
    const beforeProtected = await protectedHash(tx);
    const planned = [];
    const skipped = [];
    const conflicts = [];
    for (const slug of CATEGORY_REDESIGN_SLUGS) {
      const expectedBase = manifest.pages?.[slug];
      assert(expectedBase, `Missing base hash in manifest for ${slug}`);
      const row = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug } }, select: { id: true, siteId: true, slug: true, contentJson: true, updatedAt: true } });
      assert(row, `Missing LivePage ${slug}`);
      const currentHash = contentHash(row.contentJson);
      if (currentHash !== expectedBase) { conflicts.push({ slug, expectedBase, currentHash }); continue; }
      const next = transformCategoryPage(slug, row.contentJson);
      const nextHash = contentHash(next);
      if (nextHash === currentHash) { skipped.push(slug); continue; }
      planned.push({ slug, id: row.id, updatedAt: row.updatedAt, currentHash, nextHash, next });
    }
    assert.equal(conflicts.length, 0, `Online edits win; re-plan conflicting pages: ${JSON.stringify(conflicts)}`);
    if (applying) {
      for (const entry of planned) {
        const result = await tx.livePage.updateMany({ where: { id: entry.id, siteId, slug: entry.slug, updatedAt: entry.updatedAt }, data: { contentJson: entry.next } });
        assert.equal(result.count, 1, `Concurrent edit detected on ${entry.slug}`);
        const readback = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug: entry.slug } }, select: { contentJson: true } });
        assert.equal(contentHash(readback.contentJson), entry.nextHash, `Readback hash mismatch on ${entry.slug}`);
      }
    }
    const afterProtected = await protectedHash(tx);
    assert.equal(afterProtected, beforeProtected, "MyDreamShoots protection check failed");
    return {
      ok: true,
      mode: applying ? "apply" : "plan",
      siteId,
      codeCommit: expectedCodeCommit ?? manifest.codeCommit,
      applied: applying ? planned.map(({ slug, nextHash, currentHash }) => ({ slug, before: currentHash, after: nextHash })) : [],
      planned: planned.map(({ slug, currentHash, nextHash }) => ({ slug, before: currentHash, after: nextHash })),
      skipped,
      conflicts,
      protectedHashBefore: beforeProtected,
      protectedHashAfter: afterProtected
    };
  }, { isolationLevel: "Serializable", timeout: 120000 });
  if (argumentValue("--report")) await fs.writeFile(argumentValue("--report"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db.$disconnect();
}
