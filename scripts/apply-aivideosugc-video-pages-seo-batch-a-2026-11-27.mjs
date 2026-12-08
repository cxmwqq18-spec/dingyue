#!/usr/bin/env node
// Batch A for the eight video tool pages: reposition the spokesperson page
// away from /ai-actors, align Text to Video with its actual story intent and
// creation route, remove the Product Video title echo from its description,
// label AI Twin as a preview, and fill the missing text/AI Twin schema.
//
// Field-level manifest against the current relational rows. Every row is
// compare-and-set on updatedAt; the complete previous contentJson is written
// to a temporary inverse file before the transaction so this can be reverted
// only while the row still matches what this manifest wrote.
//
//   dry run: node scripts/apply-aivideosugc-video-pages-seo-batch-a-2026-11-27.mjs --target=production
//   apply:   node scripts/apply-aivideosugc-video-pages-seo-batch-a-2026-11-27.mjs --target=production --apply --confirm=aivideosugc-video-pages-seo-batch-a-2026-11-27
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

const CONFIRM_NAME = "aivideosugc-video-pages-seo-batch-a-2026-11-27";
const SITE_ID = "site_aidreamcapes";
const siteId = assertAllowedSite(SITE_ID);
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
assertDatabaseTarget({
  expectedTarget: target,
  requireProductionConfirmation: apply,
  productionConfirmed: hasArgument(`--confirm=${CONFIRM_NAME}`)
});

const COPY = {
  spokesperson: {
    slug: "/ai-video-generation/spokesperson-video",
    title: "AI Spokesperson Video Generator | AIVideosUGC",
    h1: "Create Spokesperson Videos With AI Actors",
    description: "Create a spokesperson video with a realistic AI actor, your script, and a voice. Pick a presenter, generate a product ad, and download a clip you can post.",
    lead: "Pick a realistic AI actor as your spokesperson and use that face in the styles your ads need. You get more clips, and you skip the creator and the set.",
    benefitsH2: "Where a Spokesperson Video Can Run",
    stepsH2: "How to Make a Spokesperson Video in 3 Simple Steps"
  },
  text: {
    slug: "/ai-video-generation/text-to-video",
    title: "Text to Video AI Generator for Product Stories | AIVideosUGC",
    h1: "Text to Video AI Generator for Product Stories",
    description: "Turn product facts, photos and a brief into an editable product story. Refine the storyboard, generate selected shots, compare versions and review before download.",
    keywords: "text to video AI generator, text to video for product stories, AI product video, editable video storyboard, text to video storyboard",
    cta: "Start with a product brief",
    href: "/app/create/text-to-video"
  },
  product: {
    slug: "/ai-video-generation/product-video",
    description: "Turn a product link or a photo into a demo video with an AI actor, a script, and a voice. Download with no watermark and post it."
  },
  aiTwin: {
    slug: "/ai-video-generation/ai-twin",
    title: "AI Twin Preview for Brand Videos | AIVideosUGC",
    h1: "Your AI Twin for Brand Videos — Preview"
  }
};

function stable(value) {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
}
const hash = (value) => crypto.createHash("sha256").update(stable(value)).digest("hex");

function graphOf(content) {
  const graph = content?.seo?.jsonLd?.["@graph"];
  assert(Array.isArray(graph), "Page has no stored JSON-LD graph.");
  return graph;
}
function nodeOfType(graph, type) {
  return graph.find((node) => node?.["@type"] === type);
}
function setWebPage(graph, { name, description, image }) {
  const page = nodeOfType(graph, "WebPage");
  assert(page, "WebPage node missing.");
  page.name = name;
  page.description = description;
  if (!page.url) page.url = undefined;
  page.inLanguage = "en";
  page.isPartOf = { "@id": "https://www.aivideosugc.com/#website" };
  if (image && !page.primaryImageOfPage) {
    page.primaryImageOfPage = { "@type": "ImageObject", url: image };
  }
}
function setBreadcrumb(graph, slug, label) {
  const items = [
    { "@type": "ListItem", position: 1, name: "Home", item: "https://www.aivideosugc.com/" },
    { "@type": "ListItem", position: 2, name: "AI Video Generation", item: "https://www.aivideosugc.com/ai-video-generation" },
    { "@type": "ListItem", position: 3, name: label, item: `https://www.aivideosugc.com${slug}` }
  ];
  const breadcrumb = nodeOfType(graph, "BreadcrumbList");
  if (breadcrumb) breadcrumb.itemListElement = items;
  else graph.push({ "@type": "BreadcrumbList", itemListElement: items });
}
function setFaqPage(graph, cards) {
  assert(Array.isArray(cards) && cards.length > 0, "FAQ cards missing.");
  const mainEntity = cards.map((card) => ({
    "@type": "Question",
    name: card.title,
    acceptedAnswer: { "@type": "Answer", text: card.body }
  }));
  const faq = nodeOfType(graph, "FAQPage");
  if (faq) faq.mainEntity = mainEntity;
  else graph.push({ "@type": "FAQPage", mainEntity });
}

function applySpokesperson(content) {
  const data = content.sections.v2_main.settings.data;
  content.seo.title = COPY.spokesperson.title;
  content.seo.description = COPY.spokesperson.description;
  data.h1 = COPY.spokesperson.h1;
  data.lead = COPY.spokesperson.lead;
  data.benefitsH2 = COPY.spokesperson.benefitsH2;
  data.stepsH2 = COPY.spokesperson.stepsH2;
  const graph = graphOf(content);
  setWebPage(graph, {
    name: COPY.spokesperson.title,
    description: COPY.spokesperson.description,
    image: "/ai-image-generation/actors/im02-spokesperson-videos-og-r1.webp"
  });
  setBreadcrumb(graph, COPY.spokesperson.slug, "Spokesperson Video");
  const howTo = nodeOfType(graph, "HowTo");
  if (howTo) howTo.name = COPY.spokesperson.stepsH2;
  const app = nodeOfType(graph, "SoftwareApplication");
  if (app) app.description = COPY.spokesperson.description;
  return { title: COPY.spokesperson.h1, changed: ["seo.title", "seo.description", "data.h1", "data.lead", "data.benefitsH2", "data.stepsH2", "jsonLd WebPage/Breadcrumb/HowTo/SoftwareApplication"] };
}

function applyText(content) {
  const data = content.sections.v2_main.settings.data;
  content.seo.title = COPY.text.title;
  content.seo.description = COPY.text.description;
  content.seo.keywords = COPY.text.keywords;
  data.h1 = COPY.text.h1;
  data.primaryCta = COPY.text.cta;
  data.primaryHref = COPY.text.href;
  const sections = data.landingSections || [];
  const brief = sections.find((section) => section.id === "text-video-brief");
  assert(brief, "text-video-brief section missing.");
  brief.href = COPY.text.href;
  const cta = sections.find((section) => section.id === "text-video-cta");
  assert(cta, "text-video-cta section missing.");
  cta.href = COPY.text.href;
  cta.button = COPY.text.cta;
  const faqSection = sections.find((section) => section.id === "text-video-faq");
  assert(faqSection && Array.isArray(faqSection.cards), "text-video-faq cards missing.");
  const graph = graphOf(content);
  setWebPage(graph, {
    name: COPY.text.title,
    description: COPY.text.description,
    image: content.seo.ogImage || "/ai-image-generation/im01-video-hub-og-r1.webp"
  });
  setBreadcrumb(graph, COPY.text.slug, "Text to Video");
  setFaqPage(graph, faqSection.cards);
  return { title: COPY.text.title, changed: ["seo.title", "seo.description", "seo.keywords", "data.h1", "data.primaryCta", "data.primaryHref", "text-video-brief.href", "text-video-cta.href/button", "jsonLd WebPage/Breadcrumb/FAQPage"] };
}

function applyProduct(content) {
  content.seo.description = COPY.product.description;
  const graph = graphOf(content);
  const page = nodeOfType(graph, "WebPage");
  if (page) page.description = COPY.product.description;
  const app = nodeOfType(graph, "SoftwareApplication");
  if (app) app.description = COPY.product.description;
  return { changed: ["seo.description", "jsonLd WebPage/SoftwareApplication description"] };
}

function applyAiTwin(content) {
  const data = content.sections.v2_main.settings.data;
  content.seo.title = COPY.aiTwin.title;
  data.h1 = COPY.aiTwin.h1;
  const graph = graphOf(content);
  setWebPage(graph, {
    name: COPY.aiTwin.title,
    description: content.seo.description,
    image: content.seo.ogImage || "/ai-image-generation/img1-video-hub-hero-beauty-r1-640.webp"
  });
  setBreadcrumb(graph, COPY.aiTwin.slug, "AI Twin");
  return { title: COPY.aiTwin.title, changed: ["seo.title", "data.h1", "jsonLd WebPage/Breadcrumb"] };
}

const db = new PrismaClient();
try {
  const rows = await db.livePage.findMany({
    where: { siteId, slug: { in: Object.values(COPY).map((item) => item.slug) } },
    select: { id: true, slug: true, title: true, contentJson: true, updatedAt: true }
  });
  assert.equal(rows.length, 4, `Expected 4 rows, found ${rows.length}.`);
  const plans = [];
  for (const row of rows) {
    const next = structuredClone(row.contentJson);
    let result;
    if (row.slug === COPY.spokesperson.slug) result = applySpokesperson(next);
    else if (row.slug === COPY.text.slug) result = applyText(next);
    else if (row.slug === COPY.product.slug) result = applyProduct(next);
    else if (row.slug === COPY.aiTwin.slug) result = applyAiTwin(next);
    else throw new Error(`Unexpected slug ${row.slug}`);
    const nextTitle = result.title || row.title;
    const changed = hash(next) !== hash(row.contentJson) || nextTitle !== row.title;
    plans.push({
      id: row.id,
      slug: row.slug,
      beforeTitle: row.title,
      afterTitle: nextTitle,
      beforeHash: hash(row.contentJson),
      nextHash: hash(next),
      changed,
      fields: result.changed,
      next,
      updatedAt: row.updatedAt
    });
  }
  const report = {
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    siteId,
    confirm: CONFIRM_NAME,
    pages: plans.map(({ next, ...plan }) => plan)
  };
  if (!apply) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const inversePath = `/tmp/${CONFIRM_NAME}-inverse.json`;
    fs.writeFileSync(inversePath, JSON.stringify(plans.map((plan) => ({
      slug: plan.slug,
      beforeTitle: plan.beforeTitle,
      beforeContentJson: rows.find((row) => row.id === plan.id)?.contentJson,
      afterHash: plan.nextHash
    }))));
    await db.$transaction(async (tx) => {
      for (const plan of plans) {
        if (!plan.changed) continue;
        const update = await tx.livePage.updateMany({
          where: { id: plan.id, siteId, slug: plan.slug, updatedAt: plan.updatedAt },
          data: { title: plan.afterTitle, contentJson: plan.next }
        });
        assert.equal(update.count, 1, `Concurrent edit detected on ${plan.slug}; aborting.`);
      }
    });
    for (const plan of plans) {
      const readback = await db.livePage.findFirst({ where: { id: plan.id, siteId }, select: { title: true, contentJson: true } });
      assert.equal(hash(readback?.contentJson), plan.nextHash, `Readback mismatch on ${plan.slug}.`);
      assert.equal(readback?.title, plan.afterTitle, `Title readback mismatch on ${plan.slug}.`);
    }
    report.inverseFile = inversePath;
    report.applied = true;
    console.log(JSON.stringify(report, null, 2));
  }
} finally {
  await db.$disconnect();
}
