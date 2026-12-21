#!/usr/bin/env node
// Field-level application for the site_aidreamcapes homepage redesign.
// Only LivePage.contentJson.sections.v2_main.settings.data.homeRedesign is
// written for site_aidreamcapes; site_dreamshoot is protected by a hash check.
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
const manifestPath = new URL("./manifests/aidreamcapes-home-redesign-20261222.json", import.meta.url);
const homeSlug = "/";
const actorsSlug = "/ai-actors";

assertDatabaseTarget({
  expectedTarget: "production",
  requireProductionConfirmation: applying,
  productionConfirmed: args.includes("--confirm=aivideosugc-home-redesign-20261222") || hasArgument("--confirm-production")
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
function asVideo(value, fallbackPoster, fallbackAlt = "") {
  if (!value?.src) return undefined;
  const poster = asImage(value.poster ?? fallbackPoster, fallbackAlt);
  const video = {
    src: normalizeUrl(value.src),
    width: Number(value.width) || 540,
    height: Number(value.height) || 960,
    name: value.name || fallbackAlt || "Example video",
    poster
  };
  if (value.previewSrc) video.previewSrc = normalizeUrl(value.previewSrc);
  if (Number.isFinite(Number(value.duration))) video.duration = Number(value.duration);
  return video;
}
function staticVideo({ src, previewSrc, poster, name, width = 540, height = 960, alt }) {
  return {
    src,
    previewSrc,
    width,
    height,
    name,
    poster: { src: poster, alt: alt || name }
  };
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

const FEATURED = [
  { name: "Ari", zone: "indoor" },
  { name: "Mila", zone: "indoor" },
  { name: "Omar", zone: "indoor" },
  { name: "Tess", zone: "indoor" },
  { name: "Anika", zone: "indoor|outdoor" }
];
const ROOM_DEFS = [
  { id: "all", label: "All rooms" },
  { id: "living-room", label: "Living Room" },
  { id: "kitchen", label: "Kitchen" },
  { id: "cafe", label: "Cafe" },
  { id: "office", label: "Office & Desk" },
  { id: "outdoor", label: "Outdoor & Garden" },
  { id: "pet", label: "Pet" }
];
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

function buildHomeRedesign(homeContent, actorsContent) {
  const data = homeContent?.sections?.v2_main?.settings?.data;
  const actorData = actorsContent?.sections?.v2_main?.settings?.data;
  assert(data, "Missing homepage data");
  assert(Array.isArray(actorData?.actors), "Missing /ai-actors actors data");
  const experience = data.homeExperience ?? {};
  const videos = experience.videos ?? {};
  const media = experience.media ?? {};
  const reviews = Array.isArray(data.reviews?.items) ? data.reviews.items : [];
  assert(reviews.length >= 4, "Expected four seller examples");
  const visualSteps = data.visual?.steps ?? {};
  const ugcParagraphs = Array.isArray(data.ugc?.paras) ? data.ugc.paras.filter((item) => typeof item === "string" && item.trim()) : [];
  assert(ugcParagraphs.length > 0, "Missing What Is AI UGC copy");

  const featuredActors = FEATURED.map((entry) => {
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

  const heroBeforeImage = asImage(reviews[0].srcImg ?? media.m01, "Plain product photo before making an AI UGC ad");
  const heroAfterVideo = asVideo(videos.sellerSerumAd, reviews[0].img, "Finished AI UGC ad example");

  const coreTools = [
    {
      id: "image-to-video",
      title: "Image to Video",
      io: "1 Photo → Clip",
      duration: "4–15s",
      description: "Animate a single product photo into a moving, ad-ready clip with natural camera motion.",
      href: "/ai-video-generation/image-to-video",
      ctaLabel: "Open Image to Video",
      image: { src: "/ai-image-generation/mint-shower-speaker-bathroom-concert-640.webp", alt: "Mint shower speaker product example for Image to Video" },
      video: staticVideo({
        src: "/ai-video-generation/mint-shower-speaker-bathroom-concert.mp4",
        previewSrc: "/ai-video-generation/mint-shower-speaker-bathroom-concert-p10.mp4",
        poster: "/ai-image-generation/mint-shower-speaker-bathroom-concert-640.webp",
        name: "Mint Shower Speaker Bathroom Concert",
        alt: "Mint shower speaker playing in a bathroom"
      })
    },
    {
      id: "url-to-video",
      title: "URL to Video",
      io: "1 Link → Script + Ad",
      duration: "10–15s",
      description: "Paste a public product link to draft a script, review pulled product details, and build your ad.",
      href: "/ai-video-generation/url-to-video",
      ctaLabel: "Open URL to Video",
      image: { src: "/assets/sites/site_aidreamcapes/examples/hub-playback/sealed-box-order-unboxing.webp", alt: "Sealed box order unboxing product video example" },
      video: staticVideo({
        src: "/ai-video-generation/sealed-box-order-unboxing.mp4",
        previewSrc: "/ai-video-generation/sealed-box-order-unboxing-p10.mp4",
        poster: "/assets/sites/site_aidreamcapes/examples/hub-playback/sealed-box-order-unboxing.webp",
        name: "Sealed Box Order Unboxing",
        alt: "Sealed box order unboxing video example"
      })
    },
    {
      id: "text-to-video",
      title: "Text to Video",
      io: "Brief → Video",
      duration: "4–15s",
      description: "Turn a short product brief into a storyboarded clip—ideal for rapid concept testing.",
      href: "/ai-video-generation/text-to-video",
      ctaLabel: "Open Text to Video",
      image: { src: "/ai-image-generation/k1-product-videos-picker-lamp-640.webp", alt: "Desk lamp product demo example for Text to Video" },
      video: staticVideo({
        src: "/ai-video-generation/desk-lamp-switches-on.mp4",
        previewSrc: "/ai-video-generation/desk-lamp-switches-on-p10.mp4",
        poster: "/ai-image-generation/k1-product-videos-picker-lamp-640.webp",
        name: "Desk Lamp Switches On",
        alt: "Desk lamp switches on in a product demo"
      })
    },
    {
      id: "spokesperson-video",
      title: "Spokesperson / AI Video",
      io: "Script → Actor Ad",
      duration: "15s",
      description: "Cast an AI presenter with lip-synced voiceover to present your product naturally on camera.",
      href: "/ai-video-generation/spokesperson-video",
      ctaLabel: "Open Spokesperson Video",
      image: { src: "/ai-image-generation/actors/ari-640.webp", alt: "AI presenter Ari speaking to camera in an indoor doorway" },
      video: staticVideo({
        src: "/ai-video-generation/indoor-entryway-greeting.mp4",
        previewSrc: "/ai-video-generation/indoor-entryway-greeting-p10.mp4",
        poster: "/ai-image-generation/actors/ari-640.webp",
        name: "Canvas Tote Entryway Style",
        alt: "AI presenter Ari speaking to camera in an indoor doorway"
      })
    }
  ];

  const platformSpecs = [
    {
      id: "tiktok",
      platform: "TikTok",
      ratio: "9:16",
      title: "Hook First, Captions Selling",
      description: "Creator unboxing opening with punchy on-screen captions inside TikTok safe zones.",
      href: "/platforms/tiktok-ads",
      ctaLabel: "Explore TikTok ads",
      videoKey: "pfTikTokUnbox"
    },
    {
      id: "instagram",
      platform: "Instagram Reels",
      ratio: "9:16",
      title: "Soft-Light Aesthetic Reels",
      description: "Editorial get-ready pacing with minimal captions built to earn saves and shares.",
      href: "/platforms/instagram-ads",
      ctaLabel: "Explore Instagram ads",
      videoKey: "pfInstagramReel"
    },
    {
      id: "facebook",
      platform: "Facebook Feed",
      ratio: "1:1",
      title: "Offer-First Feed Ads",
      description: "Square feed framing that opens with the deal, product proof, and a clear value close.",
      href: "/platforms/facebook-ads",
      ctaLabel: "Explore Facebook ads",
      videoKey: "pfFacebookOffer"
    }
  ];
  const platforms = platformSpecs.map((entry) => {
    const video = asVideo(videos[entry.videoKey], undefined, entry.title);
    assert(video, `Missing platform video ${entry.videoKey}`);
    return {
      id: entry.id,
      platform: entry.platform,
      ratio: entry.ratio,
      title: entry.title,
      description: entry.description,
      href: entry.href,
      ctaLabel: entry.ctaLabel,
      image: video.poster,
      video
    };
  });

  const caseTools = ["Image to Video", "Video Ads", "Spokesperson Video", "Image to Video"];
  const cases = reviews.slice(0, 4).map((item, index) => {
    const video = asVideo(videos[item.video], item.img, item.t);
    assert(video, `Missing review video ${item.video}`);
    return {
      id: `seller-case-${index + 1}`,
      title: item.t,
      tool: caseTools[index],
      shop: item.who || "Seller example",
      description: item.d,
      beforeLabel: "BEFORE",
      beforeImage: asImage(item.srcImg ?? item.img, `${item.t} before`),
      image: asImage(item.img ?? video.poster, item.t),
      video
    };
  });

  const stepsSource = asImage(visualSteps.source ?? reviews[0].srcImg, "Product photo source");
  const stepsActor = asImage(media.m02 ?? visualSteps.actorResult ?? reviews[0].img, "AI presenter example");
  const stepsResult = asImage(visualSteps.result ?? reviews[0].img, "Finished video example");

  const redesign = {
    version: 1,
    hero: {
      eyebrow: "AI UGC Video Studio",
      title: data.h1 || "Create AI UGC Videos from Your Product Photos",
      lead: "Turn one photo, store link, or short idea into scroll-stopping creator ads and product shots—without shoots, casting, or editing queues.",
      tabs: [
        {
          id: "photo",
          label: "From Photo",
          kicker: "Photo → Video",
          prompt: "Upload one clear product photo. Add a short brief for the scene and camera motion you want.",
          ratio: "9:16, 1:1, or 16:9",
          clip: "4–15s clips",
          ctaLabel: "Start from a photo",
          ctaHref: data.hero?.videoHref || "/app/create/tool/video-ads/creator#step-video"
        },
        {
          id: "url",
          label: "From Product URL",
          kicker: "URL → Video",
          prompt: "Paste a public product page link. We import its photos and details so you can review them first.",
          ratio: "9:16, 1:1, or 16:9",
          clip: "10–15s ads",
          ctaLabel: "Start from a product URL",
          ctaHref: "/app/create/url-to-video"
        },
        {
          id: "text",
          label: "From Text Idea",
          kicker: "Text → Video",
          prompt: "Describe the product, buyer, and offer in one sentence to draft a storyboarded video.",
          ratio: "9:16, 1:1, or 16:9",
          clip: "4–15s clips",
          ctaLabel: "Start from a text idea",
          ctaHref: "/app/create/text-to-video"
        }
      ],
      preview: {
        beforeLabel: "Before · Product photo",
        beforeImage: heroBeforeImage,
        afterLabel: "After · UGC Ad",
        afterBadge: "9:16 · 15s",
        afterVideo: heroAfterVideo
      },
      trust: ["Exact credit cost shown before generating", "One-time credit plans", "No auto-renewal"]
    },
    coreTools: {
      eyebrow: "Core Video Tools",
      title: "Start From a Photo, Link, Brief, or Presenter",
      lead: "Four focused ways to launch your next ad—start from a photo, product link, written brief, or AI presenter.",
      items: coreTools,
      moreText: "Need more formats like Before & After, AI Twin, Lifestyle Photos, or White Background Packshots?",
      moreLinks: [
        { label: "All 8 Video Tools", href: "/ai-video-generation" },
        { label: "All 8 Image Tools", href: "/ai-image-generation" }
      ]
    },
    scenes: {
      eyebrow: "AI Actors & Product Scenes",
      title: "Pick a Real-Life Scene Before You Create",
      lead: "Preview featured AI actors and their real-life scenes by setting and room before you generate. Explore all 53 built-in actors, including 12 with two verified live scenes.",
      zones: [{ id: "all", label: "All" }, { id: "indoor", label: "Indoor" }, { id: "outdoor", label: "Outdoor" }],
      rooms: ROOM_DEFS,
      actors: featuredActors,
      emptyText: "No featured actors match these filters yet. Explore all 53 actors in the library.",
      libraryLabel: "View all 53 actors & scenes",
      libraryHref: "/ai-actors",
      libraryNote: "5 featured presenters from a library of 53 built-in AI actors · 12 actors include two verified live scenes."
    },
    steps: {
      eyebrow: "How it works",
      title: "Create AI UGC Videos in 3 Simple Steps",
      lead: "Start with your photo, URL, or brief, dial in template and actor, then preview exact credit cost before downloading.",
      items: [
        { number: "01", title: "Add Photo, URL, or Brief", description: "Upload one clear product photo, paste a public store link, or enter a one-sentence brief.", image: stepsSource },
        { number: "02", title: "Pick Template, Style & Actor", description: "Choose a video template, AI presenter, and voice, or refine the suggested script before you run.", image: stepsActor },
        { number: "03", title: "Preview Cost & Download", description: "Review the credit quote before generating, check your finished clip in Library, and download it without a watermark.", image: stepsResult }
      ],
      flow: ["Photo / URL / Brief", "Template & style", "Actor & voice", "Credit quote first", "Review & download"]
    },
    platforms: {
      eyebrow: "Platform-Native Formats",
      title: "One Product Photo, Ready for Every Feed",
      lead: "Export natively framed ads tuned for hook speed, safe caption zones, and feed placement.",
      items: platforms,
      industriesLabel: "By industry:",
      industries: [
        { label: "Beauty & Skincare", href: "/industries/beauty-skincare" },
        { label: "Fashion & Clothing", href: "/industries/fashion-clothing" },
        { label: "Electronics", href: "/industries/electronics" },
        { label: "Home & Living", href: "/industries/home-living" },
        { label: "Food & Drinks", href: "/industries/food-drinks" },
        { label: "Jewelry & Accessories", href: "/industries/jewelry-accessories" },
        { label: "Footwear", href: "/industries/shoes" },
        { label: "Health & Fitness", href: "/industries/health-wellness" }
      ]
    },
    cases: {
      eyebrow: "Seller Examples",
      title: "From One Product Photo to a Scroll-Stopping Ad",
      lead: "Every card starts with a plain seller photo and shows a finished AI video concept. Review product details and claims before publishing.",
      items: cases,
      moreHref: "/inspiration",
      moreLabel: "Explore more inspiration"
    },
    pricing: {
      eyebrow: "Plans & Credits",
      title: "Pay Once, Create All Month",
      lead: "One-time credit packages for one, six, or twelve months—credits delivered monthly, no auto-renewal. Exact cost is always shown before generating."
    },
    whatIs: {
      eyebrow: "AI UGC Explained",
      title: "What Is AI UGC?",
      paragraphs: ugcParagraphs,
      tableTitle: "Traditional Creator Shoot vs. AIVideosUGC",
      columns: ["Factor", "Traditional Creator Shoot", "AIVideosUGC"],
      rows: [
        ["Starting point", "Creator brief, shoot plan, and shipped samples", "1 product photo, public store link, or short brief"],
        ["Turnaround", "Days to weeks scheduling talent and edits", "First cut generated in minutes"],
        ["Cost per variation", "Separate creator, filming, and revision fees", "Predictable credit quote shown before each run"],
        ["Reshoots & localization", "Rebook talent to swap hooks or languages", "Swap hooks, actors, and languages in the browser"]
      ]
    },
    faq: {
      title: data.visual?.titles?.faq?.h2 || "Questions About AI UGC Ads",
      lead: "Quick answers on formats, credits, commercial rights, and turnaround."
    },
    cta: {
      title: data.ctaTitle || "Build Your Next AI UGC Ad",
      lead: data.ctaLead || "No creator, no studio, and no long wait. You leave with a scroll-stopping ad built to convert. The credit cost shows before you generate.",
      label: "Start creating",
      href: "/app/create",
      note: "Exact credit cost is shown before you generate."
    },
    related: {
      eyebrow: "Explore more",
      title: "Related Tools for the Next Ad",
      lead: "More ways to prepare product photos, pick presenters, and launch the next creative test.",
      links: [
        { label: "AI Image Generator", description: "Studio and lifestyle product photos from one image.", href: "/ai-image-generation" },
        { label: "AI Actors Library", description: "53 built-in AI actors across real-life scenes.", href: "/ai-actors" },
        { label: "Video Templates", description: "Ready-made ad hooks and video structures.", href: "/templates/video" },
        { label: "Pricing & Credits", description: "Compare one-time credit plans and real checkout prices.", href: "/pricing" },
        { label: "How-to Guides", description: "Tutorials for product photos, presenters, and video prompts.", href: "/guides" },
        { label: "White Background Photos", description: "Amazon and Shopify ready product packshots.", href: "/ai-image-generation/white-background-photos" }
      ]
    }
  };

  // Reject accidental CJK / prototype annotations in public copy or links.
  const serialized = JSON.stringify(redesign);
  assert(!/[\u3400-\u9fff]/.test(serialized), "Homepage redesign contains CJK characters");
  assert(!serialized.includes("67+"), "Homepage redesign must use the real 53-actor count");
  assert(!serialized.includes("desk-lamp-sunset-t2v"), "Homepage redesign must not reference the 404 asset");
  return redesign;
}

const db = new PrismaClient();
try {
  const report = await db.$transaction(async (tx) => {
    const beforeProtected = await protectedHash(tx);
    if (applying) {
      const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
      assert.equal(manifest.siteId, siteId);
      const row = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug: homeSlug } }, select: { id: true, siteId: true, slug: true, contentJson: true, updatedAt: true } });
      assert(row, "Missing homepage LivePage");
      const currentHash = contentHash(row.contentJson);
      assert.equal(currentHash, manifest.baseHash, "Online edit detected on homepage; re-plan before applying");
      const next = JSON.parse(JSON.stringify(row.contentJson));
      next.sections.v2_main.settings.data.homeRedesign = manifest.homeRedesign;
      const nextHash = contentHash(next);
      assert.equal(nextHash, manifest.expectedHash, "Deterministic homepage transform mismatch");
      const result = await tx.livePage.updateMany({ where: { id: row.id, siteId, slug: homeSlug, updatedAt: row.updatedAt }, data: { contentJson: next } });
      assert.equal(result.count, 1, "Concurrent edit detected on homepage");
      const readback = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug: homeSlug } }, select: { contentJson: true } });
      assert.equal(contentHash(readback.contentJson), nextHash, "Readback hash mismatch on homepage");
      const afterProtected = await protectedHash(tx);
      assert.equal(afterProtected, beforeProtected, "MyDreamShoots protection check failed");
      return {
        ok: true,
        mode: "apply",
        siteId,
        codeCommit: expectedCodeCommit,
        before: currentHash,
        after: nextHash,
        protectedHashBefore: beforeProtected,
        protectedHashAfter: afterProtected
      };
    }

    const home = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug: homeSlug } }, select: { id: true, slug: true, contentJson: true } });
    const actors = await tx.livePage.findUnique({ where: { siteId_slug: { siteId, slug: actorsSlug } }, select: { id: true, slug: true, contentJson: true } });
    assert(home, "Missing homepage LivePage");
    assert(actors, "Missing /ai-actors LivePage");
    const baseHash = contentHash(home.contentJson);
    const redesign = buildHomeRedesign(home.contentJson, actors.contentJson);
    const next = JSON.parse(JSON.stringify(home.contentJson));
    next.sections.v2_main.settings.data.homeRedesign = redesign;
    const expectedHash = contentHash(next);
    const previewNodes = collectPreviewSummary(redesign);
    const manifest = {
      siteId,
      createdAt: new Date().toISOString(),
      baseHash,
      expectedHash,
      homeRedesign: redesign,
      preview: previewNodes
    };
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    const afterProtected = await protectedHash(tx);
    assert.equal(afterProtected, beforeProtected, "MyDreamShoots protection check failed");
    return {
      ok: true,
      mode: "plan",
      siteId,
      manifest: manifestPath.pathname,
      baseHash,
      expectedHash,
      featuredActors: redesign.scenes.actors.map((actor) => ({ name: actor.name, zone: actor.zone, rooms: actor.rooms, scenes: actor.scenes.length, primaryImage: actor.primaryImage.src })),
      videoCount: previewNodes.videos.length,
      linkCount: previewNodes.links.length,
      assetCount: previewNodes.assets.length,
      protectedHashBefore: beforeProtected,
      protectedHashAfter: afterProtected
    };
  }, { isolationLevel: "Serializable", timeout: 120000 });
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db.$disconnect();
}

function collectPreviewSummary(redesign) {
  const assets = new Set();
  const videos = [];
  const links = [];
  function walk(value, path = "") {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach((item, index) => walk(item, `${path}[${index}]`)); return; }
    if (typeof value.src === "string") assets.add(value.src);
    if (typeof value.poster?.src === "string") assets.add(value.poster.src);
    if (typeof value.previewSrc === "string") assets.add(value.previewSrc);
    for (const key of ["href", "ctaHref", "detailHref", "createHref", "libraryHref", "moreHref"]) {
      if (typeof value[key] === "string" && value[key].startsWith("/")) links.push({ label: value.label || value.title || value.ctaLabel || path, href: value[key], path: `${path}.${key}` });
    }
    if (typeof value.src === "string" && value.src.endsWith(".mp4")) videos.push({ path: `${path}.src`, src: value.src, previewSrc: value.previewSrc || null, poster: value.poster?.src || null });
    for (const [key, child] of Object.entries(value)) walk(child, path ? `${path}.${key}` : key);
  }
  walk(redesign);
  return { assets: [...assets].sort(), videos, links };
}
