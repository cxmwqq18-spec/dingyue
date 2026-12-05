#!/usr/bin/env node
// AIVideosUGC "AI UGC limits" series — 2026-12-02.
// Publishes four owner-provided articles, appends their hub cards and keeps the
// previous/next loop closed: the batch follows the current last article and the
// new last links back to the first blog page.
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";
import { APPLY_DATE, APPLY_DATETIME, ARTICLES } from "./lib/aivideosugc-blog-limits-5-2026-12-05.mjs";

const CONFIRM_NAME = "aivideosugc-blog-limits-5-2026-12-05";
const MANIFEST_PATH = new URL(`./manifests/aivideosugc-blog-limits-5-${APPLY_DATE}.json`, import.meta.url);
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
const slugHash = (value) => crypto.createHash("sha256").update(value).digest("hex");

for (const article of ARTICLES) {
  assert.match(article.slug, /^\/blog\/[a-z0-9-]+$/);
  assert.ok(article.data.sections.length >= 4 && article.data.sections.length <= 5, `${article.slug} needs four or five sections`);
  assert.ok(article.data.faq.length >= 4 && article.data.faq.length <= 8, `${article.slug} FAQ count`);
  assert.equal(article.data.sections.flatMap((s) => s.blocks).filter((b) => b.kind === "video").length, 1, `${article.slug} video count`);
  assert.ok(article.tags?.length >= 2, `${article.slug} tags`);
  assert.ok(article.cover?.src && article.cover?.alt, `${article.slug} cover`);
}

const db = new PrismaClient();
try {
  const [hubRow, aboutRow, blogRows] = await Promise.all([
    db.livePage.findFirst({ where: { siteId, slug: BLOG_HUB_SLUG }, select: { id: true, contentJson: true, updatedAt: true } }),
    db.livePage.findFirst({ where: { siteId, slug: ABOUT_SLUG }, select: { contentJson: true } }),
    db.livePage.findMany({ where: { siteId, slug: { startsWith: "/blog/" } }, select: { id: true, slug: true, contentJson: true, updatedAt: true } })
  ]);
  assert(hubRow && aboutRow, "Blog hub or About page is missing.");
  const cards = hubRow.contentJson.sections.v2_main.settings.data.articles;
  assert(Array.isArray(cards) && cards.length >= 2, "Blog hub cards are missing.");
  const firstCard = cards[0];
  const lastCard = cards[cards.length - 1];
  for (const article of ARTICLES) {
    assert.ok(!cards.some((card) => card?.href === article.slug), `${article.slug} already exists in the hub.`);
  }

  const team = (aboutRow.contentJson.sections.v2_main.settings.data.team.groups || [])
    .filter((g) => g.kind === "leadership" || g.kind === "specialists")
    .flatMap((g) => g.members || [])
    .filter((m) => m.name && m.bio && m.photo)
    .sort((a, b) => a.name.localeCompare(b.name));
  assert(team.length >= 3, "About Us writing team is missing.");
  const counts = new Map();
  for (const row of blogRows) {
    const name = row.contentJson?.sections?.v2_main?.settings?.data?.author?.name;
    if (name) counts.set(name, (counts.get(name) || 0) + 1);
  }
  const batchUsed = new Set();
  const assignAuthor = (slug) => {
    const min = Math.min(...team.map((m) => counts.get(m.name) || 0));
    const least = team.filter((m) => (counts.get(m.name) || 0) === min);
    const pool = least.filter((m) => !batchUsed.has(m.name)).length
      ? least.filter((m) => !batchUsed.has(m.name))
      : least;
    const pick = pool[Number.parseInt(slugHash(slug).slice(0, 8), 16) % pool.length];
    counts.set(pick.name, (counts.get(pick.name) || 0) + 1);
    batchUsed.add(pick.name);
    return {
      name: pick.name,
      role: pick.role,
      bio: pick.bio,
      photo: pick.photo,
      ...(pick.width ? { width: pick.width } : {}),
      ...(pick.height ? { height: pick.height } : {}),
      ...(pick.photoAlt ? { photoAlt: pick.photoAlt } : {}),
      ...(pick.linkedin ? { linkedin: pick.linkedin } : {}),
      profileHref: `${ABOUT_SLUG}#team`
    };
  };

  const plans = ARTICLES.map((article) => ({ article, author: assignAuthor(article.slug) }));
  const fullOrder = [
    ...cards.map((card) => ({ href: card.href, title: card.title })),
    ...plans.map((p) => ({ href: p.article.slug, title: p.article.data.h1 }))
  ];
  const firstEntry = fullOrder[0];
  const neighborAt = (href) => {
    const i = fullOrder.findIndex((e) => e.href === href);
    return {
      prev: fullOrder[(i - 1 + fullOrder.length) % fullOrder.length],
      next: fullOrder[(i + 1) % fullOrder.length]
    };
  };

  const organization = hubRow.contentJson.seo?.jsonLd?.["@graph"]?.find((n) => n?.["@type"] === "Organization");
  const contentJsonFor = (item, author, prev, next) => {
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

  const plannedArticles = plans.map((p) => {
    const { prev, next } = neighborAt(p.article.slug);
    return { ...p, prev, next, contentJson: contentJsonFor(p.article, p.author, prev, next) };
  });

  const firstRow = blogRows.find((r) => r.slug === firstCard.href);
  const lastRow = blogRows.find((r) => r.slug === lastCard.href);
  assert(firstRow && lastRow, "First or last blog row is missing.");
  const firstNext = structuredClone(firstRow.contentJson);
  firstNext.sections.v2_main.settings.data.prev = { href: plannedArticles.at(-1).article.slug, title: plannedArticles.at(-1).article.data.h1 };
  const lastNext = structuredClone(lastRow.contentJson);
  lastNext.sections.v2_main.settings.data.next = { href: plannedArticles[0].article.slug, title: plannedArticles[0].article.data.h1 };

  const nextHub = structuredClone(hubRow.contentJson);
  for (const p of plannedArticles) nextHub.sections.v2_main.settings.data.articles.push(p.article.card);

  const base = {
    hub: hash(hubRow.contentJson),
    first: hash(firstRow.contentJson),
    last: hash(lastRow.contentJson)
  };
  const baseHash = hash(base);

  const plan = {
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    confirm: CONFIRM_NAME,
    articles: plannedArticles.map((p) => ({ slug: p.article.slug, author: p.author.name, prev: p.prev.title, next: p.next.title, faq: p.article.data.faq.length })),
    hub: { cards: cards.length + plannedArticles.length, baseHash: base.hub },
    loop: { first: firstCard.href, last: lastCard.href },
    baseHash
  };
  console.log(JSON.stringify(plan, null, 2));

  if (apply) {
    const provided = argumentValue("--base-hash");
    if (provided) assert.equal(baseHash, provided, "Blog archive changed since the reviewed dry run.");
    const hubUpdate = await db.livePage.updateMany({ where: { id: hubRow.id, siteId, slug: BLOG_HUB_SLUG, updatedAt: hubRow.updatedAt }, data: { contentJson: nextHub } });
    assert.equal(hubUpdate.count, 1, "Hub changed during apply.");
    const firstUpdate = await db.livePage.updateMany({ where: { id: firstRow.id, siteId, slug: firstCard.href, updatedAt: firstRow.updatedAt }, data: { contentJson: firstNext } });
    assert.equal(firstUpdate.count, 1, "First article update failed.");
    const lastUpdate = await db.livePage.updateMany({ where: { id: lastRow.id, siteId, slug: lastCard.href, updatedAt: lastRow.updatedAt }, data: { contentJson: lastNext } });
    assert.equal(lastUpdate.count, 1, "Last article update failed.");
    for (const p of plannedArticles) {
      await db.livePage.create({
        data: { id: p.article.id, siteId, pageType: p.article.pageType, templateKey: null, slug: p.article.slug, title: p.article.title, contentJson: p.contentJson }
      });
    }
    const readback = await db.livePage.findMany({ where: { siteId, slug: { in: [BLOG_HUB_SLUG, firstCard.href, lastCard.href, ...plannedArticles.map((p) => p.article.slug)] } }, select: { slug: true, contentJson: true } });
    const by = new Map(readback.map((r) => [r.slug, r.contentJson]));
    assert.equal(hash(by.get(BLOG_HUB_SLUG)), hash(nextHub), "Hub readback mismatch.");
    assert.equal(hash(by.get(firstCard.href)), hash(firstNext), "First readback mismatch.");
    assert.equal(hash(by.get(lastCard.href)), hash(lastNext), "Last readback mismatch.");
    for (const p of plannedArticles) assert.equal(hash(by.get(p.article.slug)), hash(p.contentJson), `Readback mismatch: ${p.article.slug}`);
    fs.mkdirSync(new URL("./manifests/", import.meta.url), { recursive: true });
    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify({
      date: APPLY_DATE,
      siteId,
      target,
      mode: "applied",
      baseHash,
      slugs: plannedArticles.map((p) => p.article.slug),
      loopBefore: { first: firstCard.href, last: lastCard.href },
      note: "Content-only addition. Rollback: delete the four rows, remove their hub cards, restore the previous last article's next and the first article's prev."
    }, null, 2)}\n`);
    console.log(JSON.stringify({ ok: true, applied: true, created: plannedArticles.length, verified: readback.length }, null, 2));
  }
} finally {
  await db.$disconnect();
}
