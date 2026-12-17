#!/usr/bin/env node
// Restore the actor detail "Sample line" field from the canonical actor catalog.
// Field-level compare-and-set on the current relational LivePage.contentJson;
// only empty/missing values are filled, existing online edits are never overwritten.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

loadRuntimeEnv();
const CONFIRM_NAME = "aidreamcapes-actor-sample-lines-20261217";
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
const applying = target === "local" ? hasArgument("--apply-local") : apply;
const siteId = assertAllowedSite("site_aidreamcapes");
assertDatabaseTarget({
  expectedTarget: target,
  requireProductionConfirmation: applying && target === "production",
  productionConfirmed: hasArgument(`--confirm=${CONFIRM_NAME}`)
});
if (applying && target === "production") assert(hasArgument(`--confirm=${CONFIRM_NAME}`), `Production apply requires --confirm=${CONFIRM_NAME}`);

const catalog = JSON.parse(fs.readFileSync(path.join(process.cwd(), "src/lib/aidreamcapes-workspace/actors.json"), "utf8"));
assert.equal(catalog.actors?.length, 53, "Actor catalog must contain 53 actors");
const byId = new Map(catalog.actors.map((actor) => [actor.actorId, actor]));
for (const actor of catalog.actors) assert.equal(typeof actor.sampleLine === "string" && actor.sampleLine.trim().length > 0, true, `${actor.actorId} has no sampleLine`);

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  return value;
}
const hash = (value) => crypto.createHash("sha256").update(value === undefined ? "<undefined>" : JSON.stringify(stable(value))).digest("hex");
function readPath(root, pointer) {
  return pointer.split("/").filter(Boolean).reduce((value, key) => value?.[key], root);
}
function writePath(root, pointer, value) {
  const keys = pointer.split("/").filter(Boolean);
  const last = keys.pop();
  const parent = keys.reduce((node, key) => (node[key] ??= {}), root);
  parent[last] = value;
}

const db = new PrismaClient();
try {
  const report = await db.$transaction(async (tx) => {
    const site = await tx.site.findUniqueOrThrow({ where: { id: siteId }, select: { id: true, slug: true, primaryDomain: true } });
    assert.equal(site.slug, "aidreamcapes");
    assert.match(site.primaryDomain, /aivideosugc\.com$/);
    const protectedRows = () => tx.livePage.findMany({ where: { siteId: { not: siteId } }, orderBy: { id: "asc" }, select: { id: true, contentJson: true } });
    const protectedBefore = hash(await protectedRows());
    const rows = await tx.livePage.findMany({ where: { siteId, slug: { startsWith: "/ai-actors/" } }, orderBy: { slug: "asc" }, select: { id: true, slug: true, contentJson: true, updatedAt: true } });
    const detailRows = rows.filter((row) => row.contentJson?.sections?.v2_main?.settings?.data?.actor);
    assert.equal(detailRows.length, 53, `Expected 53 actor detail rows, found ${detailRows.length}`);
    const operations = [];
    const skipped = [];
    for (const row of detailRows) {
      const data = row.contentJson.sections.v2_main.settings.data;
      const actor = data.actor;
      const catalogActor = byId.get(actor.id);
      assert.ok(catalogActor, `${row.slug}: unknown actor id ${actor.id}`);
      assert.equal(actor.name, catalogActor.name, `${row.slug}: actor name mismatch for ${actor.id}`);
      const pointer = "/sections/v2_main/settings/data/actor/line";
      const current = readPath(row.contentJson, pointer);
      if (current === catalogActor.sampleLine) { skipped.push(row.slug); continue; }
      if (typeof current === "string" && current.trim()) throw new Error(`${row.slug}: existing non-empty sample line conflicts with catalog; refusing to overwrite`);
      const next = structuredClone(row.contentJson);
      writePath(next, pointer, catalogActor.sampleLine);
      assert.deepEqual(next.seo, row.contentJson.seo);
      assert.deepEqual(next.mediaManifest, row.contentJson.mediaManifest);
      operations.push({
        entityType: "live_page", id: row.id, slug: row.slug, field: "contentJson", path: pointer,
        previousValue: current ?? null, value: catalogActor.sampleLine, baseHash: hash(current)
      });
      if (applying) {
        const result = await tx.livePage.updateMany({ where: { id: row.id, siteId, updatedAt: row.updatedAt }, data: { contentJson: next } });
        assert.equal(result.count, 1, `${row.slug}: row changed concurrently; no content overwritten`);
        const readback = await tx.livePage.findFirstOrThrow({ where: { id: row.id, siteId }, select: { contentJson: true } });
        assert.equal(hash(readback.contentJson), hash(next), `${row.slug}: contentJson readback mismatch`);
      }
    }
    const protectedAfter = hash(await protectedRows());
    assert.equal(protectedBefore, protectedAfter, "Other site data changed during Aidreamcapes update");
    const [relation] = await tx.$queryRaw`SELECT to_regclass('public."SitePublishedState"')::text AS relation`;
    const derived = relation.relation ? await tx.sitePublishedState.findUnique({ where: { siteId }, select: { revision: true, contentHash: true } }) : null;
    return {
      ok: true, target, siteId, owner: "LivePage.contentJson", applying,
      detailRows: detailRows.length, applied: operations.length, skipped: skipped.length,
      operations, skippedSlugs: skipped, protectedBefore, protectedAfter,
      derivedState: { relation: relation.relation, record: derived, runtimeSource: "current relational LivePage on each SSR request" },
      historicalStateActivated: false
    };
  }, { isolationLevel: "Serializable", timeout: 60000 });
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db.$disconnect();
}
