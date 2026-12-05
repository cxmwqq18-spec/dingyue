#!/usr/bin/env node
// AIVideosUGC limits series part 4 — remove two duplicated sentences.
// The pet article repeats a line from the sports article and the mobile-app
// article repeats one from the B2B SaaS article; both get their own wording.
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

const CONFIRM_NAME = "aivideosugc-blog-limits-4-dedupe-2026-12-05";
const MANIFEST_PATH = new URL(`./manifests/aivideosugc-blog-limits-4-dedupe-2026-12-05.json`, import.meta.url);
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
  "/blog/why-ai-ugc-fails-to-sell-pet-products-and-what-works": [
    ["This is why brands are experimenting with a [URL to video AI tool](/).", "That is why pet brands are testing a [URL to video AI tool](/) before booking another shoot."]
  ],
  "/blog/why-ai-ugc-fails-for-mobile-app-marketing": [
    ["AI video generators are not built to recreate complex software interfaces.", "AI video cannot recreate a working interface, so screens, buttons, and navigation states come out wrong."]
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
    for (const [from, to] of edits) {
      let hits = 0;
      for (const section of data.sections) {
        for (const block of section.blocks) {
          if (block.kind === "p" && block.text.includes(from)) { block.text = block.text.split(from).join(to); hits += 1; }
        }
      }
      for (const item of data.faq) {
        if (item.answer.includes(from)) { item.answer = item.answer.split(from).join(to); hits += 1; }
      }
      assert(hits > 0, `Sentence not found in ${slug}: ${from.slice(0, 50)}`);
      applied.push({ from, to });
    }
    plans.push({ slug, id: row.id, updatedAt: row.updatedAt, next, applied });
    baseParts.push(`${slug}:${hash(row.contentJson)}`);
  }
  const baseHash = crypto.createHash("sha256").update(baseParts.sort().join("\n")).digest("hex");
  console.log(JSON.stringify({ ok: true, mode: apply ? "applied" : "plan", target, pages: plans.length, baseHash }, null, 2));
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
    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify({ date: "2026-12-05", siteId, target, mode: "applied", baseHash, entries: plans.map((p) => ({ slug: p.slug, edits: p.applied })) }, null, 2)}\n`);
    console.log(JSON.stringify({ ok: true, applied: true, verified: readback.length }, null, 2));
  }
} finally {
  await db.$disconnect();
}
