#!/usr/bin/env node
// Group AI gateway channels into public model families (P1: mapping only).
//
// The workspace must list families (Seedance 2.0, Wan 3.0 …), not every relay
// model id. This script derives the family for each provider with the same pure
// rules the admin view uses (src/lib/ai-model-family.ts), creates the group
// rows, and attaches the channels.
//
// It never changes capabilities, prices, protocols, enablement or priority; it
// only writes PlatformAiModelGroup + PlatformAiProvider.groupId /
// variantLabel / isDefaultVariant. Removing a group only detaches channels
// (ON DELETE SET NULL).
//
// Usage (Node 22; the rules module is TypeScript):
//   node --no-warnings --experimental-strip-types scripts/group-ai-model-families.mjs --target=local
//   node --no-warnings --experimental-strip-types scripts/group-ai-model-families.mjs --target=production
//   … --apply --confirm=ai-model-groups-2026-11-29
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { argumentValue, assertDatabaseTarget, hasArgument } from "./lib/database-target.mjs";
import { groupProvidersByFamily } from "../src/lib/ai-model-family.ts";

const CONFIRM_NAME = "ai-model-groups-2026-11-29";
const MANIFEST_PATH = new URL("./manifests/ai-model-groups-2026-11-29.json", import.meta.url);
const target = argumentValue("--target") || process.env.DATABASE_TARGET || "local";
const apply = hasArgument("--apply");
const confirmed = hasArgument(`--confirm=${CONFIRM_NAME}`);
assertDatabaseTarget({ expectedTarget: target, requireProductionConfirmation: apply, productionConfirmed: confirmed });
if (apply && target === "production") assert(confirmed, `Production update requires --confirm=${CONFIRM_NAME}`);

function stable(value) {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
}
function hash(value) {
  return crypto.createHash("sha256").update(stable(value)).digest("hex");
}
function groupIdFor(key) {
  return `mg_${key.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")}`;
}

const db = new PrismaClient();
try {
  // A planning run must work before the migration lands, so the grouping
  // columns are only selected when the target already has them.
  const groupingColumns = await db.$queryRaw`
    SELECT column_name FROM information_schema.columns
    WHERE table_name = 'PlatformAiProvider' AND column_name IN ('groupId', 'variantLabel')
  `;
  const hasGrouping = new Set(groupingColumns.map((row) => row.column_name));
  const hasGroupingFields = hasGrouping.has("groupId") && hasGrouping.has("variantLabel");
  if (apply) assert(hasGroupingFields, "Run the 20261129120000_add_ai_model_groups migration before applying.");

  const providers = await db.platformAiProvider.findMany({
    select: {
      id: true,
      label: true,
      modelType: true,
      providerType: true,
      enabled: true,
      preferred: true,
      priceEnabled: true,
      priceCredits: true,
      priority: true,
      ...(hasGroupingFields ? { variantLabel: true, groupId: true } : {})
    },
    orderBy: [{ providerType: "asc" }, { priority: "asc" }, { label: "asc" }]
  });
  assert(providers.length > 0, `No AI providers found on ${target}.`);

  const families = groupProvidersByFamily(providers);
  const assignment = [];
  for (const family of families) {
    const groupId = groupIdFor(family.key);
    const defaultChannel = family.channels.find((channel) => channel.preferred) ?? family.channels[0];
    for (const channel of family.channels) {
      const source = providers.find((provider) => provider.id === channel.id);
      assert(source, `Provider ${channel.id} vanished during planning.`);
      assignment.push({
        providerId: source.id,
        modelType: source.modelType,
        label: source.label,
        familyKey: family.key,
        displayName: family.displayName,
        groupId,
        variantLabel: (hasGroupingFields ? source.variantLabel : null)?.trim() || channel.variantLabel || "standard",
        isDefaultVariant: source.id === defaultChannel.id,
        before: hasGroupingFields ? { groupId: source.groupId, variantLabel: source.variantLabel } : { groupId: null, variantLabel: null }
      });
    }
  }

  const ungrouped = assignment.filter((row) => !row.familyKey || row.familyKey === "unspecified");
  const groupRows = families.map((family) => ({
    id: groupIdFor(family.key),
    key: family.key,
    displayName: family.displayName,
    vendor: family.vendor ?? null,
    sortOrder: family.sortOrder,
    enabled: true,
    priceMode: "inherit",
    priceMarkupPct: 0,
    priceCredits: null,
    channels: family.channels.length,
    enabledChannels: family.enabledChannels,
    fromCredits: family.fromCredits ?? null,
    toCredits: family.toCredits ?? null,
    unrecognized: !family.recognized
  }));

  const beforeHash = hash(providers);
  const plan = { target, groups: groupRows, assignment };
  const changed = assignment.some((row) => row.before.groupId !== row.groupId || row.before.variantLabel !== row.variantLabel);

  if (apply && changed) {
    await db.$transaction(async (tx) => {
      for (const group of groupRows) {
        await tx.platformAiModelGroup.upsert({
          where: { key: group.key },
          create: {
            id: group.id,
            key: group.key,
            displayName: group.displayName,
            vendor: group.vendor,
            sortOrder: group.sortOrder,
            enabled: group.enabled,
            priceMode: group.priceMode,
            priceMarkupPct: group.priceMarkupPct,
            priceCredits: group.priceCredits
          },
          update: {
            displayName: group.displayName,
            vendor: group.vendor,
            sortOrder: group.sortOrder
          }
        });
      }
      for (const row of assignment) {
        await tx.platformAiProvider.update({
          where: { id: row.providerId },
          data: {
            groupId: row.groupId,
            variantLabel: row.variantLabel,
            isDefaultVariant: row.isDefaultVariant
          }
        });
      }
    });
    // Readback: every modelled channel must now point at its group.
    const readback = await db.platformAiProvider.findMany({
      select: { id: true, groupId: true, variantLabel: true, modelType: true }
    });
    const missing = readback.filter((row) => row.modelType?.trim() && !row.groupId);
    assert.equal(missing.length, 0, `Ungrouped channels after apply: ${missing.map((row) => row.id).join(", ")}`);
    const groupCount = await db.platformAiModelGroup.count();
    assert(groupCount >= groupRows.length, "Group rows missing after apply.");
  }

  fs.mkdirSync(new URL("./manifests/", import.meta.url), { recursive: true });
  const manifest = {
    date: "2026-11-29",
    target,
    mode: apply ? "applied" : "plan",
    confirmName: CONFIRM_NAME,
    rules: "src/lib/ai-model-family.ts",
    beforeHash,
    changed,
    groups: groupRows,
    assignment,
    ungroupedChannels: ungrouped.map((row) => ({ id: row.providerId, label: row.label, modelType: row.modelType })),
    note: "Only group rows and the three grouping columns change. Capabilities, prices, protocols, enablement and priority are untouched."
  };
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);

  const lines = groupRows
    .sort((left, right) => left.sortOrder - right.sortOrder || left.displayName.localeCompare(right.displayName))
    .map((group) => {
      const channels = assignment
        .filter((row) => row.familyKey === group.key)
        .map((row) => `${row.modelType}${row.variantLabel && row.variantLabel !== "standard" ? ` (${row.variantLabel})` : ""}`)
        .join(", ");
      return `${group.displayName.padEnd(22)} ${(group.vendor ?? "-").padEnd(10)} ${String(group.enabledChannels).padStart(2)}/${String(group.channels).padEnd(2)} 起${group.fromCredits ?? "-"}  ${channels}`;
    });
  console.log(lines.join("\n"));
  console.log(JSON.stringify({
    ok: true,
    mode: manifest.mode,
    target,
    providers: providers.length,
    families: groupRows.length,
    unrecognized: groupRows.filter((group) => group.unrecognized).length,
    ungrouped: ungrouped.map((row) => row.modelType),
    changed,
    manifest: MANIFEST_PATH.pathname
  }, null, 2));
} finally {
  await db.$disconnect();
}
