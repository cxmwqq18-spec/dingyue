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
//   enabled = true
// and `enabled = true` on every PlatformAiModelGroup that has at least one
// channel.
//
// It never touches price* fields, priority, preferred, apiProtocol, grouping or
// any other column, and it never deletes or creates rows. A dry run is the
// default; a second `--apply` must report zero changes.
//
// Usage (Node 22; the table module is TypeScript):
//   node --no-warnings --experimental-strip-types scripts/apply-provider-capabilities.mjs
//   node --no-warnings --experimental-strip-types scripts/apply-provider-capabilities.mjs --apply
//   … --target=local
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";
import { defaultProviderCapabilities } from "../src/lib/ai-model-capability-defaults.ts";

const CONFIRM_NAME = "apply-provider-capabilities-2026-12-14";
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
const confirmed = hasArgument(`--confirm=${CONFIRM_NAME}`);
assertDatabaseTarget({ expectedTarget: target, requireProductionConfirmation: apply, productionConfirmed: confirmed });
if (apply && target === "production" && !confirmed) {
  throw new Error(`Production capability updates require --confirm=${CONFIRM_NAME}`);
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

function planProvider(provider) {
  const capability = defaultProviderCapabilities({
    modelId: provider.modelType,
    providerType: provider.providerType
  });
  const proposed = {
    videoDurations: [...capability.videoDurations].sort((left, right) => left - right),
    videoResolutions: [...capability.videoResolutions],
    videoAspectRatios: [...capability.videoAspectRatios],
    maxImagesPerRequest: capability.maxImagesPerRequest,
    maxVideoInputs: capability.maxVideoInputs,
    maxAudioInputs: capability.maxAudioInputs,
    videoNativeSpeech: capability.videoNativeSpeech
  };
  const changes = [];
  for (const field of ["videoDurations", "videoResolutions", "videoAspectRatios"]) {
    if (!sameArray(provider[field], proposed[field])) changes.push(field);
  }
  for (const field of ["maxImagesPerRequest", "maxVideoInputs", "maxAudioInputs", "videoNativeSpeech"]) {
    if ((provider[field] ?? null) !== proposed[field]) changes.push(field);
  }
  if (provider.enabled !== true) changes.push("enabled");
  return {
    provider,
    capability,
    proposed: { ...proposed, enabled: true },
    changes
  };
}

function printProviderTable(rows) {
  const header = [
    "ST".padEnd(2),
    "LABEL".padEnd(28),
    "MODEL".padEnd(28),
    "TYPE".padEnd(5),
    "DURATIONS".padEnd(22),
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
    const durationCell = `${fmt(current.videoDurations)} → ${fmt(row.proposed.videoDurations, "none")}`;
    const resolutionCell = `${fmt(current.videoResolutions)} → ${fmt(row.proposed.videoResolutions, "none")}`;
    console.log([
      (row.changes.length ? "≠" : "=").padEnd(2),
      row.provider.label.slice(0, 28).padEnd(28),
      row.provider.modelType.slice(0, 28).padEnd(28),
      row.provider.providerType.padEnd(5),
      durationCell.padEnd(22),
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
      priority: true,
      preferred: true
    },
    orderBy: [{ providerType: "asc" }, { label: "asc" }]
  });
  if (!providers.length) throw new Error(`No synced video/image providers found on ${target}.`);

  const rows = providers.map(planProvider);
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
  console.log(`groups with channels: ${groups.filter((group) => group.providers.length > 0).length}; groups needing enable: ${groupsToEnable.length}`);
  for (const group of groupsToEnable) {
    console.log(`  ≠ group ${group.providerType}/${group.key} (${group.displayName})`);
  }
  console.log(`needsReview: ${needsReview.length}`);
  for (const row of needsReview) {
    console.log(`  ! ${row.provider.providerType}/${row.provider.modelType} → ${row.capability.source} ${fmt(row.proposed.videoDurations, "none")} · ${fmt(row.proposed.videoResolutions, "none")}`);
  }

  let appliedProviders = 0;
  let appliedGroups = 0;
  if (apply && (changedProviders.length || groupsToEnable.length)) {
    await db.$transaction(async (tx) => {
      for (const row of changedProviders) {
        const data = {};
        for (const field of row.changes) data[field] = row.proposed[field];
        await tx.platformAiProvider.update({ where: { id: row.provider.id }, data });
      }
      for (const group of groupsToEnable) {
        await tx.platformAiModelGroup.update({ where: { id: group.id }, data: { enabled: true } });
      }
    });
    appliedProviders = changedProviders.length;
    appliedGroups = groupsToEnable.length;
  }

  // Readback proves idempotency: the same plan must now have no changes.
  const readback = await db.platformAiProvider.findMany({
    where: { providerType: { in: ["video", "image"] }, syncState: "synced" },
    select: {
      id: true, label: true, modelType: true, providerType: true, enabled: true,
      videoDurations: true, videoResolutions: true, videoAspectRatios: true,
      maxImagesPerRequest: true, maxVideoInputs: true, maxAudioInputs: true, videoNativeSpeech: true
    }
  });
  const readbackGroups = await db.platformAiModelGroup.findMany({
    select: { id: true, enabled: true, providers: { select: { id: true } } }
  });
  const residual = readback.filter((row) => planProvider(row).changes.length > 0).length;
  const residualGroups = readbackGroups.filter((group) => group.providers.length > 0 && !group.enabled).length;

  console.log(JSON.stringify({
    ok: true,
    mode: apply ? "applied" : "dry-run",
    target,
    providers: providers.length,
    providerWrites: changedProviders.length,
    providerWritesApplied: appliedProviders,
    groupEnables: groupsToEnable.length,
    groupEnablesApplied: appliedGroups,
    needsReview: needsReview.map((row) => ({ type: row.provider.providerType, model: row.provider.modelType, source: row.capability.source })),
    readback: { providersWithResidualChanges: residual, groupsStillDisabled: residualGroups }
  }, null, 2));

  if (apply && (residual !== 0 || residualGroups !== 0)) {
    throw new Error(`Apply did not converge: ${residual} providers / ${residualGroups} groups still differ.`);
  }
} finally {
  await db.$disconnect();
}
