#!/usr/bin/env node
// Add a second scene look to Ari for production feature verification.
// Field-level compare-and-set on current relational LivePage rows only.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

loadRuntimeEnv();
const CONFIRM_NAME = "aidreamcapes-ari-new-scene-20261217";
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "production";
const applying = hasArgument("--apply");
const siteId = assertAllowedSite("site_aidreamcapes");
assertDatabaseTarget({
  expectedTarget: target,
  requireProductionConfirmation: applying && target === "production",
  productionConfirmed: hasArgument(`--confirm=${CONFIRM_NAME}`)
});
if (applying && target === "production") assert(hasArgument(`--confirm=${CONFIRM_NAME}`), `Production apply requires --confirm=${CONFIRM_NAME}`);

const NEW_IMAGE = {
  src: "/ai-image-generation/actors/ari-doorway-selfie-640.webp",
  alt: "Ari smiling in a bright indoor doorway wearing a cream sweater",
  width: 640,
  height: 1138
};
const DEST_FILE = "/www/wwwroot/aidreamcapes.com/shared/sites/public-media/actor/ari-doorway-selfie-640.webp";

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  return value;
}
const hash = (value) => crypto.createHash("sha256").update(value === undefined ? "<undefined>" : JSON.stringify(stable(value))).digest("hex");
function readPath(root, pointer) { return pointer.split("/").filter(Boolean).reduce((value, key) => value?.[key], root); }
function writePath(root, pointer, value) {
  const keys = pointer.split("/").filter(Boolean); const last = keys.pop();
  const parent = keys.reduce((node, key) => (node[key] ??= {}), root); parent[last] = value;
}

const db = new PrismaClient();
try {
  if (target === "production" && applying) assert.ok(fs.existsSync(DEST_FILE), `missing public scene image: ${DEST_FILE}`);
  const report = await db.$transaction(async (tx) => {
    const site = await tx.site.findUniqueOrThrow({ where: { id: siteId }, select: { id: true, slug: true, primaryDomain: true } });
    assert.equal(site.slug, "aidreamcapes");
    assert.match(site.primaryDomain, /aivideosugc\.com$/);
    const protectedRows = () => tx.livePage.findMany({ where: { siteId: { not: siteId } }, orderBy: { id: "asc" }, select: { id: true, contentJson: true } });
    const protectedBefore = hash(await protectedRows());
    const hub = await tx.livePage.findFirstOrThrow({ where: { siteId, slug: "/ai-actors" }, select: { id: true, contentJson: true, updatedAt: true } });
    const detail = await tx.livePage.findFirstOrThrow({ where: { siteId, slug: "/ai-actors/women/ari" }, select: { id: true, contentJson: true, updatedAt: true } });
    const hubData = hub.contentJson?.sections?.v2_main?.settings?.data;
    const detailData = detail.contentJson?.sections?.v2_main?.settings?.data;
    assert.ok(Array.isArray(hubData?.actors), "hub actors missing");
    assert.ok(detailData?.actor, "detail actor missing");
    assert.equal(detailData.actor.id, "indoor-1", "detail actor is not Ari");
    const hubIndex = hubData.actors.findIndex((actor) => actor?.id === "indoor-1");
    assert.ok(hubIndex >= 0, "hub Ari actor missing");
    assert.equal(hubData.actors[hubIndex].name, "Ari");
    const defaultImage = hubData.actors[hubIndex].image;
    assert.equal(defaultImage?.src, "/ai-image-generation/actors/ari-640.webp");
    const scenes = [
      { lookId: "indoor-1", label: "Indoor", scene: "Indoor", image: defaultImage, isDefault: true, order: 0, style: "Indoor doorway video", description: "Shows a product by the front door" },
      { lookId: "indoor-1-doorway-selfie", label: "Doorway Selfie", scene: "Indoor", image: NEW_IMAGE, isDefault: false, order: 1, style: "Bright doorway selfie video", description: "Shows a product in a bright doorway selfie." }
    ];
    const operations = [];
    const plan = [
      { row: hub, pointer: `/sections/v2_main/settings/data/actors/${hubIndex}/scenes`, current: hubData.actors[hubIndex].scenes, value: scenes, label: "Hub Ari scenes" },
      { row: detail, pointer: "/sections/v2_main/settings/data/actor/scenes", current: detailData.actor.scenes, value: scenes, label: "Detail Ari scenes" }
    ];
    const nextById = new Map([[hub.id, structuredClone(hub.contentJson)], [detail.id, structuredClone(detail.contentJson)]]);
    for (const item of plan) {
      const current = item.current;
      if (hash(current) === hash(item.value)) continue;
      if (Array.isArray(current) && current.length) throw new Error(`${item.label}: existing non-empty scenes conflict; refusing to overwrite`);
      writePath(nextById.get(item.row.id), item.pointer, item.value);
      operations.push({ entityType: "live_page", id: item.row.id, field: "contentJson", path: item.pointer, previousValue: current ?? null, value: item.value, baseHash: hash(current) });
    }
    for (const item of [
      { row: hub, data: hubData, label: "hub" },
      { row: detail, data: detailData, label: "detail" }
    ]) {
      const next = nextById.get(item.row.id);
      const manifest = Array.isArray(next.mediaManifest) ? next.mediaManifest : [];
      if (!manifest.some((entry) => entry?.src === NEW_IMAGE.src)) {
        const nextManifest = [...manifest, NEW_IMAGE];
        const previous = item.row.contentJson.mediaManifest ?? null;
        next.mediaManifest = nextManifest;
        operations.push({ entityType: "live_page", id: item.row.id, field: "contentJson", path: "/mediaManifest", previousValue: previous, value: nextManifest, baseHash: hash(previous) });
      }
    }
    for (const item of [hub, detail]) {
      const next = nextById.get(item.id);
      assert.deepEqual(next.seo, item.contentJson.seo, "SEO must remain unchanged");
      if (applying) {
        const result = await tx.livePage.updateMany({ where: { id: item.id, siteId, updatedAt: item.updatedAt }, data: { contentJson: next } });
        assert.equal(result.count, 1, `${item.id} changed concurrently; no content overwritten`);
        const readback = await tx.livePage.findFirstOrThrow({ where: { id: item.id, siteId }, select: { contentJson: true } });
        assert.equal(hash(readback.contentJson), hash(next), `${item.id} readback mismatch`);
      }
    }
    const protectedAfter = hash(await protectedRows());
    assert.equal(protectedBefore, protectedAfter, "Other site data changed during Aidreamcapes update");
    const [relation] = await tx.$queryRaw`SELECT to_regclass('public."SitePublishedState"')::text AS relation`;
    const derived = relation.relation ? await tx.sitePublishedState.findUnique({ where: { siteId }, select: { revision: true, contentHash: true } }) : null;
    return { ok: true, target, siteId, applying, owner: "LivePage.contentJson", protectedBefore, protectedAfter, derivedState: { relation: relation.relation, record: derived }, operations, historicalStateActivated: false };
  }, { isolationLevel: "Serializable", timeout: 60000 });
  console.log(JSON.stringify(report, null, 2));
} finally { await db.$disconnect(); }
