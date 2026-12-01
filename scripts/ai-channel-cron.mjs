#!/usr/bin/env node
// AI channel maintenance: probe enabled channels, sync yingling's catalogue,
// and alert when a family has no healthy channel.
//
// Runs on the release host (cwd = release). It mints a short-lived platform
// session for the admin API, so it exercises exactly the same endpoints the
// admin UI uses. Run every 30 minutes from cron.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library.js";
import "./load-runtime-env.mjs";

const APPLY = !process.argv.includes("--dry-run");
const BASE = process.env.AI_ADMIN_ORIGIN || "http://127.0.0.1:3010";
const HOST = process.env.AI_ADMIN_HOST || "mydreamshoots.xyz";
const db = new PrismaClient();

function csrfSecret() {
  const file = path.join(process.cwd(), ".env.local");
  const raw = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const value = raw.match(/^CSRF_SECRET=(.*)$/m)?.[1]?.trim().replace(/^"|"$/g, "");
  return value || process.env.CSRF_SECRET || "dev-csrf-secret-change-me";
}

(async () => {
  const admin = await db.platformAdmin.findFirst({ where: { role: { in: ["super_admin", "ops"] } }, select: { id: true } });
  if (!admin) throw new Error("no platform admin");
  const sessionId = `sess_cron_${Date.now()}`;
  await db.platformSession.create({ data: { id: sessionId, platformAdminId: admin.id, expiresAt: new Date(Date.now() + 30 * 60_000) } });
  const nonce = crypto.randomBytes(24).toString("base64url");
  const csrf = `${nonce}.${crypto.createHmac("sha256", csrfSecret()).update(`platform:${sessionId}:${nonce}`).digest("base64url")}`;
  const call = async (pathname, body) => {
    const response = await fetch(`${BASE}${pathname}`, {
      method: body ? "POST" : "GET",
      headers: {
        ...(body ? { "content-type": "application/json", "x-csrf-token": csrf } : {}),
        cookie: `platform_session=${sessionId}; platform_csrf=${csrf}`,
        "x-forwarded-host": HOST,
        "x-forwarded-proto": "https"
      },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: response.status, json: await response.json().catch(() => ({})) };
  };
  try {
    const summary = { probes: 0, probeFailed: 0, created: 0, removed: 0, renamed: 0, alerts: [] };

    // 1. Probe every enabled channel (cheap: catalogue lookup, no generation).
    const enabled = await db.platformAiProvider.findMany({ where: { enabled: true }, select: { id: true, modelType: true } });
    for (const provider of enabled) {
      const result = await call("/api/platform/ai-providers", { action: "probe", providerId: provider.id });
      summary.probes += 1;
      if (!(result.json?.probe?.ok)) { summary.probeFailed += 1; console.error(`probe failed: ${provider.modelType} ${result.json?.probe?.message ?? result.status}`); }
    }

    // 2. Sync the upstream catalogue (safe actions only: add disabled, mark removed).
    if (APPLY) {
      const relay = await db.platformAiRelay.findFirst({ where: { enabled: true }, select: { id: true } });
      if (relay) {
        const preview = await call("/api/platform/ai-relays", { action: "preview", relayId: relay.id });
        const plan = preview.json?.plan;
        if (plan && (plan.created > 0 || plan.removed > 0)) {
          const applied = await call("/api/platform/ai-relays", { action: "sync", relayId: relay.id });
          summary.created = applied.json?.applied?.created ?? 0;
          summary.removed = applied.json?.applied?.removed ?? 0;
          summary.renamed = applied.json?.applied?.renamed ?? 0;
        }
      }
    }

    // 3. Alert when a customer-visible family has no healthy channel.
    const groups = await db.platformAiModelGroup.findMany({ where: { enabled: true, providerType: "video" }, include: { providers: { select: { enabled: true, healthState: true, cooldownUntil: true } } } });
    for (const group of groups) {
      // Only families that are actually on sale can be "broken": a family whose
      // channels are all disabled is simply not offered yet, not failing.
      const active = group.providers.filter((provider) => provider.enabled);
      if (!active.length) continue;
      const healthy = active.filter((provider) => provider.healthState !== "down").length;
      if (healthy > 0) continue;
      summary.alerts.push(group.key);
      const recent = await db.platformAiChannelEvent.findFirst({ where: { kind: "alert", detail: { path: ["group"], equals: group.key } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
      if (recent && Date.now() - recent.createdAt.getTime() < 6 * 3600_000) continue;
      await db.platformAiChannelEvent.create({ data: { id: `aicev_${crypto.randomUUID()}`, kind: "alert", detail: { group: group.key, healthy: 0 } } });
    }

    // Optional webhook: one message per run, only when something needs eyes.
    const webhook = process.env.AI_ALERT_WEBHOOK_URL?.trim();
    if (webhook && (summary.alerts.length || summary.probeFailed)) {
      try {
        await fetch(webhook, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: `AIVideosUGC 渠道告警：${summary.alerts.length} 个族无健康通道，${summary.probeFailed} 条探活失败`, detail: summary })
        });
      } catch (error) {
        console.error("alert webhook failed", String(error).slice(0, 160));
      }
    }
    console.log(JSON.stringify({ ok: true, at: new Date().toISOString(), ...summary }));
  } finally {
    await db.platformSession.deleteMany({ where: { id: sessionId } });
    await db.$disconnect();
  }
})().catch(async (error) => {
  if (error instanceof PrismaClientKnownRequestError) console.error(error.message);
  else console.error(error);
  await db.$disconnect().catch(() => undefined);
  process.exit(1);
});
