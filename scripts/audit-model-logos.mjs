#!/usr/bin/env node
/**
 * Read-only audit for workspace model groups: duplicate keys, missing logo,
 * provider-type mismatch, disabled/unpriced groups.
 *
 *   node -r ./scripts/load-runtime-env.mjs scripts/audit-model-logos.mjs [--json]
 */
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";

loadRuntimeEnv();
const db = new PrismaClient();
const asJson = process.argv.includes("--json");

const KNOWN_LOGOS = new Set(["seedance", "kling", "openai", "gemini", "google", "wan", "minimax", "xai", "generic"]);
const IMAGE_HINTS = /(image|banana|dall|flux|seedream|imagen)/i;
const VIDEO_HINTS = /(video|kling|seedance|veo|sora|grok|hailuo|minimax-h3|wan)/i;

function guessLogo(row) {
  const raw = (row.logo ?? "").trim().toLowerCase();
  if (KNOWN_LOGOS.has(raw) && raw !== "generic") return { ok: true, key: raw };
  const name = `${row.displayName} ${row.key} ${row.vendor ?? ""}`.toLowerCase();
  for (const [pattern, key] of [
    [/seedance|seedream|byte/, "seedance"],
    [/kling|kuaishou/, "kling"],
    [/minimax|hailuo/, "minimax"],
    [/grok|xai/, "xai"],
    [/wan|qwen|alibaba/, "wan"],
    [/nano.?banana|google|imagen|veo|gemini/, "google"],
    [/gpt|openai|sora|dall/, "openai"]
  ]) if (pattern.test(name)) return { ok: false, key };
  return { ok: false, key: "generic" };
}

try {
  const groups = await db.platformAiModelGroup.findMany({ orderBy: [{ sortOrder: "asc" }, { key: "asc" }] });
  const byKey = new Map();
  for (const group of groups) {
    const list = byKey.get(group.key) ?? [];
    list.push(group);
    byKey.set(group.key, list);
  }

  const rows = groups.map((group) => {
    const logo = guessLogo(group);
    const issues = [];
    if (!KNOWN_LOGOS.has((group.logo ?? "").trim().toLowerCase()) || (group.logo ?? "").trim().toLowerCase() === "generic") issues.push(`logo:${group.logo ?? "null"}`);
    if ((byKey.get(group.key) ?? []).length > 1) issues.push("duplicate-key");
    if (group.providerType === "video" && IMAGE_HINTS.test(group.key) && !VIDEO_HINTS.test(group.key)) issues.push("image-model-as-video");
    if (group.providerType === "image" && VIDEO_HINTS.test(group.key) && !IMAGE_HINTS.test(group.key)) issues.push("video-model-as-image");
    if (!group.enabled) issues.push("disabled");

    return { key: group.key, displayName: group.displayName, vendor: group.vendor, providerType: group.providerType, logo: group.logo, suggestedLogo: logo.key, issues };
  });

  const problems = rows.filter((row) => row.issues.length > 0);
  const inherited = rows.filter((row) => row.priceMode === "inherit" && !row.priceCredits).length;
  if (asJson) {
    console.log(JSON.stringify({ total: rows.length, inheritedPrices: inherited, problems }, null, 2));
  } else {
    console.log(`model groups: ${rows.length}, with findings: ${problems.length}, price inherited: ${inherited}`);
    for (const row of problems) console.log(`- ${row.key.padEnd(24)} ${String(row.providerType).padEnd(6)} logo=${String(row.logo ?? "null").padEnd(10)} → ${row.suggestedLogo.padEnd(9)} ${row.issues.join(", ")}`);
    const duplicates = [...byKey.entries()].filter(([, list]) => list.length > 1);
    if (duplicates.length) {
      console.log("\nduplicate keys:");
      for (const [key, list] of duplicates) console.log(`- ${key}: ${list.map((row) => `${row.displayName} (${row.providerType})`).join(" | ")}`);
    }
  }
} finally {
  await db.$disconnect();
}
