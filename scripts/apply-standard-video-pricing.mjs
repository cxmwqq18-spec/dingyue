#!/usr/bin/env node
/**
 * 统一视频通道价目表（owner 2026-12-14 决定：全站统一价）。
 *
 *   6s = 8 分   10s = 13 分   15s = 20 分   30s = 40 分
 *
 * 未在表内的整秒（例如 7s、12s）由通道自身的每秒单价按 15 秒档斜率推导，
 * 因此所有模型族在同一秒数上报价一致，不再出现“只有 3 条通道有折扣价、
 * 其余回落 4 积分/秒（15s=60）”的价差。
 *
 * 只改计价字段（priceEnabled / priceCredits / priceVideoDurations /
 * priceReviewedAt），不动能力、优先级、启停状态与图片计价。
 *
 *   node scripts/apply-standard-video-pricing.mjs            # dry-run
 *   node scripts/apply-standard-video-pricing.mjs --apply    # 本地
 *   … --apply --confirm=apply-standard-video-pricing-2026-12-14   # 生产
 */
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

// 5s / 8s 也显式列出：按次通道不会对表外秒数做插值，会落回基础价，
// 列出后 Veo(8s) 与 Kling(5s) 和按秒族同价。
const standardCard = { "5": 7, "6": 8, "8": 11, "10": 13, "15": 20, "30": 40 };
const baseCredits = 20;
const CONFIRM_NAME = "apply-standard-video-pricing-2026-12-14";

function hasArgument(flag) {
  return process.argv.includes(flag);
}

function readEnvValue(key) {
  for (const file of [".env.local", ".env"]) {
    const full = path.resolve(process.cwd(), file);
    if (!fs.existsSync(full)) continue;
    const match = fs.readFileSync(full, "utf8").match(new RegExp(`^${key}=(.*)$`, "m"));
    if (match) return match[1].trim().replace(/^"|"$/g, "");
  }
  return undefined;
}

function databaseTarget() {
  const raw = process.env.DATABASE_TARGET || readEnvValue("DATABASE_TARGET");
  if (raw) return raw.trim().toLowerCase();
  const url = process.env.DATABASE_URL || readEnvValue("DATABASE_URL") || "";
  if (/localhost|127\.0\.0\.1/.test(url)) return "local";
  return "production";
}

function sameCard(current) {
  if (!current || typeof current !== "object" || Array.isArray(current)) return false;
  const keys = Object.values(current).map((value) => Number(value));
  if (keys.length !== 6) return false;
  return Object.entries(standardCard).every(([key, value]) => current[key] === value);
}

const apply = hasArgument("--apply");
const confirmed = hasArgument(`--confirm=${CONFIRM_NAME}`);
const target = databaseTarget();

if (apply && target === "production" && !confirmed) {
  throw new Error(`Production pricing updates require --confirm=${CONFIRM_NAME}`);
}
if (apply && target !== "production" && process.env.ALLOW_LOCAL_APPLY !== "1") {
  // 本地铺价会直接改变开发库报价，默认只允许 dry-run。
  throw new Error("Local apply is opt-in: set ALLOW_LOCAL_APPLY=1");
}

const prisma = new PrismaClient();
const providers = await prisma.platformAiProvider.findMany({
  where: { providerType: "video", syncState: "synced" },
  select: { id: true, label: true, priceEnabled: true, priceCredits: true, priceVideoDurations: true }
});

const changes = providers.filter((provider) =>
  !provider.priceEnabled
  || provider.priceCredits !== baseCredits
  || !sameCard(provider.priceVideoDurations)
);

console.log(`target: ${target}`);
console.log(`video channels: ${providers.length}; need pricing writes: ${changes.length}`);
for (const provider of changes.slice(0, 12)) {
  console.log(`  ~ ${provider.label.padEnd(28)} ${provider.priceEnabled ? JSON.stringify(provider.priceVideoDurations) : "disabled"} → standard`);
}
if (changes.length > 12) console.log(`  … and ${changes.length - 12} more`);

if (apply && changes.length) {
  await prisma.$transaction(changes.map((provider) => prisma.platformAiProvider.update({
    where: { id: provider.id },
    data: {
      priceEnabled: true,
      priceCredits: baseCredits,
      priceVideoDurations: standardCard,
      priceReviewedAt: new Date()
    }
  })));
  console.log(`applied: ${changes.length}`);
}

const remaining = await prisma.platformAiProvider.count({
  where: {
    providerType: "video",
    syncState: "synced",
    OR: [{ priceEnabled: false }, { priceCredits: { not: baseCredits } }]
  }
});
console.log(`remaining channels without the standard card: ${remaining}`);
await prisma.$disconnect();
