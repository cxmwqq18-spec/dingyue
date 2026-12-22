#!/usr/bin/env node
// Hide six-/twelve-month pricing copy in published live pages via a
// field-level CAS manifest. No other page content or Price rows are changed.
//
//   dry run: DATABASE_TARGET=production DINGYUE_ENV=production node --env-file=.env.local scripts/apply-aidreamcapes-hide-long-pricing-terms-20261222.mjs --target=production
//   apply:   DATABASE_TARGET=production DINGYUE_ENV=production node --env-file=.env.local scripts/apply-aidreamcapes-hide-long-pricing-terms-20261222.mjs --target=production --apply --confirm=aivideosugc-hide-long-pricing-terms-2026-12-22

import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { argumentValue, assertAllowedSite, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";

loadRuntimeEnv();

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(await fs.readFile(path.join(SCRIPT_DIR, "manifests/aidreamcapes-hide-long-pricing-terms-20261222.json"), "utf8"));
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
const confirmation = `--confirm=${manifest.confirmation}`;
const siteId = assertAllowedSite(manifest.siteId);
if (apply) {
  assert(hasArgument(confirmation), `Apply requires ${confirmation}`);
  assertDatabaseTarget({ expectedTarget: target, requireProductionConfirmation: true, productionConfirmed: true });
}

function tokensFor(pathValue) {
  const tokens = [];
  const pattern = /[^.[\]]+|\[(\d+)\]/g;
  let match;
  while ((match = pattern.exec(pathValue))) {
    if (match[1] !== undefined) tokens.push(Number(match[1]));
    else tokens.push(match[0]);
  }
  return tokens;
}

function getAtPath(root, pathValue) {
  let current = root;
  for (const token of tokensFor(pathValue)) {
    if (current == null) return undefined;
    current = current[token];
  }
  return current;
}

function setAtPath(root, pathValue, value) {
  const tokens = tokensFor(pathValue);
  assert(tokens.length > 0, `Invalid path ${pathValue}`);
  let current = root;
  for (let index = 0; index < tokens.length - 1; index += 1) {
    const token = tokens[index];
    assert(current && typeof current === "object", `Path ${pathValue} missing segment ${token}`);
    current = current[token];
  }
  assert(current && typeof current === "object", `Path ${pathValue} parent missing`);
  current[tokens[tokens.length - 1]] = value;
}

const db = new PrismaClient();
try {
  console.log(`[hide-long-terms] site=${siteId} target=${target} apply=${apply}`);
  const changes = [];
  for (const pageSpec of manifest.pages) {
    const row = await db.livePage.findUnique({
      where: { siteId_slug: { siteId, slug: pageSpec.slug } },
      select: { slug: true, contentJson: true, updatedAt: true }
    });
    assert(row, `LivePage ${pageSpec.slug} not found for ${siteId}`);
    const beforeJson = JSON.parse(JSON.stringify(row.contentJson));
    const nextJson = JSON.parse(JSON.stringify(row.contentJson));
    for (const field of pageSpec.fields) {
      const current = getAtPath(nextJson, field.path);
      if (current === field.after) {
        console.log(`[hide-long-terms] already applied ${pageSpec.slug}#${field.path}`);
        continue;
      }
      assert.equal(current, field.before, `${pageSpec.slug}#${field.path}: current value differs from expected before value`);
      setAtPath(nextJson, field.path, field.after);
      changes.push({ slug: pageSpec.slug, path: field.path });
    }
    if (apply && changes.some((change) => change.slug === pageSpec.slug)) {
      const updated = await db.livePage.updateMany({
        where: { siteId, slug: pageSpec.slug, updatedAt: row.updatedAt },
        data: { contentJson: nextJson }
      });
      assert.equal(updated.count, 1, `${pageSpec.slug}: CAS update failed`);
      const readback = await db.livePage.findUnique({ where: { siteId_slug: { siteId, slug: pageSpec.slug } }, select: { contentJson: true } });
      for (const field of pageSpec.fields) {
        assert.equal(getAtPath(readback?.contentJson, field.path), field.after, `${pageSpec.slug}#${field.path}: readback mismatch`);
      }
      console.log(`[hide-long-terms] APPLIED ${pageSpec.slug} fields=${pageSpec.fields.length}`);
    } else if (!apply && pageSpec.fields.length) {
      console.log(`[hide-long-terms] PLAN update ${pageSpec.slug} fields=${pageSpec.fields.map((field) => field.path).join(", ")}`);
    }
    void beforeJson;
  }
  console.log(JSON.stringify({ ok: true, apply, siteId, target, changes }, null, 2));
  if (!apply) console.log(`[hide-long-terms] dry run only. Apply with ${confirmation}`);
} finally {
  await db.$disconnect();
}
