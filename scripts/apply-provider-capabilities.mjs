#!/usr/bin/env node
// Apply the maintained model-capability table to every synced channel.
//
// The relay only publishes model ids, so capabilities live in
// `src/lib/ai-model-capability-defaults.ts` (the same table the relay sync uses
// for new channels). This script projects that table onto existing
// `PlatformAiProvider` rows and turns the channels/families on.
//
// What it writes (and nothing else):
//   videoDurations, videoResolutions, videoAspectRatios,
//   maxImagesPerRequest, maxVideoInputs, maxAudioInputs, videoNativeSpeech,
//   minDuration, maxDuration,
//   billingMode (only while the relay has published no pricing metadata for
//   that channel — the upstream billing shape stays authoritative),
//   enabled = true
// and `enabled = true` on every PlatformAiModelGroup that has at least one
// channel.
//
// One narrowly scoped price write is allowed, and only via `--apply` together
// with `--seed-standard-price`: a per-request channel that sells a 15s or 30s
// tier and has no rate card at all gets the house standard (15s = 20 credits,
// 30s = 40, other lengths linear — the same rule the admin "apply standard
// price" action uses). Duration preference now sends 15s/30s to the per-request
// channel first, so without a rate card that channel would silently fall back
// to the theme price and overcharge. The seeded card keeps the customer price
// exactly where it is today. Channels that already carry a price, and every
// other length, are never touched.
//
// It never touches priority, preferred, apiProtocol, grouping or any other
// column, and it never deletes or creates rows. A dry run is the default; a
// second `--apply` must report zero changes.
//
// Usage (Node 22; the table module is TypeScript):
//   node --no-warnings --experimental-strip-types scripts/apply-provider-capabilities.mjs
//   node --no-warnings --experimental-strip-types scripts/apply-provider-capabilities.mjs --apply
//   … --apply --seed-standard-price
//   … --target=local
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";
import { defaultProviderCapabilities } from "../src/lib/ai-model-capability-defaults.ts";

const CONFIRM_NAME = "apply-provider-capabilities-2026-12-14";
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
const seedStandardPrice = hasArgument("--seed-standard-price");
const confirmed = hasArgument(`--confirm=${CONFIRM_NAME}`);
assertDatabaseTarget({ expectedTarget: target, requireProductionConfirmation: apply, productionConfirmed: confirmed });
if (apply && target === "production" && !confirmed) {
  throw new Error(`Production capability updates require --confirm=${CONFIRM_NAME}`);
}

/** House standard: 15s = 20 credits, 30s = 40, other lengths linear. */
function standardTierCredits(seconds) {
  return Math.max(1, Math.round(seconds * 20 / 15));
}

/** Order-insensitive comparison so a re-run never rewrites a stable array. */
function sameArray(left, right) {
  const normalize = (value) => (Array.isArray(value) ? [...value].map(String).sort() : []);
  const a = normalize(left);
  const b = normalize(right);
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function fmt(value, empty = "-") {
  if (!Array.isArray(value) || value.length === 0) return empty;
  return value.join("/");
}

/** `4–30s` for a continuous channel, `15/30` when it only sells tiers. */
function durationShape(capability) {
  if (capability.durationMode === "range" && capability.minDuration && capability.maxDuration) {
    return `${capability.minDuration}-${capability.maxDuration}s range`;
  }
  return `tiers ${fmt(capability.videoDurations, "none")}`;
}

/** The relay pricing metadata wins; the table is only a fallback for it. */
function billingModeFor(provider, capability) {
  const upstreamPublished = Boolean(provider.upstreamPricingSyncedAt || provider.billingExpr);
  const current = provider.billingMode === "per_second" ? "per_second" : "per_request";
  return upstreamPublished ? current : capability.billingMode;
}

function planProvider(provider) {
  const capability = defaultProviderCapabilities({
    modelId: provider.modelType,
    providerType: provider.providerType
  });
  const billingMode = billingModeFor(provider, capability);
  // A per-request channel bills once per call, so it must only advertise the
  // fixed tiers it actually renders. Writing a free duration window onto it let
  // a 7s request be quoted at the 15s per-request price.
  const supportsFreeDuration = billingMode === "per_second";
  const proposed = {
    videoDurations: [...capability.videoDurations].sort((left, right) => left - right),
    videoResolutions: [...capability.videoResolutions],
    videoAspectRatios: [...capability.videoAspectRatios],
    maxImagesPerRequest: capability.maxImagesPerRequest,
    maxVideoInputs: capability.maxVideoInputs,
    maxAudioInputs: capability.maxAudioInputs,
    videoNativeSpeech: capability.videoNativeSpeech,
    minDuration: supportsFreeDuration ? capability.minDuration : null,
    maxDuration: supportsFreeDuration ? capability.maxDuration : null,
    billingMode
  };
  const changes = [];
  for (const field of ["videoDurations", "videoResolutions", "videoAspectRatios"]) {
    if (!sameArray(provider[field], proposed[field])) changes.push(field);
  }
  for (const field of ["maxImagesPerRequest", "maxVideoInputs", "maxAudioInputs", "videoNativeSpeech", "minDuration", "maxDuration"]) {
    if ((provider[field] ?? null) !== proposed[field]) changes.push(field);
  }
  if ((provider.billingMode === "per_second" ? "per_second" : "per_request") !== proposed.billingMode) changes.push("billingMode");
  if (provider.enabled !== true) changes.push("enabled");
  return {
    provider,
    capability,
    proposed: { ...proposed, enabled: true },
    changes
  };
}

/**
 * A per-request channel that sells a 15s/30s tier but has no rate card at all
 * gets the house standard, so sending 15s/30s to the cheaper per-request
 * channel cannot silently overcharge through the theme fallback.
 */
function planStandardPrice(provider, proposed) {
  if (provider.providerType !== "video") return undefined;
  if (proposed.billingMode !== "per_request") return undefined;
  if (provider.priceEnabled) return undefined;
  const tiers = proposed.videoDurations.filter((seconds) => seconds === 15 || seconds === 30);
  if (!tiers.length) return undefined;
  const matrix = Object.fromEntries(proposed.videoDurations.map((seconds) => [String(seconds), standardTierCredits(seconds)]));
  return { priceCredits: standardTierCredits(15), priceVideoDurations: matrix };
}

function printProviderTable(rows) {
  const header = [
    "ST".padEnd(2),
    "LABEL".padEnd(28),
    "MODEL".padEnd(28),
    "TYPE".padEnd(5),
    "DURATION SHAPE".padEnd(24),
    "BILLING".padEnd(11),
    "RESOLUTIONS".padEnd(30),
    "ASPECTS".padEnd(20),
    "REF i/v/a".padEnd(10),
    "SPEECH".padEnd(6),
    "SOURCE"
  ].join(" ");
  console.log(header);
  console.log("-".repeat(header.length));
  for (const row of rows) {
    const current = row.provider;
    const shapeCell = `${durationShape(row.capability)} → ${row.proposed.billingMode === "per_second" ? "per-second" : "per-request"}`;
    const resolutionCell = `${fmt(current.videoResolutions)} → ${fmt(row.proposed.videoResolutions, "none")}`;
    console.log([
      (row.changes.length ? "≠" : "=").padEnd(2),
      row.provider.label.slice(0, 28).padEnd(28),
      row.provider.modelType.slice(0, 28).padEnd(28),
      row.provider.providerType.padEnd(5),
      shapeCell.padEnd(24),
      (current.billingMode ?? "-").padEnd(11),
      resolutionCell.padEnd(30),
      fmt(row.proposed.videoAspectRatios, "none").padEnd(20),
      `${row.proposed.maxImagesPerRequest}/${row.proposed.maxVideoInputs}/${row.proposed.maxAudioInputs}`.padEnd(10),
      (row.proposed.videoNativeSpeech ? "yes" : "no").padEnd(6),
      row.capability.source + (row.capability.needsReview ? " (review)" : "")
    ].join(" "));
  }
}

const db = new PrismaClient();
try {
  const providers = await db.platformAiProvider.findMany({
    where: { providerType: { in: ["video", "image"] }, syncState: "synced" },
    select: {
      id: true,
      label: true,
      modelType: true,
      providerType: true,
      enabled: true,
      videoDurations: true,
      videoResolutions: true,
      videoAspectRatios: true,
      maxImagesPerRequest: true,
      maxVideoInputs: true,
      maxAudioInputs: true,
      videoNativeSpeech: true,
      minDuration: true,
      maxDuration: true,
      billingMode: true,
      billingExpr: true,
      upstreamPricingSyncedAt: true,
      priceEnabled: true,
      priceCredits: true,
      priceVideoDurations: true,
      priority: true,
      preferred: true
    },
    orderBy: [{ providerType: "asc" }, { label: "asc" }]
  });
  if (!providers.length) throw new Error(`No synced video/image providers found on ${target}.`);

  const rows = providers.map(planProvider);
  const priceSeeds = rows
    .map((row) => ({ row, seed: planStandardPrice(row.provider, row.proposed) }))
    .filter((entry) => entry.seed);
  const groups = await db.platformAiModelGroup.findMany({
    select: { id: true, key: true, providerType: true, displayName: true, enabled: true, providers: { select: { id: true } } },
    orderBy: [{ providerType: "asc" }, { sortOrder: "asc" }, { displayName: "asc" }]
  });
  const groupsToEnable = groups.filter((group) => group.providers.length > 0 && group.enabled !== true);
  const changedProviders = rows.filter((row) => row.changes.length > 0);
  const needsReview = rows.filter((row) => row.capability.needsReview);

  printProviderTable(rows);
  console.log("");
  console.log(`target: ${target}`);
  console.log(`mode: ${apply ? "APPLY" : "DRY RUN (pass --apply to write)"}`);
  console.log(`providers: ${providers.length} (video ${providers.filter((p) => p.providerType === "video").length}, image ${providers.filter((p) => p.providerType === "image").length})`);
  console.log(`providers needing a write: ${changedProviders.length}`);
  for (const row of changedProviders) {
    console.log(`  ≠ ${row.provider.providerType}/${row.provider.modelType}: ${row.changes.join(", ")}`);
  }
  const ranges = rows.filter((row) => row.proposed.minDuration !== null && row.proposed.maxDuration !== null);
  console.log(`continuous per-second channels: ${ranges.length}`);
  for (const row of ranges) {
    console.log(`  ~ ${row.provider.modelType} → ${row.proposed.minDuration}-${row.proposed.maxDuration}s (${row.capability.source})`);
  }
  console.log(`per-second channels: ${rows.filter((row) => row.proposed.billingMode === "per_second").length}; per-request channels: ${rows.filter((row) => row.proposed.billingMode === "per_request").length}`);
  console.log(`groups with channels: ${groups.filter((group) => group.providers.length > 0).length}; groups needing enable: ${groupsToEnable.length}`);
  for (const group of groupsToEnable) {
    console.log(`  ≠ group ${group.providerType}/${group.key} (${group.displayName})`);
  }
  console.log(`needsReview: ${needsReview.length}`);
  for (const row of needsReview) {
    console.log(`  ! ${row.provider.providerType}/${row.provider.modelType} → ${row.capability.source} ${fmt(row.proposed.videoDurations, "none")} · ${fmt(row.proposed.videoResolutions, "none")}`);
  }
  console.log(`standard-price seeds: ${priceSeeds.length}${seedStandardPrice ? "" : " (pass --seed-standard-price to write)"}`);
  for (const { row, seed } of priceSeeds) {
    console.log(`  $ ${row.provider.modelType}: ${JSON.stringify(seed.priceVideoDurations)} base=${seed.priceCredits}`);
  }

  let appliedProviders = 0;
  let appliedGroups = 0;
  let appliedPriceSeeds = 0;
  if (apply && (changedProviders.length || groupsToEnable.length || (seedStandardPrice && priceSeeds.length))) {
    await db.$transaction(async (tx) => {
      for (const row of changedProviders) {
        const data = {};
        for (const field of row.changes) data[field] = row.proposed[field];
        await tx.platformAiProvider.update({ where: { id: row.provider.id }, data });
      }
      if (seedStandardPrice) {
        for (const { row, seed } of priceSeeds) {
          await tx.platformAiProvider.update({
            where: { id: row.provider.id },
            data: { priceEnabled: true, priceCredits: seed.priceCredits, priceVideoDurations: seed.priceVideoDurations }
          });
        }
      }
      for (const group of groupsToEnable) {
        await tx.platformAiModelGroup.update({ where: { id: group.id }, data: { enabled: true } });
      }
    });
    appliedProviders = changedProviders.length;
    appliedGroups = groupsToEnable.length;
    appliedPriceSeeds = seedStandardPrice ? priceSeeds.length : 0;
  }

  // Readback proves idempotency: the same plan must now have no changes.
  const readback = await db.platformAiProvider.findMany({
    where: { providerType: { in: ["video", "image"] }, syncState: "synced" },
    select: {
      id: true, label: true, modelType: true, providerType: true, enabled: true,
      videoDurations: true, videoResolutions: true, videoAspectRatios: true,
      maxImagesPerRequest: true, maxVideoInputs: true, maxAudioInputs: true, videoNativeSpeech: true,
      minDuration: true, maxDuration: true, billingMode: true, billingExpr: true, upstreamPricingSyncedAt: true,
      priceEnabled: true, priceCredits: true, priceVideoDurations: true
    }
  });
  const readbackGroups = await db.platformAiModelGroup.findMany({
    select: { id: true, enabled: true, providers: { select: { id: true } } }
  });
  const residual = readback.filter((row) => planProvider(row).changes.length > 0).length;
  const residualGroups = readbackGroups.filter((group) => group.providers.length > 0 && !group.enabled).length;
  const residualPriceSeeds = readback.filter((row) => planStandardPrice(row, planProvider(row).proposed)).length;

  console.log(JSON.stringify({
    ok: true,
    mode: apply ? "applied" : "dry-run",
    target,
    providers: providers.length,
    providerWrites: changedProviders.length,
    providerWritesApplied: appliedProviders,
    groupEnables: groupsToEnable.length,
    groupEnablesApplied: appliedGroups,
    standardPriceSeeds: priceSeeds.length,
    standardPriceSeedsApplied: appliedPriceSeeds,
    needsReview: needsReview.map((row) => ({ type: row.provider.providerType, model: row.provider.modelType, source: row.capability.source })),
    ranges: ranges.map((row) => ({ model: row.provider.modelType, min: row.proposed.minDuration, max: row.proposed.maxDuration, billingMode: row.proposed.billingMode })),
    readback: { providersWithResidualChanges: residual, groupsStillDisabled: residualGroups, standardPriceSeedsPending: residualPriceSeeds }
  }, null, 2));

  if (apply && (residual !== 0 || residualGroups !== 0)) {
    throw new Error(`Apply did not converge: ${residual} providers / ${residualGroups} groups still differ.`);
  }
} finally {
  await db.$disconnect();
}
