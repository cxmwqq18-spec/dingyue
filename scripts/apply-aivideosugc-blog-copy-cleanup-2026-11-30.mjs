#!/usr/bin/env node
// AIVideosUGC blog copy cleanup — 2026-11-30.
// Removes sentences that were copied verbatim between industry articles and
// rewrites them for the article they live in. Content-only, exact-match and
// reversible.
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

const CONFIRM_NAME = "aivideosugc-blog-copy-cleanup-2026-11-30";
const MANIFEST_PATH = new URL("./manifests/aivideosugc-blog-copy-cleanup-2026-11-30.json", import.meta.url);
const siteId = assertAllowedSite("site_aidreamcapes");
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
const confirmed = hasArgument(`--confirm=${CONFIRM_NAME}`);
assertDatabaseTarget({ expectedTarget: target, requireProductionConfirmation: apply, productionConfirmed: confirmed });
if (apply && target === "production") assert(confirmed, `Production update requires --confirm=${CONFIRM_NAME}`);

function stable(value) {
  if (value === undefined) return "undefined";
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
}
const hash = (value) => crypto.createHash("sha256").update(stable(value)).digest("hex");

const EDITS = {
  "/blog/performance-marketing-in-motion-ai-ugc-video-ads-for-sports-and-gym-equipment": [
    {
      where: "section",
      old: "By using the AI Video Generator, brands can choose specific scenes and assemble the perfect video for each scenario. This allows you to A/B test different contexts and see which one drives the highest conversion rate, all using a single [URL to video ad generator](/ai-video-generation/url-to-video).",
      new: "Put a home-gym angle next to a commercial-floor angle and compare them without booking another shoot. Whichever version holds attention past the third second is the one worth putting budget behind, all from the same [URL to video ad generator](/ai-video-generation/url-to-video)."
    },
    {
      where: "section",
      old: "The cost of a professional sports shoot can be prohibitive. AIVideosUGC delivers HD, watermark-free videos at a fraction of the cost.",
      new: "A crewed sports shoot means athletes, lighting, and a location that has to look like a working gym. AIVideosUGC returns HD, watermark-free clips for a fraction of that day rate."
    },
    {
      where: "faq",
      old: "No subscription is required. AIVideosUGC provides a highly cost-effective alternative to traditional video production.",
      new: "No subscription is required. You pay per video, so a fitness brand can test equipment angles without committing to a production retainer."
    }
  ],
  "/blog/marketing-to-pet-parents-ai-ugc-video-ads-for-pet-food-toys-and-accessories": [
    {
      where: "section",
      old: "How does AI handle pet products? Let's look at the Image to Video workflow.",
      new: "How does AI handle pet products? Start with the Image to Video workflow."
    }
  ],
  "/blog/step-into-motion-ai-ugc-video-ads-for-sneakers-boots-and-performance-footwear": [
    {
      where: "section",
      old: "Whether you sell on Shopify, Amazon, or your own website, video on the product page can significantly increase conversion rates. A [URL to video ad generator](/ai-video-generation/url-to-video) makes it affordable to create videos for your entire catalog. AIVideosUGC delivers HD, watermark-free videos at a fraction of traditional production costs, with no subscription required. It is a scalable, efficient solution for footwear brands looking to boost engagement and sales.",
      new: "Whether you sell on Shopify, Amazon, or your own website, video on the product page lifts conversion because it answers fit and movement questions a still cannot. A [URL to video ad generator](/ai-video-generation/url-to-video) makes it affordable to cover the whole catalogue. The clips are HD and watermark-free, priced per video rather than by retainer, which keeps a footwear line affordable to refresh every season."
    },
    {
      where: "faq",
      old: "Yes, the HD, watermark-free videos are optimized for all social media platforms, including Instagram Reels and TikTok.",
      new: "Yes. The clips are HD and watermark-free, and the vertical 9:16 output suits Reels, TikTok, and Shorts without re-editing."
    },
    {
      where: "faq",
      old: "Absolutely. You can generate multiple variants using different AI presenters, scripts, and scene descriptions to see what resonates best.",
      new: "Yes. Change the presenter, the surface, or the scene description and generate another cut from the same product page, then keep the version that holds attention."
    }
  ]
};

const db = new PrismaClient();
try {
  const plans = [];
  const baseParts = [];
  for (const [slug, edits] of Object.entries(EDITS)) {
    const row = await db.livePage.findFirst({ where: { siteId, slug }, select: { id: true, contentJson: true, updatedAt: true } });
    assert(row, `${slug} is missing.`);
    const next = structuredClone(row.contentJson);
    const data = next.sections.v2_main.settings.data;
    const applied = [];
    for (const edit of edits) {
      let hit = false;
      if (edit.where === "section") {
        for (const section of data.sections) {
          for (const block of section.blocks) {
            if (block.kind === "p" && block.text.includes(edit.old)) {
              assert.equal(block.text.split(edit.old).length, 2, `Ambiguous match in ${slug}: ${edit.old.slice(0, 50)}`);
              block.text = block.text.replace(edit.old, edit.new);
              hit = true;
            }
          }
        }
      } else {
        for (const item of data.faq) {
          if (item.answer.includes(edit.old)) {
            assert.equal(item.answer.split(edit.old).length, 2, `Ambiguous FAQ match in ${slug}: ${edit.old.slice(0, 50)}`);
            item.answer = item.answer.replace(edit.old, edit.new);
            hit = true;
          }
        }
      }
      assert(hit, `Exact match not found in ${slug}: ${edit.old.slice(0, 60)}`);
      applied.push({ where: edit.where, old: edit.old, new: edit.new });
    }
    plans.push({ slug, id: row.id, updatedAt: row.updatedAt, next, edits: applied });
    baseParts.push(`${slug}:${hash(row.contentJson)}`);
  }
  const baseHash = crypto.createHash("sha256").update(baseParts.sort().join("\n")).digest("hex");
  console.log(JSON.stringify({ ok: true, mode: apply ? "applied" : "plan", target, confirm: CONFIRM_NAME, pages: plans.length, edits: plans.reduce((n, p) => n + p.edits.length, 0), baseHash }, null, 2));

  if (apply) {
    const provided = argumentValue("--base-hash");
    if (provided) assert.equal(baseHash, provided, "Content changed since the reviewed dry run.");
    for (const plan of plans) {
      const update = await db.livePage.updateMany({ where: { id: plan.id, siteId, slug: plan.slug, updatedAt: plan.updatedAt }, data: { contentJson: plan.next } });
      assert.equal(update.count, 1, `Row changed during apply: ${plan.slug}`);
    }
    const readback = await db.livePage.findMany({ where: { siteId, slug: { in: plans.map((p) => p.slug) } }, select: { slug: true, contentJson: true } });
    for (const row of readback) {
      const plan = plans.find((p) => p.slug === row.slug);
      assert.equal(hash(row.contentJson), hash(plan.next), `Readback mismatch: ${row.slug}`);
    }
    fs.mkdirSync(new URL("./manifests/", import.meta.url), { recursive: true });
    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify({ date: "2026-11-30", siteId, target, mode: "applied", baseHash, entries: plans.map((p) => ({ slug: p.slug, edits: p.edits })) }, null, 2)}\n`);
    console.log(JSON.stringify({ ok: true, applied: true, verified: readback.length }, null, 2));
  }
} finally {
  await db.$disconnect();
}
