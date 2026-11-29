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

const CONFIRM_NAME = "aivideosugc-blog-copy-cleanup-2-2026-11-30";
const MANIFEST_PATH = new URL("./manifests/aivideosugc-blog-copy-cleanup-2-2026-11-30.json", import.meta.url);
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
      old: "The AI generates the motion content, placing your product in a realistic, active scenario.",
      new: "The model builds the movement around your product, so the clip reads as a real training moment rather than a spinning catalogue shot."
    }
  ],
  "/blog/making-jewelry-move-ai-ugc-video-ads-that-show-sparkle-craft-and-style": [
    {
      where: "faq",
      old: "No. AIVideosUGC is designed to be intuitive. You can simply input a URL or a basic text prompt without learning complex prompt engineering.",
      new: "No. The workflow starts from a product URL or a short scene description, and there is no prompt syntax to learn."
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
