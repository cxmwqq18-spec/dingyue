#!/usr/bin/env node
// Author archive polish — 2026-12-08.
// 1) Gives the two author profiles without a portrait an image.
// 2) Adds a "All blog articles" link to every author archive so /blog stays
//    reachable from the category pages.
// Content-only and reversible.
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

const CONFIRM_NAME = "aivideosugc-blog-author-polish-2026-12-08";
const MANIFEST_PATH = new URL("./manifests/aivideosugc-blog-author-polish-2026-12-08.json", import.meta.url);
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

const PHOTOS = {
  "/blog/author/aivideosugc": {
    src: "/assets/sites/site_aidreamcapes/brand/aivideosugc-icon-512.png",
    alt: "AIVideosUGC logo.",
    width: 512,
    height: 512
  },
  "/blog/author/blydeyus-inc": {
    src: "/assets/sites/site_aidreamcapes/about/blydey-atrium-lobby.webp",
    alt: "The BLYDEY INC reception and atrium lobby.",
    width: 1774,
    height: 887
  }
};

const BLOG_LINK = { label: "All blog articles", href: "/blog" };

const db = new PrismaClient();
try {
  const rows = await db.livePage.findMany({
    where: { siteId, slug: { startsWith: "/blog/author" } },
    select: { id: true, slug: true, contentJson: true, updatedAt: true }
  });
  assert(rows.length >= 8, `Expected the author pages, found ${rows.length}.`);

  const plans = [];
  const baseParts = [];
  for (const row of rows) {
    const next = structuredClone(row.contentJson);
    const data = next.sections.v2_main.settings.data;
    const before = {
      photo: data.authorPhoto,
      photoAlt: data.authorPhotoAlt,
      width: data.authorPhotoWidth,
      height: data.authorPhotoHeight,
      relatedLinks: data.relatedLinks
    };
    const photo = PHOTOS[row.slug];
    if (photo) {
      data.authorPhoto = photo.src;
      data.authorPhotoAlt = photo.alt;
      data.authorPhotoWidth = photo.width;
      data.authorPhotoHeight = photo.height;
    }
    const links = Array.isArray(data.relatedLinks) ? data.relatedLinks : [];
    if (!links.some((link) => link?.href === BLOG_LINK.href)) {
      data.relatedLinks = [...links, BLOG_LINK];
    }
    data.relatedH2 = data.relatedH2 || "Browse the blog";
    plans.push({ slug: row.slug, id: row.id, updatedAt: row.updatedAt, next, before, photo: Boolean(photo) });
    baseParts.push(`${row.slug}:${hash(row.contentJson)}`);
  }

  const baseHash = crypto.createHash("sha256").update(baseParts.sort().join("\n")).digest("hex");
  console.log(JSON.stringify({
    ok: true,
    mode: apply ? "applied" : "plan",
    target,
    pages: plans.length,
    photos: plans.filter((p) => p.photo).map((p) => p.slug),
    links: plans.map((p) => p.slug),
    baseHash
  }, null, 2));

  if (apply) {
    const provided = argumentValue("--base-hash");
    if (provided) assert.equal(baseHash, provided, "Author pages changed since the reviewed dry run.");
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
    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify({
      date: "2026-12-08",
      siteId,
      target,
      mode: "applied",
      baseHash,
      entries: plans.map((p) => ({ slug: p.slug, before: p.before })),
      note: "Rollback restores the previous photo fields and relatedLinks."
    }, null, 2)}\n`);
    console.log(JSON.stringify({ ok: true, applied: true, verified: readback.length }, null, 2));
  }
} finally {
  await db.$disconnect();
}
