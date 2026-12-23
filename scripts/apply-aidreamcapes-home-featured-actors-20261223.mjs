#!/usr/bin/env node
// Field-level homepage follow-up for site_aidreamcapes:
// expand the featured AI actors showcase from 5 to 10 actors by pulling the
// additional multi-scene actors from the published /ai-actors LivePage.
// Only LivePage.contentJson.sections.v2_main.settings.data.homeRedesign.scenes
// is updated; site_dreamshoot is protected by a hash check.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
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
const actorsSlug = "/ai-actors";

assertDatabaseTarget({
  expectedTarget: "production",
  requireProductionConfirmation: applying,
  productionConfirmed: args.includes("--confirm=aivideosugc-home-featured-actors-20261223") || hasArgument("--confirm-production")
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
function normalizeUrl(value) {
  assert.equal(typeof value, "string", "Asset URL must be a string");
  assert(value.trim().length > 0, "Asset URL must not be empty");
  return value.replace(/^https:\/\/www\.aivideosugc\.com(?=\/)/, "");
}
function asImage(value, fallbackAlt = "") {
  const image = value?.image ?? value;
  assert(image && typeof image.src === "string", `Missing image for ${fallbackAlt || "asset"}`);
  const result = { src: normalizeUrl(image.src), alt: image.alt || fallbackAlt || "Product example" };
  const width = image.width ?? image.w;
  const height = image.height ?? image.h;
  if (Number.isFinite(Number(width)) && Number(width) > 0) result.width = Number(width);
  if (Number.isFinite(Number(height)) && Number(height) > 0) result.height = Number(height);
  return result;
}
function actorSceneViews(actor) {
  const raw = Array.isArray(actor.scenes) ? actor.scenes.filter((item) => item?.image?.src) : [];
  const views = raw.length ? raw.map((item, index) => ({
    id: item.lookId || item.id || `${actor.id}-${index}`,
    label: item.label || item.scene || `Scene ${index + 1}`,
    scene: item.scene || item.label || "Default",
    image: asImage(item.image, `${actor.name} ${item.scene || "scene"}`),
    isDefault: Boolean(item.isDefault),
    order: Number.isFinite(item.order) ? item.order : index
  })).sort((a, b) => a.order - b.order) : [{
    id: actor.id || actor.name.toLowerCase(),
    label: actor.scene || "Default",
    scene: actor.scene || "Default",
    image: asImage(actor.image, actor.name),
    isDefault: true,
    order: 0
  }];
  const firstDefault = Math.max(0, views.findIndex((item) => item.isDefault));
  views.forEach((item, index) => { if (index === firstDefault) item.isDefault = true; else delete item.isDefault; });
  return views;
}
function roomForScene(scene) {
  const key = `${scene.scene || ""} ${scene.label || ""}`.toLowerCase();
  if (key.includes("living") || key.includes("sofa")) return "living-room";
  if (key.includes("cafe")) return "cafe";
  if (key.includes("kitchen") || key.includes("coffee")) return "kitchen";
  if (key.includes("office") || key.includes("desk") || key.includes("study")) return "office";
  if (key.includes("garden") || key.includes("backyard") || key.includes("outdoor") || key.includes("park")) return "outdoor";
  if (key.includes("pet") || key.includes("cat") || key.includes("dog")) return "pet";
  return "indoor";
}

const FEATURED_EXTRA = [
  { name: "Gordon", zone: "indoor|outdoor" },
  { name: "Caleb", zone: "indoor" },
  { name: "Adrian", zone: "indoor" },
  { name: "Lila", zone: "indoor" },
  { name: "Avery", zone: "indoor" }
];

function buildExtraActors(actorData) {
  assert(Array.isArray(actorData?.actors), "Missing /ai-actors actors data");
  return FEATURED_EXTRA.map((entry) => {
    const actor = actorData.actors.find((item) => item?.name === entry.name);
    assert(actor, `Missing featured actor ${entry.name}`);
    const views = actorSceneViews(actor);
    assert(views.length >= 2, `Featured actor ${entry.name} must have two verified live scenes`);
    const rooms = Array.from(new Set(views.map(roomForScene)));
    return {
      id: actor.id || actor.name.toLowerCase(),
      name: actor.name,
      gender: actor.gender || "Women",
      age: actor.age || "",
      style: actor.style || "",
      use: actor.use || "",
      zone: entry.zone,
      rooms,
      primaryImage: views.find((view) => view.isDefault)?.image ?? views[0].image,
      scenes: views.map((view) => ({ id: view.id, label: view.label, scene: view.scene, image: view.image })),
      detailHref: `/ai-actors/${actor.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      createHref: actor.href || "/app/create/tool/spokesperson-video#step-video"
    };
  });
}

function transform(content, actorData) {
  const data = content?.sections?.v2_main?.settings?.data;
  const hr = data?.homeRedesign;
  assert.equal(hr?.version, 1, "Missing homepage homeRedesign data");
  const current = Array.isArray(hr.scenes?.actors) ? hr.scenes.actors : [];
  const extraNames = new Set(FEATURED_EXTRA.map((item) => item.name));
  const extraActors = buildExtraActors(actorData);
  const nextActors = [...current.filter((actor) => !extraNames.has(actor.name)), ...extraActors];
  const payload = {
    ...hr,
    scenes: {
      ...hr.scenes,
      actors: nextActors,
      libraryNote: (() => {
        const note = String(hr.scenes?.libraryNote ?? "");
        if (/^10 featured presenters/.test(note)) return note;
        assert(/^5 featured presenters/.test(note), "Unexpected libraryNote prefix; re-plan before applying");
        return note.replace(/^5 featured presenters/, "10 featured presenters");
      })()
    }
  };
  const next = JSON.parse(JSON.stringify(content));
  next.sections.v2_main.settings.data.homeRedesign = payload;
  return { next, actorCount: nextActors.length, added: extraActors.map((actor) => actor.name) };
}

const db = new PrismaClient();
try {
  const report = await db.$transaction(async (tx) => {
    const beforeProtected = await protectedHash(tx);
    const home = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug: homeSlug } }, select: { id: true, siteId: true, slug: true, contentJson: true, updatedAt: true } });
    const actorsRow = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug: actorsSlug } }, select: { contentJson: true } });
    assert(home, "Missing homepage LivePage");
    assert(actorsRow, "Missing /ai-actors LivePage");
    const actorData = actorsRow.contentJson?.sections?.v2_main?.settings?.data;
    const currentHash = contentHash(home.contentJson);
    const { next, actorCount, added } = transform(JSON.parse(JSON.stringify(home.contentJson)), actorData);
    const expectedHash = contentHash(next);
    if (applying) {
      const baseHash = argumentValue("--base-hash");
      const afterHash = argumentValue("--after-hash");
      assert(baseHash && afterHash, "--base-hash and --after-hash from --plan are required for apply");
      assert.equal(currentHash, baseHash, "Online edit detected on homepage; re-run --plan before applying");
      assert.equal(expectedHash, afterHash, "Deterministic homepage actor transform mismatch");
      const result = await tx.livePage.updateMany({
        where: { id: home.id, siteId, slug: homeSlug, updatedAt: home.updatedAt },
        data: { contentJson: next }
      });
      assert.equal(result.count, 1, "Concurrent edit detected on homepage");
      const readback = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug: homeSlug } }, select: { contentJson: true } });
      assert.equal(contentHash(readback.contentJson), expectedHash, "Readback hash mismatch on homepage");
      const afterProtected = await protectedHash(tx);
      assert.equal(afterProtected, beforeProtected, "MyDreamShoots protection check failed");
      return { ok: true, mode: "apply", siteId, codeCommit: expectedCodeCommit, before: currentHash, after: expectedHash, actorCount, added, protectedHashBefore: beforeProtected, protectedHashAfter: afterProtected };
    }
    const afterProtected = await protectedHash(tx);
    assert.equal(afterProtected, beforeProtected, "MyDreamShoots protection check failed");
    return { ok: true, mode: "plan", siteId, baseHash: currentHash, expectedHash, afterHash: expectedHash, actorCount, added, protectedHashBefore: beforeProtected, protectedHashAfter: afterProtected };
  }, { isolationLevel: "Serializable", timeout: 120000 });
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db.$disconnect();
}
