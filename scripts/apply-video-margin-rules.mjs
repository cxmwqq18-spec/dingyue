#!/usr/bin/env node
/**
 * 低成本安全线（owner 2026-12-14 决定 A：分辨率系数 + 倒挂模型单独调价）。
 *
 * 1) 720p 仍倒挂的模型，按上游成本 ×1.2 覆盖标准价目表；
 * 2) 高分辨率成本极端（Hailuo 2.3 1080p≈117、Flux 3 Video 1080p≈73.5）的
 *    通道，直接移除 1080p，避免客户选到必亏档。
 *
 * 上游成本依据：/api/pricing 的 billing_expr 在 seconds=6/10/15/30、720p 下代入。
 *
 *   node scripts/apply-video-margin-rules.mjs            # dry-run
 *   node scripts/apply-video-margin-rules.mjs --apply --confirm=apply-video-margin-rules-2026-12-14
 */
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const CONFIRM_NAME = "apply-video-margin-rules-2026-12-14";

const modelCards = {
  // label 关键字 → 价目表（上游 720p 成本 ×~1.2 后取整）
  "seedance-2.5": { "5": 14, "6": 16, "8": 22, "10": 27, "15": 40, "30": 80 },
  "seedance-2-5-promo": { "5": 10, "6": 10, "8": 15, "10": 17, "15": 26, "30": 51 },
  "kling-3.0-turbo": { "5": 12, "6": 12, "8": 15, "10": 15, "15": 29, "30": 58 },
  "happyhorse-1.1": { "5": 12, "6": 13, "8": 20, "10": 21, "15": 31, "30": 62 },
  "kling-v3-omni-cankao": { "5": 10, "6": 11, "8": 15, "10": 20, "15": 29, "30": 58 },
  "flux-3-video": { "5": 20, "6": 20, "8": 35, "10": 35, "15": 54, "30": 108 }
};

const drop1080p = ["minimax-hailuo-2.3", "flux-3-video"];
// 上游只认 768p/1080p 的模型不能挂 720p：上游会把 720p 当 1080p 计费（7.8/秒）。
const setResolutions = { "minimax-hailuo-2.3": ["768p"] };

const apply = process.argv.includes("--apply");
const confirmed = process.argv.includes(`--confirm=${CONFIRM_NAME}`);
const target = (process.env.DATABASE_TARGET || readEnv("DATABASE_TARGET") || "production").toLowerCase();

if (apply && target === "production" && !confirmed) {
  throw new Error(`Production runs require --confirm=${CONFIRM_NAME}`);
}

function readEnv(key) {
  for (const file of [".env.local", ".env"]) {
    const full = path.resolve(process.cwd(), file);
    if (!fs.existsSync(full)) continue;
    const match = fs.readFileSync(full, "utf8").match(new RegExp(`^${key}=(.*)$`, "m"));
    if (match) return match[1].trim().replace(/^"|"$/g, "");
  }
  return undefined;
}

const prisma = new PrismaClient();
const providers = await prisma.platformAiProvider.findMany({
  where: { providerType: "video", syncState: "synced" },
  select: { id: true, label: true, modelType: true, videoResolutions: true, priceVideoDurations: true, priceEnabled: true }
});

const normalize = (value) => String(value || "").toLowerCase().replace(/[._]/g, "-");
const cardKeys = Object.fromEntries(Object.entries(modelCards).map(([key, card]) => [normalize(key), card]));
const dropKeys = new Set(drop1080p.map(normalize));
const resolutionKeys = Object.fromEntries(Object.entries(setResolutions).map(([key, value]) => [normalize(key), value]));

const updates = [];
for (const provider of providers) {
  const key = cardKeys[normalize(provider.label)] ?? cardKeys[normalize(provider.modelType)];
  if (key) {
    updates.push({
      provider,
      reason: `card ${JSON.stringify(key)}`,
      data: { priceEnabled: true, priceCredits: 20, priceVideoDurations: key, priceReviewedAt: new Date() }
    });
  }
  const fixedRes = resolutionKeys[normalize(provider.label)] ?? resolutionKeys[normalize(provider.modelType)];
  if (fixedRes) {
    const current = (provider.videoResolutions ?? []).map(String);
    if (JSON.stringify(current) !== JSON.stringify(fixedRes)) {
      updates.push({ provider, reason: `resolutions ${JSON.stringify(current)} → ${JSON.stringify(fixedRes)}`, data: { videoResolutions: fixedRes } });
    }
  }
  const dropKey = dropKeys.has(normalize(provider.label)) || dropKeys.has(normalize(provider.modelType));
  if (dropKey && (provider.videoResolutions ?? []).some((value) => String(value).toLowerCase() === "1080p")) {
    updates.push({
      provider,
      reason: "drop 1080p",
      data: { videoResolutions: (provider.videoResolutions ?? []).filter((value) => String(value).toLowerCase() !== "1080p") }
    });
  }
}

console.log(`target: ${target}; video channels: ${providers.length}; planned writes: ${updates.length}`);
for (const update of updates) console.log(`  ~ ${update.provider.label.padEnd(24)} ${update.reason}`);

if (apply && updates.length) {
  await prisma.$transaction(updates.map((update) => prisma.platformAiProvider.update({ where: { id: update.provider.id }, data: update.data })));
  console.log(`applied: ${updates.length}`);
}

await prisma.$disconnect();
