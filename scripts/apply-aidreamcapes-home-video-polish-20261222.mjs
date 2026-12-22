#!/usr/bin/env node
// Field-level homepage follow-up for site_aidreamcapes:
// 1) homepage featured actor cards use their real spokesperson video;
// 2) two homepage core-tool previews use existing 9:16 site video posters.
// Only LivePage.contentJson.sections.v2_main.settings.data.homeRedesign is updated.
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
const manifestPath = new URL("./manifests/aidreamcapes-home-video-polish-20261222.json", import.meta.url);

assertDatabaseTarget({
  expectedTarget: "production",
  requireProductionConfirmation: applying,
  productionConfirmed: args.includes("--confirm=aivideosugc-home-video-polish-20261222") || hasArgument("--confirm-production")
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
  assert.equal(typeof value, "string");
  return value.replace(/^https:\/\/www\.aivideosugc\.com(?=\/)/, "");
}
const ACTOR_VIDEOS = {
  Ari: { src: "/ai-video-generation/indoor-entryway-greeting.mp4", previewSrc: "/ai-video-generation/indoor-entryway-greeting-p10.mp4", name: "Canvas Tote Entryway Style", posterAlt: "an adult East Asian woman in her twenties in an indoor setting speaks to camera with empty hands." },
  Mila: { src: "/ai-video-generation/indoor-home-corner-chat.mp4", previewSrc: "/ai-video-generation/indoor-home-corner-chat-p10.mp4", name: "Garment Steamer Home Corner Demo", posterAlt: "an adult white woman in her thirties in an indoor setting speaks to camera with empty hands." },
  Omar: { src: "/ai-video-generation/office-desk-explanation.mp4", previewSrc: "/ai-video-generation/office-desk-explanation-p10.mp4", name: "Ceramic Mug Office Desk Explanation", posterAlt: "an adult Arab man in his forties in an office setting speaks to camera with empty hands." },
  Tess: { src: "/ai-video-generation/cafe-window-seat-chat.mp4", previewSrc: "/ai-video-generation/cafe-window-seat-chat-p10.mp4", name: "Cashmere Scarf Cafe Window Seat", posterAlt: "an adult white woman in her twenties in a cafe setting speaks to camera with empty hands." },
  Anika: { src: "/ai-video-generation/pet-cat-cuddle-chat.mp4", previewSrc: "/ai-video-generation/pet-cat-cuddle-chat-p10.mp4", name: "Lifestyle App Cat Cuddle", posterAlt: "An adult South Asian woman with dark hair in a tidy low bun cuddles a calm gray cat on a sofa." }
};
const IMAGE_TO_VIDEO_POSTER = "/assets/sites/site_aidreamcapes/examples/hub-playback/mint-shower-speaker-bathroom-concert.webp";
const TEXT_TO_VIDEO_POSTER = "/assets/sites/site_aidreamcapes/examples/hub-playback/sunset-lamp-room-glow-before-after.webp";

function transform(content) {
  const data = content?.sections?.v2_main?.settings?.data;
  const hr = data?.homeRedesign;
  assert.equal(hr?.version, 1, "Missing homepage homeRedesign data");
  const actors = hr.scenes?.actors;
  assert(Array.isArray(actors) && actors.length === 5, "Unexpected featured actor count");
  for (const actor of actors) {
    const video = ACTOR_VIDEOS[actor.name];
    assert(video, `Missing actor video mapping for ${actor.name}`);
    const poster = { src: normalizeUrl(actor.primaryImage?.src || `/ai-image-generation/actors/${actor.name.toLowerCase()}-640.webp`), alt: video.posterAlt };
    if (Number.isFinite(Number(actor.primaryImage?.width))) poster.width = Number(actor.primaryImage.width);
    if (Number.isFinite(Number(actor.primaryImage?.height))) poster.height = Number(actor.primaryImage.height);
    actor.video = { src: video.src, previewSrc: video.previewSrc, width: 720, height: 1280, name: video.name, poster };
  }
  const tools = hr.coreTools?.items;
  assert(Array.isArray(tools) && tools.length === 4, "Unexpected core tool count");
  const i2v = tools.find((tool) => tool.id === "image-to-video");
  assert(i2v, "Missing image-to-video core tool");
  i2v.image = { src: IMAGE_TO_VIDEO_POSTER, alt: "Mint shower speaker playing in a bathroom", width: 720, height: 1280 };
  i2v.video = {
    src: "/ai-video-generation/mint-shower-speaker-bathroom-concert.mp4",
    previewSrc: "/ai-video-generation/mint-shower-speaker-bathroom-concert-p10.mp4",
    width: 720,
    height: 1280,
    name: "Mint Shower Speaker Bathroom Concert",
    poster: { src: IMAGE_TO_VIDEO_POSTER, alt: "Mint shower speaker playing in a bathroom", width: 720, height: 1280 }
  };
  const t2v = tools.find((tool) => tool.id === "text-to-video");
  assert(t2v, "Missing text-to-video core tool");
  t2v.image = { src: TEXT_TO_VIDEO_POSTER, alt: "Sunset lamp glowing in a room corner for a Text to Video example", width: 720, height: 1280 };
  t2v.video = {
    src: "/ai-video-generation/sunset-lamp-room-glow-before-after.mp4",
    previewSrc: "/ai-video-generation/sunset-lamp-room-glow-before-after-p10.mp4",
    width: 720,
    height: 1280,
    name: "Sunset Lamp Room Glow Before After",
    poster: { src: TEXT_TO_VIDEO_POSTER, alt: "Sunset lamp glowing in a room corner for a Text to Video example", width: 720, height: 1280 }
  };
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
      assert.equal(nextHash, manifest.expectedHash, "Deterministic homepage video transform mismatch");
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
    return {
      ok: true,
      mode: "plan",
      siteId,
      manifest: manifestPath.pathname,
      baseHash: currentHash,
      expectedHash,
      actors: next.sections.v2_main.settings.data.homeRedesign.scenes.actors.map((actor) => ({ name: actor.name, video: actor.video.src, preview: actor.video.previewSrc })),
      coreTools: next.sections.v2_main.settings.data.homeRedesign.coreTools.items.map((tool) => ({ id: tool.id, image: tool.image.src, video: tool.video?.src })),
      protectedHashBefore: beforeProtected,
      protectedHashAfter: afterProtected
    };
  }, { isolationLevel: "Serializable", timeout: 120000 });
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db.$disconnect();
}
