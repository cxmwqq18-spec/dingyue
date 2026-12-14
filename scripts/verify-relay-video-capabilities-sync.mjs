#!/usr/bin/env node
/**
 * End-to-end verification of upstream `video_settings` capability sync.
 *
 * Runs the REAL admin route (`POST /api/platform/ai-relays`, preview + sync) on
 * the local dev server against a stand-in relay that publishes `/v1/models` and
 * `/api/pricing` in the New API shape. The stand-in exists because the local
 * relay row has no stored pricing access token: yinglingapi retired legacy
 * access tokens, so `/api/pricing` cannot be read from this machine.
 *
 * Capability option lists use the values the upstream publishes per model
 * (viduq4 3–16s / 540p–4k, minimax 768p 6+10, veo 8s, kling 5/10/15,
 * seedance 4–30s, wan 2–30s). Everything else (plan, apply, idempotency,
 * price-card preservation, catalog quote) goes through the real app.
 *
 * Usage: node scripts/verify-relay-video-capabilities-sync.mjs [--keep]
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";
import { defaultProviderCapabilities } from "../src/lib/ai-model-capability-defaults.ts";

const BASE = process.env.AI_ADMIN_ORIGIN || "http://127.0.0.1:3002";
const HOST = new URL(BASE).host;
const SITE_ID = "site_aidreamcapes";
const KEEP = process.argv.includes("--keep");
const db = new PrismaClient();
const report = { steps: [], models: {}, quotes: [], filtered: [], problems: [] };

const log = (step, detail) => {
  report.steps.push({ step, ...detail });
  console.log(`\n== ${step} ==`);
  if (detail && Object.keys(detail).length) console.log(JSON.stringify(detail, null, 1));
};

function csrfSecret() {
  const file = path.join(process.cwd(), ".env.local");
  const raw = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  return raw.match(/^CSRF_SECRET=(.*)$/m)?.[1]?.trim().replace(/^"|"$/g, "")
    || process.env.CSRF_SECRET || process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || "dev-csrf-secret-change-me";
}

// ---------------------------------------------------------------------------
// Stand-in upstream (New API shape)
// ---------------------------------------------------------------------------
const dense = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => index + from);

let upstreamPricing = [
  {
    model_name: "viduq4",
    billing_mode: "tiered_expr",
    billing_expr: 'tier("base", u("seconds") * (u("resolution") == "1080p" ? 0.04 : 0.02))',
    pricing_version: "standin-1",
    video_settings: {
      duration_options: dense(3, 16),
      resolution_options: ["540p", "720p", "1080p", "2k", "4k"],
      aspect_ratio_options: ["16:9", "9:16", "1:1"],
      max_image_refs: 15,
      max_video_refs: 0,
      max_audio_refs: 3
    }
  },
  {
    model_name: "minimax-hailuo-2-3",
    billing_mode: "tiered_expr",
    billing_expr: 'tier("base", u("seconds") * 0.03)',
    video_settings: {
      duration_options: [6, 10],
      resolution_options: ["768p"],
      aspect_ratio_options: ["16:9", "9:16"],
      max_image_refs: 2,
      max_video_refs: 0,
      max_audio_refs: 0
    }
  },
  {
    model_name: "veo-3.1",
    billing_mode: "tiered_expr",
    billing_expr: 'tier("base", u("request_count") * 0.4)',
    video_settings: {
      duration_options: [8],
      resolution_options: ["720p", "1080p"],
      aspect_ratio_options: ["16:9", "9:16"],
      max_image_refs: 3,
      max_video_refs: 0,
      max_audio_refs: 0
    }
  },
  {
    model_name: "kling-v3",
    billing_mode: "tiered_expr",
    billing_expr: 'tier("base", u("request_count") * 0.35)',
    video_settings: {
      duration_options: [5, 10, 15],
      resolution_options: ["720p", "1080p"],
      aspect_ratio_options: ["16:9", "9:16", "1:1"],
      max_image_refs: 4,
      max_video_refs: 1,
      max_audio_refs: 0
    }
  },
  {
    model_name: "seedance-2.5",
    billing_mode: "tiered_expr",
    billing_expr: 'tier("base", u("seconds") * 0.05)',
    video_settings: {
      duration_options: dense(4, 30),
      resolution_options: ["480p", "720p", "1080p", "4k"],
      aspect_ratio_options: ["16:9", "9:16", "1:1", "21:9"],
      max_image_refs: 9,
      max_video_refs: 3,
      max_audio_refs: 3
    }
  },
  {
    model_name: "wan-3.0",
    billing_mode: "tiered_expr",
    billing_expr: 'tier("base", u("seconds") * 0.06)',
    video_settings: {
      duration_options: dense(2, 30),
      resolution_options: ["1080p"],
      aspect_ratio_options: ["16:9", "9:16", "1:1"],
      max_image_refs: 10,
      max_video_refs: 3,
      max_audio_refs: 3
    }
  },
  // Legacy row: no video_settings, no expression. The sync must leave the
  // channel's capability values and billing fields exactly as they are.
  { model_name: "legacy-video-line", billing_mode: "ratio", billing_expr: "" }
];

const MODEL_IDS = ["viduq4", "minimax-hailuo-2-3", "veo-3.1", "kling-v3", "seedance-2.5", "wan-3.0", "legacy-video-line"];

const upstream = http.createServer((request, response) => {
  if (request.url?.startsWith("/v1/models")) {
    if (request.headers.authorization !== "Bearer sk_standin_relay") {
      response.writeHead(401, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: { message: "Invalid token" } }));
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({
      object: "list",
      data: MODEL_IDS.map((id) => ({ id, object: "model", created: 0, owned_by: "task plugin", supported_endpoint_types: ["openai", "openai-video"] }))
    }));
    return;
  }
  if (request.url?.startsWith("/api/pricing")) {
    if (request.headers.authorization !== "Bearer tok_standin_pricing") {
      response.writeHead(401, { "content-type": "application/json" });
      response.end(JSON.stringify({ code: "AUTH_UNAUTHORIZED", message: "Unauthorized, invalid access token" }));
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ success: true, data: upstreamPricing, pricing_version: "standin-1" }));
    return;
  }
  response.writeHead(404, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: { message: "not found" } }));
});
await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
const standinBase = `http://127.0.0.1:${upstream.address().port}`;

// ---------------------------------------------------------------------------
// Session helpers
// ---------------------------------------------------------------------------
const secret = csrfSecret();
let relayId = "";
let platformSessionId = "";
let customerSessionId = "";

async function call(pathname, method, body, cookieHeaders) {
  const response = await fetch(`${BASE}${pathname}`, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...cookieHeaders,
      "x-forwarded-host": HOST,
      "x-forwarded-proto": "http"
    },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: response.status, json: await response.json().catch(() => ({})) };
}

const providerSnapshot = async () => {
  const rows = await db.platformAiProvider.findMany({ orderBy: { id: "asc" } });
  return rows;
};
const touchedFields = (row) => ({
  videoDurations: row.videoDurations,
  videoAspectRatios: row.videoAspectRatios,
  videoResolutions: row.videoResolutions,
  minDuration: row.minDuration,
  maxDuration: row.maxDuration,
  maxImagesPerRequest: row.maxImagesPerRequest,
  maxVideoInputs: row.maxVideoInputs,
  maxAudioInputs: row.maxAudioInputs,
  videoNativeSpeech: row.videoNativeSpeech,
  billingMode: row.billingMode,
  billingExpr: row.billingExpr,
  priceEnabled: row.priceEnabled,
  priceCredits: row.priceCredits,
  priceVideoDurations: row.priceVideoDurations,
  priceVideoResolutions: row.priceVideoResolutions,
  enabled: row.enabled,
  priority: row.priority,
  preferred: row.preferred,
  groupId: row.groupId
});

const baselineRows = await providerSnapshot();
const baselineById = new Map(baselineRows.map((row) => [row.id, { ...row }]));

try {
  const admin = await db.platformAdmin.findFirst({ where: { role: { in: ["super_admin", "ops"] } }, select: { id: true } });
  platformSessionId = `sess_capverify_${Date.now()}`;
  await db.platformSession.create({ data: { id: platformSessionId, platformAdminId: admin.id, expiresAt: new Date(Date.now() + 20 * 60_000) } });
  const platformNonce = crypto.randomBytes(24).toString("base64url");
  const platformCsrf = `${platformNonce}.${crypto.createHmac("sha256", secret).update(`platform:${platformSessionId}:${platformNonce}`).digest("base64url")}`;
  const platformCookie = { cookie: `platform_session=${platformSessionId}; platform_csrf=${platformCsrf}`, "x-csrf-token": platformCsrf };

  // -------------------------------------------------------------------------
  // 1. Temporary relay with a stand-in upstream
  // -------------------------------------------------------------------------
  const created = await call("/api/platform/ai-relays", "PUT", {
    label: "capability-sync-verify",
    baseUrl: standinBase,
    apiKey: "sk_standin_relay",
    pricingApiToken: "tok_standin_pricing",
    enabled: false
  }, platformCookie);
  relayId = created.json?.relay?.id ?? "";
  if (!relayId) throw new Error(`relay create failed: ${created.status} ${JSON.stringify(created.json)}`);
  log("relay_created", { relayId, status: created.status });

  // -------------------------------------------------------------------------
  // 2. Preview (no writes)
  // -------------------------------------------------------------------------
  const preview = await call("/api/platform/ai-relays", "POST", { action: "preview", relayId }, platformCookie);
  if (preview.status !== 200) throw new Error(`preview failed: ${preview.status} ${JSON.stringify(preview.json)}`);
  const plan = preview.json.plan;
  log("preview_plan", { created: plan.created, updated: plan.updated, unchanged: plan.unchanged, removed: plan.removed, pricing: plan.pricing, message: preview.json.message });

  const beforeAfter = (entry) => {
    const defaults = entry.capabilities;
    return {
      action: entry.action,
      billingMode: entry.billingMode ?? null,
      from: entry.from ?? null,
      to: defaults
        ? {
          durations: defaults.durations,
          minDuration: defaults.minDuration,
          maxDuration: defaults.maxDuration,
          durationMode: defaults.durationMode,
          aspects: defaults.aspects,
          resolutions: defaults.resolutions,
          maxImages: defaults.maxImages,
          maxVideoInputs: defaults.maxVideoInputs,
          maxAudioInputs: defaults.maxAudioInputs
        }
        : null,
      filteredResolutions: defaults?.filteredResolutions ?? [],
      notes: defaults?.notes ?? [],
      reason: entry.reason
    };
  };

  for (const entry of plan.entries) {
    if (!MODEL_IDS.includes(entry.upstreamModelId)) continue;
    report.models[entry.upstreamModelId] = { preview: beforeAfter(entry), beforeDefaults: null };
  }

  // -------------------------------------------------------------------------
  // 3. First sync
  // -------------------------------------------------------------------------
  const firstSync = await call("/api/platform/ai-relays", "POST", { action: "sync", relayId }, platformCookie);
  if (firstSync.status !== 200) throw new Error(`sync failed: ${firstSync.status} ${JSON.stringify(firstSync.json)}`);
  log("sync_first", { applied: firstSync.json.applied, message: firstSync.json.message });

  const rowsAfterFirst = await db.platformAiProvider.findMany({ where: { relayId }, orderBy: { upstreamModelId: "asc" } });
  const byModel = new Map(rowsAfterFirst.map((row) => [row.upstreamModelId, row]));
  for (const [modelId, record] of Object.entries(report.models)) {
    const row = byModel.get(modelId);
    record.afterSync = row ? touchedFields(row) : null;
  }

  // What the local capability table would have produced (the "before" side).
  for (const [modelId, record] of Object.entries(report.models)) {
    const defaults = defaultProviderCapabilities({ modelId, providerType: "video" });
    record.beforeDefaults = {
      durations: defaults.videoDurations,
      minDuration: defaults.minDuration,
      maxDuration: defaults.maxDuration,
      resolutions: defaults.videoResolutions,
      aspects: defaults.videoAspectRatios,
      maxImages: defaults.maxImagesPerRequest,
      maxVideoInputs: defaults.maxVideoInputs,
      maxAudioInputs: defaults.maxAudioInputs,
      source: defaults.source
    };
  }

  // -------------------------------------------------------------------------
  // 4. Idempotency: second sync must report 0 capability changes / 0 creates
  // -------------------------------------------------------------------------
  const secondSync = await call("/api/platform/ai-relays", "POST", { action: "sync", relayId }, platformCookie);
  const rowsAfterSecond = await db.platformAiProvider.findMany({ where: { relayId }, orderBy: { upstreamModelId: "asc" } });
  const snapshotAfterSecond = rowsAfterSecond.map((row) => [row.id, touchedFields(row)]);
  const idempotent = secondSync.json.applied.capabilityUpdated === 0
    && secondSync.json.applied.created === 0
    && secondSync.json.applied.updated === 0
    && JSON.stringify(snapshotAfterSecond) === JSON.stringify(rowsAfterFirst.map((row) => [row.id, touchedFields(row)]));
  log("sync_second_idempotent", { applied: secondSync.json.applied, unchangedRows: idempotent });
  if (!idempotent) report.problems.push("second sync was not idempotent");

  // -------------------------------------------------------------------------
  // 5. Owner price card survives the sync
  // -------------------------------------------------------------------------
  const cardModel = byModel.get("seedance-2.5");
  const priceCard = { 5: 14, 6: 16, 8: 22, 10: 27, 15: 40, 30: 80 };
  await db.platformAiProvider.update({
    where: { id: cardModel.id },
    data: { priceEnabled: true, priceCredits: 20, priceVideoDurations: priceCard, priceVideoResolutions: { "6@1080p": 18, "10@1080p": 30 } }
  });
  const thirdSync = await call("/api/platform/ai-relays", "POST", { action: "sync", relayId }, platformCookie);
  const cardRow = await db.platformAiProvider.findUnique({ where: { id: cardModel.id } });
  const cardSurvived = JSON.stringify(cardRow.priceVideoDurations) === JSON.stringify(priceCard)
    && cardRow.priceEnabled === true && cardRow.priceCredits === 20
    && JSON.stringify(cardRow.priceVideoResolutions) === JSON.stringify({ "6@1080p": 18, "10@1080p": 30 });
  log("price_card_preserved", {
    applied: thirdSync.json.applied,
    priceEnabled: cardRow.priceEnabled,
    priceCredits: cardRow.priceCredits,
    priceVideoDurations: cardRow.priceVideoDurations,
    priceVideoResolutions: cardRow.priceVideoResolutions,
    survived: cardSurvived
  });
  if (!cardSurvived) report.problems.push("owner price card was overwritten by the sync");

  // -------------------------------------------------------------------------
  // 6. Legacy row without video_settings keeps the channel's current values
  // -------------------------------------------------------------------------
  const legacy = byModel.get("legacy-video-line");
  // Simulate an owner-tuned legacy channel, then sync with the row still empty.
  await db.platformAiProvider.update({
    where: { id: legacy.id },
    data: { videoDurations: [7, 11], minDuration: null, maxDuration: null, videoResolutions: ["720p"], videoAspectRatios: ["9:16"] }
  });
  const tunedBefore = { ...(await db.platformAiProvider.findUnique({ where: { id: legacy.id } })) };
  const legacySync = await call("/api/platform/ai-relays", "POST", { action: "sync", relayId }, platformCookie);
  const tunedAfter = await db.platformAiProvider.findUnique({ where: { id: legacy.id } });
  const legacyPreserved = JSON.stringify(touchedFields(tunedBefore)) === JSON.stringify(touchedFields(tunedAfter));
  log("legacy_row_without_settings_preserved", {
    applied: legacySync.json.applied,
    before: touchedFields(tunedBefore),
    after: touchedFields(tunedAfter),
    preserved: legacyPreserved
  });
  if (!legacyPreserved) report.problems.push("a row without video_settings had its capability values rewritten");

  // -------------------------------------------------------------------------
  // 6b. An existing channel follows upstream changes (preview shows the diff,
  //     apply writes it, the next sync is a no-op again).
  // -------------------------------------------------------------------------
  const mutable = byModel.get("wan-3.0");
  const beforeUpdate = await db.platformAiProvider.findUnique({ where: { id: mutable.id } });
  const wanRow = upstreamPricing.find((row) => row.model_name === "wan-3.0");
  wanRow.video_settings = {
    duration_options: dense(2, 12),
    resolution_options: ["720p", "1080p", "4k"],
    aspect_ratio_options: ["16:9", "9:16"],
    max_image_refs: 6,
    max_video_refs: 1,
    max_audio_refs: 0
  };
  const updatePreview = await call("/api/platform/ai-relays", "POST", { action: "preview", relayId }, platformCookie);
  const updateEntry = updatePreview.json.plan.entries.find((entry) => entry.upstreamModelId === "wan-3.0");
  const updateSync = await call("/api/platform/ai-relays", "POST", { action: "sync", relayId }, platformCookie);
  const afterUpdate = await db.platformAiProvider.findUnique({ where: { id: mutable.id } });
  const updateIdempotent = (await call("/api/platform/ai-relays", "POST", { action: "sync", relayId }, platformCookie)).json.applied;
  const updateOk = updateEntry?.action === "update"
    && JSON.stringify(updateEntry.capabilityChanges ?? []) !== "[]"
    && JSON.stringify(afterUpdate.videoDurations) === JSON.stringify([2, 5, 6, 8, 10, 12])
    && afterUpdate.minDuration === 2 && afterUpdate.maxDuration === 12
    && JSON.stringify(afterUpdate.videoResolutions) === JSON.stringify(["720p", "1080p"])
    && afterUpdate.maxImagesPerRequest === 6 && afterUpdate.maxVideoInputs === 1 && afterUpdate.maxAudioInputs === 0
    && updateIdempotent.capabilityUpdated === 0 && updateIdempotent.updated === 0;
  log("existing_channel_follows_upstream", {
    previewAction: updateEntry?.action,
    capabilityChanges: updateEntry?.capabilityChanges,
    previewReason: updateEntry?.reason,
    applied: updateSync.json.applied,
    before: {
      durations: beforeUpdate.videoDurations,
      minDuration: beforeUpdate.minDuration,
      maxDuration: beforeUpdate.maxDuration,
      resolutions: beforeUpdate.videoResolutions,
      maxImages: beforeUpdate.maxImagesPerRequest
    },
    after: {
      durations: afterUpdate.videoDurations,
      minDuration: afterUpdate.minDuration,
      maxDuration: afterUpdate.maxDuration,
      resolutions: afterUpdate.videoResolutions,
      maxImages: afterUpdate.maxImagesPerRequest
    },
    secondSync: updateIdempotent,
    ok: updateOk
  });
  if (!updateOk) report.problems.push("existing channel did not follow the upstream video_settings update");


  // -------------------------------------------------------------------------
  // 7. Catalog + quote through the app API (real workspace route)
  // -------------------------------------------------------------------------
  const customer = await db.customer.findFirst({ where: { siteId: SITE_ID }, select: { id: true } });
  if (!customer) throw new Error("no customer for quote session");
  customerSessionId = crypto.randomBytes(32).toString("hex");
  await db.customerSession.create({ data: { id: customerSessionId, siteId: SITE_ID, customerId: customer.id, expiresAt: new Date(Date.now() + 15 * 60_000) } });
  const customerNonce = crypto.randomBytes(24).toString("base64url");
  const customerCsrf = `${customerNonce}.${crypto.createHmac("sha256", secret).update(`customer:${SITE_ID}:${customerSessionId}:${customerNonce}`).digest("base64url")}`;
  const customerCookie = {
    cookie: `customer_session_${SITE_ID}=${customerSessionId}; customer_csrf_${SITE_ID}=${customerCsrf}`,
    "x-csrf-token": customerCsrf
  };

  // Quote needs an enabled channel; enable only for the duration of the quote
  // checks and restore afterwards.
  const quoteModels = ["viduq4", "minimax-hailuo-2-3", "veo-3.1", "kling-v3"];
  const enableIds = quoteModels.map((modelId) => byModel.get(modelId).id);
  await db.platformAiProvider.updateMany({ where: { id: { in: enableIds } }, data: { enabled: true } });

  const catalog = await call(`/api/sites/${SITE_ID}/aivideosugc/catalog`, "GET", undefined, customerCookie);
  const catalogModels = new Map((catalog.json?.catalog?.models ?? []).map((model) => [model.id, model]));

  const quoteCases = [
    { modelId: "viduq4", duration: 12, resolution: "1080p", expect: true, note: "12s 1080p quotes (range 3-16s)" },
    { modelId: "minimax-hailuo-2-3", duration: 10, resolution: "768p", expect: true, note: "10s 768p quotes" },
    { modelId: "minimax-hailuo-2-3", duration: 10, resolution: "1080p", expect: false, note: "1080p rejected (768p-only)" },
    { modelId: "veo-3.1", duration: 8, resolution: "1080p", expect: true, note: "8s quotes (8s-only)" },
    { modelId: "veo-3.1", duration: 10, resolution: "1080p", expect: false, note: "10s rejected (tier-only)" },
    { modelId: "kling-v3", duration: 15, resolution: "1080p", expect: true, note: "15s quotes" },
    { modelId: "kling-v3", duration: 12, resolution: "1080p", expect: false, note: "12s rejected (tier-only)" }
  ];
  for (const item of quoteCases) {
    const row = byModel.get(item.modelId);
    const capability = catalogModels.get(row.id);
    const quote = await call(`/api/sites/${SITE_ID}/aivideosugc/generation-quote`, "POST", {
      direct: true, modelId: row.id, duration: item.duration, aspect: "9:16", resolution: item.resolution, imageInputCount: 1
    }, customerCookie);
    const available = quote.json?.quote?.available === true;
    const ok = available === item.expect;
    report.quotes.push({
      model: item.modelId,
      duration: item.duration,
      resolution: item.resolution,
      catalogCapability: capability
        ? {
          durationMode: capability.durationMode,
          minDuration: capability.minDuration,
          maxDuration: capability.maxDuration,
          durations: capability.durations,
          resolutions: capability.resolutions,
          billingMode: capability.billingMode
        }
        : null,
      available,
      credits: quote.json?.quote?.credits ?? null,
      reason: quote.json?.quote?.reason ?? null,
      expected: item.expect,
      ok,
      note: item.note
    });
    if (!ok) report.problems.push(`quote mismatch: ${item.note}`);
  }
  log("quotes", report.quotes);

  await db.platformAiProvider.updateMany({ where: { id: { in: enableIds } }, data: { enabled: false } });

  // -------------------------------------------------------------------------
  // 8. Filtered / unmapped report
  // -------------------------------------------------------------------------
  for (const entry of plan.entries) {
    if (!MODEL_IDS.includes(entry.upstreamModelId) || !entry.capabilities) continue;
    const filtered = entry.capabilities.filteredResolutions ?? [];
    const notes = entry.capabilities.notes ?? [];
    if (filtered.length || notes.length) {
      report.filtered.push({ model: entry.upstreamModelId, filteredResolutions: filtered, notes });
    }
  }
  log("filtered_and_notes", report.filtered);
} finally {
  if (!KEEP) {
    // Remove everything this run created so the local DB stays in its synced state.
    if (relayId) {
      const tempProviderIds = (await db.platformAiProvider.findMany({ where: { relayId }, select: { id: true } })).map((row) => row.id);
      await db.platformAiChannelEvent.deleteMany({ where: { relayId } }).catch(() => undefined);
      await db.platformAiChannelAlias.deleteMany({ where: { relayId } }).catch(() => undefined);
      await db.platformAiProvider.deleteMany({ where: { id: { in: tempProviderIds } } });
      await db.platformAiRelay.deleteMany({ where: { id: relayId } });
      console.log(`\ncleanup: removed relay ${relayId} and ${tempProviderIds.length} channels`);
    }
    if (platformSessionId) await db.platformSession.deleteMany({ where: { id: platformSessionId } });
    if (customerSessionId) await db.customerSession.deleteMany({ where: { id: customerSessionId } });
    // Verify no pre-existing row was modified.
    const finalRows = await providerSnapshot();
    const changed = finalRows.filter((row) => {
      const before = baselineById.get(row.id);
      return before && JSON.stringify(touchedFields(before)) !== JSON.stringify(touchedFields(row));
    });
    const missing = [...baselineById.keys()].filter((id) => !finalRows.some((row) => row.id === id));
    const extra = finalRows.filter((row) => !baselineById.has(row.id));
    console.log(`\nbaseline check: changed=${changed.length} missing=${missing.length} extra=${extra.length}`);
    if (changed.length) console.log(JSON.stringify(changed.map((row) => row.id)));
    if (missing.length || extra.length) report.problems.push(`baseline drift: missing=${missing.join(",")} extra=${extra.map((row) => row.id).join(",")}`);
    if (changed.length) report.problems.push(`pre-existing rows changed: ${changed.map((row) => row.id).join(",")}`);
  }
  await db.$disconnect();
  upstream.close();
}

console.log(`\n${report.problems.length ? `PROBLEMS: ${JSON.stringify(report.problems)}` : "ALL CHECKS PASSED"}`);
fs.writeFileSync(path.join("tmp", "relay-video-capabilities-report.json"), JSON.stringify(report, null, 2));
process.exit(report.problems.length ? 1 : 0);
