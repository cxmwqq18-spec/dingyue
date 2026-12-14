#!/usr/bin/env node
/**
 * End-to-end verification of upstream `image_settings` capability sync.
 *
 * Runs the REAL admin route (`POST /api/platform/ai-relays`, preview + sync) on
 * the local dev server. The local relay row has no usable pricing access token
 * (yinglingapi retired legacy access tokens: `/api/pricing` answers
 * ACCESS_TOKEN_LEGACY_RETIRED), so the stand-in serves a *captured* upstream
 * payload: `scripts/fixtures/relay-image-settings-20261211.json`, the 32 image
 * rows of the relay's own `/api/pricing` response captured on 2026-12-11.
 *
 * For the duration of the sync the existing relay row points at the stand-in,
 * then it is restored. Channels keep the synced capability values (the intended
 * outcome); only the relay address/token are restored.
 *
 * Usage: node scripts/verify-relay-image-settings-sync.mjs [--apply]
 *   --apply  also seed the image price floor (scripts/apply-image-price-floor.mjs)
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";

const BASE = process.env.AI_ADMIN_ORIGIN || "http://127.0.0.1:3002";
const HOST = new URL(BASE).host;
const SITE_ID = "site_aidreamcapes";
const REPORT_PATH = path.join("tmp", "relay-image-settings-report.json");
const SNAPSHOT = path.join("scripts", "fixtures", "relay-image-settings-20261211.json");

const db = new PrismaClient();
const report = { steps: [], families: [], channels: [], idempotency: null, problems: [] };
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

const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT, "utf8"));
const pricingRows = snapshot.models;

const relay = await db.platformAiRelay.findFirst({ where: { enabled: true } });
if (!relay) throw new Error("no enabled relay");
const originalRelay = { baseUrl: relay.baseUrl, apiKey: relay.apiKey, pricingApiToken: relay.pricingApiToken };

// Every model the relay currently owns must stay in the catalogue, otherwise
// the sync would mark it "upstream removed" and disable the channel.
const currentModels = [...new Set((await db.platformAiProvider.findMany({
  where: { relayId: relay.id },
  select: { upstreamModelId: true }
})).map((row) => row.upstreamModelId).filter(Boolean))];
// `supported_endpoint_types` is the capability signal the real relay publishes.
// Image models come from the captured rows plus the two image-only channels the
// upstream prices without `image_settings`; everything else is video.
const IMAGE_MODELS = new Set([
  ...pricingRows.map((row) => row.model_name),
  "aliyun-image-superres",
  "flux-3-video"
]);
const endpointTypesFor = (modelId) => IMAGE_MODELS.has(modelId) ? ["image-generation", "openai"] : ["openai-video"];

const standinToken = "tok_standin_image_pricing";
const upstream = http.createServer((request, response) => {
  if (request.url?.startsWith("/v1/models")) {
    if (request.headers.authorization !== `Bearer ${originalRelay.apiKey}`) {
      response.writeHead(401, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: { message: "Invalid token" } }));
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({
      object: "list",
      data: currentModels.map((id) => ({ id, object: "model", created: 0, owned_by: "relay", supported_endpoint_types: endpointTypesFor(id) }))
    }));
    return;
  }
  if (request.url?.startsWith("/api/pricing")) {
    if (request.headers.authorization !== `Bearer ${standinToken}`) {
      response.writeHead(401, { "content-type": "application/json" });
      response.end(JSON.stringify({ code: "AUTH_UNAUTHORIZED", message: "Unauthorized, invalid access token" }));
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ success: true, data: pricingRows, pricing_version: snapshot.generated_at }));
    return;
  }
  response.writeHead(404, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: { message: "not found" } }));
});
await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
const standinBase = `http://127.0.0.1:${upstream.address().port}`;

const secret = csrfSecret();
let platformSessionId = "";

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

try {
  const admin = await db.platformAdmin.findFirst({ where: { role: { in: ["super_admin", "ops"] } }, select: { id: true } });
  platformSessionId = `sess_imagesync_${Date.now()}`;
  await db.platformSession.create({ data: { id: platformSessionId, platformAdminId: admin.id, expiresAt: new Date(Date.now() + 20 * 60_000) } });
  const nonce = crypto.randomBytes(24).toString("base64url");
  const csrf = `${nonce}.${crypto.createHmac("sha256", secret).update(`platform:${platformSessionId}:${nonce}`).digest("base64url")}`;
  const platformCookie = { cookie: `platform_session=${platformSessionId}; platform_csrf=${csrf}`, "x-csrf-token": csrf };

  // Point the real relay at the stand-in for the sync.
  await db.platformAiRelay.update({ where: { id: relay.id }, data: { baseUrl: standinBase, pricingApiToken: standinToken } });

  const preview = await call("/api/platform/ai-relays", "POST", { action: "preview", relayId: relay.id }, platformCookie);
  if (preview.status !== 200) throw new Error(`preview failed: ${preview.status} ${JSON.stringify(preview.json)}`);
  const plan = preview.json.plan;
  log("preview", {
    created: plan.created, updated: plan.updated, unchanged: plan.unchanged, removed: plan.removed,
    pricing: plan.pricing,
    imageUpdates: plan.entries.filter((entry) => entry.imageCapabilityChanges?.length).length
  });

  const first = await call("/api/platform/ai-relays", "POST", { action: "sync", relayId: relay.id }, platformCookie);
  if (first.status !== 200) throw new Error(`sync failed: ${first.status} ${JSON.stringify(first.json)}`);
  log("first_sync", { applied: first.json.applied, message: first.json.message });

  // A channel the relay still lists but the classifier never treats as a
  // generation model (gpt-3.5-turbo) is "removed" on every sync; it must not be
  // written again. Snapshot it so a real state change is still caught.
  const removalIds = (first.json.applied.removedProviders ?? []).map((row) => row.id);
  const removalBefore = new Map((await db.platformAiProvider.findMany({
    where: { id: { in: removalIds } },
    select: { id: true, enabled: true, syncState: true }
  })).map((row) => [row.id, row]));
  const second = await call("/api/platform/ai-relays", "POST", { action: "sync", relayId: relay.id }, platformCookie);
  if (second.status !== 200) throw new Error(`second sync failed: ${second.status} ${JSON.stringify(second.json)}`);
  const applied = second.json.applied;
  const removalAfter = await db.platformAiProvider.findMany({
    where: { id: { in: removalIds } },
    select: { id: true, enabled: true, syncState: true }
  });
  const removalNoop = removalAfter.every((row) => {
    const before = removalBefore.get(row.id);
    return before && before.enabled === row.enabled && before.syncState === row.syncState;
  });
  const idempotent = applied.created === 0 && applied.updated === 0
    && applied.renamed === 0 && applied.capabilityUpdated === 0 && applied.imageCapabilityUpdated === 0
    && removalNoop;
  report.idempotency = { secondSync: applied, removalNoop, idempotent };
  log("second_sync_idempotency", report.idempotency);
  if (!idempotent) report.problems.push("second sync was not a no-op");

  // Restore the relay address/token; channels keep the synced capabilities.
  await db.platformAiRelay.update({ where: { id: relay.id }, data: originalRelay });
  const stray = await db.platformAiProvider.findMany({ where: { relayId: relay.id, aiUrl: standinBase }, select: { id: true } });
  if (stray.length) {
    await db.platformAiProvider.updateMany({ where: { id: { in: stray.map((row) => row.id) } }, data: { aiUrl: originalRelay.baseUrl } });
  }

  // Read back what the sync stored on every image channel that has upstream rows.
  const channels = await db.platformAiProvider.findMany({
    where: { relayId: relay.id, providerType: "image" },
    orderBy: { modelType: "asc" },
    select: {
      id: true, label: true, modelType: true, groupId: true,
      imageResolutions: true, imageQualities: true, imageAspectRatios: true,
      maxImagesPerRequest: true, priceEnabled: true, priceCredits: true,
      priceImageQualities: true, priceImageResolutions: true
    }
  });
  const groupKeys = new Map((await db.platformAiModelGroup.findMany({ where: { providerType: "image" }, select: { id: true, key: true } })).map((row) => [row.id, row.key]));
  report.channels = channels.map((row) => ({ ...row, family: row.groupId ? groupKeys.get(row.groupId) ?? null : null }));

  // Catalogue through the real workspace route (SSR data source).
  const catalog = await call(`/api/sites/${SITE_ID}/aivideosugc/catalog`, "GET");
  if (catalog.status !== 200) throw new Error(`catalog failed: ${catalog.status}`);
  const families = new Map((catalog.json?.catalog?.imageModels ?? []).map((family) => [family.key, family]));
  const spotCheck = ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst", "seedream-4.5", "seedream-5.0", "gemini-nano-banana-3-image", "flux-kontext", "mj_imagine"];
  for (const key of spotCheck) {
    const family = families.get(key);
    report.families.push(family ? {
      key,
      displayName: family.displayName,
      available: family.available,
      resolutions: family.resolutions ?? [],
      qualities: family.qualities ?? [],
      defaultResolution: family.defaultResolution ?? null,
      defaultQuality: family.defaultQuality ?? null,
      aspects: family.aspects,
      credits: family.credits ?? null
    } : { key, missing: true });
    if (!family) report.problems.push(`catalogue missing image family ${key}`);
  }
  log("catalogue_families", report.families);

  if (process.argv.includes("--apply")) {
    const { execFileSync } = await import("node:child_process");
    const output = execFileSync(process.execPath, ["scripts/apply-image-price-floor.mjs", "--apply"], { encoding: "utf8" });
    console.log(output);
    report.steps.push({ step: "price_floor_applied", output });
  }
} finally {
  await db.platformAiRelay.update({ where: { id: relay.id }, data: originalRelay }).catch(() => undefined);
  await db.platformAiProvider.updateMany({ where: { relayId: relay.id, aiUrl: standinBase }, data: { aiUrl: originalRelay.baseUrl } }).catch(() => undefined);
  if (platformSessionId) await db.platformSession.deleteMany({ where: { id: platformSessionId } }).catch(() => undefined);
  upstream.close();
  await db.$disconnect();
}

fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
console.log(`\n${report.problems.length ? `PROBLEMS: ${JSON.stringify(report.problems)}` : "ALL CHECKS PASSED"}`);
console.log(`report: ${REPORT_PATH}`);
process.exit(report.problems.length ? 1 : 0);
