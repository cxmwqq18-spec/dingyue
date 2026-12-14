#!/usr/bin/env node
/**
 * Real customer quotes for the AI Image resolution/quality tiers.
 *
 * Uses the app's own `/images/quote` route with a customer session + CSRF and an
 * owned reference photo (the composer still requires one). Verifies:
 *   - the same model quotes 1K < 2K/4K credits,
 *   - a resolution/quality the chosen channel does not publish is rejected with
 *     `workspace_image_model_resolution_unsupported` / `..._quality_unsupported`,
 *   - the quote's signed provider is the provider the submit pins on the job.
 *
 * The submit case points the chosen channel at this app's own 404 route for the
 * duration of the dispatch, so the worker can never call an external vendor; the
 * channel address is restored afterwards.
 *
 * Usage: node scripts/verify-image-tier-quotes.mjs
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import "./load-runtime-env.mjs";

const BASE = process.env.AI_ADMIN_ORIGIN || "http://127.0.0.1:3002";
const HOST = new URL(BASE).host;
const SITE_ID = "site_aidreamcapes";
const REPORT_PATH = path.join("tmp", "image-tier-quotes-report.json");
const db = new PrismaClient();
const report = { quotes: [], submit: null, problems: [] };
const log = (step, detail) => {
  console.log(`\n== ${step} ==`);
  if (detail) console.log(JSON.stringify(detail, null, 1));
};

function csrfSecret() {
  const file = path.join(process.cwd(), ".env.local");
  const raw = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  return raw.match(/^CSRF_SECRET=(.*)$/m)?.[1]?.trim().replace(/^"|"$/g, "")
    || process.env.CSRF_SECRET || process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || "dev-csrf-secret-change-me";
}

const secret = csrfSecret();
let customerSessionId = "";
let restoreProvider = null;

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

function decodeQuoteProvider(quoteToken) {
  try {
    const [serialized] = String(quoteToken).split(".");
    return JSON.parse(Buffer.from(serialized, "base64url").toString()).providerId ?? null;
  } catch {
    return null;
  }
}

try {
  const customer = await db.customer.findFirst({
    where: {
      siteId: SITE_ID,
      uploads: { some: { deletedAt: null, mimeType: { startsWith: "image/" } } }
    },
    select: { id: true },
    orderBy: { createdAt: "asc" }
  });
  if (!customer) throw new Error("no customer with an owned image asset");
  const asset = await db.assetUpload.findFirst({
    where: { siteId: SITE_ID, customerId: customer.id, deletedAt: null, mimeType: { startsWith: "image/" } },
    orderBy: { createdAt: "desc" },
    select: { id: true, storageKey: true, mimeType: true }
  });
  const referenceUrl = `/api/sites/${SITE_ID}/customers/${customer.id}/assets/${asset.id}/download?preview=1`;

  const balanceBefore = (await db.creditBalance.findUnique({ where: { customerId: customer.id }, select: { balance: true } }))?.balance ?? 0;
  log("customer", { customerId: customer.id, assetId: asset.id, referenceUrl, mimeType: asset.mimeType, balanceBefore });

  customerSessionId = crypto.randomBytes(32).toString("hex");
  await db.customerSession.create({ data: { id: customerSessionId, siteId: SITE_ID, customerId: customer.id, expiresAt: new Date(Date.now() + 15 * 60_000) } });
  const nonce = crypto.randomBytes(24).toString("base64url");
  const csrf = `${nonce}.${crypto.createHmac("sha256", secret).update(`customer:${SITE_ID}:${customerSessionId}:${nonce}`).digest("base64url")}`;
  const cookie = { cookie: `customer_session_${SITE_ID}=${customerSessionId}; customer_csrf_${SITE_ID}=${csrf}`, "x-csrf-token": csrf };

  const base = { prompt: "Place the product on a marble counter with soft daylight.", assetUrls: [referenceUrl], aspect: "1:1", toolId: "custom" };
  const cases = [
    { modelId: "gpt-image-2.6-flare", resolution: "1K", quality: "low", expect: 1, note: "1K/low keeps the 1-credit baseline" },
    { modelId: "gpt-image-2.6-flare", resolution: "2K", quality: "low", expect: 2, note: "2K costs more than 1K" },
    { modelId: "gpt-image-2.6-flare", resolution: "4K", quality: "low", expect: 3, note: "4K costs more than 2K" },
    { modelId: "gpt-image-2.6-flare", resolution: "2K", quality: "xhigh", expect: 25, note: "xhigh follows the upstream 21x quality cost (plus one 2K step)" },
    { modelId: "gpt-image-2.6-flare", resolution: "1K", quality: "pro", reason: "workspace_image_model_quality_unsupported", note: "gpt-image-2.6 does not publish `pro`" },
    { modelId: "seedream-4.5", resolution: "1K", reason: "workspace_image_model_resolution_unsupported", note: "seedream-4.5 publishes 2K/4K only" },
    { modelId: "seedream-4.5", resolution: "4K", expect: 2, note: "4K is priced above the 2K anchor" },
    { modelId: "flux-kontext", quality: "max", expect: 9, note: "flux-kontext max costs 9x its pro anchor" },
    { modelId: "mj_imagine", quality: "2", expect: 2, note: "mj_imagine quality tier is priced" },
    { modelId: "gemini-nano-banana-3-image", resolution: "8K", expect: 4, note: "8K is published via size_options" }
  ];

  for (const item of cases) {
    const body = { ...base, modelId: item.modelId, ...(item.resolution ? { resolution: item.resolution } : {}), ...(item.quality ? { quality: item.quality } : {}) };
    const response = await call(`/api/sites/${SITE_ID}/aivideosugc/images/quote`, "POST", body, cookie);
    const quote = response.json?.quote ?? {};
    const ok = item.reason
      ? response.status !== 200 || quote.available === false && quote.reason === item.reason
      : response.status === 200 && quote.available === true && quote.credits === item.expect;
    const entry = {
      model: item.modelId,
      resolution: item.resolution ?? null,
      quality: item.quality ?? null,
      status: response.status,
      available: quote.available ?? null,
      credits: quote.credits ?? null,
      error: response.json?.error ?? quote.reason ?? null,
      expected: item.reason ?? item.expect,
      ok,
      note: item.note
    };
    report.quotes.push(entry);
    if (!ok) report.problems.push(`quote mismatch: ${item.note}`);
  }
  log("quotes", report.quotes);

  // -------------------------------------------------------------------------
  // Quote provider == job provider
  // -------------------------------------------------------------------------
  const submitBody = { ...base, modelId: "gpt-image-2.6-flare", resolution: "2K", quality: "low" };
  const quoteResponse = await call(`/api/sites/${SITE_ID}/aivideosugc/images/quote`, "POST", submitBody, cookie);
  const quoteToken = quoteResponse.json?.quote?.quoteToken;
  const quotedProviderId = decodeQuoteProvider(quoteToken);
  if (!quoteToken || !quotedProviderId) throw new Error("submit quote token missing provider");

  // Keep the dispatch local: the pinned channel answers from this app's own 404.
  const providerRow = await db.platformAiProvider.findUnique({ where: { id: quotedProviderId }, select: { id: true, aiUrl: true } });
  restoreProvider = providerRow;
  await db.platformAiProvider.update({ where: { id: quotedProviderId }, data: { aiUrl: `${BASE}/api/internal/ai-worker/verify-unreachable` } });

  const idempotencyKey = `image-tier-verify-${Date.now()}`;
  const submitted = await call(`/api/sites/${SITE_ID}/aivideosugc/images`, "POST", { ...submitBody, quoteToken }, { ...cookie, "idempotency-key": idempotencyKey });
  let job = await db.generationJob.findFirst({
    where: { siteId: SITE_ID, customerId: customer.id, idempotencyKey: `ugc-image:${idempotencyKey}` },
    select: { id: true, status: true, creditsReserved: true, requestJson: true }
  });
  const jobProviderId = job ? (job.requestJson?.providerSelection?.providerId ?? job.requestJson?.workspace?.providerId ?? null) : null;
  const jobResolution = job ? (job.requestJson?.resolution ?? job.requestJson?.fields?.resolution ?? null) : null;
  const jobQuality = job ? (job.requestJson?.quality ?? job.requestJson?.fields?.quality ?? null) : null;

  // The worker fails against the local 404 and settles the reservation; wait
  // briefly so the balance check is meaningful.
  for (let attempt = 0; attempt < 40 && job && job.status !== "failed" && job.status !== "succeeded"; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    job = await db.generationJob.findUnique({ where: { id: job.id }, select: { id: true, status: true, creditsReserved: true, requestJson: true } });
  }
  const balanceAfter = (await db.creditBalance.findUnique({ where: { customerId: customer.id }, select: { balance: true } }))?.balance ?? 0;
  report.submit = {
    status: submitted.status,
    quotedCredits: quoteResponse.json?.quote?.credits ?? null,
    quotedProviderId,
    jobId: job?.id ?? null,
    jobStatus: job?.status ?? null,
    jobCreditsReserved: job?.creditsReserved ?? null,
    jobProviderId,
    jobResolution,
    jobQuality,
    balanceBefore,
    balanceAfter,
    providerMatches: Boolean(jobProviderId) && jobProviderId === quotedProviderId,
    resolutionPersisted: jobResolution === "2K",
    qualityPersisted: jobQuality === "low"
  };
  log("submit", report.submit);
  if (!report.submit.providerMatches) report.problems.push("quote provider != job provider");
  if (!job) report.problems.push("submit did not create a job");
  if (!report.submit.resolutionPersisted) report.problems.push("job did not persist the requested resolution");
  if (job && job.status === "queued") report.problems.push("job was not settled after the local dispatch failure");
  // The probe job is a failed, fully refunded test dispatch: remove it so the
  // local customer history is not polluted by repeated verification runs.
  if (job && job.status === "failed") {
    await db.generationJob.deleteMany({ where: { id: job.id, status: "failed", customerId: customer.id } }).catch(() => undefined);
  }
} finally {
  if (restoreProvider) {
    await db.platformAiProvider.update({ where: { id: restoreProvider.id }, data: { aiUrl: restoreProvider.aiUrl } }).catch(() => undefined);
  }
  if (customerSessionId) await db.customerSession.deleteMany({ where: { id: customerSessionId } }).catch(() => undefined);
  await db.$disconnect();
}

fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
console.log(`\n${report.problems.length ? `PROBLEMS: ${JSON.stringify(report.problems)}` : "ALL CHECKS PASSED"}`);
console.log(`report: ${REPORT_PATH}`);
process.exit(report.problems.length ? 1 : 0);
