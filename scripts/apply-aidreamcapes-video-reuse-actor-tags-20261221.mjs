#!/usr/bin/env node
// Field-level update for site_aidreamcapes only:
// 1) remove leftover "Beauty & Personal Care" tags from actor goodAt arrays;
// 2) reuse real site video assets/posters in category-page preview cards.
// Other sites are protected by a hash check before and after the transaction.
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
const manifestPath = new URL("./manifests/aidreamcapes-video-reuse-actor-tags-20261221.json", import.meta.url);
const BEAUTY_TAG = "Beauty & Personal Care";
const SLUGS = [
  "/ai-actors",
  "/ai-video-generation/image-to-video",
  "/ai-video-generation/url-to-video",
  "/ai-video-generation/video-ads",
  "/ai-video-generation/product-video",
  "/ai-video-generation/before-after-video",
  "/ai-video-generation/spokesperson-video",
  "/ai-video-generation/text-to-video",
  "/ai-video-generation/ai-twin"
];

assertDatabaseTarget({
  expectedTarget: "production",
  requireProductionConfirmation: applying,
  productionConfirmed: args.includes("--confirm=aivideosugc-video-reuse-20261221") || hasArgument("--confirm-production")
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

function normalizeAssetUrl(value) {
  assert.equal(typeof value, "string", "Asset URL must be a string");
  assert(value.length > 0, "Asset URL must not be empty");
  return value.replace(/^https:\/\/www\.aivideosugc\.com(?=\/)/, "");
}
function posterSrc(video) {
  return typeof video?.poster === "string" ? video.poster : video?.poster?.src;
}
function videoFromPicker(content, label) {
  const cards = content?.sections?.v2_main?.settings?.data?.visual?.picker?.cards ?? [];
  const card = cards.find((entry) => entry?.label === label);
  assert(card, `Missing picker video card: ${label}`);
  const video = card.video ?? {};
  const poster = posterSrc(video);
  assert(video.src && poster, `Incomplete picker video card: ${label}`);
  return {
    name: card.label,
    src: normalizeAssetUrl(video.src),
    previewSrc: video.previewSrc ? normalizeAssetUrl(video.previewSrc) : undefined,
    poster: normalizeAssetUrl(poster)
  };
}
function attachVideo(item, ref, alt) {
  assert(item, "Missing target card item");
  const video = {
    src: ref.src,
    poster: ref.poster,
    name: ref.name
  };
  if (ref.previewSrc) video.previewSrc = ref.previewSrc;
  item.image = { src: ref.poster, alt };
  item.video = video;
}
function cardByTitle(items, title) {
  const item = items.find((entry) => entry?.title === title);
  assert(item, `Missing card item: ${title}`);
  return item;
}

const CROSS_PAGE_VIDEOS = {
  sealedBox: {
    name: "Sealed Box Order Unboxing",
    src: "/ai-video-generation/sealed-box-order-unboxing.mp4",
    previewSrc: "/ai-video-generation/sealed-box-order-unboxing-p10.mp4",
    poster: "/assets/sites/site_aidreamcapes/examples/hub-playback/sealed-box-order-unboxing.webp"
  },
  umbrella: {
    name: "Umbrella opens for coverage",
    src: "/ai-video-generation/umbrella-opens-for-coverage.mp4",
    previewSrc: "/ai-video-generation/umbrella-opens-for-coverage-p10.mp4",
    poster: "/assets/sites/site_aidreamcapes/examples/hub-playback/umbrella-opens-for-coverage.webp"
  },
  quietUnboxing: {
    name: "Quiet Unboxing: Makeup Tools",
    src: "/ai-video-generation/quiet-unboxing-makeup-tools.mp4",
    previewSrc: "/ai-video-generation/quiet-unboxing-makeup-tools-p10.mp4",
    poster: "/assets/sites/site_aidreamcapes/examples/hub-playback/quiet-unboxing-makeup-tools.webp"
  },
  canvasTote: {
    name: "Canvas Tote Everyday Carry",
    src: "/ai-video-generation/canvas-tote-everyday-carry.mp4",
    previewSrc: "/ai-video-generation/canvas-tote-everyday-carry-p10.mp4",
    poster: "/ai-image-generation/canvas-tote-everyday-carry-640.webp"
  },
  getReadyKnitwear: {
    name: "Cream Knit Sweater Get-Ready Unboxing",
    src: "/ai-video-generation/get-ready-unboxing-knitwear.mp4",
    previewSrc: "/ai-video-generation/get-ready-unboxing-knitwear-p10.mp4",
    poster: "/ai-image-generation/get-ready-unboxing-knitwear-ref.jpg"
  },
  watchDetail: {
    name: "Cinematic Watch Detail",
    src: "/ai-video-generation/cinematic-watch-detail.mp4",
    previewSrc: "/ai-video-generation/cinematic-watch-detail-p10.mp4",
    poster: "/ai-image-generation/cinematic-watch-detail-ref.jpg"
  },
  sunsetLamp: {
    name: "Sunset Lamp Room Glow Before After",
    src: "/ai-video-generation/sunset-lamp-room-glow-before-after.mp4",
    previewSrc: "/ai-video-generation/sunset-lamp-room-glow-before-after-p10.mp4",
    poster: "/ai-image-generation/sunset-lamp-room-glow-before-after-640.webp"
  },
  homeSofaWelcome: {
    name: "Clay Mask for Sofa Skincare",
    src: "/ai-video-generation/home-sofa-welcome.mp4",
    previewSrc: "/ai-video-generation/home-sofa-welcome-p10.mp4",
    poster: "/ai-image-generation/actors/dev-640.webp"
  },
  officeDeskExplanation: {
    name: "Ceramic Mug Office Desk Explanation",
    src: "/ai-video-generation/office-desk-explanation.mp4",
    previewSrc: "/ai-video-generation/office-desk-explanation-p10.mp4",
    poster: "/ai-image-generation/actors/omar-640.webp"
  },
  outdoorParkGreeting: {
    name: "Picnic Basket Park Setup",
    src: "/ai-video-generation/outdoor-park-greeting.mp4",
    previewSrc: "/ai-video-generation/outdoor-park-greeting-p10.mp4",
    poster: "/ai-image-generation/actors/priyanka-640.webp"
  },
  officeWorkdayUpdate: {
    name: "Blue Button-Down Shirt Workday Outfit",
    src: "/ai-video-generation/office-workday-update.mp4",
    previewSrc: "/ai-video-generation/office-workday-update-p10.mp4",
    poster: "/ai-image-generation/actors/nisha-640.webp"
  }
};

function transformActors(content) {
  const data = content?.sections?.v2_main?.settings?.data;
  assert(Array.isArray(data?.actors), "Missing actors data");
  let changedActors = 0;
  let removedTags = 0;
  for (const actor of data.actors) {
    if (!Array.isArray(actor.goodAt)) continue;
    const next = actor.goodAt.filter((tag) => tag !== BEAUTY_TAG);
    const removed = actor.goodAt.length - next.length;
    if (removed > 0) {
      actor.goodAt = next;
      changedActors += 1;
      removedTags += removed;
    }
  }
  assert(changedActors > 0, "Expected at least one actor goodAt tag to clean");
  return { changedActors, removedTags };
}

function transformImageToVideo(content) {
  const data = content?.sections?.v2_main?.settings?.data;
  const items = data?.demoGallery?.items;
  assert(Array.isArray(items) && items.length === 4, "Missing Image to Video demoGallery items");
  const refs = [
    videoFromPicker(content, "Mint Shower Speaker Bathroom Concert"),
    videoFromPicker(content, "Wrinkled Shirt Steamer Rescue"),
    videoFromPicker(content, "Canvas Tote Everyday Carry"),
    videoFromPicker(content, "Green Notebook Desk Ritual")
  ];
  items.forEach((item, index) => attachVideo(item, refs[index], `${refs[index].name} — real Image to Video example`));
}

function transformUrlToVideo(content) {
  const data = content?.sections?.v2_main?.settings?.data;
  const items = data?.demoGallery?.items;
  assert(Array.isArray(items) && items.length === 4, "Missing URL to Video demoGallery items");
  const refs = [
    CROSS_PAGE_VIDEOS.sealedBox,
    CROSS_PAGE_VIDEOS.umbrella,
    CROSS_PAGE_VIDEOS.quietUnboxing,
    CROSS_PAGE_VIDEOS.canvasTote
  ];
  items.forEach((item, index) => attachVideo(item, refs[index], `${refs[index].name} — real URL to Video example`));
}

function transformVideoAds(content) {
  const data = content?.sections?.v2_main?.settings?.data;
  const items = data?.adFormats?.items;
  assert(Array.isArray(items) && items.length === 4, "Missing Video Ads adFormats items");
  const refs = [
    videoFromPicker(content, "Makeup Brush Roll Unboxing"),
    videoFromPicker(content, "Cinematic Watch Detail"),
    videoFromPicker(content, "Lifestyle App Recommendation"),
    videoFromPicker(content, "White Cream Jar Routine Demo")
  ];
  items.forEach((item, index) => attachVideo(item, refs[index], `${refs[index].name} — real Video Ads example`));
}

function transformProductVideo(content) {
  const data = content?.sections?.v2_main?.settings?.data;
  const items = data?.demoGallery?.items;
  assert(Array.isArray(items) && items.length === 4, "Missing Product Video demoGallery items");
  const refs = [
    videoFromPicker(content, "Umbrella opens for coverage"),
    videoFromPicker(content, "Folding bike hinge opens"),
    videoFromPicker(content, "Desk lamp switches on"),
    videoFromPicker(content, "Drawer trays slide into place")
  ];
  const copy = [
    {
      tag: "Outdoor",
      title: "Umbrella Opens for Coverage",
      body: "A real Product Video example shows the umbrella opening and covering the user in one clear action."
    },
    {
      tag: "Folding",
      title: "Folding Bike Hinge Opens",
      body: "A short action demo makes the folding mechanism easy to understand at a glance."
    },
    {
      tag: "Home",
      title: "Desk Lamp Switches On",
      body: "A simple on-and-off demonstration shows the lamp's glow and finish in a real room."
    },
    {
      tag: "Storage",
      title: "Drawer Trays Slide Into Place",
      body: "The trays slide into the drawer in one smooth clip, showing fit and organization."
    }
  ];
  items.forEach((item, index) => {
    Object.assign(item, copy[index]);
    attachVideo(item, refs[index], `${refs[index].name} — real Product Video example`);
  });
}

function transformBeforeAfter(content) {
  const data = content?.sections?.v2_main?.settings?.data;
  const items = data?.demoGallery?.items;
  assert(Array.isArray(items) && items.length === 4, "Missing Before & After demoGallery items");
  const refs = [
    videoFromPicker(content, "Sunset Lamp Room Glow Before After"),
    videoFromPicker(content, "Cable Organizer Desk Before After"),
    videoFromPicker(content, "Notes App Chaos To Calm"),
    videoFromPicker(content, "Cable Organizer White Setup")
  ];
  const copy = [
    {
      tag: "Lighting",
      title: "Sunset Lamp Room Glow Before After",
      body: "See a real Before & After clip transform a plain room corner with the sunset lamp."
    },
    {
      tag: "Desk",
      title: "Cable Organizer Desk Before After",
      body: "The same desk goes from tangled cables to a clean setup in one clip."
    },
    {
      tag: "Apps",
      title: "Notes App Chaos To Calm",
      body: "A cluttered notes screen becomes a calm, organized workspace."
    },
    {
      tag: "Home Office",
      title: "Cable Organizer White Setup",
      body: "A bright desk setup shows the organizer keeping every cable in place."
    }
  ];
  items.forEach((item, index) => {
    Object.assign(item, copy[index]);
    attachVideo(item, refs[index], `${refs[index].name} — real Before & After example`);
  });
}

function transformSpokesperson(content) {
  const data = content?.sections?.v2_main?.settings?.data;
  const items = data?.demoGallery?.items;
  assert(Array.isArray(items) && items.length === 4, "Missing Spokesperson demoGallery items");
  const refs = [
    videoFromPicker(content, "Canvas Tote Entryway Style"),
    videoFromPicker(content, "Coffee Maker Table Explanation"),
    videoFromPicker(content, "Camel Knit Sweater Walkway Outfit"),
    videoFromPicker(content, "Gold Pendant Necklace Creator Intro")
  ];
  items.forEach((item, index) => attachVideo(item, refs[index], `${refs[index].name} — real Spokesperson Video example`));
}

function directorySection(content, id) {
  const sections = content?.sections?.v2_main?.settings?.data?.directoryRedesign?.sections;
  assert(Array.isArray(sections), "Missing directoryRedesign sections");
  const section = sections.find((entry) => entry?.id === id);
  assert(section && Array.isArray(section.items), `Missing directoryRedesign section: ${id}`);
  return section.items;
}

function transformTextToVideo(content) {
  const items = directorySection(content, "text-to-video-creative-directions");
  assert(items.length === 4, "Unexpected Text to Video creative-directions item count");
  const refs = [
    CROSS_PAGE_VIDEOS.getReadyKnitwear,
    CROSS_PAGE_VIDEOS.watchDetail,
    CROSS_PAGE_VIDEOS.canvasTote,
    CROSS_PAGE_VIDEOS.sunsetLamp
  ];
  const bodies = [
    "Morning light, a creator gets ready in a natural routine clip, built for first-impression social posts and storefront openers.",
    "A close-up of a watch face and metal detail in crisp light, showing texture and finish in the first few seconds.",
    "A canvas tote packed for everyday carry beside a laptop, placing a practical essential inside a familiar workday setting.",
    "A dim room corner shifts into a warm sunset glow, setting a cozy mood for launches, seasonal drops, and hero banners."
  ];
  items.forEach((item, index) => {
    item.body = bodies[index];
    attachVideo(item, refs[index], `${refs[index].name} — real website video example`);
  });
}

function transformAiTwin(content) {
  const items = directorySection(content, "ai-twin-content-jobs");
  assert(items.length === 4, "Unexpected AI Twin content-jobs item count");
  const refs = [
    CROSS_PAGE_VIDEOS.homeSofaWelcome,
    CROSS_PAGE_VIDEOS.officeDeskExplanation,
    CROSS_PAGE_VIDEOS.outdoorParkGreeting,
    CROSS_PAGE_VIDEOS.officeWorkdayUpdate
  ];
  items.forEach((item, index) => attachVideo(item, refs[index], `${refs[index].name} — real Spokesperson Video example`));
}

const TRANSFORMS = {
  "/ai-actors": transformActors,
  "/ai-video-generation/image-to-video": transformImageToVideo,
  "/ai-video-generation/url-to-video": transformUrlToVideo,
  "/ai-video-generation/video-ads": transformVideoAds,
  "/ai-video-generation/product-video": transformProductVideo,
  "/ai-video-generation/before-after-video": transformBeforeAfter,
  "/ai-video-generation/spokesperson-video": transformSpokesperson,
  "/ai-video-generation/text-to-video": transformTextToVideo,
  "/ai-video-generation/ai-twin": transformAiTwin
};

function transformPage(slug, content) {
  const clone = JSON.parse(JSON.stringify(content));
  const details = TRANSFORMS[slug](clone);
  return { next: clone, details };
}
function collectVideos(content, slug) {
  const found = [];
  function walk(value, path) {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach((entry, index) => walk(entry, `${path}[${index}]`));
      return;
    }
    if (value.video && typeof value.video === "object" && typeof value.video.src === "string") {
      found.push({
        page: slug,
        path: `${path}.video`,
        src: value.video.src,
        previewSrc: value.video.previewSrc,
        poster: value.video.poster
      });
    }
    for (const [key, child] of Object.entries(value)) walk(child, path ? `${path}.${key}` : key);
  }
  walk(content, "");
  return found;
}

const db = new PrismaClient();
try {
  const report = await db.$transaction(async (tx) => {
    const beforeProtected = await protectedHash(tx);
    if (applying) {
      const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
      assert.equal(manifest.siteId, siteId);
      const planned = [];
      const skipped = [];
      const conflicts = [];
      for (const slug of SLUGS) {
        const expectedBase = manifest.pages?.[slug]?.base;
        assert(expectedBase, `Missing base hash in manifest for ${slug}`);
        const row = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug } }, select: { id: true, siteId: true, slug: true, contentJson: true, updatedAt: true } });
        assert(row, `Missing LivePage ${slug}`);
        const currentHash = contentHash(row.contentJson);
        if (currentHash !== expectedBase) { conflicts.push({ slug, expectedBase, currentHash }); continue; }
        const { next } = transformPage(slug, row.contentJson);
        const nextHash = contentHash(next);
        if (nextHash === currentHash) { skipped.push(slug); continue; }
        assert.equal(nextHash, manifest.pages?.[slug]?.expected, `Deterministic transform mismatch on ${slug}`);
        planned.push({ slug, id: row.id, updatedAt: row.updatedAt, currentHash, nextHash, next });
      }
      assert.equal(conflicts.length, 0, `Online edits win; re-plan conflicting pages: ${JSON.stringify(conflicts)}`);
      for (const entry of planned) {
        const result = await tx.livePage.updateMany({ where: { id: entry.id, siteId, slug: entry.slug, updatedAt: entry.updatedAt }, data: { contentJson: entry.next } });
        assert.equal(result.count, 1, `Concurrent edit detected on ${entry.slug}`);
        const readback = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug: entry.slug } }, select: { contentJson: true } });
        assert.equal(contentHash(readback.contentJson), entry.nextHash, `Readback hash mismatch on ${entry.slug}`);
      }
      const afterProtected = await protectedHash(tx);
      assert.equal(afterProtected, beforeProtected, "MyDreamShoots protection check failed");
      return {
        ok: true,
        mode: "apply",
        siteId,
        codeCommit: expectedCodeCommit,
        applied: planned.map(({ slug, nextHash, currentHash }) => ({ slug, before: currentHash, after: nextHash })),
        skipped,
        conflicts,
        protectedHashBefore: beforeProtected,
        protectedHashAfter: afterProtected
      };
    }

    const pages = {};
    const preview = [];
    const assets = [];
    for (const slug of SLUGS) {
      const row = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug } }, select: { id: true, slug: true, contentJson: true } });
      assert(row, `Missing LivePage ${slug}`);
      const base = contentHash(row.contentJson);
      const { next, details } = transformPage(slug, row.contentJson);
      const expected = contentHash(next);
      assert.notEqual(expected, base, `No change produced for ${slug}`);
      pages[slug] = { base, expected };
      const videos = collectVideos(next, slug);
      assets.push(...videos);
      preview.push({ slug, base, expected, details: details ?? null, videos: videos.length });
    }
    const manifest = {
      siteId,
      createdAt: new Date().toISOString(),
      codeCommit: expectedCodeCommit ?? null,
      pages,
      assetCount: assets.length,
      assets
    };
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    const afterProtected = await protectedHash(tx);
    assert.equal(afterProtected, beforeProtected, "MyDreamShoots protection check failed");
    return {
      ok: true,
      mode: "plan",
      siteId,
      manifest: manifestPath.pathname,
      preview,
      assetCount: assets.length,
      protectedHashBefore: beforeProtected,
      protectedHashAfter: afterProtected
    };
  }, { isolationLevel: "Serializable", timeout: 120000 });
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db.$disconnect();
}
