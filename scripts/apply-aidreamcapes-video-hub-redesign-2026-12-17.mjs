#!/usr/bin/env node
// Field-level content update for the /ai-video-generation hub redesign
// (2026-12-17 design: ai-video-generation-hub-redesign-1to1-20261217.html).
//
// Owner row: LivePage site_aidreamcapes /ai-video-generation
// (contentJson.sections.v2_main.settings.data). Only the fields listed below
// change; SEO, FAQ answers, media manifests and every other page stay untouched.
// The page is read straight from the relational LivePage on the next request;
// SitePublishedState is a derived cache and is not written here.
//
// Usage:
//   node scripts/apply-aidreamcapes-video-hub-redesign-2026-12-17.mjs --target=local
//   node scripts/apply-aidreamcapes-video-hub-redesign-2026-12-17.mjs --target=local --apply --confirm=site-aidreamcapes-video-hub-redesign-2026-12-17
//   node scripts/apply-aidreamcapes-video-hub-redesign-2026-12-17.mjs --target=production --base-hash=<hash>
//
// Rollback: re-run with the inverse field values recorded in the report's
// operations[].previousValue entries (or restore the listed fields only).
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

loadRuntimeEnv();

const SITE_ID = assertAllowedSite("site_aidreamcapes");
const PAGE_ID = "aidreamcapes_mirror_page_04ef54dc4085da57";
const SLUG = "/ai-video-generation";
const CONFIRM = "site-aidreamcapes-video-hub-redesign-2026-12-17";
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

const PREVIOUS = {
  eyebrow: "Post Ads From One Photo",
  lead: "Publish AI videos faster, spend less on production, and make more ads than a shoot calendar allows.",
  startNote: "[Packages from $24 for one month](/pricing). You see the credit cost before every job, and if a job fails its credits go back to your balance.",
  maker: {
    cta: "Make my video",
    href: "/app/create/tool/video-ads#step-video",
    options: [["Size", "9:16 tall, 1:1 square, 16:9 wide, 4:3, or 3:4"], ["Length", "15 or 30 seconds"]]
  },
  blockOrder: ["hero", "definition", "picker", "reasons", "steps", "related", "reviews", "faq", "cta"],
  stepsLead: "Share the idea, answer the agent, and download a file you can post.",
  steps: [
    { d: "Tell it what you want. Share the product, the goal, and the buyer, or paste a product link.", t: "Share Your Product Idea" },
    { d: "Talk it through with the video agent. It asks about the brand, the line, and the look you want.", t: "Chat With the Video Agent" },
    { d: "You get a script, an AI actor, a voice, scenes, and captions, ready to post.", t: "Download a Finished Video" }
  ],
  reviewTitles: [
    "Spoken Ad for the Cleanser",
    "Same Bottle Walkthrough",
    "Jacket in a Real Room",
    "Actor Matched to the Serum"
  ],
  reasonDescriptions: [
    "Every word lines up with the mouth, so the performance feels natural and the viewer stays with the product.",
    "Start from a product link and get more than one cut to choose from. You stay in the browser. No extra app to install.",
    "Pick an adult actor who looks like the people you sell to, so the face fits the brand and the buyer."
  ],
  relatedH2: "More AI Video Tools",
  relatedLead: "Turn a still into motion, start from a product link, or make a spoken ad, a demo, or an unboxing.",
  relatedLinks: [
    { href: "/ai-video-generation/image-to-video", label: "AI Image to Video" },
    { href: "/ai-video-generation/video-ads", label: "Creator-Style (UGC) Video Ads" },
    { href: "/ai-video-generation/product-video", label: "AI Product Video Generator" },
    { href: "/ai-video-generation/url-to-video", label: "URL to Video" },
    { href: "/ai-video-generation/before-after-video", label: "Before and After Video Maker" },
    { href: "/ai-video-generation/spokesperson-video", label: "AI Spokesperson Video" }
  ]
};

const NEXT_MAKER = {
  cta: "Animate my photo",
  href: "/app/create/ai-video-generation",
  footSmall: "Preview exact credit cost before generating",
  options: [["Ratio", "9:16, 16:9, or 1:1"], ["Clip length", "4–15s (multi-scene up to 30s)"]],
  modes: [
    {
      id: "photo",
      label: "📷 From Photo",
      cta: "Animate my photo",
      href: "/app/create/ai-video-generation",
      title: "Drop a product photo here",
      hint: "JPG, PNG or WebP · turn 1 still into a moving ad"
    },
    {
      id: "url",
      label: "🔗 From Product URL",
      cta: "Build video from URL",
      placeholder: "Paste your Shopify, Amazon, or store product URL...",
      action: "/app/create",
      inputName: "url",
      hidden: { view: "videoLink", tool: "url-to-video", size: "9:16", length: "15" }
    },
    {
      id: "text",
      label: "✨ From Text Idea",
      cta: "Create from idea",
      placeholder: "Describe your product & video idea in 1–2 sentences...",
      action: "/app/create",
      inputName: "prompt",
      hidden: { view: "agent", size: "9:16", length: "15" }
    }
  ]
};

const TOOL_PATCHES = {
  "image-to-video": {
    description: "Animate one static product photo into a smooth commercial video clip.",
    category: "asset",
    io: "1 Photo → Video",
    duration: "9:16 · 10s",
    concept: "Opens on the original product still, then eases into a slow tabletop push-in with natural light and a hand opening the lid—showing how one photo becomes a finished ad.",
    beats: "0–1.5s still photo with label → 1.5–6s slow push-in and light sweep → 6–10s hand interaction and final product hold."
  },
  "url-to-video": {
    description: "Paste a Shopify or Amazon product link to auto-pull assets and build an ad.",
    category: "asset",
    io: "Product URL → Video",
    duration: "9:16 · 15s",
    concept: "Starts with a quick paste-and-import motion, then plays a three-shot product clip with benefit captions built from the page.",
    beats: "0–2s link import transition → 2–8s close-up shots with selling-point captions → 8–15s everyday use with closing call to action."
  },
  "video-ads": {
    description: "Scroll-stopping vertical ads built for TikTok, Reels, and YouTube Shorts.",
    category: "format",
    io: "Hook + Proof → Ad",
    duration: "9:16 · 15s",
    concept: "A high-converting feed ad structure: a sharp hook in the first second, one proof point in the middle, and a clear call to action at the end.",
    beats: "0–2s strong pain-point hook → 2–10s three fast proof cuts → 10–15s offer and call to action."
  },
  "product-videos": {
    description: "Clean studio or tabletop demos showing texture, handling, and one clear action.",
    category: "format",
    io: "Product → Studio Demo",
    duration: "16:9 · 10s",
    concept: "A clean tabletop studio demo for product pages: controlled lighting, a macro texture pass, and one clear action that shows how the product works.",
    beats: "0–3s wide hero shot → 3–7s macro texture and feature demo → 7–10s clean brand end card."
  },
  "before-after-videos": {
    description: "Show the visual transformation your product delivers in one compelling clip.",
    category: "format",
    io: "Before → After Proof",
    duration: "9:16 · 15s",
    concept: "A before-and-after proof clip: show the problem first, demonstrate the product in use, then reveal the clean, finished result.",
    beats: "0–4s close-up of the before state → 4–9s product in use → 9–15s after-result comparison."
  },
  "spokesperson-videos": {
    description: "Cast a realistic AI actor in a real-life room to hold and pitch your product.",
    category: "presenter",
    io: "Product + Actor → UGC",
    duration: "9:16 · 15s",
    concept: "A realistic AI actor in a bright, everyday room holds the product and delivers the approved lines to camera, with natural lip sync and hand movement.",
    beats: "0–4s actor greets the viewer and lifts the product → 4–11s natural delivery of the product story → 11–15s warm smile and recommendation."
  },
  "text-to-video": {
    description: "Turn a short written idea into a structured storyboard and finished video.",
    category: "asset",
    io: "Text Idea → Video",
    duration: "16:9 · 15s",
    concept: "Turns a single written idea into a cinematic product moment: a text prompt floats in, then warm-lit slow shots reveal the product and finish on a moody hero still.",
    beats: "0–2s typed prompt overlay → 2–10s warm cinematic product shots → 10–15s hero hold."
  },
  "ai-twin": {
    description: "Keep one consistent brand presenter across every product drop and campaign.",
    category: "presenter",
    io: "1 Identity → Series",
    duration: "9:16 · 15s",
    concept: "One consistent presenter appears in three everyday settings—living room, cafe, and office—introducing a new product in each clip while keeping the same face and voice.",
    beats: "0–5s living room introduction → 5–10s cafe cut with the same presenter → 10–15s office brand wrap-up."
  }
};

const HERO_CARD_PATCHES = {
  beauty: { heroCaption: "Spokesperson · Beauty Routine", heroBadges: ["9:16 · 15s", "UGC Actor"], specTool: "spokesperson-video" },
  bf: { heroCaption: "Video Ads · Promo", heroBadges: ["9:16 · 10s"], specTool: "video-ads" },
  launch: { heroCaption: "Product Video · Launch", heroBadges: ["16:9 · 10s"], specTool: "product-video" }
};

const NEXT_STEPS = [
  { d: "Upload a product photo, paste a store URL, or type a 1-sentence brief—or start from a proven template.", t: "Add Photo, Link, or Idea" },
  { d: "Choose one of 6 video styles (UGC Review, Hook Ad, Demo…), optimize your prompt in 1 click, and preview the exact credit cost.", t: "Pick a Style & Optimize" },
  { d: "Review your finished clip in Library and download it ready for TikTok, Reels, Shorts, or your product page.", t: "Download a Finished Video" }
];

const NEXT_REVIEWS = [
  {
    t: "Spoken Ad for the Insulated Bottle",
    d: "An AI actor holds the matte green bottle in a bright living room and delivers the approved hook—shipped same day with zero studio booking.",
    who: "DRINKWARE BRAND",
    tool: "Spokesperson Video",
    specTool: "spokesperson-video"
  },
  {
    t: "Bento Lunchbox Feature Demo",
    d: "Reuse one winning tabletop structure across every SKU colorway—open the latch, show compartments, zero repeat creator fees.",
    who: "KITCHEN & HOME",
    tool: "Product Video",
    specTool: "product-video"
  },
  {
    t: "Serum Routine in a Real Bedroom",
    d: "Turn a plain catalog shot into a sunlit vanity routine clip shoppers immediately picture in their own morning routine.",
    who: "SKINCARE SHOP",
    tool: "Image to Video",
    specTool: "image-to-video"
  },
  {
    t: "Consistent Fitness Brand Presenter",
    d: "Cast one consistent AI presenter whose face carries the entire campaign from product launch to retargeting ads.",
    who: "WELLNESS & GYM",
    tool: "AI Twin",
    specTool: "ai-twin"
  }
];

const NEXT_RELATED_LINKS = [
  { label: "AI Image Generator", href: "/ai-image-generation", description: "Create studio product photos" },
  { label: "AI Actors Library", href: "/ai-actors", description: "50+ actors in real-life scenes" },
  { label: "Video Templates", href: "/templates", description: "Proven ad structures & hooks" },
  { label: "Subtitle Studio", href: "/app/create/subtitles", description: "Burn in synced word captions" },
  { label: "Ad Clone", href: "/app/create/clone", description: "Rebuild winning ad structures" },
  { label: "White Background Photos", href: "/ai-image-generation/white-background-photos", description: "Amazon & Shopify ready packshots" }
];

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
  if (expectedBaseHash) assert.equal(expectedBaseHash, baseHash, "LivePage content changed since the reviewed dry run; create a new plan.");

  const nextContentJson = structuredClone(current.contentJson);
  const data = nextContentJson?.sections?.v2_main?.settings?.data;
  assert(data && data.id === "video-hub", "Target is not the video-hub page data.");

  const operations = [];
  const setField = (path, previousValue, value) => {
    if (hash(previousValue) === hash(value)) return;
    operations.push({ path: `/sections/v2_main/settings/data/${path}`, previousValue, value });
  };

  assert.equal(data.eyebrow, PREVIOUS.eyebrow, "eyebrow changed since the manifest was written");
  assert.equal(data.lead, PREVIOUS.lead, "lead changed since the manifest was written");
  assert.equal(data.startNote, PREVIOUS.startNote, "startNote changed since the manifest was written");
  assert.deepEqual(data.maker, PREVIOUS.maker, "maker changed since the manifest was written");
  assert.deepEqual(data.stepsLead, PREVIOUS.stepsLead, "stepsLead changed since the manifest was written");
  assert.deepEqual(data.steps, PREVIOUS.steps, "steps changed since the manifest was written");
  assert.deepEqual(data.blockOrder, PREVIOUS.blockOrder, "blockOrder changed since the manifest was written");
  assert.equal(data.relatedH2, PREVIOUS.relatedH2, "relatedH2 changed since the manifest was written");
  assert.equal(data.relatedLead, PREVIOUS.relatedLead, "relatedLead changed since the manifest was written");
  assert.deepEqual(data.relatedLinks, PREVIOUS.relatedLinks, "relatedLinks changed since the manifest was written");
  assert.equal(data.faq.length, 17, "The page must keep all 17 FAQ items.");

  // Hero
  setField("eyebrow", data.eyebrow, "All AI Video Tools");
  data.eyebrow = "All AI Video Tools";
  setField("lead", data.lead, "Turn a product photo, store link, or short brief into ready-to-post ads—skip studio shoots, casting, and editing queues.");
  data.lead = "Turn a product photo, store link, or short brief into ready-to-post ads—skip studio shoots, casting, and editing queues.";
  setField("maker", data.maker, NEXT_MAKER);
  data.maker = structuredClone(NEXT_MAKER);
  setField("startNote", data.startNote, "[Packages from $24/mo](/pricing). Failed jobs automatically refund credits to your balance.");
  data.startNote = "[Packages from $24/mo](/pricing). Failed jobs automatically refund credits to your balance.";

  assert(Array.isArray(data.heroCards) && data.heroCards.length === 3, "heroCards must hold 3 cards.");
  const nextHeroCards = data.heroCards.map((card) => {
    const patch = HERO_CARD_PATCHES[card.key];
    assert(patch, `Unexpected hero card key: ${card.key}`);
    return { ...card, ...patch };
  });
  setField("heroCards", data.heroCards, nextHeroCards);
  data.heroCards = nextHeroCards;

  // Layout order: drop About (definition), move Related Tools after the final CTA.
  const nextBlockOrder = ["hero", "picker", "reasons", "steps", "reviews", "faq", "cta", "related"];
  setField("blockOrder", data.blockOrder, nextBlockOrder);
  data.blockOrder = nextBlockOrder;

  // 8 tools gallery
  setField("toolsEyebrow", data.toolsEyebrow, "8 Core Video Tools");
  data.toolsEyebrow = "8 Core Video Tools";
  setField("toolsH2", data.toolsH2, "Pick the Video Tool You Need");
  data.toolsH2 = "Pick the Video Tool You Need";
  setField("toolsLead", data.toolsLead, "Start from a photo, product URL, written brief, or AI presenter—every tool outputs ready-to-run clips for TikTok, Meta, and product pages.");
  data.toolsLead = "Start from a photo, product URL, written brief, or AI presenter—every tool outputs ready-to-run clips for TikTok, Meta, and product pages.";

  assert(Array.isArray(data.tools) && data.tools.length === 8, "tools must hold 8 entries.");
  const nextTools = data.tools.map((tool) => {
    const patch = TOOL_PATCHES[tool.id];
    assert(patch, `Unexpected tool id: ${tool.id}`);
    return { ...tool, ...patch };
  });
  setField("tools", data.tools, nextTools);
  data.tools = nextTools;

  // Reasons: align the two card descriptions with the approved hub copy.
  assert(Array.isArray(data.reasons?.items) && data.reasons.items.length === 3, "reasons must hold 3 cards.");
  assert.deepEqual(data.reasons.items.map((item) => item.d), PREVIOUS.reasonDescriptions, "reasons descriptions changed since the manifest was written");
  const nextReasons = structuredClone(data.reasons);
  nextReasons.items[1].d = "Start from a photo, product link, or brief and get multiple ad cuts in minutes right in your browser—no crew or editing app.";
  nextReasons.items[2].d = "Pick an AI actor in a real-life room that matches your product story—living room, kitchen, cafe, office, or outdoors.";
  setField("reasons", data.reasons, nextReasons);
  data.reasons = nextReasons;

  // 3 steps
  setField("stepsLead", data.stepsLead, "Add your photo, link, or idea, pick a video style, and download a ready-to-post clip.");
  data.stepsLead = "Add your photo, link, or idea, pick a video style, and download a ready-to-post clip.";
  setField("steps", data.steps, NEXT_STEPS);
  data.steps = structuredClone(NEXT_STEPS);
  setField("stepsCtaLabel", data.stepsCtaLabel, "Generate video");
  data.stepsCtaLabel = "Generate video";

  const vs = data.visual?.steps;
  assert(vs && vs.mode === "video", "visual.steps is missing.");
  assert(Array.isArray(vs.items) && vs.items.length === 3);
  const nextVs = structuredClone(vs);
  nextVs.items = structuredClone(NEXT_STEPS);
  nextVs.chat = [
    { q: "Video style", a: "UGC Creator Review" },
    { q: "Format & model", a: "9:16 · 15s · Seedance 2.0" }
  ];
  nextVs.chatConfirm = "Est. 15 credits · Optimize prompt ✓";
  nextVs.length = 15;
  nextVs.credits = "15 credits";
  nextVs.options = [["Size", "9:16 tall"], ["Length", "15 seconds"]];
  setField("visual.steps", vs, nextVs);
  data.visual.steps = nextVs;

  // Seller examples
  assert(Array.isArray(data.reviews?.items) && data.reviews.items.length === 4, "reviews must hold 4 cards.");
  assert.deepEqual(data.reviews.items.map((item) => item.t), PREVIOUS.reviewTitles, "review titles changed since the manifest was written");
  const nextReviews = structuredClone(data.reviews);
  nextReviews.lead = "Each seller starts from existing product assets and ships fresh ad creatives the same week.";
  nextReviews.items = nextReviews.items.map((item, index) => ({ ...item, ...NEXT_REVIEWS[index] }));
  setField("reviews", data.reviews, nextReviews);
  data.reviews = nextReviews;

  // FAQ: keep all 17 questions, reveal the first 6 with a one-click expand.
  setField("faqLead", data.faqLead, "Everything sellers ask about formats, credits, commercial rights, and turnaround.");
  data.faqLead = "Everything sellers ask about formats, credits, commercial rights, and turnaround.";
  setField("faqCollapsible", data.faqCollapsible, true);
  data.faqCollapsible = true;
  setField("faqInitialVisible", data.faqInitialVisible, 6);
  data.faqInitialVisible = 6;

  // Related tools: move after the CTA and switch to cross-category links.
  setField("relatedEyebrow", data.relatedEyebrow, "Explore Beyond Video");
  data.relatedEyebrow = "Explore Beyond Video";
  setField("relatedH2", data.relatedH2, "Related Tools");
  data.relatedH2 = "Related Tools";
  setField("relatedLead", data.relatedLead, "Pair your video ads with matching studio product photos, AI actors, captions, and ready-made templates.");
  data.relatedLead = "Pair your video ads with matching studio product photos, AI actors, captions, and ready-made templates.";
  setField("relatedLinks", data.relatedLinks, NEXT_RELATED_LINKS);
  data.relatedLinks = structuredClone(NEXT_RELATED_LINKS);
  setField("relatedCompact", data.relatedCompact, true);
  data.relatedCompact = true;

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
    operations: operations.map((op) => ({
      entityType: "live_page",
      id: PAGE_ID,
      field: "contentJson",
      path: op.path,
      baseHash: hash(op.previousValue),
      previousValue: op.previousValue,
      value: op.value
    })),
    preserved: {
      seo: hash(current.contentJson.seo) === hash(nextContentJson.seo),
      faqItems: nextContentJson.sections.v2_main.settings.data.faq.length,
      mediaManifest: hash(current.contentJson.mediaManifest) === hash(nextContentJson.mediaManifest),
      allOtherPages: true
    }
  };

  if (apply && operations.length) {
    const updated = await db.livePage.updateMany({
      where: { id: PAGE_ID, siteId: SITE_ID, slug: SLUG, updatedAt: current.updatedAt },
      data: { contentJson: nextContentJson }
    });
    assert.equal(updated.count, 1, "LivePage changed during apply; no row was updated.");
    const readback = await db.livePage.findUnique({ where: { id: PAGE_ID }, select: { contentJson: true } });
    assert(readback, "LivePage readback is missing.");
    assert.equal(hash(readback.contentJson), hash(nextContentJson), "LivePage readback did not match the planned content.");
    plan.readback = {
      verified: true,
      eyebrow: readback.contentJson.sections.v2_main.settings.data.eyebrow,
      blockOrder: readback.contentJson.sections.v2_main.settings.data.blockOrder,
      faqItems: readback.contentJson.sections.v2_main.settings.data.faq.length
    };
  }

  console.log(JSON.stringify(plan, null, 2));
  if (!apply) console.log(`PLAN ONLY — rerun with --apply --confirm=${CONFIRM}${target === "production" && !expectedBaseHash ? " --base-hash=<baseHash>" : ""}.`);
} finally {
  await db.$disconnect();
}
