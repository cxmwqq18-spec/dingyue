#!/usr/bin/env node
// AIVideosUGC blog articles with author bylines — 2026-11-29.
// Adds three owner-provided industry articles to site_aidreamcapes. The header
// carries the topic tags, the author and the publish date; the article ends
// with a FAQ, an author card and previous/next links. Authors are assigned from
// the About Us team with a stable hash so re-runs keep the same person.
//
//   dry run:  node scripts/apply-aivideosugc-blog-authors-2026-11-29.mjs --target=local
//   apply:    node scripts/apply-aivideosugc-blog-authors-2026-11-29.mjs --target=production --apply --confirm=aivideosugc-blog-authors-2026-11-29
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";
import { APPLY_DATE, APPLY_DATETIME, ARTICLES } from "./lib/aivideosugc-blog-authors-2026-11-29.mjs";

const CONFIRM_NAME = "aivideosugc-blog-authors-2026-11-29";
const MANIFEST_PATH = new URL(`./manifests/aivideosugc-blog-authors-${APPLY_DATE}.json`, import.meta.url);
const BLOG_HUB_SLUG = "/blog";
const ABOUT_SLUG = "/about-us";
const ORIGIN = "https://www.aivideosugc.com";
const siteId = assertAllowedSite("site_aidreamcapes");
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
const confirmed = hasArgument(`--confirm=${CONFIRM_NAME}`);
assertDatabaseTarget({ expectedTarget: target, requireProductionConfirmation: apply, productionConfirmed: confirmed });
if (apply && target === "production") assert(confirmed, `Production update requires --confirm=${CONFIRM_NAME}`);

function stable(value) {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
}
const hash = (value) => crypto.createHash("sha256").update(stable(value)).digest("hex");
const slugHash = (value) => crypto.createHash("sha256").update(value).digest("hex");

function assertDocumentData(article) {
  const data = article.data;
  assert.match(article.slug, /^\/blog\/[a-z0-9-]+$/, `Article slug must be a /blog/ path: ${article.slug}`);
  assert.equal(article.pageType, "article", `Article pageType must be article: ${article.slug}`);
  assert.ok(data?.h1 && data?.variant, `Article ${article.slug} is missing its document data.`);
  assert.ok(Array.isArray(data.sections) && data.sections.length >= 3 && data.sections.length <= 4, `Article ${article.slug} must have three or four sections.`);
  assert.ok(article.cover?.src && article.cover?.alt, `Article ${article.slug} needs a cover with src and alt.`);
  assert.equal(article.card?.href, article.slug, `Hub card must point at ${article.slug}.`);
  assert.ok(Array.isArray(data.faq) && data.faq.length >= 4 && data.faq.length <= 6, `Article ${article.slug} must carry four to six FAQ entries.`);
  assert.ok(Array.isArray(article.tags) && article.tags.length >= 1, `Article ${article.slug} needs at least one tag.`);
  assert.match(article.publishedAt ?? "", /^\d{4}-\d{2}-\d{2}$/, `Article ${article.slug} needs a publish date.`);
  const videoBlocks = data.sections.flatMap((section) => section.blocks).filter((block) => block.kind === "video");
  assert.equal(videoBlocks.length, 1, `Article ${article.slug} must embed exactly one video.`);
  for (const section of data.sections) {
    assert.ok(section.h2, `Article ${article.slug} has a section without a heading.`);
    assert.ok(Array.isArray(section.blocks) && section.blocks.length, `Section "${section.h2}" has no blocks.`);
  }
}

/** Writing team from the About Us page: leadership + specialists. */
function writingTeam(aboutContent) {
  const groups = aboutContent?.sections?.v2_main?.settings?.data?.team?.groups ?? [];
  const members = groups
    .filter((group) => group?.kind === "leadership" || group?.kind === "specialists")
    .flatMap((group) => group.members ?? [])
    .filter((member) => member?.name && member?.bio && member?.photo);
  assert.ok(members.length >= 3, "About Us writing team is missing.");
  return members.sort((a, b) => a.name.localeCompare(b.name));
}

function authorFor(slug, members, taken) {
  for (let salt = 0; salt < 50; salt += 1) {
    const index = Number.parseInt(slugHash(`${slug}:${salt}`).slice(0, 8), 16) % members.length;
    const member = members[index];
    if (!taken.has(member.name) || taken.size >= members.length) {
      taken.add(member.name);
      return {
        name: member.name,
        role: member.role,
        bio: member.bio,
        photo: member.photo,
        ...(member.width ? { width: member.width } : {}),
        ...(member.height ? { height: member.height } : {}),
        ...(member.photoAlt ? { photoAlt: member.photoAlt } : {}),
        ...(member.linkedin ? { linkedin: member.linkedin } : {}),
        profileHref: `${ABOUT_SLUG}#team`
      };
    }
  }
  throw new Error(`Could not assign a unique author for ${slug}`);
}

function personNode(author, canonical) {
  return {
    "@type": "Person",
    "@id": `${canonical}#author`,
    name: author.name,
    jobTitle: author.role,
    description: author.bio,
    image: `${ORIGIN}${author.photo}`,
    url: `${ORIGIN}${ABOUT_SLUG}`,
    ...(author.linkedin ? { sameAs: [author.linkedin] } : {})
  };
}

function faqPageNode(article, canonical) {
  return {
    "@type": "FAQPage",
    "@id": `${canonical}#faq`,
    url: canonical,
    name: `${article.data.h1} — Frequently Asked Questions`,
    inLanguage: "en",
    isPartOf: { "@id": canonical },
    about: { "@id": canonical },
    mainEntity: article.data.faq.map((item, index) => ({
      "@type": "Question",
      "@id": `${canonical}#faq-${index + 1}`,
      name: item.question,
      acceptedAnswer: { "@type": "Answer", "@id": `${canonical}#faq-${index + 1}-answer`, text: item.answer }
    }))
  };
}

function contentJsonFor(article, organization, author, prev, next) {
  const description = article.seoDescription;
  const canonical = `${ORIGIN}${article.slug}`;
  const graph = [];
  if (organization) graph.push(organization);
  graph.push({
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${ORIGIN}/` },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${ORIGIN}/blog` },
      { "@type": "ListItem", position: 3, name: article.data.h1, item: canonical }
    ]
  });
  graph.push(personNode(author, canonical));
  graph.push({
    "@type": "BlogPosting",
    "@id": canonical,
    image: article.cover.src,
    author: { "@id": `${canonical}#author` },
    publisher: organization?.["@id"] ? { "@id": organization["@id"] } : { "@id": `${ORIGIN}/#organization` },
    inLanguage: "en",
    headline: article.data.h1,
    description,
    dateModified: APPLY_DATETIME,
    datePublished: `${article.publishedAt}T00:00:00Z`,
    articleSection: article.tags[0],
    keywords: [article.tags.join(", "), article.keywords].join(", "),
    mainEntityOfPage: canonical,
    url: canonical
  });
  graph.push(faqPageNode(article, canonical));
  return {
    version: 2,
    pageType: "article",
    sectionsOrder: ["v2_main"],
    contentContract: {
      seoSource: "LivePage.contentJson",
      mediaSource: "LivePage.contentJson",
      sourceRevision: "aidreamcapes-site-v2"
    },
    mediaManifest: [article.cover, { src: author.photo, alt: author.photoAlt ?? author.name, width: author.width, height: author.height }],
    seo: {
      index: true,
      title: article.seoTitle,
      description,
      keywords: article.keywords,
      primaryKeyword: article.keywords.split(",")[0].trim(),
      canonical,
      canonicalPath: article.slug,
      ogImage: article.cover.src,
      ogImageAlt: article.cover.alt,
      robots: { index: true, follow: true, maxImagePreview: "large" },
      twitterDescription: description,
      articleSection: article.tags[0],
      jsonLd: { "@graph": graph }
    },
    sections: {
      v2_main: {
        type: "aidreamcapes_v2_page",
        blocks: [],
        settings: {
          layout: "blog-document",
          data: {
            ...article.data,
            cover: article.cover,
            tags: article.tags,
            publishedAt: article.publishedAt,
            author,
            ...(prev ? { prev } : {}),
            ...(next ? { next } : {})
          }
        }
      }
    }
  };
}

for (const article of ARTICLES) assertDocumentData(article);

const db = new PrismaClient();
try {
  const [hubRow, aboutRow] = await Promise.all([
    db.livePage.findFirst({ where: { siteId, slug: BLOG_HUB_SLUG }, select: { id: true, contentJson: true, updatedAt: true } }),
    db.livePage.findFirst({ where: { siteId, slug: ABOUT_SLUG }, select: { contentJson: true } })
  ]);
  assert(hubRow, `Blog hub row ${BLOG_HUB_SLUG} does not exist on ${target}.`);
  assert(aboutRow, `About row ${ABOUT_SLUG} does not exist on ${target}.`);
  const hubData = hubRow.contentJson.sections?.v2_main?.settings?.data;
  assert(Array.isArray(hubData?.articles), "Blog hub articles list is missing.");
  const hubGraph = hubRow.contentJson.seo?.jsonLd?.["@graph"];
  const organization = Array.isArray(hubGraph) ? hubGraph.find((node) => node?.["@type"] === "Organization") : undefined;
  const team = writingTeam(aboutRow.contentJson);

  const existingSlugs = new Set(hubData.articles.map((card) => card?.href));
  for (const article of ARTICLES) {
    assert.ok(!existingSlugs.has(article.slug), `${article.slug} already exists in the blog hub; this script only adds new articles.`);
  }

  const taken = new Set();
  const plans = ARTICLES.map((article) => ({ article, author: authorFor(article.slug, team, taken) }));

  const finalOrder = [...hubData.articles.map((card) => ({ href: card.href, title: card.title })), ...plans.map((plan) => ({ href: plan.article.slug, title: plan.article.title }))];
  const plansWithNeighbors = plans.map((plan) => {
    const index = finalOrder.findIndex((entry) => entry.href === plan.article.slug);
    const prev = index > 0 ? finalOrder[index - 1] : undefined;
    const next = index >= 0 && index < finalOrder.length - 1 ? finalOrder[index + 1] : undefined;
    return {
      ...plan,
      prev,
      next,
      nextContentJson: contentJsonFor(plan.article, organization, plan.author, prev, next)
    };
  });

  const nextHub = structuredClone(hubRow.contentJson);
  const nextHubData = nextHub.sections.v2_main.settings.data;
  for (const plan of plansWithNeighbors) {
    const index = nextHubData.articles.findIndex((card) => card?.href === plan.article.slug);
    if (index >= 0) nextHubData.articles[index] = plan.article.card;
    else nextHubData.articles.push(plan.article.card);
  }

  const hubBaseHash = hash(hubRow.contentJson);
  const hubNextHash = hash(nextHub);
  const plan = {
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    siteId,
    confirm: CONFIRM_NAME,
    hub: { slug: BLOG_HUB_SLUG, action: hash(nextHub) === hash(hubRow.contentJson) ? "unchanged" : "update", baseHash: hubBaseHash, nextHash: hubNextHash },
    articles: plansWithNeighbors.map((item) => ({
      slug: item.article.slug,
      rowId: item.article.id,
      author: { name: item.author.name, role: item.author.role },
      publishedAt: item.article.publishedAt,
      prev: item.prev?.title,
      next: item.next?.title,
      nextHash: hash(item.nextContentJson)
    }))
  };

  if (apply) {
    const providedHub = argumentValue("--base-hash-hub");
    if (providedHub) assert.equal(hubBaseHash, providedHub, "Blog hub changed since the reviewed dry run; refusing to apply.");
    for (const item of plansWithNeighbors) {
      const existing = await db.livePage.findFirst({ where: { siteId, slug: item.article.slug }, select: { id: true } });
      assert.ok(!existing, `${item.article.slug} was created after the plan; refusing to apply.`);
      await db.livePage.create({
        data: {
          id: item.article.id,
          siteId,
          pageType: item.article.pageType,
          templateKey: null,
          slug: item.article.slug,
          title: item.article.title,
          contentJson: item.nextContentJson
        }
      });
    }
    const update = await db.livePage.updateMany({
      where: { id: hubRow.id, siteId, slug: BLOG_HUB_SLUG, updatedAt: hubRow.updatedAt },
      data: { contentJson: nextHub }
    });
    assert.equal(update.count, 1, "Blog hub row changed during apply.");

    const readback = await db.livePage.findMany({
      where: { siteId, slug: { in: [BLOG_HUB_SLUG, ...ARTICLES.map((article) => article.slug)] } },
      select: { slug: true, contentJson: true }
    });
    const bySlug = new Map(readback.map((row) => [row.slug, row.contentJson]));
    for (const item of plansWithNeighbors) {
      assert.equal(hash(bySlug.get(item.article.slug)), hash(item.nextContentJson), `Readback mismatch on ${item.article.slug}`);
    }
    assert.equal(hash(bySlug.get(BLOG_HUB_SLUG)), hash(nextHub), "Readback mismatch on the blog hub.");
    plan.applied = true;
  }

  fs.mkdirSync(new URL("./manifests/", import.meta.url), { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify({
    date: APPLY_DATE,
    siteId,
    target,
    mode: plan.mode,
    slugs: ARTICLES.map((article) => article.slug),
    hub: plan.hub,
    articles: plan.articles,
    note: "Content-only addition. Every article carries tags, the author, the publish date, the author card and previous/next links. Rollback: delete the three LivePage rows and remove their hub cards."
  }, null, 2)}\n`);
  plan.manifest = MANIFEST_PATH.pathname;
  console.log(JSON.stringify(plan, null, 2));
} finally {
  await db.$disconnect();
}
