#!/usr/bin/env node
// AIVideosUGC owner blog batch — 2026-12-11.
// Publishes four owner-provided articles, appends their hub display cards and
// splices them into the existing previous/next cycle directly above the current
// newest article. Content-only: no theme, navigation or code changes.
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";
import { APPLY_DATE, APPLY_DATETIME, ARTICLES } from "./lib/aivideosugc-blog-batch-2026-12-11.mjs";

const CONFIRM_NAME = "aivideosugc-blog-batch-2026-12-11";
const MANIFEST_PATH = new URL(`./manifests/aivideosugc-blog-batch-${APPLY_DATE}.json`, import.meta.url);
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
  if (value === undefined) return "undefined";
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
}
const hash = (value) => crypto.createHash("sha256").update(stable(value)).digest("hex");

for (const article of ARTICLES) {
  assert.match(article.slug, /^\/blog\/[a-z0-9-]+$/);
  assert.ok(!article.slug.startsWith("/blog/author/"), `${article.slug} must not use the author namespace`);
  assert.ok(article.data.sections.length >= 3 && article.data.sections.length <= 5, `${article.slug} needs three to five sections`);
  assert.ok(article.data.faq.length >= 4 && article.data.faq.length <= 8, `${article.slug} FAQ count`);
  assert.equal(article.data.sections.flatMap((s) => s.blocks).filter((b) => b.kind === "video").length, 0, `${article.slug} has no video block`);
  assert.ok(article.tags?.length >= 2, `${article.slug} tags`);
  assert.ok(article.cover?.src && article.cover?.alt, `${article.slug} cover`);
  assert.ok(article.authorName, `${article.slug} author`);
}

const byline = (row) => row.contentJson?.sections?.v2_main?.settings?.data ?? {};
const articleTime = (row) => {
  const data = byline(row);
  const published = Date.parse(data.publishedAt ?? data.published ?? "");
  if (Number.isFinite(published)) return published;
  return new Date(row.createdAt).getTime();
};

const db = new PrismaClient();
try {
  const [hubRow, aboutRow, blogRows] = await Promise.all([
    db.livePage.findFirst({ where: { siteId, slug: BLOG_HUB_SLUG }, select: { id: true, contentJson: true, updatedAt: true } }),
    db.livePage.findFirst({ where: { siteId, slug: ABOUT_SLUG }, select: { contentJson: true } }),
    db.livePage.findMany({
      where: { siteId, slug: { startsWith: "/blog/" } },
      select: { id: true, slug: true, contentJson: true, createdAt: true, updatedAt: true }
    })
  ]);
  assert(hubRow && aboutRow, "Blog hub or About page is missing.");
  const hubData = hubRow.contentJson.sections.v2_main.settings.data;
  const cards = hubData.articles;
  assert(Array.isArray(cards) && cards.length >= 2, "Blog hub cards are missing.");
  for (const article of ARTICLES) {
    assert.ok(!cards.some((card) => card?.href === article.slug), `${article.slug} already exists in the hub.`);
    assert.ok(!blogRows.some((row) => row.slug === article.slug), `${article.slug} already exists in LivePage.`);
  }

  const articles = blogRows
    .filter((row) => row.contentJson?.sections?.v2_main?.settings?.layout === "blog-document")
    .sort((left, right) => articleTime(right) - articleTime(left) || left.slug.localeCompare(right.slug));
  assert(articles.length >= 3, "Published document articles are missing.");
  const head = articles[0];
  const predecessor = articles.find((row) => byline(row).next?.href === head.slug);
  assert(predecessor, `The article before ${head.slug} in the previous/next cycle is missing.`);

  const team = (aboutRow.contentJson.sections.v2_main.settings.data.team.groups || [])
    .filter((g) => g.kind === "leadership" || g.kind === "specialists")
    .flatMap((g) => g.members || [])
    .filter((m) => m.name && m.bio && m.photo);
  assert(team.length >= 3, "About Us writing team is missing.");
  const authorFor = (name) => {
    const member = team.find((m) => m.name === name);
    assert(member, `Author ${name} is not part of the About Us team.`);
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
  };

  const neighbors = [
    { href: predecessor.slug, title: byline(predecessor).h1 ?? predecessor.slug },
    ...ARTICLES.map((article) => ({ href: article.slug, title: article.data.h1 })),
    { href: head.slug, title: byline(head).h1 ?? head.slug }
  ];
  const neighborAt = (href) => {
    const index = neighbors.findIndex((entry) => entry.href === href);
    return { prev: neighbors[index - 1], next: neighbors[index + 1] };
  };

  const organization = hubRow.contentJson.seo?.jsonLd?.["@graph"]?.find((n) => n?.["@type"] === "Organization");
  const contentJsonFor = (item, author) => {
    const { prev, next } = neighborAt(item.slug);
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
    graph.push({
      "@type": "FAQPage",
      "@id": `${canonical}#faq`,
      url: canonical,
      name: `${item.data.h1} — Frequently Asked Questions`,
      inLanguage: "en",
      isPartOf: { "@id": canonical },
      about: { "@id": canonical },
      mainEntity: item.data.faq.map((f, i) => ({
        "@type": "Question",
        "@id": `${canonical}#faq-${i + 1}`,
        name: f.question,
        acceptedAnswer: { "@type": "Answer", "@id": `${canonical}#faq-${i + 1}-answer`, text: f.answer }
      }))
    });
    return {
      version: 2,
      pageType: "article",
      sectionsOrder: ["v2_main"],
      contentContract: { seoSource: "LivePage.contentJson", mediaSource: "LivePage.contentJson", sourceRevision: "aidreamcapes-site-v2" },
      mediaManifest: [item.cover, { src: author.photo, alt: author.photoAlt ?? author.name, width: author.width, height: author.height }],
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
            data: { ...item.data, cover: item.cover, tags: item.tags, publishedAt: item.publishedAt, author, prev, next }
          }
        }
      }
    };
  };

  const planned = ARTICLES.map((article) => {
    const author = authorFor(article.authorName);
    return { article, author, contentJson: contentJsonFor(article, author) };
  });

  const predecessorNext = structuredClone(predecessor.contentJson);
  predecessorNext.sections.v2_main.settings.data.next = { href: planned[0].article.slug, title: planned[0].article.data.h1 };
  const headPrev = structuredClone(head.contentJson);
  headPrev.sections.v2_main.settings.data.prev = { href: planned.at(-1).article.slug, title: planned.at(-1).article.data.h1 };

  const nextHub = structuredClone(hubRow.contentJson);
  for (const item of planned) nextHub.sections.v2_main.settings.data.articles.push(item.article.card);

  const base = {
    hub: hash(hubRow.contentJson),
    predecessor: hash(predecessor.contentJson),
    head: hash(head.contentJson)
  };
  const baseHash = hash(base);

  const plan = {
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    confirm: CONFIRM_NAME,
    articles: planned.map((item) => ({
      slug: item.article.slug,
      author: item.author.name,
      publishedAt: item.article.publishedAt,
      minutes: item.article.minutes,
      faq: item.article.data.faq.length,
      prev: neighborAt(item.article.slug).prev.title,
      next: neighborAt(item.article.slug).next.title
    })),
    hub: { cards: cards.length, adding: planned.length },
    cycle: { predecessor: predecessor.slug, head: head.slug },
    baseHash
  };
  console.log(JSON.stringify(plan, null, 2));

  if (apply) {
    const provided = argumentValue("--base-hash");
    if (provided) assert.equal(baseHash, provided, "Blog archive changed since the reviewed dry run.");
    const hubUpdate = await db.livePage.updateMany({ where: { id: hubRow.id, siteId, slug: BLOG_HUB_SLUG, updatedAt: hubRow.updatedAt }, data: { contentJson: nextHub } });
    assert.equal(hubUpdate.count, 1, "Hub changed during apply.");
    const predecessorUpdate = await db.livePage.updateMany({ where: { id: predecessor.id, siteId, slug: predecessor.slug, updatedAt: predecessor.updatedAt }, data: { contentJson: predecessorNext } });
    assert.equal(predecessorUpdate.count, 1, "Predecessor update failed.");
    const headUpdate = await db.livePage.updateMany({ where: { id: head.id, siteId, slug: head.slug, updatedAt: head.updatedAt }, data: { contentJson: headPrev } });
    assert.equal(headUpdate.count, 1, "Head update failed.");
    for (const item of planned) {
      await db.livePage.create({
        data: {
          id: item.article.id,
          siteId,
          pageType: item.article.pageType,
          templateKey: null,
          slug: item.article.slug,
          title: item.article.title,
          contentJson: item.contentJson
        }
      });
    }
    const readback = await db.livePage.findMany({
      where: { siteId, slug: { in: [BLOG_HUB_SLUG, predecessor.slug, head.slug, ...planned.map((item) => item.article.slug)] } },
      select: { slug: true, contentJson: true }
    });
    const by = new Map(readback.map((row) => [row.slug, row.contentJson]));
    assert.equal(hash(by.get(BLOG_HUB_SLUG)), hash(nextHub), "Hub readback mismatch.");
    assert.equal(hash(by.get(predecessor.slug)), hash(predecessorNext), "Predecessor readback mismatch.");
    assert.equal(hash(by.get(head.slug)), hash(headPrev), "Head readback mismatch.");
    for (const item of planned) assert.equal(hash(by.get(item.article.slug)), hash(item.contentJson), `Readback mismatch: ${item.article.slug}`);
    fs.mkdirSync(new URL("./manifests/", import.meta.url), { recursive: true });
    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify({
      date: APPLY_DATE,
      siteId,
      target,
      mode: "applied",
      baseHash,
      slugs: planned.map((item) => item.article.slug),
      cycle: { predecessor: predecessor.slug, head: head.slug },
      note: "Content-only addition. Rollback: delete the four rows, remove their hub cards, restore the predecessor next and the head prev links."
    }, null, 2)}\n`);
    console.log(JSON.stringify({ ok: true, applied: true, created: planned.length, verified: readback.length }, null, 2));
  }
} finally {
  await db.$disconnect();
}
