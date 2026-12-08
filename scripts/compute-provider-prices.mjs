#!/usr/bin/env node
/**
 * Draft provider prices from the shared formula + upstream rate card.
 *
 *   node -r ./scripts/load-runtime-env.mjs scripts/compute-provider-prices.mjs            # preview
 *   node -r ./scripts/load-runtime-env.mjs scripts/compute-provider-prices.mjs --apply    # write
 *
 * Only enabled providers without an explicit price are drafted. Existing priced
 * providers (priceEnabled=true and priceCredits>0) are never overwritten.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { assertDatabaseTarget } from "./lib/database-target.mjs";

loadRuntimeEnv();
assertDatabaseTarget({ expectedTarget: "local" });
const apply = process.argv.includes("--apply");
// --restate rewrites prices for every enabled video provider to the house
// standard (15s=20, 30s=40) even when a price already exists.
const restate = process.argv.includes("--restate");

const sourceDir = path.join(process.cwd(), "src/lib/aidreamcapes-workspace");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "price-formula-"));
const require = createRequire(path.join(temp, "entry.cjs"));
for (const name of ["price-formula", "provider-rate-card"]) {
  const code = ts.transpileModule(fs.readFileSync(path.join(sourceDir, `${name}.ts`), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  fs.writeFileSync(path.join(temp, `${name}.cjs`), code);
}
const { computeDefaultCredits, computeDurationTiers } = require(path.join(temp, "price-formula.cjs"));
const { resolveProviderRate } = require(path.join(temp, "provider-rate-card.cjs"));

// House standard: 15s = 20 credits, 30s = 40 credits (linear per second).
// Model-specific factors can differentiate tiers later without breaking the
// baseline the owner asked for. Pass --formula to price from upstream cost.
const useFormula = process.argv.includes("--formula");
const STANDARD_CREDITS_PER_15S = 20;
const MODEL_PRICE_FACTORS = { seedance: 1, kling: 1, wan: 1, grok: 1, veo: 1, minimax: 1 };
function standardTiers(durations, factor) {
  const perSecond = (STANDARD_CREDITS_PER_15S / 15) * factor;
  const tiers = {};
  for (const seconds of durations) tiers[String(seconds)] = Math.max(1, Math.round(seconds * perSecond));
  return tiers;
}

const db = new PrismaClient();
try {
  const providers = await db.platformAiProvider.findMany({ orderBy: [{ priority: "desc" }, { label: "asc" }] });
  const drafts = [];
  const skipped = [];

  for (const provider of providers) {
    if (!provider.enabled) continue;
    if (!restate && provider.priceEnabled && provider.priceCredits > 0) continue;
    const descriptor = `${provider.label} ${provider.modelType} ${provider.upstreamModelId ?? ""}`.toLowerCase();
    // Storyboard/LLM rows are billed per token by their own channel, not as a
    // generated second of video.
    if (/gpt-(?:3|4|5)|turbo|storyboard|claude|llm/.test(descriptor) && !/image|video|seedance|kling|wan|grok|veo/.test(descriptor)) {
      skipped.push(provider.label);
      continue;
    }
    const rate = resolveProviderRate({
      label: provider.label,
      modelType: provider.modelType,
      upstreamModelId: provider.upstreamModelId,
      videoModelFamily: provider.videoModelFamily
    });
    if (rate.kind === "image") {
      if (restate) continue; // standard tiers only apply to video rows
      const credits = computeDefaultCredits({ kind: "image", upstreamCostUsd: rate.usdPerImage });
      drafts.push({ provider, rate, credits, tiers: undefined });
      continue;
    }
    // Always cover the two headline tiers the site owner uses for every model,
    // plus whatever shorter durations the provider exposes.
    const durations = [...new Set([...(provider.videoDurations ?? []), 15, 30])].sort((a, b) => a - b);
    const factor = MODEL_PRICE_FACTORS[rate.source] ?? 1;
    const tiers = useFormula
      ? computeDurationTiers({ upstreamCostPerSecondUsd: rate.usdPerSecond, resolution: "720p" }, durations)
      : standardTiers(durations, factor);
    const baseDuration = durations.includes(15) ? 15 : durations[0];
    drafts.push({ provider, rate, credits: tiers[String(baseDuration)], tiers });
  }

  console.log(`${apply ? "APPLY" : "PREVIEW"} · providers=${providers.length} · drafts=${drafts.length} · skipped(text)=${skipped.length}`);
  for (const { provider, rate, credits, tiers } of drafts) {
    const basis = rate.kind === "image" ? `$${rate.usdPerImage}/image` : useFormula ? `$${rate.usdPerSecond}/s` : "house standard 20cr/15s";
    console.log(`- ${provider.label.padEnd(34)} ${rate.kind.padEnd(5)} ${basis.padEnd(22)} (${rate.source}) → ${credits} credits${tiers ? ` · ${JSON.stringify(tiers)}` : ""}`);
  }

  if (!apply) {
    console.log("\nPreview only. Re-run with --apply to write priceCredits / priceVideoDurations for these providers.");
  } else if (drafts.length) {
    await db.$transaction(drafts.map(({ provider, credits, tiers }) => db.platformAiProvider.update({
      where: { id: provider.id },
      data: { priceEnabled: true, priceCredits: credits, ...(tiers ? { priceVideoDurations: tiers } : {}) }
    })));
    console.log(`updated ${drafts.length} providers.`);
  }
} finally {
  await db.$disconnect();
}
