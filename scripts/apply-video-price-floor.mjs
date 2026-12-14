#!/usr/bin/env node
/**
 * 视频通道价格下限（跑在每次同步之后）。
 *
 * 同步会把上游新增的时长（例如 3s、1s）带进来，短时长在上游通常有固定起步价
 * （`seconds <= 3 ? tier("base-3s", …)`），按 15s 斜率插值会亏。本脚本用上游
 * `billing_expr` 代入每个可售锚点算出成本，凡是售价低于成本的锚点，
 * 自动抬到 成本×1.08（取整，至少 +1），写回该通道自己的价目表。
 * 已经高于成本的档位（例如统一价 15s=20）保持不动，尽量维持全站同价。
 *
 * 只抬高、不降低；已有更高价保持不变；幂等。
 *
 *   node scripts/apply-video-price-floor.mjs            # dry-run
 *   node scripts/apply-video-price-floor.mjs --apply --confirm=apply-video-price-floor-2026-12-14
 */
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const CONFIRM_NAME = "apply-video-price-floor-2026-12-14";
const SAFETY = 1;
const TARGET = 1.08;
const ANCHORS = [1, 2, 3, 4, 5, 6, 8, 10, 15, 30];
const FACTORS = { "360p": 0.55, "480p": 0.7, "540p": 0.8, "720p": 1, "768p": 1, "1080p": 1.35, "2k": 1.9, "4k": 2.5 };
const SELLABLE_RESOLUTIONS = ["360p", "480p", "540p", "720p", "768p", "1080p"];

const apply = process.argv.includes("--apply");
const confirmed = process.argv.includes(`--confirm=${CONFIRM_NAME}`);
const target = (process.env.DATABASE_TARGET || readEnv("DATABASE_TARGET") || "production").toLowerCase();
if (apply && target === "production" && !confirmed) throw new Error(`Production runs require --confirm=${CONFIRM_NAME}`);

function readEnv(key) {
  for (const file of [".env.local", ".env"]) {
    const full = path.resolve(process.cwd(), file);
    if (!fs.existsSync(full)) continue;
    const match = fs.readFileSync(full, "utf8").match(new RegExp(`^${key}=(.*)$`, "m"));
    if (match) return match[1].trim().replace(/^"|"$/g, "");
  }
  return undefined;
}

function upstreamCost(row, seconds, resolution) {
  if (!row?.billing_expr) return null;
  const ctx = { seconds, resolution, mode: "text-to-video", request_count: 1, image_count: 0, video_count: 0, audio_count: 0, aspect_ratio: "9:16" };
  try {
    const value = new Function("u", "tier", `return (${row.billing_expr});`)((key) => ctx[key] ?? 0, (_name, amount) => amount);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/** 通道在某个锚点的当前售价（与 ai-provider-pricing.ts 的算法一致）。 */
function currentPrice(card, billingMode, baseCredits, seconds, resolution) {
  let unit;
  if (typeof card[String(seconds)] === "number") unit = card[String(seconds)];
  else if (billingMode === "per_second") {
    const anchor = [[15, card["15"]], [30, card["30"]], [10, card["10"]], [6, card["6"]]]
      .find(([, price]) => typeof price === "number" && price > 0);
    unit = anchor ? Math.max(1, Math.round(seconds * anchor[1] / anchor[0])) : baseCredits;
  } else unit = baseCredits;
  const factor = FACTORS[String(resolution).toLowerCase()] ?? 1;
  return Math.max(1, Math.round(unit * factor));
}

const prisma = new PrismaClient();
const relay = await prisma.platformAiRelay.findFirst({ where: { enabled: true }, select: { baseUrl: true, pricingApiToken: true } });
const pricingRows = relay?.pricingApiToken
  ? (await (await fetch(relay.baseUrl.replace(/\/+$/, "") + "/api/pricing", { headers: { Authorization: `Bearer ${relay.pricingApiToken}`, "New-Api-User": "1" } })).json()).data || []
  : [];
const byName = new Map(pricingRows.map((row) => [row.model_name, row]));

const providers = await prisma.platformAiProvider.findMany({
  where: { providerType: "video", syncState: "synced" },
  select: { id: true, label: true, modelType: true, billingMode: true, priceCredits: true, priceVideoDurations: true, videoResolutions: true, videoDurations: true, minDuration: true, maxDuration: true }
});

const writes = [];
for (const provider of providers) {
  const upstream = byName.get(provider.modelType) ?? byName.get(provider.label);
  if (!upstream?.billing_expr) continue;
  const resolutions = (provider.videoResolutions ?? []).map(String).filter((value) => SELLABLE_RESOLUTIONS.includes(value.toLowerCase()));
  const primary = resolutions.find((value) => value.toLowerCase() === "720p")
    ?? resolutions.find((value) => value.toLowerCase() === "768p")
    ?? resolutions[0];
  if (!primary) continue;
  const card = { ...(provider.priceVideoDurations ?? {}) };
  let changed = false;
  const raised = [];
  for (const seconds of ANCHORS) {
    if (provider.minDuration !== null && seconds < provider.minDuration) continue;
    if (provider.maxDuration !== null && seconds > provider.maxDuration) continue;
    if (provider.minDuration === null && !(provider.videoDurations ?? []).includes(seconds)) continue;
    const cost = upstreamCost(upstream, seconds, primary.toLowerCase());
    if (cost === null || cost <= 0) continue;
    const price = currentPrice(card, provider.billingMode, provider.priceCredits || 20, seconds, primary);
    if (price < cost * SAFETY) {
      const next = Math.max(price + 1, Math.ceil(cost * TARGET));
      card[String(seconds)] = next;
      changed = true;
      raised.push(`${seconds}s:${price}→${next}`);
    }
  }
  if (changed) writes.push({ provider, card, raised, primary });
}

console.log(`target: ${target}; pricing rows: ${pricingRows.length}; channels needing a floor: ${writes.length}`);
for (const write of writes) console.log(`  ~ ${write.provider.label.padEnd(24)} ${write.primary.padEnd(6)} ${write.raised.join(" ")}`);

if (apply && writes.length) {
  await prisma.$transaction(writes.map((write) => prisma.platformAiProvider.update({
    where: { id: write.provider.id },
    data: { priceEnabled: true, priceVideoDurations: write.card, priceReviewedAt: new Date() }
  })));
  console.log(`applied: ${writes.length}`);
}

await prisma.$disconnect();
