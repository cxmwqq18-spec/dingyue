#!/usr/bin/env node
/**
 * 图像通道价格下限（跑在同步之后）。
 *
 * 生图通道目前没有模型级价目：报价一律回落到应用价的 1 积分，而上游
 * `billing_expr` 明确按分辨率/画质分档收费（同一个 gpt-image-2.6，xhigh 画质是
 * low 的 21 倍；seedream 4K 比 2K 贵）。客户选 4K 却按 1 积分卖 = 直接亏。
 *
 * 本脚本用上游表达式逐档代入成本，以「1K/low = 1 积分」为锚点，按成本比例
 * （向上取整，且每个更高档至少 +1）生成：
 *   priceImageQualities   { low: 1, medium: 2, high: 2, xhigh: 24, max: 4 }
 *   priceImageResolutions { "low@2K": 2, "low@4K": 2, … }
 * 非锚点档位额外加 10% 毛利，保证售价不低于成本 ×1.10。
 *
 * 只抬不降；已有人工模型价（priceEnabled && priceCredits > 1）保持不动；幂等。
 *
 * 成本上下文：一份请求生成 1 张图（`image_count: 1`）。上游表达式形如
 * `(...) * image_count`，代入 0 会让所有档位成本变成 0，无法生成比例，因此这里
 * 取 1 张图的经济含义。
 *
 * 成本表达式优先取通道自己同步下来的 `billingExpr`（同步已从 /api/pricing 写入），
 * 因此脚本不需要联网；`--pricing=<file>` 可改用一份本地抓包的上游响应。
 *
 *   node scripts/apply-image-price-floor.mjs                       # dry-run
 *   node scripts/apply-image-price-floor.mjs --pricing=/path.json  # 用本地抓包的上游响应
 *   node scripts/apply-image-price-floor.mjs --apply --confirm=apply-image-price-floor-2026-12-14
 */
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";

const CONFIRM_NAME = "apply-image-price-floor-2026-12-14";
const TARGET_MARGIN = 0.10;
const ANCHOR_CREDITS = 1;

const apply = process.argv.includes("--apply");
const confirmed = process.argv.includes(`--confirm=${CONFIRM_NAME}`);
const pricingFile = process.argv.find((arg) => arg.startsWith("--pricing="))?.slice("--pricing=".length);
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

/** 上游 tiered_expr 求值：tier(name, amount) / fixed(amount) / u(key) / param(key)。 */
function evaluateBillingExpr(expr, context) {
  if (!expr) return null;
  try {
    // Upstream expressions reference some facts as bare identifiers
    // (`... * image_count`), others through u("..."). Bind both.
    const reserved = new Set(["u", "tier", "param", "fixed"]);
    const names = Object.keys(context).filter((key) => /^[A-Za-z_$][\w$]*$/.test(key) && !reserved.has(key));
    const run = new Function(
      ...names, "u", "tier", "param", "fixed",
      `return (${expr});`
    );
    const value = run(
      ...names.map((key) => context[key]),
      (key) => context[key] ?? 0,
      (_name, amount) => amount,
      (key) => context[key] ?? "",
      (amount) => amount
    );
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function costFor(expr, { resolution, quality, aspect }) {
  return evaluateBillingExpr(expr, {
    mode: "text-to-image",
    request_count: 1,
    image_count: 1,
    // 上游表达式按原始大小写比较（"4K" ≠ "4k"）；这里必须传存储值，
    // 否则 2K/4K 会掉进 default 分支，把 1 积分的图按 2/3 积分卖。
    resolution: String(resolution ?? ""),
    quality: String(quality ?? ""),
    size: aspect,
    aspect_ratio: aspect
  });
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

/** Anchor = the tier the platform already sells at 1 credit. */
function pickAnchor(values, preferred) {
  return values.find((value) => value.toLowerCase() === preferred) ?? values[0];
}

function creditsFor(cost, anchorCost, isAnchor) {
  if (isAnchor) return ANCHOR_CREDITS;
  if (!(cost > 0) || !(anchorCost > 0)) return ANCHOR_CREDITS;
  return Math.max(ANCHOR_CREDITS + 1, Math.ceil((cost * (1 + TARGET_MARGIN)) / anchorCost));
}

/** Key-order-insensitive deep compare (Postgres jsonb reorders object keys). */
function canonicalJson(value) {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalJson(value[key])]));
  }
  return value;
}

function sameJson(left, right) {
  return JSON.stringify(canonicalJson(left ?? null)) === JSON.stringify(canonicalJson(right ?? null));
}

/** Optional upstream capture; the channel's synced billingExpr is the default. */
function loadPricingRows() {
  if (!pricingFile) return [];
  const payload = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), pricingFile), "utf8"));
  return Array.isArray(payload) ? payload : payload.models ?? payload.data ?? [];
}

const prisma = new PrismaClient();
const pricingRows = loadPricingRows();
const byName = new Map();
for (const row of pricingRows) {
  const name = row?.model_name ?? row?.model;
  if (!name || byName.has(name)) continue;
  byName.set(name, row);
}

const providers = await prisma.platformAiProvider.findMany({
  where: { providerType: "image", syncState: "synced" },
  select: {
    id: true, label: true, modelType: true, enabled: true,
    imageResolution: true, imageQuality: true, imageResolutions: true, imageQualities: true,
    imageAspectRatios: true, billingExpr: true, priceEnabled: true, priceCredits: true,
    priceImageQualities: true, priceImageResolutions: true
  }
});

const writes = [];
const skipped = [];
for (const provider of providers) {
  const upstream = byName.get(provider.modelType) ?? byName.get(provider.label);
  // Cost expression: the upstream capture when supplied, otherwise the
  // expression the sync already stored on this channel.
  const billingExpr = upstream?.billing_expr || provider.billingExpr;
  if (!billingExpr) { skipped.push({ provider, reason: "无 billing_expr（先同步计费元数据）" }); continue; }
  if (provider.priceEnabled && Number(provider.priceCredits ?? 0) > ANCHOR_CREDITS) {
    skipped.push({ provider, reason: `人工模型价 ${provider.priceCredits} 积分，保持不动` });
    continue;
  }

  const resolutions = unique((provider.imageResolutions ?? []).map((value) => String(value).trim()).filter(Boolean));
  const qualities = unique((provider.imageQualities ?? []).map((value) => String(value).trim().toLowerCase()).filter(Boolean));
  const resolutionTiers = resolutions.length ? resolutions : [provider.imageResolution || "1K"];
  const qualityTiers = qualities.length ? qualities : [String(provider.imageQuality || "low").toLowerCase()];
  const aspect = (provider.imageAspectRatios ?? [])[0] ?? "1:1";

  const anchorResolution = pickAnchor(resolutionTiers, "1k");
  const anchorQuality = pickAnchor(qualityTiers, "low");
  const anchorCost = costFor(billingExpr, { resolution: anchorResolution, quality: anchorQuality, aspect });
  if (!(anchorCost > 0)) { skipped.push({ provider, reason: "锚点成本为 0，无法按比例定价" }); continue; }

  // Resolution tiers are sold in size order. Each step above the anchor is at
  // least one credit more than the previous tier, so 2K < 4K even when the
  // upstream charges the same for both (flat-cost models).
  const resolutionRank = (value) => {
    const match = /^(\d+(?:\.\d+)?)K$/i.exec(String(value).trim());
    return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
  };
  const orderedResolutions = [...resolutionTiers].sort((left, right) => resolutionRank(left) - resolutionRank(right));
  const anchorResolutionIndex = Math.max(0, orderedResolutions.findIndex((value) => value === anchorResolution));
  const resolutionPricesFor = (quality) => {
    const prices = new Array(orderedResolutions.length).fill(0);
    prices[anchorResolutionIndex] = quality === anchorQuality
      ? ANCHOR_CREDITS
      : creditsFor(costFor(billingExpr, { resolution: anchorResolution, quality, aspect }), anchorCost, false);
    for (let index = anchorResolutionIndex + 1; index < orderedResolutions.length; index += 1) {
      const cost = costFor(billingExpr, { resolution: orderedResolutions[index], quality, aspect });
      prices[index] = Math.max(prices[index - 1] + 1, creditsFor(cost, anchorCost, false));
    }
    for (let index = anchorResolutionIndex - 1; index >= 0; index -= 1) {
      const cost = costFor(billingExpr, { resolution: orderedResolutions[index], quality, aspect });
      prices[index] = Math.max(1, Math.min(creditsFor(cost, anchorCost, false), Math.max(1, prices[index + 1] - 1)));
    }
    return prices;
  };

  const priceImageQualities = {};
  for (const quality of qualityTiers) {
    if (quality === anchorQuality && qualityTiers.length === 1) continue;
    priceImageQualities[quality] = resolutionPricesFor(quality)[anchorResolutionIndex];
  }

  const priceImageResolutions = {};
  if (qualityTiers.length > 1 && resolutionTiers.length > 1) {
    // Both dimensions are sold: the resolver looks up "quality@resolution"
    // first, so each combo needs its own entry or a 4K request would be priced
    // as its quality alone. Keys are lowercased because resolveAiProviderPrice
    // lowercases both parts before the composite lookup.
    for (const quality of qualityTiers) {
      const prices = resolutionPricesFor(quality);
      orderedResolutions.forEach((resolution, index) => {
        if (quality === anchorQuality && index === anchorResolutionIndex) return;
        priceImageResolutions[`${quality}@${resolution.toLowerCase()}`] = prices[index];
      });
    }
  } else if (resolutionTiers.length > 1) {
    const prices = resolutionPricesFor(anchorQuality);
    orderedResolutions.forEach((resolution, index) => {
      if (index === anchorResolutionIndex) return;
      priceImageResolutions[resolution.toLowerCase()] = prices[index];
    });
  } else if (qualityTiers.length > 1) {
    // Quality matrix alone already prices every tier; the resolution list is a
    // single value, so no resolution key is needed.
  }

  const next = {
    priceEnabled: true,
    priceCredits: ANCHOR_CREDITS,
    priceImageQualities: Object.keys(priceImageQualities).length ? priceImageQualities : null,
    priceImageResolutions: Object.keys(priceImageResolutions).length ? priceImageResolutions : null
  };
  const changed = provider.priceEnabled !== next.priceEnabled
    || Number(provider.priceCredits ?? 0) !== next.priceCredits
    || !sameJson(provider.priceImageQualities, next.priceImageQualities)
    || !sameJson(provider.priceImageResolutions, next.priceImageResolutions);
  if (!changed) continue;

  writes.push({
    provider,
    next,
    anchor: `${anchorQuality}/${anchorResolution}`,
    anchorCost,
    costTable: Object.fromEntries([
      ...qualityTiers.map((quality) => [`${quality}`, costFor(billingExpr, { resolution: anchorResolution, quality, aspect })]),
      ...resolutionTiers.map((resolution) => [`${resolution}`, costFor(billingExpr, { resolution, quality: anchorQuality, aspect })])
    ])
  });
}

console.log(`target: ${target}; cost source: ${pricingFile ? pricingFile : "channel billingExpr"}; image channels: ${providers.length}; planned writes: ${writes.length}; skipped: ${skipped.length}`);
for (const write of writes) {
  console.log(`  ~ ${write.provider.label.padEnd(26)} anchor ${write.anchor} cost $${write.anchorCost.toFixed(3)}`);
  if (Object.keys(write.next.priceImageQualities ?? {}).length) console.log(`      qualities ${JSON.stringify(write.next.priceImageQualities)}`);
  if (Object.keys(write.next.priceImageResolutions ?? {}).length) console.log(`      resolutions ${JSON.stringify(write.next.priceImageResolutions)}`);
}
for (const item of skipped) console.log(`  - ${item.provider.label.padEnd(26)} ${item.reason}`);

if (apply && writes.length) {
  await prisma.$transaction(writes.map((write) => prisma.platformAiProvider.update({
    where: { id: write.provider.id },
    data: {
      priceEnabled: write.next.priceEnabled,
      priceCredits: write.next.priceCredits,
      priceImageQualities: write.next.priceImageQualities,
      priceImageResolutions: write.next.priceImageResolutions,
      priceReviewedAt: new Date()
    }
  })));
  console.log(`applied: ${writes.length}`);
}

await prisma.$disconnect();
