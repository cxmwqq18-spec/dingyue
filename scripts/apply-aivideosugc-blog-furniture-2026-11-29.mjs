#!/usr/bin/env node
// AIVideosUGC furniture and decor article — 2026-11-29.
// Adds the missing fourth article of the industry batch. The owner-provided
// source file for this topic contained the electronics article, so this body
// copy was written for the furniture brief and approved before publication.
// The article carries tags, author, publish date, the author card and
// previous/next links; the previous article's "next" link is patched so the
// chain stays continuous.
//
//   dry run:  node scripts/apply-aivideosugc-blog-furniture-2026-11-29.mjs --target=local
//   apply:    node scripts/apply-aivideosugc-blog-furniture-2026-11-29.mjs --target=production --apply --confirm=aivideosugc-blog-furniture-2026-11-29
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";
import { APPLY_DATE, APPLY_DATETIME, ARTICLES } from "./lib/aivideosugc-blog-furniture-2026-11-29.mjs";

const CONFIRM_NAME = "aivideosugc-blog-furniture-2026-11-29";
const MANIFEST_PATH = new URL(`./manifests/aivideosugc-blog-furniture-${APPLY_DATE}.json`, import.meta.url);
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

const article = ARTICLES[0];
assert.equal(ARTICLES.length, 1, "This script publishes exactly one article.");
assert.match(article.slug, /^\/blog\/[a-z0-9-]+$/);
assert.ok(article.data.sections.length === 4 && article.data.faq.length === 5);
assert.ok(article.cover?.src && article.cover?.alt);

function writingTeam(aboutContent) {
  const groups = aboutContent?.sections?.v2_main?.settings?.data?.team?.groups ?? [];
  const members = groups
    .filter((group) => group?.kind === "leadership" || group?.kind === "specialists")
    .flatMap((group) => group.members ?? [])
    .filter((member) => member?.name && member?.bio && member?.photo);
  assert.ok(members.length >= 3, "About Us writing team is missing.");
  return members.sort((a, b) => a.name.localeCompare(b.name));
}

function pickAuthor(slug, members, used) {
  const fresh = members.filter((member) => !used.has(member.name));
  const pool = fresh.length ? fresh : members;
  for (let salt = 0; salt < 50; salt += 1) {
    const index = Number.parseInt(slugHash(`${slug}:${salt}`).slice(0, 8), 16) % pool.length;
    const member = pool[index];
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
  throw new Error("Could not pick an author");
}

function faqPageNode(item, canonical) {
  return {
    "@type": "FAQPage",
    "@id": `${canonical}#faq`,
    url: canonical,
    name: `${item.data.h1} — Frequently Asked Questions`,
    inLanguage: "en",
    isPartOf: { "@id": canonical },
    about: { "@id": canonical },
    mainEntity: item.data.faq.map((entry, index) => ({
      "@type": "Question",
      "@id": `${canonical}#faq-${index + 1}`,
      name: entry.question,
      acceptedAnswer: { "@type": "Answer", "@id": `${canonical}#faq-${index + 1}-answer`, text: entry.answer }
    }))
  };
}

function contentJsonFor(item, organization, author, prev, next) {
  const canonical = `${ORIGIN}${item.slug}`;
  const graph = [];
  if (organization) graph.push(organization);
  graph.push({
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${ORIGIN}/` },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${ORIGIN}/blog` },
      { "@type": "ListItem", position: 3, name: item.data.h1, item: canonical }
    ]
  });
  graph.push({
    "@type": "Person",
    "@id": `${canonical}#author`,
    name: author.name,
    jobTitle: author.role,
    description: author.bio,
    image: `${ORIGIN}${author.photo}`,
    url: `${ORIGIN}${ABOUT_SLUG}`,
    ...(author.linkedin ? { sameAs: [author.linkedin] } : {})
  });
  graph.push({
    "@type": "BlogPosting",
    "@id": canonical,
    image: item.cover.src,
    author: { "@id": `${canonical}#author` },
    publisher: organization?.["@id"] ? { "@id": organization["@id"] } : { "@id": `${ORIGIN}/#organization` },
    inLanguage: "en",
    headline: item.data.h1,
    description: item.seoDescription,
    dateModified: APPLY_DATETIME,
    datePublished: `${item.publishedAt}T00:00:00Z`,
    articleSection: item.tags[0],
    keywords: [item.tags.join(", "), item.keywords].join(", "),
    mainEntityOfPage: canonical,
    url: canonical
  });
  graph.push(faqPageNode(item, canonical));
  return {
    version: 2,
    pageType: "article",
    sectionsOrder: ["v2_main"],
    contentContract: { seoSource: "LivePage.contentJson", mediaSource: "LivePage.contentJson", sourceRevision: "aidreamcapes-site-v2" },
    mediaManifest: [
      item.cover,
      { src: author.photo, alt: author.photoAlt ?? author.name, width: author.width, height: author.height }
    ],
    seo: {
      index: true,
      title: item.seoTitle,
      description: item.seoDescription,
      keywords: item.keywords,
      primaryKeyword: item.keywords.split(",")[0].trim(),
      canonical,
      canonicalPath: item.slug,
      ogImage: item.cover.src,
      ogImageAlt: item.cover.alt,
      robots: { index: true, follow: true, maxImagePreview: "large" },
      twitterDescription: item.seoDescription,
      articleSection: item.tags[0],
      jsonLd: { "@graph": graph }
    },
    sections: {
      v2_main: {
        type: "aidreamcapes_v2_page",
        blocks: [],
        settings: {
          layout: "blog-document",
          data: {
            ...item.data,
            cover: item.cover,
            tags: item.tags,
            publishedAt: item.publishedAt,
            author,
            ...(prev ? { prev } : {}),
            ...(next ? { next } : {})
          }
        }
      }
    }
  };
}

const db = new PrismaClient();
try {
  const [hubRow, aboutRow, blogRows] = await Promise.all([
    db.livePage.findFirst({ where: { siteId, slug: BLOG_HUB_SLUG }, select: { id: true, contentJson: true, updatedAt: true } }),
    db.livePage.findFirst({ where: { siteId, slug: ABOUT_SLUG }, select: { contentJson: true } }),
    db.livePage.findMany({ where: { siteId, slug: { startsWith: "/blog/" } }, select: { slug: true, contentJson: true, updatedAt: true } })
  ]);
  assert(hubRow, "Blog hub row is missing.");
  assert(aboutRow, "About row is missing.");
  const hubData = hubRow.contentJson.sections.v2_main.settings.data;
  assert(Array.isArray(hubData?.articles), "Blog hub articles list is missing.");
  assert.ok(!hubData.articles.some((card) => card?.href === article.slug), `${article.slug} is already in the hub.`);

  const used = new Set(blogRows.map((row) => row.contentJson?.sections?.v2_main?.settings?.data?.author?.name).filter(Boolean));
  const author = pickAuthor(article.slug, writingTeam(aboutRow.contentJson), used);

  const lastCard = hubData.articles[hubData.articles.length - 1];
  assert.ok(lastCard?.href, "Blog hub has no last card to link from.");
  const prev = { href: lastCard.href, title: lastCard.title };
  const nextContentJson = contentJsonFor(article, hubRow.contentJson.seo?.jsonLd?.["@graph"]?.find((node) => node?.["@type"] === "Organization"), author, prev, undefined);

  const predecessor = blogRows.find((row) => row.slug === lastCard.href);
  assert(predecessor, `Predecessor page ${lastCard.href} is missing.`);
  const predecessorData = predecessor.contentJson.sections.v2_main.settings.data;
  assert(predecessorData?.author, `Predecessor ${lastCard.href} is not a byline article; refusing to patch it.`);
  const predecessorNext = structuredClone(predecessor.contentJson);
  predecessorNext.sections.v2_main.settings.data.next = { href: article.slug, title: article.data.h1 };
  const predecessorBaseHash = hash(predecessor.contentJson);
  const predecessorNextHash = hash(predecessorNext);

  const nextHub = structuredClone(hubRow.contentJson);
  nextHub.sections.v2_main.settings.data.articles.push(article.card);
  const hubBaseHash = hash(hubRow.contentJson);
  const hubNextHash = hash(nextHub);

  const plan = {
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    siteId,
    confirm: CONFIRM_NAME,
    article: { slug: article.slug, author: { name: author.name, role: author.role }, publishedAt: article.publishedAt, prev, next: null, nextHash: hash(nextContentJson) },
    predecessor: { slug: lastCard.href, baseHash: predecessorBaseHash, nextHash: predecessorNextHash, patchedNext: article.slug },
    hub: { baseHash: hubBaseHash, nextHash: hubNextHash }
  };

  if (apply) {
    const providedHub = argumentValue("--base-hash-hub");
    if (providedHub) assert.equal(hubBaseHash, providedHub, "Blog hub changed since the reviewed dry run.");
    const providedPredecessor = argumentValue("--base-hash-predecessor");
    if (providedPredecessor) assert.equal(predecessorBaseHash, providedPredecessor, "Predecessor changed since the reviewed dry run.");

    await db.livePage.create({
      data: {
        id: article.id,
        siteId,
        pageType: article.pageType,
        templateKey: null,
        slug: article.slug,
        title: article.title,
        contentJson: nextContentJson
      }
    });
    const predUpdate = await db.livePage.updateMany({
      where: { id: predecessor.id, siteId, slug: predecessor.slug, updatedAt: predecessor.updatedAt },
      data: { contentJson: predecessorNext }
    });
    assert.equal(predUpdate.count, 1, "Predecessor changed during apply.");
    const hubUpdate = await db.livePage.updateMany({
      where: { id: hubRow.id, siteId, slug: BLOG_HUB_SLUG, updatedAt: hubRow.updatedAt },
      data: { contentJson: nextHub }
    });
    assert.equal(hubUpdate.count, 1, "Blog hub changed during apply.");

    const readback = await db.livePage.findMany({
      where: { siteId, slug: { in: [BLOG_HUB_SLUG, predecessor.slug, article.slug] } },
      select: { slug: true, contentJson: true }
    });
    const bySlug = new Map(readback.map((row) => [row.slug, row.contentJson]));
    assert.equal(hash(bySlug.get(article.slug)), hash(nextContentJson), "Readback mismatch on the new article.");
    assert.equal(hash(bySlug.get(predecessor.slug)), predecessorNextHash, "Readback mismatch on the predecessor.");
    assert.equal(hash(bySlug.get(BLOG_HUB_SLUG)), hubNextHash, "Readback mismatch on the hub.");
    plan.applied = true;
  }

  fs.mkdirSync(new URL("./manifests/", import.meta.url), { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify({
    date: APPLY_DATE,
    siteId,
    target,
    mode: plan.mode,
    ...plan,
    note: "Content-only addition. Rollback: delete the new LivePage row, remove its hub card, and delete data.next from the predecessor."
  }, null, 2)}\n`);
  plan.manifest = MANIFEST_PATH.pathname;
  console.log(JSON.stringify(plan, null, 2));
} finally {
  await db.$disconnect();
}
