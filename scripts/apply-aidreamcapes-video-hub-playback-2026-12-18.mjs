#!/usr/bin/env node
// Attach the real sample video to each of the 8 tool cards on the
// /ai-video-generation hub. The hub modal plays these videos when a visitor
// clicks the play control or "Sample plan".
//
// Video sources (all existing public media, owner row LivePage
// site_aidreamcapes /ai-video-generation, contentJson.sections.v2_main.settings.data.tools[]):
//   image-to-video       <- /ai-video-generation/image-to-video (first picker card)
//   url-to-video         <- URL to Video tutorial example (sealed-box-order-unboxing)
//   video-ads            <- /ai-video-generation/video-ads (first picker card)
//   product-videos       <- /ai-video-generation/product-video (first picker card)
//   before-after-videos  <- /ai-video-generation/before-after-video (first picker card)
//   spokesperson-videos  <- /ai-video-generation/spokesperson-video (first picker card)
//   text-to-video        <- Text to Video tutorial example (magnetic-power-bank-snap-on-unboxing)
//   ai-twin              <- AI presenter example (cafe-counter-introduction)
//
// Current relational rows only; compare-and-set per tool field (baseHash +
// previousValue); protected-row guard; readback asserted.
//
// Usage:
//   node scripts/apply-aidreamcapes-video-hub-playback-2026-12-18.mjs --target=local
//   node scripts/apply-aidreamcapes-video-hub-playback-2026-12-18.mjs --target=local --apply --confirm=site-aidreamcapes-video-hub-playback-2026-12-18
//   node scripts/apply-aidreamcapes-video-hub-playback-2026-12-18.mjs --target=production --base-hash=<hash> --apply --confirm=site-aidreamcapes-video-hub-playback-2026-12-18
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

loadRuntimeEnv();

const SITE_ID = assertAllowedSite("site_aidreamcapes");
const PAGE_ID = "aidreamcapes_mirror_page_04ef54dc4085da57";
const SLUG = "/ai-video-generation";
const CONFIRM = "site-aidreamcapes-video-hub-playback-2026-12-18";
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "";
assert(new Set(["local", "production"]).has(target), "Use --target=local or --target=production.");
const apply = hasArgument("--apply");
const confirmed = argumentValue("--confirm") === CONFIRM;
assertDatabaseTarget({
  expectedTarget: target,
  requireProductionConfirmation: apply && target === "production",
  productionConfirmed: confirmed
});
if (apply) assert(confirmed, `Apply requires --confirm=${CONFIRM}.`);
const expectedBaseHash = argumentValue("--base-hash");

function stable(value) {
  if (value === undefined) return '"<undefined>"';
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
}
function hash(value) {
  return crypto.createHash("sha256").update(stable(value)).digest("hex");
}

const VIDEO_BY_TOOL = {
  "image-to-video": {
    src: "/ai-video-generation/mint-shower-speaker-bathroom-concert.mp4",
    previewSrc: "/ai-video-generation/mint-shower-speaker-bathroom-concert-p10.mp4",
    poster: "/ai-image-generation/mint-shower-speaker-bathroom-concert-640.webp",
    width: 1080,
    height: 1920,
    name: "Mint Shower Speaker Bathroom Concert"
  },
  "url-to-video": {
    src: "/ai-video-generation/sealed-box-order-unboxing.mp4",
    previewSrc: "/ai-video-generation/sealed-box-order-unboxing-p10.mp4",
    poster: "/ai-image-generation/sealed-box-order-unboxing-640.webp",
    width: 1080,
    height: 1920,
    name: "Sealed Box Order Unboxing"
  },
  "video-ads": {
    src: "/ai-video-generation/quiet-unboxing-makeup-tools.mp4",
    previewSrc: "/ai-video-generation/quiet-unboxing-makeup-tools-p10.mp4",
    poster: "/ai-image-generation/quiet-unboxing-makeup-tools-ref.jpg",
    width: 720,
    height: 1280,
    name: "Quiet Unboxing: Makeup Tools"
  },
  "product-videos": {
    src: "/ai-video-generation/umbrella-opens-for-coverage.mp4",
    previewSrc: "/ai-video-generation/umbrella-opens-for-coverage-p10.mp4",
    poster: "/ai-image-generation/k1-product-videos-picker-umbrella-640.webp",
    width: 720,
    height: 1280,
    name: "Umbrella opens for coverage"
  },
  "before-after-videos": {
    src: "/ai-video-generation/sunset-lamp-room-glow-before-after.mp4",
    previewSrc: "/ai-video-generation/sunset-lamp-room-glow-before-after-p10.mp4",
    poster: "/ai-image-generation/sunset-lamp-room-glow-before-after-640.webp",
    width: 720,
    height: 1280,
    name: "Sunset Lamp Room Glow Before After"
  },
  "spokesperson-videos": {
    src: "/ai-video-generation/indoor-entryway-greeting.mp4",
    previewSrc: "/ai-video-generation/indoor-entryway-greeting-p10.mp4",
    poster: "/ai-image-generation/actors/ari-640.webp",
    width: 720,
    height: 1280,
    name: "Indoor Entryway Greeting"
  },
  "text-to-video": {
    src: "/ai-video-generation/magnetic-power-bank-snap-on-unboxing.mp4",
    previewSrc: "/ai-video-generation/magnetic-power-bank-snap-on-unboxing-p10.mp4",
    poster: "/ai-image-generation/magnetic-power-bank-snap-on-unboxing-640.webp",
    width: 1080,
    height: 1920,
    name: "Magnetic Power Bank Snap-On Unboxing"
  },
  "ai-twin": {
    src: "/ai-video-generation/cafe-counter-introduction.mp4",
    previewSrc: "/ai-video-generation/cafe-counter-introduction-p10.mp4",
    poster: "/ai-image-generation/actors/yara-640.webp",
    width: 720,
    height: 1280,
    name: "Cafe: Counter Introduction"
  }
};

const db = new PrismaClient();

try {
  const current = await db.livePage.findUnique({
    where: { id: PAGE_ID },
    select: { id: true, siteId: true, slug: true, title: true, pageType: true, templateKey: true, contentJson: true, updatedAt: true }
  });
  assert(current, `LivePage ${PAGE_ID} does not exist.`);
  assert.equal(current.siteId, SITE_ID);
  assert.equal(current.slug, SLUG);
  const baseHash = hash(current.contentJson);
  if (expectedBaseHash) assert.equal(expectedBaseHash, baseHash, "LivePage content changed since the reviewed dry run.");
  assert.equal(current.contentJson?.sections?.v2_main?.settings?.data?.id, "video-hub", "Target is not the video-hub page data.");

  // Protected rows: every other site's LivePage must stay byte-identical.
  const protectedBefore = (await db.livePage.findMany({
    where: { siteId: { not: SITE_ID } },
    orderBy: { id: "asc" },
    select: { id: true, contentJson: true }
  })).map((row) => ({ id: row.id, hash: hash(row.contentJson) }));

  const nextContentJson = structuredClone(current.contentJson);
  const data = nextContentJson.sections.v2_main.settings.data;
  assert(Array.isArray(data.tools) && data.tools.length === 8, "tools must hold 8 entries.");
  const seen = new Set();
  const operations = [];
  data.tools = data.tools.map((tool) => {
    const video = VIDEO_BY_TOOL[tool.id];
    assert(video, `Unexpected tool id: ${tool.id}`);
    seen.add(tool.id);
    // Idempotent re-run: an identical video is already in place.
    if (hash(tool.video) === hash(video)) return tool;
    // Any other existing video value is an online edit that must not be overwritten.
    assert.equal(tool.video, undefined, `Tool ${tool.id} already has a different video value; refusing to overwrite.`);
    operations.push({
      entityType: "live_page",
      id: PAGE_ID,
      field: "contentJson",
      path: `/sections/v2_main/settings/data/tools/${data.tools.findIndex((item) => item.id === tool.id)}/video`,
      baseHash: hash(tool.video),
      previousValue: tool.video,
      value: video
    });
    return { ...tool, video };
  });
  assert.equal(seen.size, 8, "Every tool id must be covered.");
  assert.equal(hash(current.contentJson.sections.v2_main.settings.data.visual), hash(data.visual), "visual data must stay untouched.");
  assert.equal(hash(current.contentJson.seo), hash(nextContentJson.seo), "seo must stay untouched.");
  assert.equal(hash(current.contentJson.mediaManifest), hash(nextContentJson.mediaManifest), "mediaManifest must stay untouched.");

  const plan = {
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    siteId: SITE_ID,
    pageId: PAGE_ID,
    slug: SLUG,
    baseHash,
    nextHash: hash(nextContentJson),
    changedFieldCount: operations.length,
    operations,
    preserved: {
      seo: true,
      visual: true,
      mediaManifest: true,
      toolsExceptVideo: true,
      allOtherPages: true
    }
  };

  if (apply && operations.length) {
    const updated = await db.livePage.updateMany({
      where: { id: PAGE_ID, siteId: SITE_ID, slug: SLUG, updatedAt: current.updatedAt },
      data: { contentJson: nextContentJson }
    });
    assert.equal(updated.count, 1, "LivePage changed during apply; no row was updated.");
    const readback = await db.livePage.findUnique({ where: { id: PAGE_ID }, select: { contentJson: true, updatedAt: true } });
    assert(readback, "LivePage readback is missing.");
    assert.equal(hash(readback.contentJson), hash(nextContentJson), "LivePage readback did not match the planned content.");
    const protectedAfter = (await db.livePage.findMany({
      where: { siteId: { not: SITE_ID } },
      orderBy: { id: "asc" },
      select: { id: true, contentJson: true }
    })).map((row) => ({ id: row.id, hash: hash(row.contentJson) }));
    assert.deepEqual(protectedAfter, protectedBefore, "Another site's LivePage changed during apply.");
    plan.readback = {
      verified: true,
      updatedAt: readback.updatedAt,
      toolsWithVideo: readback.contentJson.sections.v2_main.settings.data.tools.filter((tool) => typeof tool.video?.src === "string").length
    };
  }

  console.log(JSON.stringify(plan, null, 2));
  if (!apply) console.log(`PLAN ONLY — rerun with --apply --confirm=${CONFIRM}${target === "production" && !expectedBaseHash ? " --base-hash=<baseHash>" : ""}.`);
} finally {
  await db.$disconnect();
}
