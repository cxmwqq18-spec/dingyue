import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Field-level content transforms for the 2026-12-21 non-home category/tool pages release.
// Pure functions: callers own persistence and CAS checks.

const image = (src, alt, extra = {}) => ({ src, alt, ...extra });

function optionRow(rows, label) {
  if (!Array.isArray(rows)) return undefined;
  return rows.find((row) => Array.isArray(row) && row[0] === label);
}
function setOption(rows, label, value) {
  const row = optionRow(rows, label);
  if (row) row[1] = value;
}
function setSpec(specs, label, value) {
  const row = optionRow(specs, label);
  if (row) row[1] = value;
}
function setStepItems(visual, items) {
  if (visual?.steps) visual.steps.items = items;
}
function replaceReviewImage(item, src, alt) {
  if (!item) return;
  item.img = image(src, alt);
  if (item.alt !== undefined) item.alt = alt;
}

function legacySceneLinks() {
  return [
    ["Indoor", "/ai-actors/scene/indoor"], ["Home", "/ai-actors/scene/home"], ["Outdoor", "/ai-actors/scene/outdoor"],
    ["Living Room", "/ai-actors/scene/living-room"], ["Studio", "/ai-actors/scene/studio"], ["Office", "/ai-actors/scene/office"],
    ["Garden", "/ai-actors/scene/garden"], ["Gym", "/ai-actors/scene/gym"], ["Cafe", "/ai-actors/scene/cafe"],
    ["Kitchen", "/ai-actors/scene/kitchen"], ["Podcast", "/ai-actors/scene/podcast"], ["Fitness", "/ai-actors/scene/fitness"],
    ["Beach", "/ai-actors/scene/beach"], ["Car", "/ai-actors/scene/car"], ["Hospital", "/ai-actors/scene/hospital"],
    ["Balcony", "/ai-actors/scene/balcony"], ["Pet", "/ai-actors/scene/pet"], ["Shopping", "/ai-actors/scene/shopping"],
    ["Sports", "/ai-actors/scene/sports"], ["Study Room", "/ai-actors/scene/study-room"], ["Classroom", "/ai-actors/scene/classroom"],
    ["Terrace", "/ai-actors/scene/terrace"], ["Bathroom", "/ai-actors/scene/bathroom"], ["Exercise", "/ai-actors/scene/exercise"],
    ["Bedroom", "/ai-actors/scene/bedroom"], ["Garage", "/ai-actors/scene/garage"], ["Interview", "/ai-actors/scene/interview"],
    ["Pool", "/ai-actors/scene/pool"], ["Reporting", "/ai-actors/scene/reporting"], ["Travel", "/ai-actors/scene/travel"],
    ["Yoga", "/ai-actors/scene/yoga"]
  ].map(([label, href]) => ({ label, href }));
}
function legacyAgeLinks() {
  return [
    ["20s", "/ai-actors/age-range/20s"], ["30s", "/ai-actors/age-range/30s"], ["40s", "/ai-actors/age-range/40s"],
    ["50s", "/ai-actors/age-range/50s"], ["60s+", "/ai-actors/age-range/60s-plus"]
  ].map(([label, href]) => ({ label, href }));
}

function moveRelatedLast(blockOrder, present = true) {
  const list = (Array.isArray(blockOrder) ? blockOrder : []).filter((id) => id !== "related");
  if (present) list.push("related");
  return list;
}

const transforms = {
  "/ai-video-generation"(content) {
    const data = content.sections.v2_main.settings.data;
    const actorsLink = (data.relatedLinks ?? []).find((link) => link.label === "AI Actors Library");
    if (actorsLink) actorsLink.description = "53 actors in real-life scenes";
    for (const card of data.heroCards ?? []) {
      if (Array.isArray(card.heroBadges)) {
        card.heroBadges = card.heroBadges.map((badge) => badge.replace("30s", card.key === "beauty" ? "15s" : "10s"));
      }
    }
    return content;
  },

  "/ai-video-generation/image-to-video"(content) {
    const data = content.sections.v2_main.settings.data;
    const length = "4–15s (multi-scene up to 30s)";
    setOption(data.maker?.options, "Length", length);
    setOption(data.visual?.steps?.options, "Length", length);
    setSpec(data.specs, "Length", length);
    for (const steps of [data.steps, data.visual?.steps?.items]) {
      if (Array.isArray(steps) && steps.length >= 3) {
        steps[0] = { t: "Upload Your Product Photo", d: "Drop one clear JPG, PNG, or WebP photo and note the angle or motion you want." };
        steps[1] = { t: "Pick Style & Optimize Prompt", d: "Select a camera style, optimize your motion prompt in one click, and verify the exact credit quote." };
        steps[2] = { t: "Download Your UGC Video", d: "Review your finished clip with the product clearly in frame and download watermark-free." };
      }
    }
    if (data.visual?.steps) {
      data.visual.steps.chat = [];
      data.visual.steps.chips = ["Cozy Kitchen Handheld", "Studio Tabletop", "Outdoor Lifestyle", "Product Detail"];
      data.visual.steps.idea = "Make a cozy morning UGC clip for my ceramic mug";
    }
    const heroImg = data.heroMedia?.image ?? data.hero?.single;
    if (heroImg) data.heroModes = [{ id: "hero", label: "Hero", image: { ...heroImg }, badge: "1 Still Photo → 10s/15s Moving Video" }];
    const items = data.reviews?.items ?? [];
    if (items[0]) items[0].who = "DRINKWARE SELLER";
    if (items[3]) {
      items[3].t = "Catalog Shot to Ad Clip";
      items[3].d = "A seller starts from a catalog shot of the bottle and a printed product photo, then gets a presenter-led clip that fits the listing.";
    }
    const uses = data.visual?.uses ?? [];
    const useCards = uses.map((item, i) => ({
      title: ["Test Paid Ads Side by Side", "Videos on Marketplace Listings", "Social Posts From One Photo", "Explainers & How-To Clips"][i] ?? item.h,
      body: i === 3 ? "Show a feature or a short how-to with the same AI actor and script style, without a new shoot." : item.d,
      badge: "1 Photo → Video",
      tag: ["Paid Ads", "Marketplace", "Social Posts", "Explainers"][i] ?? "Use case",
      image: item.image ? image(item.image.src, item.image.alt || item.h) : undefined
    }));
    data.demoGallery = { eyebrow: "Where to use it", title: "Where Can You Use Your Image-to-Video Clips?", lead: "See how one product still adapts into motion ads for TikTok, Reels, product pages, and paid social.", items: useCards };
    data.blockOrder = ["hero", "picker", "reasons", "steps", "demo_gallery", "reviews", "faq", "cta", "related"];
    data.relatedLinks = (data.relatedLinks ?? []).filter((link) => !/instagram/i.test(link.label));
    if (!data.relatedLinks.some((link) => link.href === "/ai-image-generation/white-background-photos")) {
      data.relatedLinks.push({ href: "/ai-image-generation/white-background-photos", label: "White Background Photos" });
    }
    return content;
  },

  "/ai-video-generation/url-to-video"(content) {
    const data = content.sections.v2_main.settings.data;
    const length = "4–15s (multi-scene up to 30s)";
    setOption(data.maker?.options, "Length", length);
    setOption(data.visual?.steps?.options, "Length", length);
    setSpec(data.specs, "Length", length);
    for (const steps of [data.steps, data.visual?.steps?.items]) {
      if (Array.isArray(steps) && steps.length >= 3) {
        steps[0] = { t: "Paste Your Product Page", d: "Paste the public product page. The photo and the facts on it come into the project." };
        steps[1] = { t: "Pick Style, Actor & Auto-Script", d: "Choose a video style, an AI actor, and a voice. The script is drafted from the page facts for you to edit." };
        steps[2] = { t: "Review Credits & Download", d: "Approve the exact credit quote, review the finished video, and download it watermark-free." };
      }
    }
    if (data.reasons) {
      data.reasons.h2 = "Everything Your Product Link Unlocks";
      data.reasons.lead = "One public product link gives you the visuals, facts, script, actor, and voice for a ready-to-review ad.";
      data.reasons.items = [
        { t: "Minutes From Paste to Cut", d: "Paste a public product link and get a script, visuals, and voiceover draft in minutes—no shoot, no editing queue.", icon: "Link" },
        { t: "Auto-Script & Page Facts", d: "The tool reads the product page for images, title, and facts, then drafts a spoken script you can edit.", icon: "WandSparkles" },
        { t: "53 AI Actors & Languages", d: "Cast from 53 built-in AI presenters across real-life scenes, with voices and language options for your market.", icon: "Users" },
        { t: "Batch Links & Zero Edits", d: "Turn several product URLs into ready-to-review clips while keeping each product page's facts and visuals intact.", icon: "Layers" }
      ];
    }
    const targetHero = image("/ai-image-generation/img2-url-to-video-review3-r1-640.webp", "A woman with a honey-blonde bob holds a plain white cream jar in a bright bathroom while speaking to camera.");
    data.heroMedia = { kind: "image", image: { ...targetHero, width: 640, height: 800 } };
    data.heroModes = [{ id: "hero", label: "Hero", image: targetHero, badge: "URL → Auto Script & Clips" }];
    const uses = data.visual?.uses ?? [];
    if (uses[1]) uses[1].d = "Show one action, such as unfolding and tilting a foldable phone stand, with an actor and a voice. You do not need to film it.";
    const useCards = uses.map((item, i) => ({
      title: ["Listing Videos", "Product Demos", "Paid Ad Videos", "Social Feed Videos"][i] ?? item.h,
      body: i === 1 ? "Show one action, such as unfolding and tilting a foldable phone stand, with an actor and a voice." : item.d,
      badge: "URL → Video",
      tag: ["Listing", "Demo", "Paid Ads", "Social"][i] ?? "Use case",
      image: item.image ? image(item.image.src, item.image.alt || item.h) : undefined
    }));
    data.demoGallery = { eyebrow: "Where to use it", title: "Ways to Use a Product-Page Video", lead: "Four ways one public product link becomes a useful video.", items: useCards };
    const reviews = data.reviews?.items ?? [];
    replaceReviewImage(reviews[0], "/ai-image-generation/q2-video-ads-card-08.webp", "Adult runner in a park holds a black running belt and explains its pocket to camera.");
    if (reviews[0]) Object.assign(reviews[0], { t: "Running Belt From the Page", who: "FITNESS GEAR SELLER", d: "They paste a fitness gear page and get a presenter-led clip showing the running belt's pocket and fit for the buyer." });
    replaceReviewImage(reviews[2], "/ai-image-generation/gen2spokesperson-videos-c1-640.webp", "A woman in a bathrobe holds a clear hydrating toner bottle in a bright bathroom while speaking to camera.");
    if (reviews[2]) Object.assign(reviews[2], { t: "Hydrating Toner From the Link", who: "SKINCARE SELLER", d: "They start from a public toner page and get a simple routine clip that keeps the bottle and page facts clear." });
    const relatedHrefs = [
      ["/ai-video-generation/video-ads", "Video Ads"],
      ["/ai-video-generation/product-video", "Product Video"],
      ["/ai-video-generation/image-to-video", "Image to Video"],
      ["/ai-video-generation/spokesperson-video", "Spokesperson Video"],
      ["/ai-video-generation/before-after-video", "Before & After Video"],
      ["/templates/video", "Video Templates"]
    ];
    data.relatedLinks = relatedHrefs.map(([href, label]) => ({ href, label }));
    data.blockOrder = ["hero", "reasons", "steps", "demo_gallery", "reviews", "faq", "cta", "related"];
    data.faqCollapsible = true;
    data.faqInitialVisible = 8;
    return content;
  },

  "/ai-video-generation/video-ads"(content) {
    const data = content.sections.v2_main.settings.data;
    setSpec(data.specs, "Length", "4–15s (multi-scene up to 30s)");
    setOption(data.maker?.options, "Length", "4–15s (multi-scene up to 30s)");
    const heroImg = data.heroMedia?.image ?? data.hero?.single ?? data.hero?.cards?.[0]?.image;
    if (heroImg) {
      data.heroModes = [
        { id: "vertical", label: "9:16 TikTok/Reels", image: { ...heroImg }, badge: "0–2s Hook · 2–10s Proof · 10–15s CTA", ratio: "9:16" },
        { id: "square", label: "1:1 Meta", image: { ...heroImg }, badge: "0–2s Hook · 2–10s Proof · 10–15s CTA", ratio: "1:1" },
        { id: "wide", label: "16:9 YouTube", image: { ...heroImg }, badge: "0–2s Hook · 2–10s Proof · 10–15s CTA", ratio: "16:9" }
      ];
    }
    if (data.reasons?.items) {
      data.reasons.h2 = "Reasons to Use This AI Video Ads Generator";
      data.reasons.items = [
        { t: "Scripted From What You Sell", d: "Every ad is written from your product or prompt, so the hook and message stay tied to what you sell.", icon: "PenLine" },
        { t: "Ready for Paid Placements", d: "Ads render in the frames TikTok, Meta, and YouTube expect. You are not left cropping a raw file by hand.", icon: "Ratio" },
        { t: "Refresh Hooks & Own Rights", d: "Get more than one presenter, hook, and tone, then keep the version your shop approved.", icon: "RefreshCw" }
      ];
    }
    const harness = data.visual?.steps;
    if (harness) {
      harness.chat = [];
      harness.chips = ["Hook & Convert Ad", "UGC Creator Review", "Product Demo", "Voiceover Explainer"];
      harness.idea = "Make a 9:16 paid social ad for my insulated bottle";
    }
    for (const steps of [data.steps, data.visual?.steps?.items]) {
      if (Array.isArray(steps) && steps.length >= 3) {
        steps[0] = { t: "Add a Link or a Photo", d: "Drop in a product link, or upload a photo. Add a short note about what you are advertising." };
        steps[1] = { t: "AI Builds the Ad (Hook & Convert)", d: "Pick the Hook & Convert style and ratio. The script, presenter, and voice are assembled with a 20/40-credit preview before you run." };
        steps[2] = { t: "Download and Publish", d: "Download the frame you need, or send the file to TikTok, Meta, or a search campaign. No watermark." };
      }
    }
    const gallery = data.gallery?.images ?? [];
    const adCards = [
      { title: "Hook Refresh", body: "Swap the first line while keeping the product and the account's winning structure.", badge: "Template #1", tag: "Hook Refresh", image: gallery[0] ? image(gallery[0].src, gallery[0].alt || "Try-on style ad preview") : undefined },
      { title: "A/B Opening Test", body: "Render two openings from one product photo and test which one earns the spend.", badge: "Template #2", tag: "A/B Opening Test", image: gallery[1] ? image(gallery[1].src, gallery[1].alt || "Unboxing ad preview") : undefined },
      { title: "Creator UGC Pitch", body: "Let a creator-style presenter show the product, say the line, and keep the proof simple.", badge: "Template #3", tag: "Creator UGC Pitch", image: gallery[3] ? image(gallery[3].src, gallery[3].alt || "Creator pitch preview") : undefined },
      { title: "Single-Photo Paid Ad", body: "Turn one clear product photo into a platform-sized ad with a strong opening and close.", badge: "Template #4", tag: "Single-Photo Paid Ad", image: gallery[4] ? image(gallery[4].src, gallery[4].alt || "Paid social ad preview") : undefined }
    ];
    data.adFormats = { eyebrow: "Ad formats", title: "4 Ad Formats Built From One Product Photo", lead: "Start from a proven ad structure and keep the product in frame.", items: adCards };
    const reviews = data.reviews?.items ?? [];
    if (reviews[2]) reviews[2].alt = "Woman holding a black cast-iron skillet in a bright kitchen.";
    if (reviews[3]) reviews[3].alt = "Man in olive shirt holding a tan canvas backpack in a bright stockroom.";
    replaceReviewImage(reviews[1], "/ai-image-generation/actors/gen2guide-q4-spokesperson-strip-04-square-r2-640.webp", "Adult East Asian man holds a plain dark wireless earbud case while speaking to camera in a living room.");
    if (reviews[1]) Object.assign(reviews[1], { t: "Two Openings, One Earbuds Case", who: "ELECTRONICS BRAND", d: "They make two ads from the same earbud case photo, one opening on the charge case and one on the fit, then test both in a phone feed." });
    data.blockOrder = ["hero", "reasons", "steps", "ad_formats", "compare", "reviews", "faq", "cta", "related"];
    return content;
  },

  "/ai-video-generation/product-video"(content) {
    const data = content.sections.v2_main.settings.data;
    if (data.actorScenePicker) data.actorScenePicker.scenes = ["Indoor", "Home", "Outdoor", "Living Room", "Kitchen", "Studio"];
    const length = "4–15s (multi-scene up to 30s)";
    setOption(data.maker?.options, "Length", length);
    setOption(data.visual?.steps?.options, "Length", length);
    setSpec(data.specs, "Length", length);
    const heroImg = data.heroMedia?.image ?? data.hero?.single;
    if (heroImg) data.heroModes = [{ id: "hero", label: "Hero", image: { ...heroImg }, badge: "Product → Studio Demo" }];
    if (data.reasons?.items?.length >= 3) {
      data.reasons.items = [
        { ...data.reasons.items[0], t: "True Scale in a Hand", d: "A buyer can judge the size against a palm when an AI actor holds the product. They are not guessing from a plain white photo." },
        { ...data.reasons.items[1], t: "Show One Clear Action", d: "A buyer sees the move when an AI actor uses the product on camera. A still never shows that action." },
        { ...data.reasons.items[2], t: "Your Exact Counter Line", d: "The product gets the line you already say at the counter, once you approve it." }
      ];
    }
    for (const steps of [data.steps, data.visual?.steps?.items]) {
      if (Array.isArray(steps) && steps.length >= 3) {
        steps[0] = { t: "Add Link or Photo", d: "Paste the product page or upload one clear product photo. The title and photo become the starting point." };
        steps[1] = { t: "Pick Style & Actor", d: "Choose a style, an AI actor, and a scene. The selected presenter and product stay aligned in the preview." };
        steps[2] = { t: "Review Script & Cost", d: "Read the draft, check the exact credit quote, then generate and download the finished video." };
      }
    }
    if (data.visual?.steps) {
      data.visual.steps.chat = [];
      data.visual.steps.chips = ["Hands-On Demo", "Everyday Use", "Unboxing", "Product Detail"];
      data.visual.steps.credits = "Est. 20 credits";
    }
    const gallery = data.gallery?.images ?? [];
    const demoItems = [
      { title: "Espresso Shot Close-Up", body: "A clean close-up shows the coffee and machine texture in the first seconds.", badge: "Product → Demo", tag: "Close-Up", image: gallery[0] ? image(gallery[0].src, gallery[0].alt || "Espresso shot close-up") : undefined },
      { title: "One-Touch Brew Action", body: "Show one clear action so shoppers understand how the product works right away.", badge: "Product → Demo", tag: "Action Demo", image: gallery[1] ? image(gallery[1].src, gallery[1].alt || "One-touch brew action") : undefined },
      { title: "Kitchen Counter Walkthrough", body: "Place the product in a real counter scene and walk through the benefit step by step.", badge: "Product → Demo", tag: "Counter Demo", image: gallery[2] ? image(gallery[2].src, gallery[2].alt || "Kitchen counter walkthrough") : undefined },
      { title: "Speaker Unboxing Reveal", body: "Open the box, reveal the product, and finish with the feature that matters most.", badge: "Product → Demo", tag: "Unboxing", image: gallery[3] ? image(gallery[3].src, gallery[3].alt || "Office speaker unboxing") : undefined }
    ];
    data.demoGallery = { eyebrow: "Examples", title: "What Product Video Looks Like", lead: "Four focused demo clips start from one product and one clear action.", items: demoItems };
    const reviews = data.reviews?.items ?? [];
    if (reviews[1]) reviews[1].alt = "Man in a dark sweater holds a plain cream ceramic mug by the handle beside a shelf of matching mugs.";
    data.relatedLinks = (data.relatedLinks ?? []).map((link) => link.label === "TikTok" ? { ...link, label: "TikTok Ads" } : link);
    data.blockOrder = ["hero", "picker", "reasons", "compare", "demo_gallery", "steps", "reviews", "faq", "cta", "related"];
    return content;
  },

  "/ai-video-generation/before-after-video"(content) {
    const data = content.sections.v2_main.settings.data;
    data.eyebrow = "Show the Visible Difference";
    const length = "4–15s (multi-scene up to 30s)";
    setOption(data.maker?.options, "Length", length);
    setOption(data.visual?.steps?.options, "Length", length);
    setSpec(data.specs, "Length", length);
    const heroImg = data.heroMedia?.image ?? data.hero?.single;
    if (heroImg) data.heroModes = [{ id: "hero", label: "Before / Split / After", image: { ...heroImg }, badge: "Before → Split 50/50 → After" }];
    const reasonImages = data.reasons?.items ?? [];
    const reasonImage = (i) => reasonImages[i]?.img?.src ? image(reasonImages[i].img.src, reasonImages[i].img.alt || reasonImages[i].t) : undefined;
    const reviews = data.reviews?.items ?? [];
    const demoItems = [
      { title: "Dry Skin → Moisturized", body: "Show the before and after on one hand while keeping the cream jar in frame.", badge: "Before → After", tag: "Skincare", image: reasonImage(0) },
      { title: "Sweater Pills → Smooth Knit", body: "Compare a pilled sweater half with a smooth knit half using the same shot.", badge: "Before → After", tag: "Apparel", image: reasonImage(1) },
      { title: "Whole Garlic → Pressed", body: "Open with whole garlic and let the press complete the visible change in one clip.", badge: "Before → After", tag: "Kitchen", image: reasonImage(2) },
      { title: "Greasy Stovetop → Spotless", body: "Start on the grease and finish on the clean stovetop without booking a second shoot.", badge: "Before → After", tag: "Cleaning", image: reviews[0]?.img?.src ? image(reviews[0].img.src, reviews[0].img.alt || reviews[0].t) : undefined }
    ];
    data.demoGallery = { eyebrow: "Before & after examples", title: "Before & After Examples Shoppers Understand in 1 Second", lead: "One visible change, shown clearly from start state to result.", items: demoItems };
    for (const steps of [data.steps, data.visual?.steps?.items]) {
      if (Array.isArray(steps) && steps.length >= 3) {
        steps[0] = { t: "Add a Link or a Photo", d: "Paste your product link or upload a photo, then let the script pick up the details that make the transformation clear." };
        steps[1] = { t: "Let the Clip Come Together", d: "Pick a presenter and preview the before/after split with the exact 20-credit quote before you generate." };
        steps[2] = { t: "Download or Publish", d: "Watch your before-and-after clip, change the line or look, then download a watermark-free file in the size you need." };
      }
    }
    if (data.visual?.steps) {
      data.visual.steps.chat = [];
      data.visual.steps.chips = ["Before / After Split", "Skincare", "Cleaning", "Apparel"];
    }
    if (reviews[1]) {
      replaceReviewImage(reviews[1], "/ai-image-generation/img2-url-to-video-review3-r1-640.webp", "A woman with a short honey-blonde bob holds a plain white screw-lid cream jar in a bright bathroom.");
      Object.assign(reviews[1], { t: "Present the Cream Jar", who: "SKINCARE SELLER", d: "A skincare seller starts from a bright bathroom photo of a white cream jar and gets a presenter-led before-and-after clip that keeps the jar in frame." });
    }
    data.relatedLinks = [
      ["/ai-video-generation/product-video", "Product Video"],
      ["/ai-video-generation/video-ads", "Video Ads"],
      ["/ai-video-generation/spokesperson-video", "Spokesperson Video"],
      ["/ai-video-generation/image-to-video", "Image to Video"],
      ["/ai-video-generation/url-to-video", "URL to Video"],
      ["/ai-video-generation", "All AI Video Tools"]
    ].map(([href, label]) => ({ href, label }));
    data.blockOrder = ["hero", "demo_gallery", "steps", "compare", "reviews", "faq", "cta", "related"];
    return content;
  },

  "/ai-video-generation/spokesperson-video"(content) {
    const data = content.sections.v2_main.settings.data;
    data.eyebrow = "AI SPOKESPERSON · 53 BUILT-IN ACTORS";
    const length = "4–15s (multi-scene up to 30s)";
    setOption(data.maker?.options, "Length", length);
    setOption(data.visual?.steps?.options, "Length", length);
    setSpec(data.specs, "Length", length);
    const heroImg = data.heroMedia?.image ?? data.hero?.single;
    if (heroImg) data.heroModes = [{ id: "hero", label: "Hero", image: { ...heroImg }, badge: "Lip-Sync Voice · 4–15s" }];
    const pickerDefs = [
      ["elena", "Elena", "Living Room", "/ai-image-generation/actors/elena-640.webp", "Adult woman in her 40s speaks to camera from a bright living room with a natural, warm tone."],
      ["asha", "Asha", "Kitchen", "/ai-image-generation/actors/asha-640.webp", "Adult woman speaks to camera at a bright kitchen counter with a friendly, clear delivery."],
      ["yara", "Yara", "Cafe", "/ai-image-generation/actors/yara-640.webp", "Adult woman speaks to camera in a warm cafe setting with a relaxed lifestyle delivery."],
      ["omar", "Omar", "Office", "/ai-image-generation/actors/omar-640.webp", "Adult man speaks to camera at an office desk with a calm, professional delivery."],
      ["ravi", "Ravi", "Studio", "/ai-image-generation/actors/ravi-640.webp", "Adult man speaks to camera in a clean studio setting with a steady brand presenter voice."]
    ];
    data.actorScenePicker = {
      title: "Picture Your Product in the Right Room",
      lead: "Choose a scene and an actor to imagine how your product sounds in a real room before you generate.",
      button: "Use this actor and scene",
      tool: "spokesperson-video",
      size: "9:16",
      length: 15,
      scenes: ["Living Room", "Kitchen", "Cafe", "Office", "Studio"],
      actors: pickerDefs.map(([id, name, scene, src, alt], index) => ({
        id, name, scene, image: { src, alt }, selected: index === 0,
        promptTemplate: `Use the uploaded product image as context. In a {{scene}} setting, an adult presenter speaks to camera about the uploaded product naturally, with clear lip-sync speech and no on-screen logos.`
      })),
      cta: { label: "Use this actor and scene", prompt: "Use the uploaded product image as context with the selected actor and scene. Write a natural spoken line and add a matching voice." }
    };
    for (const steps of [data.steps, data.visual?.steps?.items]) {
      if (Array.isArray(steps) && steps.length >= 3) {
        steps[0] = { t: "Add Photo, Link & Hook", d: "Upload a product photo or paste a product page, then type the spoken hook you want the presenter to say." };
        steps[1] = { t: "Pick Actor, Voice & Style", d: "Choose a scene, an actor, and a voice from the available presenters. Preview the delivery before you generate." };
        steps[2] = { t: "Review & Download", d: "Check the exact credit quote, review the finished clip, and download a watermark-free video." };
      }
    }
    if (data.visual?.steps) {
      data.visual.steps.chat = [];
      data.visual.steps.chips = ["Living Room", "Kitchen", "Cafe", "Office", "Studio"];
    }
    const reviews = data.reviews?.items ?? [];
    if (reviews[3]) reviews[3].objectPosition = "center 12%";
    if (Array.isArray(data.reasons?.items)) {
      data.reasons.items = data.reasons.items.map((item, index) => ({
        t: item.t,
        d: item.d,
        icon: ["bolt", "refresh", "target"][index] ?? "check"
      }));
    }
    const whereItems = [
      {
        title: "Paid Ads Without the Crew",
        body: "Skip creators, sets, and crews. Pick a realistic face and a voice that fit the buyer, then run the ad.",
        badge: "Paid Ads",
        tag: "Paid social",
        image: image("/ai-image-generation/actors/gen2guide-q4-spokesperson-strip-04-square-r2-640.webp", "Adult East Asian man holds a plain dark wireless earbud case while speaking to camera in a living room.")
      },
      {
        title: "A Guide on the Product Page",
        body: "An AI actor can explain the product on the page you already sell from. The same face can cover a feature and a common question.",
        badge: "Product Page",
        tag: "Product page",
        image: image("/ai-image-generation/actors/im02-spokesperson-videos-use-product-pages-r1-640.webp", "Adult East Asian woman wearing matte black over-ear headphones speaks to camera beside a product page.")
      },
      {
        title: "A Steady Face in the Feed",
        body: "Keep one actor and change the line, so the next post does not need a new shoot. Shoppers still recognize the face.",
        badge: "Social Feed",
        tag: "Social feed",
        image: image("/ai-image-generation/gen2spokesperson-videos-c1-640.webp", "A woman in a bathrobe speaks directly to camera in a bright bathroom.")
      },
      {
        title: "Show How the Product Works",
        body: "The actor can show how the product works, one step at a time. When a step changes, replace that sentence and publish again.",
        badge: "How It Works",
        tag: "Explainer",
        image: image("/ai-image-generation/actors/elena-640.webp", "Adult woman in her forties speaks to camera in a bright living room.")
      }
    ];
    data.demoGallery = { eyebrow: "Where it runs", title: "Where a Spokesperson Video Can Run", lead: "The same actor can carry the ad across paid ads, product pages, social feeds, and how-to explainers.", items: whereItems };
    data.blockOrder = ["hero", "reasons", "demo_gallery", "steps", "reviews", "faq", "cta", "related"];
    return content;
  },

  "/ai-video-generation/text-to-video"(content) {
    const settings = content.sections.v2_main.settings;
    settings.layout = "text-to-video-v2";
    settings.data.directoryRedesign = JSON.parse(readFileSync(new URL("../manifests/aidreamcapes-category-redesign-20261221/text-to-video-v2.json", import.meta.url), "utf8"));
    return content;
  },

  "/ai-video-generation/ai-twin"(content) {
    const settings = content.sections.v2_main.settings;
    settings.layout = "ai-twin-v2";
    settings.data.directoryRedesign = JSON.parse(readFileSync(new URL("../manifests/aidreamcapes-category-redesign-20261221/ai-twin-v2.json", import.meta.url), "utf8"));
    return content;
  },

  "/ai-actors"(content) {
    const data = content.sections.v2_main.settings.data;
    data.lead = "Generate realistic AI actors that carry your ads. Pick a room setting that matches your buyer, preview real scenes, and launch straight into video creation.";
    data.directoryH2 = "Cast by Scene, Gender, and Age";
    data.faqH2 = "Questions About AI Actors for Video Ads";
    data.relatedH2 = "Related Tools";
    data.relatedLead = "The same AI actor can also launch from any specialized workflow or industry template in the library.";
    data.legacySceneLinks = legacySceneLinks();
    data.legacyAgeLinks = legacyAgeLinks();
    const benefits = data.benefits ?? [];
    if (benefits[0]) {
      benefits[0].img = image("/ai-image-generation/actors/im02-spokesperson-videos-use-product-pages-r1-640.webp", "Adult East Asian woman wearing matte black over-ear headphones speaks to camera in a bright room.");
      benefits[0].alt = "Adult East Asian woman wearing matte black over-ear headphones speaks to camera in a bright room.";
    }
    const reviews = data.reviews?.items ?? [];
    if (reviews[3]) {
      replaceReviewImage(reviews[3], "/ai-image-generation/teams1-home-r4-ad-640.webp", "Young woman on sunny front steps holds crisp white sneakers toward the camera.");
      Object.assign(reviews[3], { t: "White Sneaker Launch Ad", who: "Footwear brand", d: "They cast an AI actor on sunny front steps showcasing crisp white everyday sneakers for a paid ad and product-page cut—zero crew required." });
    }
    return content;
  }
};


export function stableStringify(value) {
  if (value === undefined) return '"<undefined>"';
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}
export function contentHash(value) {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

export function transformCategoryPage(slug, content) {
  const fn = transforms[slug];
  if (!fn) return content;
  const next = structuredClone(content);
  return fn(next);
}

// #08 / #09 are populated from the reviewed structured payloads in scripts/manifests.
export const CATEGORY_REDESIGN_SLUGS = [...Object.keys(transforms), "/ai-video-generation/text-to-video", "/ai-video-generation/ai-twin"];
export { legacySceneLinks, legacyAgeLinks };
