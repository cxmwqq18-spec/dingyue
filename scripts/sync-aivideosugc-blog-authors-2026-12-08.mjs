#!/usr/bin/env node
// AIVideosUGC blog author archives — 2026-12-08.
//
// Creates/updates one LivePage per author that currently holds at least one
// article at /blog/author/<slug>. The archive lists that author's articles at
// render time (the page stores no article list), so later publishes show up
// without touching this script again.
//
//   dry run:   node scripts/sync-aivideosugc-blog-authors-2026-12-08.mjs --target=local
//   apply:     node scripts/sync-aivideosugc-blog-authors-2026-12-08.mjs --target=local --apply
//   production apply additionally requires --confirm=aivideosugc-blog-authors-2026-12-08
//
// Field-level and site-scoped: only site_aidreamcapes LivePage rows are read or
// written; existing rows are compared by hash and updated with a compare-and-set
// on updatedAt. Nothing is deleted.
import crypto from "node:crypto";
import fs from "node:fs";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";
import {
  APPLY_DATE,
  AUTHOR_DIRECTORY_COPY,
  ORG_AUTHORS,
  ORIGIN,
  authorAliasKey,
  blogAuthorSlug,
  plainText
} from "./lib/aivideosugc-blog-authors-2026-12-08.mjs";

const CONFIRM_NAME = "aivideosugc-blog-authors-2026-12-08";
const MANIFEST_PATH = new URL(`./manifests/aivideosugc-blog-authors-${APPLY_DATE}.json`, import.meta.url);
const REDIRECTS_PATH = new URL("../src/lib/aidreamcapes-site-v2-redirects.json", import.meta.url);
const HUB_SLUG = "/blog";
const ABOUT_SLUG = "/about-us";
const AUTHOR_ROOT = "/blog/author";
const ARTICLE_LAYOUTS = new Set(["article", "blog-document", "blog-engineering", "blog-landing"]);
const BRAND_AUTHOR = "AIVideosUGC";

const siteId = assertAllowedSite("site_aidreamcapes");
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
const confirmed = hasArgument(`--confirm=${CONFIRM_NAME}`);
assertDatabaseTarget({ expectedTarget: target, requireProductionConfirmation: apply, productionConfirmed: confirmed });
if (apply && target === "production") assert(confirmed, `Production update requires --confirm=${CONFIRM_NAME}`);

const redirectSources = new Set(JSON.parse(fs.readFileSync(REDIRECTS_PATH, "utf8")).map(([source]) => source));

function stable(value) {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
}
const hash = (value) => crypto.createHash("sha256").update(stable(value)).digest("hex");
const truncate = (value, limit) => (value.length <= limit ? value : `${value.slice(0, limit - 1).replace(/[,.;:\s]+$/, "")}…`);

function record(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : undefined;
}
function stringValue(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
function numberValue(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function v2Section(contentJson) {
  const sections = record(contentJson?.sections);
  if (!sections) return undefined;
  const order = Array.isArray(contentJson?.sectionsOrder)
    ? contentJson.sectionsOrder
    : Object.keys(sections);
  for (const key of order) {
    const section = record(sections[key]);
    if (section?.type !== "aidreamcapes_v2_page") continue;
    const settings = record(section.settings);
    return { layout: stringValue(settings?.layout) ?? "", data: record(settings?.data) ?? {} };
  }
  return undefined;
}

function canonicalBlogPath(page, contentJson) {
  const seo = record(contentJson?.seo);
  const canonicalPath = stringValue(seo?.canonicalPath);
  if (canonicalPath?.startsWith("/blog/")) return canonicalPath.replace(/\/+$/, "");
  const canonical = stringValue(seo?.canonical);
  if (canonical) {
    try {
      const pathname = new URL(canonical).pathname.replace(/\/+$/, "");
      if (pathname.startsWith("/blog/")) return pathname;
    } catch {
      // ignore malformed canonical
    }
  }
  return page.slug.replace(/\/+$/, "");
}

function displayAuthor(data, layout) {
  const explicit = record(data.author);
  const explicitName = stringValue(explicit?.name);
  if (explicitName) return { name: explicitName, source: explicit };
  const byline = data.byline;
  const bylineRecord = record(byline);
  if (bylineRecord) {
    const name = stringValue(bylineRecord.name);
    if (name) return { name, source: bylineRecord };
  }
  const bylineText = stringValue(byline);
  if (bylineText) {
    const name = bylineText.split(/\s*(?:·|\||—)\s*/)[0]?.trim();
    if (name) return { name };
  }
  const founder = record(data.founder);
  const founderName = stringValue(founder?.name);
  if (founderName) return { name: founderName };
  if (layout === "article") return { name: BRAND_AUTHOR };
  return { name: BRAND_AUTHOR };
}

function teamMembers(aboutContent) {
  const data = v2Section(aboutContent)?.data ?? {};
  const groups = Array.isArray(data.team?.groups) ? data.team.groups : [];
  const members = groups
    .filter((group) => group?.kind === "leadership" || group?.kind === "specialists")
    .flatMap((group) => group.members ?? [])
    .filter((member) => stringValue(member?.name));
  return new Map(members.map((member) => [authorAliasKey(member.name), member]));
}

function authorPageId(slug) {
  return `aidreamcapes_v2_blog_author_${slug.replace(/-/g, "_")}`;
}

function orgDefinitionByAlias() {
  const map = new Map();
  for (const author of ORG_AUTHORS) {
    for (const alias of author.aliases) map.set(authorAliasKey(alias), author);
  }
  return map;
}

function buildAuthorProfile({ member, org, postAuthor, posts, overviewBio }) {
  const name = org?.name ?? stringValue(postAuthor?.name) ?? stringValue(member?.name) ?? BRAND_AUTHOR;
  const role = stringValue(postAuthor?.role) ?? stringValue(member?.role) ?? org?.role ?? "";
  const bio = plainText(
    stringValue(postAuthor?.bio)
      ?? stringValue(member?.bio)
      ?? org?.bio
      ?? (org?.bioSource === "overview" ? overviewBio : "")
      ?? ""
  );
  const photo = stringValue(postAuthor?.photo) ?? stringValue(member?.photo) ?? "";
  const photoAlt = stringValue(postAuthor?.photoAlt) ?? stringValue(member?.photoAlt) ?? name;
  const width = numberValue(postAuthor?.width) ?? numberValue(member?.width);
  const height = numberValue(postAuthor?.height) ?? numberValue(member?.height);
  return {
    slug: org?.slug ?? blogAuthorSlug(name),
    name,
    role,
    bio,
    photo,
    photoAlt,
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    profileHref: org?.profileHref ?? stringValue(postAuthor?.profileHref) ?? stringValue(member?.profileHref) ?? ABOUT_SLUG,
    count: posts.length
  };
}

function authorContentJson(profile, posts, organization) {
  const canonical = `${ORIGIN}${AUTHOR_ROOT}/${profile.slug}`;
  const seoTitle = `Articles by ${profile.name} | AIVideosUGC`;
  const description = truncate(
    profile.bio || `Browse every article by ${profile.name} on the AIVideosUGC blog.`,
    158
  );
  const crumbs = [
    { label: "Home", href: "/" },
    { label: "Blog", href: "/blog" },
    { label: profile.name, href: `${AUTHOR_ROOT}/${profile.slug}` }
  ];
  const graph = [];
  if (organization) graph.push(organization);
  graph.push({
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${ORIGIN}/` },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${ORIGIN}/blog` },
      { "@type": "ListItem", position: 3, name: profile.name, item: canonical }
    ]
  });
  graph.push({
    "@type": "Person",
    "@id": `${canonical}#author`,
    name: profile.name,
    ...(profile.role ? { jobTitle: profile.role } : {}),
    ...(profile.bio ? { description: profile.bio } : {}),
    ...(profile.photo ? { image: `${ORIGIN}${profile.photo}` } : {}),
    url: `${ORIGIN}${profile.profileHref || ABOUT_SLUG}`
  });
  graph.push({
    "@type": "CollectionPage",
    "@id": canonical,
    url: canonical,
    name: seoTitle,
    description,
    inLanguage: "en",
    isPartOf: { "@id": `${ORIGIN}/#website` },
    about: { "@id": `${canonical}#author` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: posts.length,
      itemListElement: posts.map((post, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: post.title,
        url: `${ORIGIN}${post.href}`
      }))
    }
  });

  const mediaManifest = profile.photo
    ? [{
        src: profile.photo,
        alt: profile.photoAlt || profile.name,
        ...(profile.width ? { width: profile.width } : {}),
        ...(profile.height ? { height: profile.height } : {})
      }]
    : [];

  return {
    version: 2,
    pageType: "blog-author",
    sectionsOrder: ["v2_main"],
    contentContract: {
      seoSource: "LivePage.contentJson",
      mediaSource: "LivePage.contentJson",
      sourceRevision: "aidreamcapes-site-v2"
    },
    mediaManifest,
    seo: {
      index: true,
      title: seoTitle,
      description,
      canonical,
      canonicalPath: `${AUTHOR_ROOT}/${profile.slug}`,
      ...(profile.photo ? { ogImage: profile.photo, ogImageAlt: profile.photoAlt || profile.name } : {}),
      robots: { index: true, follow: true, maxImagePreview: "large" },
      twitterDescription: description,
      jsonLd: { "@graph": graph }
    },
    sections: {
      v2_main: {
        type: "aidreamcapes_v2_page",
        blocks: [],
        settings: {
          layout: "index",
          data: {
            id: "blog-author",
            authorSlug: profile.slug,
            authorName: profile.name,
            authorAliases: [profile.name],
            authorRole: profile.role,
            authorBio: profile.bio,
            ...(profile.photo ? { authorPhoto: profile.photo } : {}),
            authorPhotoAlt: profile.photoAlt || profile.name,
            ...(profile.width ? { authorPhotoWidth: profile.width } : {}),
            ...(profile.height ? { authorPhotoHeight: profile.height } : {}),
            authorProfileHref: profile.profileHref || ABOUT_SLUG,
            h1: `Articles by ${profile.name}`,
            lead: profile.role,
            label: "Blog author",
            eyebrow: "Author",
            faq: [],
            articlesHeading: "All articles",
            authorsHeading: "Other authors",
            articles: [],
            breadcrumbs: crumbs
          }
        }
      }
    }
  };
}

const db = new PrismaClient();
try {
  const [pages, hubPage, aboutPage] = await Promise.all([
    db.livePage.findMany({
      where: { siteId },
      select: { id: true, slug: true, title: true, contentJson: true, updatedAt: true },
      orderBy: { slug: "asc" }
    }),
    db.livePage.findFirst({ where: { siteId, slug: HUB_SLUG }, select: { contentJson: true } }),
    db.livePage.findFirst({ where: { siteId, slug: ABOUT_SLUG }, select: { contentJson: true } })
  ]);
  assert(hubPage, `Blog hub ${HUB_SLUG} is missing on ${target}.`);

  const team = teamMembers(aboutPage?.contentJson);
  const overviewBio = plainText(v2Section(aboutPage?.contentJson)?.data?.overview)
    .replace(/^(?:quick\s+overview|overview)\s*[:—-]\s*/i, "");
  const orgByAlias = orgDefinitionByAlias();
  const brandOrg = ORG_AUTHORS.find((author) => author.slug === "aivideosugc");

  const posts = [];
  const unmatched = [];
  for (const page of pages) {
    if (!page.slug.startsWith("/blog/") || page.slug === HUB_SLUG) continue;
    if (page.slug === AUTHOR_ROOT || page.slug.startsWith(`${AUTHOR_ROOT}/`)) continue;
    if (redirectSources.has(page.slug)) continue;
    const section = v2Section(page.contentJson);
    if (!section || !ARTICLE_LAYOUTS.has(section.layout)) continue;
    const href = canonicalBlogPath(page, page.contentJson);
    if (href === HUB_SLUG || href.startsWith(`${AUTHOR_ROOT}/`)) continue;
    const author = displayAuthor(section.data, section.layout);
    const key = authorAliasKey(author.name);
    let org = orgByAlias.get(key);
    let member = team.get(key);
    if (!org && !member) {
      unmatched.push({ slug: page.slug, author: author.name });
      org = brandOrg;
    }
    const slug = org?.slug ?? blogAuthorSlug(member?.name ?? author.name);
    posts.push({
      slug: page.slug,
      href,
      title: plainText(stringValue(section.data.h1) ?? page.title),
      authorName: org?.name ?? stringValue(member?.name) ?? author.name,
      authorSlug: slug,
      org,
      member,
      authorSource: author.source
    });
  }

  const organization = (() => {
    const graph = hubPage.contentJson?.seo?.jsonLd?.["@graph"];
    return Array.isArray(graph) ? graph.find((node) => node?.["@type"] === "Organization") : undefined;
  })();

  const grouped = new Map();
  for (const post of posts) {
    const entry = grouped.get(post.authorSlug) ?? { org: post.org, member: post.member, posts: [] };
    entry.posts.push(post);
    grouped.set(post.authorSlug, entry);
  }

  const authorPlans = [];
  for (const [slug, entry] of grouped) {
    const profile = buildAuthorProfile({
      member: entry.member,
      org: entry.org,
      postAuthor: entry.posts.find((post) => post.authorSource)?.authorSource,
      posts: entry.posts,
      overviewBio
    });
    const contentJson = authorContentJson({ ...profile, slug }, entry.posts, organization);
    const existing = pages.find((page) => page.slug === `${AUTHOR_ROOT}/${slug}`);
    authorPlans.push({
      slug: `${AUTHOR_ROOT}/${slug}`,
      authorName: profile.name,
      authorSlug: slug,
      count: entry.posts.length,
      rowId: existing?.id ?? authorPageId(slug),
      action: existing ? (hash(existing.contentJson) === hash(contentJson) ? "unchanged" : "update") : "create",
      baseHash: existing ? hash(existing.contentJson) : undefined,
      nextHash: hash(contentJson),
      posts: entry.posts.map((post) => post.slug),
      contentJson,
      existingUpdatedAt: existing?.updatedAt
    });
  }

  authorPlans.sort((left, right) => right.count - left.count || left.authorName.localeCompare(right.authorName));

  const nextHub = structuredClone(hubPage.contentJson);
  const hubData = nextHub.sections?.v2_main?.settings?.data;
  assert(record(hubData), "Blog hub v2 data is missing.");
  if (hubData.articlesLimit !== 50) hubData.articlesLimit = 50;
  if (stable(hubData.authorDirectory) !== stable(AUTHOR_DIRECTORY_COPY)) hubData.authorDirectory = AUTHOR_DIRECTORY_COPY;
  const hubChanged = hash(nextHub) !== hash(hubPage.contentJson);

  const plan = {
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    siteId,
    confirm: CONFIRM_NAME,
    hub: { slug: HUB_SLUG, action: hubChanged ? "update" : "unchanged", baseHash: hash(hubPage.contentJson), nextHash: hash(nextHub) },
    authors: authorPlans.map(({ contentJson: _contentJson, existingUpdatedAt: _existingUpdatedAt, ...rest }) => rest),
    unmatched,
    totals: {
      articles: posts.length,
      authors: authorPlans.length,
      created: authorPlans.filter((author) => author.action === "create").length,
      updated: authorPlans.filter((author) => author.action === "update").length,
      unchanged: authorPlans.filter((author) => author.action === "unchanged").length
    }
  };

  if (apply) {
    for (const author of authorPlans) {
      if (author.action === "unchanged") continue;
      if (author.action === "create") {
        await db.livePage.create({
          data: {
            id: author.rowId,
            siteId,
            pageType: "blog-author",
            templateKey: "blog-author",
            slug: author.slug,
            title: `Articles by ${author.authorName}`,
            contentJson: author.contentJson
          }
        });
        continue;
      }
      const update = await db.livePage.updateMany({
        where: { id: author.rowId, siteId, slug: author.slug, updatedAt: author.existingUpdatedAt },
        data: { contentJson: author.contentJson, title: `Articles by ${author.authorName}` }
      });
      assert.equal(update.count, 1, `${author.slug} changed during apply; refusing to overwrite.`);
    }
    if (hubChanged) {
      const update = await db.livePage.updateMany({
        where: { siteId, slug: HUB_SLUG },
        data: { contentJson: nextHub }
      });
      assert.equal(update.count, 1, "Blog hub row changed during apply.");
    }

    const readback = await db.livePage.findMany({
      where: { siteId, slug: { in: [HUB_SLUG, ...authorPlans.map((author) => author.slug)] } },
      select: { slug: true, contentJson: true }
    });
    const bySlug = new Map(readback.map((row) => [row.slug, row.contentJson]));
    assert.equal(hash(bySlug.get(HUB_SLUG)), hash(nextHub), "Readback mismatch on the blog hub.");
    for (const author of authorPlans) {
      assert.equal(hash(bySlug.get(author.slug)), author.nextHash, `Readback mismatch on ${author.slug}.`);
    }
    plan.applied = true;
  }

  fs.mkdirSync(new URL("./manifests/", import.meta.url), { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify({
    date: APPLY_DATE,
    siteId,
    target,
    mode: plan.mode,
    hub: plan.hub,
    authors: plan.authors,
    unmatched: plan.unmatched,
    totals: plan.totals,
    note: "Adds author archive LivePages and the hub author-directory fields. Author pages store no article list; the list is derived at render time. Rollback: delete the created /blog/author/* rows and restore the previous hub contentJson from baseHash."
  }, null, 2)}\n`);
  plan.manifest = MANIFEST_PATH.pathname;

  console.log(JSON.stringify(plan, null, 2));
} finally {
  await db.$disconnect();
}
