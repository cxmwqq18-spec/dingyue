#!/usr/bin/env node
// AIVideosUGC limits series — remove two duplicated sentences (2026-12-02).
// The jewelry and home articles repeated two sentences; the home article gets
// its own wording. Content-only and reversible.
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

const CONFIRM_NAME = "aivideosugc-blog-limits-dedupe-2026-12-02";
const SLUG = "/blog/the-limitations-of-ai-ugc-for-home-and-living-brands";
const MANIFEST_PATH = new URL("./manifests/aivideosugc-blog-limits-dedupe-2026-12-02.json", import.meta.url);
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

const EDITS = [
  ["You use it as a rapid prototyping engine for your creative campaigns.", "Treat it as a fast sketchpad for room concepts before any set is built."],
  ["AIVideosUGC allows you to generate HD, watermark-free videos in minutes.", "The output is HD and watermark-free, so it can go straight into a listing or a paid placement."]
];

const db = new PrismaClient();
try {
  const row = await db.livePage.findFirst({ where: { siteId, slug: SLUG }, select: { id: true, contentJson: true, updatedAt: true } });
  assert(row, `${SLUG} is missing.`);
  const next = structuredClone(row.contentJson);
  const data = next.sections.v2_main.settings.data;
  const applied = [];
  for (const [from, to] of EDITS) {
    let hit = false;
    for (const section of data.sections) {
      for (const block of section.blocks) {
        if (block.kind === "p" && block.text.includes(from)) {
          block.text = block.text.split(from).join(to);
          hit = true;
        }
      }
    }
    for (const item of data.faq) {
      if (item.answer.includes(from)) { item.answer = item.answer.split(from).join(to); hit = true; }
    }
    assert(hit, `Sentence not found: ${from}`);
    applied.push({ from, to });
  }
  const baseHash = hash(row.contentJson);
  console.log(JSON.stringify({ ok: true, mode: apply ? "applied" : "plan", target, slug: SLUG, edits: applied.length, baseHash }, null, 2));
  if (apply) {
    const provided = argumentValue("--base-hash");
    if (provided) assert.equal(baseHash, provided, "Article changed since the reviewed dry run.");
    const update = await db.livePage.updateMany({ where: { id: row.id, siteId, slug: SLUG, updatedAt: row.updatedAt }, data: { contentJson: next } });
    assert.equal(update.count, 1, "Article changed during apply.");
    const readback = await db.livePage.findFirst({ where: { siteId, slug: SLUG }, select: { contentJson: true } });
    assert.equal(hash(readback.contentJson), hash(next), "Readback mismatch.");
    fs.mkdirSync(new URL("./manifests/", import.meta.url), { recursive: true });
    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify({ date: "2026-12-02", siteId, target, mode: "applied", baseHash, slug: SLUG, edits: applied, note: "Rollback restores the two original sentences." }, null, 2)}\n`);
    console.log(JSON.stringify({ ok: true, applied: true }, null, 2));
  }
} finally {
  await db.$disconnect();
}
