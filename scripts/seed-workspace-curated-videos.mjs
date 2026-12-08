#!/usr/bin/env node
/**
 * Seed 20 curated showcase videos for the workspace home.
 *
 *   node -r ./scripts/load-runtime-env.mjs scripts/seed-workspace-curated-videos.mjs --apply
 *
 * Covers/posters come from the deployed site assets; the entries are examples
 * used for "recreate this" only (the prompt is a template, not a copy).
 */
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { assertDatabaseTarget } from "./lib/database-target.mjs";

loadRuntimeEnv();
assertDatabaseTarget({ expectedTarget: "local" });
const apply = process.argv.includes("--apply");

const POSTERS = [
  "video-real-ch04.jpg",
  "video-real-ch10.jpg",
  "video-real-ch11.jpg",
  "skincare-gift-set-unbox-routine-poster.jpg",
  "subtitle-example-study-desk-lamp-poster.jpg",
  "subtitle-example-drawer-original-poster.jpg",
  "video-real-ch10-poster.jpg",
  "subtitle-example-drawer-captioned-white-poster.jpg"
];
const VIDEOS = ["video-real-ch04.mp4", "video-real-ch10.mp4", "video-real-ch11.mp4"];

const items = [
  ["Unboxing a skincare set", "Ava Studio", "ecommerce", 15, "Show an unboxing of my product: hands open the packaging, reveal the texture, then a clean hero shot. Warm daylight, shallow depth of field."],
  ["Morning routine with a mug", "Noah Kim", "lifestyle", 15, "Film a calm morning routine where my product sits on the table, steam rising, slow push-in, soft window light."],
  ["Three reasons to buy", "Mia Chen", "talking", 15, "A presenter lists three reasons to choose my product, speaking directly to camera in a bright studio, quick cuts between each reason."],
  ["Texture close-up", "Studio Nine", "ecommerce", 10, "Macro shots of the product surface: fabric, liquid or metal detail, slow slider movement, crisp highlights, no text on screen."],
  ["Problem → solution", "Leo Park", "story", 15, "Open on the everyday problem, show my product solving it in one clear action, end on the result and a short call to action."],
  ["Before and after", "Iris Wong", "story", 15, "Split the video between the before and after states of using my product, same framing and lighting for both, no exaggerated claims."],
  ["Presenter product intro", "Nora Vale", "talking", 15, "A friendly presenter introduces my product to camera, holds it clearly, and names one benefit in a single sentence."],
  ["Packing for travel", "Kai Rivera", "lifestyle", 15, "Show my product being packed into a bag for travel, natural handheld footage, quick cut to it in use at the destination."],
  ["Studio hero loop", "Atelier 21", "ecommerce", 10, "A seamless studio loop of my product rotating on a pedestal, clean background, soft rim light, no people."],
  ["How to use it in 3 steps", "Sofia Alvarez", "tutorial", 15, "Demonstrate three steps to use my product, one shot per step, clear hand positions, end with the finished result."],
  ["Desk setup reveal", "Owen Blake", "lifestyle", 15, "Reveal my product as part of a tidy desk setup, slow pan across the desk, natural light, calm pacing."],
  ["Customer-style review", "Lena Ortiz", "talking", 15, "A casual selfie-style review of my product: hold it to camera, mention one honest first impression, keep it conversational."],
  ["Slow-motion pour", "Hana Sato", "ecommerce", 10, "Slow-motion pour or application of my product, backlit liquid or cream, crisp focus on the texture."],
  ["Weekend market scene", "Diego Cruz", "story", 15, "Place my product in a weekend market scene, natural crowd background, handheld camera, product stays the visual focus."],
  ["Gift reveal", "Amelia Ford", "story", 15, "Show my product as a gift being revealed, hands open the box, warm indoor light, end on the product in the recipient's hands."],
  ["Fitness prep", "Marcus Lee", "lifestyle", 15, "My product as part of a pre-workout routine, gym bag and bottle in frame, quick energetic cuts, natural light."],
  ["Ingredient close-up", "Yuki Mori", "tutorial", 15, "Show the ingredient or material detail of my product up close, then pull back to the full product, no invented claims."],
  ["Night routine", "Elena Rossi", "lifestyle", 15, "A quiet night routine where my product appears on the vanity, low warm light, slow camera movement."],
  ["Launch teaser", "Studio Mono", "ecommerce", 10, "A short cinematic teaser for my product: dark background, one beam of light reveals the silhouette, end on the logo-free product."],
  ["Three quick tips", "Priya Nair", "tutorial", 15, "A presenter shares three quick tips for using my product, one tip per shot, plain background, clear speech."]
];

const db = new PrismaClient();
try {
  const siteId = "site_aidreamcapes";
  const rows = items.map(([title, creator, tag, duration, prompt], index) => {
    const slug = `showcase-${String(index + 1).padStart(2, "0")}`;
    const poster = POSTERS[index % POSTERS.length];
    return {
      id: `wcv_${slug}`,
      siteId,
      slug,
      title,
      creator,
      coverPath: `/assets/sites/site_aidreamcapes/guides/${poster}`,
      videoPath: `/assets/sites/site_aidreamcapes/guides/${VIDEOS[index % VIDEOS.length]}`,
      durationSeconds: duration,
      aspect: "9:16",
      tags: [tag],
      promptTemplate: prompt,
      referenceFrames: [
        `/assets/sites/site_aidreamcapes/guides/${poster}`,
        `/assets/sites/site_aidreamcapes/guides/${POSTERS[(index + 1) % POSTERS.length]}`
      ],
      status: "published",
      sortOrder: (index + 1) * 10
    };
  });

  console.log(`${apply ? "APPLY" : "PREVIEW"} · curated=${rows.length}`);
  for (const row of rows.slice(0, 4)) console.log(`- ${row.slug} ${row.title} [${row.tags.join(",")}]`);
  if (!apply) {
    console.log("\nRe-run with --apply to upsert.");
  } else {
    for (const row of rows) {
      await db.workspaceCuratedVideo.upsert({ where: { siteId_slug: { siteId: row.siteId, slug: row.slug } }, create: row, update: row });
    }
    console.log(`upserted ${rows.length} curated videos.`);
  }
} finally {
  await db.$disconnect();
}
