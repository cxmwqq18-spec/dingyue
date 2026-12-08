#!/usr/bin/env node
// Remove the four reviewed videos from current LivePage content. This is a
// content retirement, not a publication/snapshot operation.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

const CONFIRM = "video-retirement-2026-12-01";
const SITE_ID = "site_aidreamcapes";
const siteId = assertAllowedSite(SITE_ID);
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
assertDatabaseTarget({ expectedTarget: target, requireProductionConfirmation: apply, productionConfirmed: hasArgument(`--confirm=${CONFIRM}`) });
const manifest = JSON.parse(fs.readFileSync(new URL("./manifests/video-retirement-2026-12-01.json", import.meta.url), "utf8"));
assert.equal(manifest.siteId, SITE_ID);
const slugs = new Set(manifest.videos.map((v) => v.slug));
const paths = new Set(manifest.videos.flatMap((v) => [v.oldDetail, v.finalDetail, v.watch]));
const stable = (value) => {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
};
const hash = (value) => crypto.createHash("sha256").update(stable(value)).digest("hex");
const db = new PrismaClient();
try {
  const pages = await db.livePage.findMany({ where: { siteId }, select: { id: true, slug: true, contentJson: true, updatedAt: true } });
  const changed = [];
  const pagesWithRemainingPaths = [];
  for (const page of pages) {
    const next = structuredClone(page.contentJson);
    let changedPage = false;
    const isRetiredCard = (value) => Boolean(value && typeof value === "object" && typeof value.publicSlug === "string" && slugs.has(value.publicSlug));
    const isRetiredReference = (value) => Boolean(value && typeof value === "object" && (["href", "detailHref"].some((key) => typeof value[key] === "string" && paths.has(value[key]))));
    const scrub = (value) => {
      if (!value || typeof value !== "object") return;
      if (Array.isArray(value)) {
        for (let i = value.length - 1; i >= 0; i -= 1) {
          if (isRetiredCard(value[i]) || isRetiredReference(value[i])) { value.splice(i, 1); changedPage = true; continue; }
          scrub(value[i]);
        }
        return;
      }
      for (const key of Object.keys(value)) {
        if (isRetiredCard(value[key]) || isRetiredReference(value[key])) { delete value[key]; changedPage = true; continue; }
        scrub(value[key]);
      }
    };
    scrub(next);
    if (changedPage) changed.push({ page, next });
    const remaining = JSON.stringify(next);
    if ([...paths].some((p) => remaining.includes(p))) pagesWithRemainingPaths.push(page.slug);
  }
  const report = { ok: true, mode: apply ? "applied" : "plan", target, siteId, removedSlugs: [...slugs], pagesChanged: changed.map(({ page }) => page.slug), pagesWithRemainingPaths, baseHash: hash(pages.map(({ id, updatedAt, contentJson }) => ({ id, updatedAt, contentJson }))) };
  if (!apply) console.log(JSON.stringify(report, null, 2));
  else {
    const inverse = [];
    for (const { page, next } of changed) {
      inverse.push({ id: page.id, slug: page.slug, before: page.contentJson, afterHash: hash(next) });
      const result = await db.livePage.updateMany({ where: { id: page.id, siteId, updatedAt: page.updatedAt }, data: { contentJson: next } });
      assert.equal(result.count, 1, `Concurrent edit detected for ${page.slug}`);
      const readback = await db.livePage.findFirst({ where: { id: page.id, siteId }, select: { contentJson: true } });
      assert.equal(hash(readback?.contentJson), hash(next), `Readback mismatch for ${page.slug}`);
    }
    const inversePath = `/tmp/${CONFIRM}-inverse.json`;
    fs.writeFileSync(inversePath, JSON.stringify({ siteId, inverse }));
    report.applied = true; report.inverseFile = inversePath;
    console.log(JSON.stringify(report, null, 2));
  }
} finally { await db.$disconnect(); }
