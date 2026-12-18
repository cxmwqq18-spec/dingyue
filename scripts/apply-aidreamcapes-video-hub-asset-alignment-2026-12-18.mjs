#!/usr/bin/env node
// Align every cover/poster and plan copy on /ai-video-generation with the real
// video that plays when its play button is clicked.
//
// - tool cards: cover = first-frame poster of tools[].video.src, duration =
//   the real video aspect/length, sample idea/pacing describe that video.
// - hero cards: same poster/caption/duration as the tool video they open.
// - seller examples: cover/title/body/brand match the tool video they open
//   (old srcSet/sizes are removed so the browser cannot keep the old cover).
// - generated first-frame posters live under
//   public/assets/sites/site_aidreamcapes/examples/hub-playback/.
//
// Current relational rows only; compare-and-set on the whole page (baseHash +
// updatedAt); protected-row guard; readback asserted. other pages untouched.
//
// Usage:
//   node scripts/apply-aidreamcapes-video-hub-asset-alignment-2026-12-18.mjs --target=local
//   node scripts/apply-aidreamcapes-video-hub-asset-alignment-2026-12-18.mjs --target=local --apply --confirm=site-aidreamcapes-video-hub-asset-alignment-2026-12-18
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

loadRuntimeEnv();

const SITE_ID = assertAllowedSite("site_aidreamcapes");
const PAGE_ID = "aidreamcapes_mirror_page_04ef54dc4085da57";
const SLUG = "/ai-video-generation";
const CONFIRM = "site-aidreamcapes-video-hub-asset-alignment-2026-12-18";
const POSTER_ROOT = "/assets/sites/site_aidreamcapes/examples/hub-playback";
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

const TOOL_ALIGNMENT = {
  "image-to-video": {
    videoSrc: "/ai-video-generation/mint-shower-speaker-bathroom-concert.mp4",
    posterFile: "mint-shower-speaker-bathroom-concert.webp",
    alt: "A creator presses a mint-green shower speaker onto bathroom tile during a shower concert.",
    duration: "9:16 · 30s",
    concept: "A product photo becomes a lively bathroom clip: a creator presses a mint-green shower speaker onto wet tile and turns the shower into a concert.",
    beats: "0–5s mint-green speaker on a bright bathroom wall → 5–20s hand presses the speaker onto tile as steam and water rise → 20–30s the shower fills with music and a concert mood."
  },
  "url-to-video": {
    videoSrc: "/ai-video-generation/sealed-box-order-unboxing.mp4",
    posterFile: "sealed-box-order-unboxing.webp",
    alt: "A woman holds up a sealed shipping box at a living-room table during an unboxing clip.",
    duration: "9:16 · 30s",
    concept: "A URL-to-video example built from a product page: a creator holds a sealed shipping box at a living-room table, opens it on camera, and reveals the first item.",
    beats: "0–5s sealed box shown at the table → 5–20s tape is cut and the flaps open → 20–30s the first item is lifted out for a close look."
  },
  "video-ads": {
    videoSrc: "/ai-video-generation/quiet-unboxing-makeup-tools.mp4",
    posterFile: "quiet-unboxing-makeup-tools.webp",
    alt: "A creator unboxes coral makeup brushes and a makeup roll at a bright vanity table.",
    duration: "9:16 · 30s",
    concept: "A calm paid-social unboxing: a creator opens a makeup kit at a bright vanity and shows the coral brush roll and brushes piece by piece.",
    beats: "0–5s makeup box opened at the vanity → 5–20s brush roll and brushes lifted out one at a time → 20–30s final makeup-tools lineup with a short call to action."
  },
  "product-videos": {
    videoSrc: "/ai-video-generation/umbrella-opens-for-coverage.mp4",
    posterFile: "umbrella-opens-for-coverage.webp",
    alt: "A compact umbrella opens fully on a rainy sidewalk.",
    duration: "9:16 · 15s",
    concept: "A single-action product demo: a compact umbrella opens smoothly on a rainy sidewalk to show full coverage in 15 seconds.",
    beats: "0–3s folded umbrella in hand → 3–10s smooth open to full canopy → 10–15s clean hero hold."
  },
  "before-after-videos": {
    videoSrc: "/ai-video-generation/sunset-lamp-room-glow-before-after.mp4",
    posterFile: "sunset-lamp-room-glow-before-after.webp",
    alt: "A person switches on a warm sunset lamp in a dim bedroom, turning the corner into a glowing workspace.",
    duration: "9:16 · 30s",
    concept: "A room before-and-after clip: a dim bedroom desk transforms when a sunset lamp switches on and casts warm glow across the workspace.",
    beats: "0–8s dim before shot of the desk → 8–20s the lamp switches on and warm color spreads → 20–30s glowing after shot of the room."
  },
  "spokesperson-videos": {
    videoSrc: "/ai-video-generation/indoor-entryway-greeting.mp4",
    posterFile: "indoor-entryway-greeting.webp",
    alt: "An AI presenter with a short dark bob holds a cream canvas tote in a bright entryway and speaks to camera.",
    duration: "9:16 · 30s",
    concept: "A realistic AI presenter delivers a natural on-camera greeting from a bright entryway, holding a cream canvas tote as she speaks.",
    beats: "0–5s presenter faces the camera and greets the viewer → 5–22s she holds up the cream canvas tote and speaks naturally → 22–30s closing smile and final line."
  },
  "text-to-video": {
    videoSrc: "/ai-video-generation/magnetic-power-bank-snap-on-unboxing.mp4",
    posterFile: "magnetic-power-bank-snap-on-unboxing.webp",
    alt: "A creator lifts the lid of a white product box during a magnetic power bank unboxing at a desk.",
    duration: "9:16 · 30s",
    concept: "A written idea becomes an editable unboxing storyboard: a slim lavender magnetic power bank lifts out of its box and snaps onto the back of a phone at a desk.",
    beats: "0–5s desk unboxing begins → 5–20s the power bank is lifted out and shown against the phone → 20–30s snap-on close-up on the back of the phone."
  },
  "ai-twin": {
    videoSrc: "/ai-video-generation/cafe-counter-introduction.mp4",
    posterFile: "cafe-counter-introduction.webp",
    alt: "An AI presenter with a light-brown bob speaks to camera from a café counter.",
    duration: "9:16 · 30s",
    concept: "One consistent AI presenter appears at a café counter and introduces a product to camera, keeping the same face and voice ready for the next scene.",
    beats: "0–5s café counter opening with the presenter → 5–22s natural product introduction to camera → 22–30s closing line from the same presenter."
  }
};

for (const item of Object.values(TOOL_ALIGNMENT)) item.poster = `${POSTER_ROOT}/${item.posterFile}`;

const HERO_ALIGNMENT = {
  beauty: {
    toolId: "spokesperson-videos",
    toolKey: "spokesperson-videos",
    name: "Spokesperson · Entryway Greeting",
    caption: "Spokesperson · Entryway Greeting",
    badges: ["9:16 · 30s", "UGC Actor"]
  },
  bf: {
    toolId: "video-ads",
    toolKey: "video-ads",
    name: "Video Ads · Quiet Unboxing",
    caption: "Video Ads · Quiet Unboxing",
    badges: ["9:16 · 30s"]
  },
  launch: {
    toolId: "product-videos",
    toolKey: "product-videos",
    name: "Product Video · Umbrella Demo",
    caption: "Product Video · Umbrella Demo",
    badges: ["9:16 · 15s"]
  }
};

const REVIEW_ALIGNMENT = [
  {
    dataTool: "spokesperson-videos",
    title: "Entryway Greeting from an AI Presenter",
    desc: "An AI presenter greets the camera from a bright entryway with a cream canvas tote—delivering the approved line without a studio booking or crew.",
    who: "ACCESSORY BRAND",
    badge: "Spokesperson Video",
    specTool: "spokesperson-videos"
  },
  {
    dataTool: "product-videos",
    title: "Umbrella Opens for Coverage",
    desc: "A single-action product demo shows a compact umbrella opening smoothly in the rain—built for a product page or feature walkthrough.",
    who: "OUTDOOR GEAR",
    badge: "Product Video",
    specTool: "product-videos"
  },
  {
    dataTool: "image-to-video",
    title: "Shower Speaker Bathroom Concert",
    desc: "One product photo becomes a lively bathroom clip as a creator presses a mint-green speaker onto wet tile and turns the shower into a concert.",
    who: "AUDIO & LIFESTYLE",
    badge: "Image to Video",
    specTool: "image-to-video"
  },
  {
    dataTool: "ai-twin",
    title: "Consistent Café Presenter",
    desc: "The same AI presenter introduces a product from a café counter in every scene—one recognizable face and voice ready for the next campaign cut.",
    who: "CAFE & BEVERAGE",
    badge: "AI Twin",
    specTool: "ai-twin"
  }
];

const db = new PrismaClient();

try {
  const current = await db.livePage.findUnique({
    where: { id: PAGE_ID },
    select: { id: true, siteId: true, slug: true, contentJson: true, updatedAt: true }
  });
  assert(current, `LivePage ${PAGE_ID} does not exist.`);
  assert.equal(current.siteId, SITE_ID);
  assert.equal(current.slug, SLUG);
  const baseHash = hash(current.contentJson);
  if (expectedBaseHash) assert.equal(expectedBaseHash, baseHash, "LivePage content changed since the reviewed dry run.");
  const sourceData = current.contentJson?.sections?.v2_main?.settings?.data;
  assert(sourceData?.id === "video-hub", "Target is not the video-hub page data.");
  assert(Array.isArray(sourceData.tools) && sourceData.tools.length === 8, "tools must hold 8 entries.");

  const protectedBefore = (await db.livePage.findMany({
    where: { siteId: { not: SITE_ID } },
    orderBy: { id: "asc" },
    select: { id: true, contentJson: true }
  })).map((row) => ({ id: row.id, hash: hash(row.contentJson) }));

  const nextContentJson = structuredClone(current.contentJson);
  const data = nextContentJson.sections.v2_main.settings.data;
  const operations = [];
  const record = (path, previousValue, value) => {
    if (hash(previousValue) === hash(value)) return;
    operations.push({
      entityType: "live_page",
      id: PAGE_ID,
      field: "contentJson",
      path: `/sections/v2_main/settings/data/${path}`,
      baseHash: hash(previousValue),
      previousValue,
      value
    });
  };
  const setField = (obj, path, key, value, pathPrefix) => {
    record(`${pathPrefix}${key}`, obj[key], value);
    obj[key] = structuredClone(value);
  };
  const posterImage = (item) => ({ src: item.poster, alt: item.alt, width: 720, height: 1280 });

  // Tool cards: real video poster, real length, description of the real clip.
  data.tools = data.tools.map((tool, index) => {
    const align = TOOL_ALIGNMENT[tool.id];
    assert(align, `Unexpected tool id: ${tool.id}`);
    assert.equal(tool.video?.src, align.videoSrc, `Tool ${tool.id} video source changed since the playback manifest.`);
    const prefix = `tools/${index}/`;
    const nextTool = structuredClone(tool);
    setField(nextTool, prefix, "image", posterImage(align), prefix);
    setField(nextTool, prefix, "duration", align.duration, prefix);
    setField(nextTool, prefix, "concept", align.concept, prefix);
    setField(nextTool, prefix, "beats", align.beats, prefix);
    const prevVideo = nextTool.video;
    const nextVideo = { ...prevVideo, poster: align.poster };
    record(`${prefix}video`, prevVideo, nextVideo);
    nextTool.video = nextVideo;
    return nextTool;
  });

  // Hero collage: cover, caption and badges match the tool video it opens.
  assert(Array.isArray(data.heroCards) && data.heroCards.length === 3, "heroCards must hold 3 cards.");
  data.heroCards = data.heroCards.map((card, index) => {
    const align = HERO_ALIGNMENT[card.key];
    assert(align, `Unexpected hero card key: ${card.key}`);
    const toolAlign = TOOL_ALIGNMENT[align.toolKey];
    const prefix = `heroCards/${index}/`;
    const nextCard = structuredClone(card);
    setField(nextCard, prefix, "name", align.name, prefix);
    setField(nextCard, prefix, "heroCaption", align.caption, prefix);
    setField(nextCard, prefix, "heroBadges", align.badges, prefix);
    setField(nextCard, prefix, "specTool", align.toolId, prefix);
    setField(nextCard, prefix, "image", posterImage(toolAlign), prefix);
    return nextCard;
  });

  // Seller examples: new poster/title/body/brand match the video opened by ▶.
  assert(Array.isArray(data.reviews?.items) && data.reviews.items.length === 4, "reviews must hold 4 cards.");
  const nextReviews = structuredClone(data.reviews);
  nextReviews.items = nextReviews.items.map((item, index) => {
    const align = REVIEW_ALIGNMENT[index];
    const toolAlign = TOOL_ALIGNMENT[align.dataTool];
    const prefix = `reviews/items/${index}/`;
    const nextItem = { ...item };
    setField(nextItem, prefix, "t", align.title, prefix);
    setField(nextItem, prefix, "d", align.desc, prefix);
    setField(nextItem, prefix, "who", align.who, prefix);
    setField(nextItem, prefix, "tool", align.badge, prefix);
    setField(nextItem, prefix, "specTool", align.specTool, prefix);
    // Replace whole img object so the old srcSet/sizes cannot keep serving the old cover.
    record(`${prefix}img`, item.img, posterImage(toolAlign));
    nextItem.img = posterImage(toolAlign);
    return nextItem;
  });
  data.reviews = nextReviews;

  assert.equal(hash(sourceData.visual), hash(data.visual), "visual data must stay untouched.");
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
      faq: true,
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
      toolsUsingGeneratedPosters: readback.contentJson.sections.v2_main.settings.data.tools.filter((tool) => tool.image?.src?.startsWith(POSTER_ROOT)).length,
      heroPostersMatched: readback.contentJson.sections.v2_main.settings.data.heroCards.filter((card) => card.image?.src?.startsWith(POSTER_ROOT)).length,
      reviewPostersMatched: readback.contentJson.sections.v2_main.settings.data.reviews.items.filter((item) => item.img?.src?.startsWith(POSTER_ROOT)).length
    };
  }

  console.log(JSON.stringify(plan, null, 2));
  if (!apply) console.log(`PLAN ONLY — rerun with --apply --confirm=${CONFIRM}${target === "production" && !expectedBaseHash ? " --base-hash=<baseHash>" : ""}.`);
} finally {
  await db.$disconnect();
}
