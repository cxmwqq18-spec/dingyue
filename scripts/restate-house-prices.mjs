#!/usr/bin/env node
/**
 * Restate provider prices to the owner-approved house standard.
 *
 *   720p 15s = 20 credits, 30s = 40 credits (linear 20/15 per second).
 *   Other resolutions scale by the relative multiplier (480p / 1080p / 4k).
 *   Images: 1K low = 5 credits; quality low/medium/high × 1K/2K/4K scale.
 *   Native audio and reference surcharges stay as runtime surcharges.
 *
 *   node -r ./scripts/load-runtime-env.mjs scripts/restate-house-prices.mjs            # preview
 *   node -r ./scripts/load-runtime-env.mjs scripts/restate-house-prices.mjs --apply    # write
 *
 * Only video/image channels are restated; text rows keep token billing.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
import { PrismaClient } from "@prisma/client";
import { assertDatabaseTarget } from "./lib/database-target.mjs";

assertDatabaseTarget({ expectedTarget: "local" });
const apply = process.argv.includes("--apply");

const sourceDir = path.join(process.cwd(), "src/lib/aidreamcapes-workspace");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "house-price-"));
const require = createRequire(path.join(temp, "entry.cjs"));
for (const name of ["price-formula"]) {
  const code = ts.transpileModule(fs.readFileSync(path.join(sourceDir, `${name}.ts`), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  fs.writeFileSync(path.join(temp, `${name}.cjs`), code);
}
const {
  houseStandardVideoCredits,
  houseStandardImageCredits,
  HOUSE_BASE_RESOLUTION,
  HOUSE_IMAGE_BASE_RESOLUTION,
  HOUSE_IMAGE_QUALITY_FACTORS,
  HOUSE_IMAGE_RESOLUTION_FACTORS
} = require(path.join(temp, "price-formula.cjs"));

const VIDEO_RESOLUTIONS = ["480p", "1080p", "4k"];
const TEXT_ROW = /gpt-(?:3|4|5)|turbo|storyboard|claude|llm/;
const MEDIA_ROW = /image|video|seedance|kling|wan|grok|veo|banana|flux/;

const db = new PrismaClient();
try {
  const providers = await db.platformAiProvider.findMany({ orderBy: [{ providerType: "asc" }, { label: "asc" }] });
  const rows = [];
  for (const provider of providers) {
    const descriptor = `${provider.label ?? ""} ${provider.modelType ?? ""} ${provider.upstreamModelId ?? ""}`.toLowerCase();
    if (TEXT_ROW.test(descriptor) && !MEDIA_ROW.test(descriptor)) continue;
    const type = String(provider.providerType ?? "").toLowerCase();
    if (type !== "video" && type !== "image") continue;

    if (type === "video") {
      const durations = [...new Set([...(provider.videoDurations ?? []), 15, 30])]
        .filter((value) => Number.isSafeInteger(value) && value > 0)
        .sort((a, b) => a - b);
      const priceVideoDurations = Object.fromEntries(durations.map((duration) => [
        String(duration),
        houseStandardVideoCredits({ durationSeconds: duration, resolution: HOUSE_BASE_RESOLUTION })
      ]));
      const priceVideoResolutions = {};
      for (const duration of durations) {
        for (const resolution of VIDEO_RESOLUTIONS) {
          priceVideoResolutions[`${duration}@${resolution}`] = houseStandardVideoCredits({ durationSeconds: duration, resolution });
        }
      }
      const baseDuration = durations.includes(15) ? 15 : durations[0];
      rows.push({
        provider,
        update: {
          priceEnabled: true,
          priceCredits: priceVideoDurations[String(baseDuration)] ?? 0,
          priceVideoDurations,
          priceVideoResolutions,
          priceImageQualities: null,
          priceImageResolutions: null,
          priceReviewedAt: new Date()
        }
      });
      continue;
    }

    const qualityKeys = Object.keys(HOUSE_IMAGE_QUALITY_FACTORS);
    const resolutionKeys = Object.keys(HOUSE_IMAGE_RESOLUTION_FACTORS);
    const priceImageQualities = Object.fromEntries(qualityKeys.map((quality) => [
      quality,
      houseStandardImageCredits({ quality, resolution: HOUSE_IMAGE_BASE_RESOLUTION })
    ]));
    const priceImageResolutions = {};
    for (const quality of qualityKeys) {
      for (const resolution of resolutionKeys) {
        if (resolution === HOUSE_IMAGE_BASE_RESOLUTION.toLowerCase()) continue;
        priceImageResolutions[`${quality}@${resolution}`] = houseStandardImageCredits({ quality, resolution });
      }
    }
    rows.push({
      provider,
      update: {
        priceEnabled: true,
        priceCredits: houseStandardImageCredits({ quality: "low", resolution: HOUSE_IMAGE_BASE_RESOLUTION }),
        priceVideoDurations: null,
        priceVideoResolutions: null,
        priceImageQualities,
        priceImageResolutions,
        priceReviewedAt: new Date()
      }
    });
  }

  console.log(`${apply ? "APPLY" : "PREVIEW"} · channels=${rows.length}`);
  for (const { provider, update } of rows) {
    const before = `on=${provider.priceEnabled} base=${provider.priceCredits}`;
    const after = `on=${update.priceEnabled} base=${update.priceCredits}` +
      (update.priceVideoDurations ? ` tiers=${JSON.stringify(update.priceVideoDurations)}` : "") +
      (update.priceVideoResolutions ? ` res=${Object.keys(update.priceVideoResolutions).length} keys` : "") +
      (update.priceImageQualities ? ` quality=${JSON.stringify(update.priceImageQualities)}` : "") +
      (update.priceImageResolutions ? ` spec=${Object.keys(update.priceImageResolutions).length} keys` : "");
    console.log(`- ${provider.label.padEnd(32)} [${provider.providerType}] ${before} -> ${after}`);
  }
  if (!apply) {
    console.log("\nPreview only. Re-run with --apply to write these prices.");
  } else if (rows.length) {
    await db.$transaction(rows.map(({ provider, update }) => db.platformAiProvider.update({ where: { id: provider.id }, data: update })));
    console.log(`\nApplied to ${rows.length} channels.`);
  }
} finally {
  await db.$disconnect();
}
