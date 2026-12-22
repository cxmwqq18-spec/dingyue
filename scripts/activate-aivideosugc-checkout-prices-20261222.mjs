#!/usr/bin/env node
// AIVideosUGC checkout prices activation — 2026-12-22.
//
// Creates/reuses the Stripe Product + one-time Price on the site's connected
// Stripe account for the six live checkout rows (3 credit packs + 3 one-month
// packages), then writes the provider-verified fields checkout requires.
//
//   dry run: node --env-file=.env.local scripts/activate-aivideosugc-checkout-prices-20261222.mjs --mode=test
//   apply:   node --env-file=.env.local scripts/activate-aivideosugc-checkout-prices-20261222.mjs --mode=test --apply --confirm=aivideosugc-checkout-prices-2026-12-22
//
// Use --mode=live only with a live Stripe secret key and the live connected
// account verified in Stripe. The script never prints the Stripe key.

import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { argumentValue, hasArgument } from "./lib/database-target.mjs";

loadRuntimeEnv();

const SITE_ID = "site_aidreamcapes";
const CONFIRM_NAME = "aivideosugc-checkout-prices-2026-12-22";
const apply = hasArgument("--apply");
const rebind = hasArgument("--rebind");
const mode = (argumentValue("--mode") || "").trim().toLowerCase();
assert(["test", "live"].includes(mode), "Pass --mode=test or --mode=live so the key mode is explicit.");
if (apply) assert(hasArgument(`--confirm=${CONFIRM_NAME}`), `Writes require --confirm=${CONFIRM_NAME}`);

const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
assert(stripeKey, "STRIPE_SECRET_KEY is required (run on the app server).");
const keyMode = stripeKey.startsWith("sk_live_") ? "live" : stripeKey.startsWith("sk_test_") ? "test" : "unknown";
assert.equal(keyMode, mode, `STRIPE_SECRET_KEY mode (${keyMode}) does not match --mode=${mode}`);

const ENTRIES = [
  {
    productId: "prod_aidreamcapes_pack_100",
    priceId: "price_aidreamcapes_pack_100",
    amountCents: 1400,
    currency: "usd",
    creditsGranted: 100,
    kind: "credit_pack_purchase",
    metadataKey: "packId",
    metadataValue: "pack-100",
    stripeProductName: "AIVideosUGC — Starter Pack (100 credits)",
    priceLabel: "Starter Pack — $14 (100 credits)"
  },
  {
    productId: "prod_aidreamcapes_pack_300",
    priceId: "price_aidreamcapes_pack_300",
    amountCents: 3600,
    currency: "usd",
    creditsGranted: 300,
    kind: "credit_pack_purchase",
    metadataKey: "packId",
    metadataValue: "pack-300",
    stripeProductName: "AIVideosUGC — Standard Pack (300 credits)",
    priceLabel: "Standard Pack — $36 (300 credits)"
  },
  {
    productId: "prod_aidreamcapes_pack_1000",
    priceId: "price_aidreamcapes_pack_1000",
    amountCents: 9900,
    currency: "usd",
    creditsGranted: 1000,
    kind: "credit_pack_purchase",
    metadataKey: "packId",
    metadataValue: "pack-1000",
    stripeProductName: "AIVideosUGC — Volume Pack (1,000 credits)",
    priceLabel: "Volume Pack — $99 (1,000 credits)"
  },
  {
    productId: "prod_aidreamcapes_pkg_starter",
    priceId: "price_aidreamcapes_pkg_starter_1m",
    amountCents: 2400,
    currency: "usd",
    creditsGranted: 200,
    kind: "credit_package",
    metadataKey: "planId",
    metadataValue: "starter",
    stripeProductName: "AIVideosUGC — Starter, one month (200 credits)",
    priceLabel: "Starter — $24 (200 credits, one month)"
  },
  {
    productId: "prod_aidreamcapes_pkg_pro",
    priceId: "price_aidreamcapes_pkg_pro_1m",
    amountCents: 5900,
    currency: "usd",
    creditsGranted: 500,
    kind: "credit_package",
    metadataKey: "planId",
    metadataValue: "pro",
    stripeProductName: "AIVideosUGC — Pro, one month (500 credits)",
    priceLabel: "Pro — $59 (500 credits, one month)"
  },
  {
    productId: "prod_aidreamcapes_pkg_studio",
    priceId: "price_aidreamcapes_pkg_studio_1m",
    amountCents: 12900,
    currency: "usd",
    creditsGranted: 1200,
    kind: "credit_package",
    metadataKey: "planId",
    metadataValue: "studio",
    stripeProductName: "AIVideosUGC — Studio, one month (1,200 credits)",
    priceLabel: "Studio — $129 (1,200 credits, one month)"
  }
];

function fingerprintOf(snapshot) {
  return crypto.createHash("sha256").update(JSON.stringify({
    id: snapshot.id,
    amountCents: snapshot.amountCents,
    currency: snapshot.currency.toLowerCase(),
    interval: snapshot.interval
  })).digest("hex");
}

function publicPriceFactOk(price, now = new Date()) {
  if (price.status !== "active" || !price.amountCents || !price.interval) return false;
  if (!/^price_[a-zA-Z0-9_]+$/.test(price.stripePriceId ?? "")) return false;
  if (!price.providerVerifiedAt || !price.providerFingerprint || !price.currency) return false;
  if (price.currency.toLowerCase() !== "usd") return false;
  const from = price.effectiveFrom ? new Date(price.effectiveFrom).getTime() : undefined;
  const to = price.effectiveTo ? new Date(price.effectiveTo).getTime() : undefined;
  return (from === undefined || from <= now.getTime()) && (to === undefined || to > now.getTime());
}

const db = new PrismaClient();

async function stripe(path, { account, method = "GET", form, idempotencyKey } = {}) {
  const headers = { Authorization: `Bearer ${stripeKey}` };
  if (account) headers["Stripe-Account"] = account;
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  if (form) headers["Content-Type"] = "application/x-www-form-urlencoded";
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers,
    body: form ? form.toString() : undefined,
    cache: "no-store"
  });
  const payload = await response.json().catch(() => ({}));
  assert(response.ok, `stripe ${method} /${path} failed: ${payload.error?.message ?? response.status}`);
  return payload;
}

function snapshotFromStripePrice(price) {
  const interval = price.type === "one_time" || !price.recurring ? "one_time" : null;
  return {
    id: price.id,
    amountCents: price.unit_amount,
    currency: String(price.currency || "").toLowerCase(),
    interval,
    active: price.active !== false,
    livemode: price.livemode === true,
    product: typeof price.product === "string" ? price.product : price.product?.id
  };
}

function assertSnapshotMatches(snapshot, entry) {
  assert(snapshot.active !== false, `${entry.priceId}: Stripe price is inactive`);
  assert.equal(snapshot.amountCents, entry.amountCents, `${entry.priceId}: Stripe amount mismatch`);
  assert.equal(snapshot.currency, entry.currency, `${entry.priceId}: Stripe currency mismatch`);
  assert.equal(snapshot.interval, "one_time", `${entry.priceId}: Stripe price must be one_time`);
  assert.equal(snapshot.livemode, mode === "live", `${entry.priceId}: Stripe price livemode does not match --mode=${mode}`);
}

async function findOrCreateStripeProduct(entry, account, products) {
  let product = products.find((item) => item?.metadata?.siteId === SITE_ID && item?.metadata?.priceRowId === entry.priceId);
  if (product) return { product, created: false };
  // Also reuse a previously-created product whose metadata was added later.
  product = products.find((item) => item?.metadata?.siteId === SITE_ID && item?.metadata?.productRowId === entry.productId && item?.metadata?.priceRowId === entry.priceId);
  if (product) return { product, created: false };
  if (!apply) return { product: null, created: true };
  const form = new URLSearchParams({
    name: entry.stripeProductName,
    active: "true",
    "metadata[siteId]": SITE_ID,
    "metadata[productRowId]": entry.productId,
    "metadata[priceRowId]": entry.priceId,
    "metadata[kind]": entry.kind,
    [`metadata[${entry.metadataKey}]`]: entry.metadataValue
  });
  const created = await stripe("products", {
    account,
    method: "POST",
    form,
    idempotencyKey: `aivideosugc-checkout-product-${entry.priceId}`
  });
  assert(created.id?.startsWith("prod_"), `${entry.priceId}: Stripe product create returned no id`);
  return { product: created, created: true };
}

async function findOrCreateStripePrice(entry, account, product) {
  if (!product) return { price: null, created: true };
  const list = await stripe(`prices?product=${encodeURIComponent(product.id)}&active=true&limit=100`, { account });
  const match = (list.data ?? []).find((item) =>
    item.unit_amount === entry.amountCents &&
    String(item.currency || "").toLowerCase() === entry.currency &&
    item.type === "one_time" &&
    !item.recurring
  );
  if (match) return { price: snapshotFromStripePrice(match), created: false };
  if (!apply) return { price: null, created: true };
  const form = new URLSearchParams({
    product: product.id,
    unit_amount: String(entry.amountCents),
    currency: entry.currency,
    "metadata[siteId]": SITE_ID,
    "metadata[priceRowId]": entry.priceId
  });
  const created = await stripe("prices", {
    account,
    method: "POST",
    form,
    idempotencyKey: `aivideosugc-checkout-price-${entry.priceId}`
  });
  const snapshot = await stripe(`prices/${encodeURIComponent(created.id)}`, { account });
  return { price: snapshotFromStripePrice(snapshot), created: true };
}

try {
  const site = await db.site.findUnique({
    where: { id: SITE_ID },
    select: { id: true, currency: true, connect: { select: { stripeAccountId: true } } }
  });
  assert(site, `Site ${SITE_ID} not found`);
  const account = site.connect?.stripeAccountId?.trim();
  assert(account?.startsWith("acct_"), `${SITE_ID} has no connected Stripe account`);

  const platformAccount = await stripe("account");
  const platformAccountId = typeof platformAccount.id === "string" ? platformAccount.id : "";
  assert(platformAccountId.startsWith("acct_"), "Stripe platform account could not be resolved");
  // Stripe-Account is omitted only when the platform secret already belongs to
  // the site's connected account. Product/price listing below must use the
  // connected account context either way.
  const accountForCalls = platformAccountId === account ? undefined : account;
  const productsPayload = await stripe("products?active=true&limit=100", { account: accountForCalls });
  const products = Array.isArray(productsPayload.data) ? productsPayload.data : [];

  console.log(`[checkout-prices] mode=${mode} site=${SITE_ID} connected=${account} apply=${apply} rebind=${rebind}`);
  console.log(`[checkout-prices] existing active Stripe products=${products.length}`);

  let createdProducts = 0;
  let createdPrices = 0;
  let activated = 0;
  const planned = [];

  for (const entry of ENTRIES) {
    const dbProduct = await db.product.findUnique({
      where: { id: entry.productId },
      select: { id: true, siteId: true, name: true, status: true, metadata: true }
    });
    assert(dbProduct && dbProduct.siteId === SITE_ID, `${entry.productId}: Product row missing or wrong site`);
    assert.equal(dbProduct.status, "active", `${entry.productId}: Product must be active`);
    const metadata = dbProduct.metadata ?? {};
    assert.equal(metadata.kind, entry.kind, `${entry.productId}: Product metadata.kind mismatch`);
    assert.equal(metadata[entry.metadataKey], entry.metadataValue, `${entry.productId}: Product metadata.${entry.metadataKey} mismatch`);

    const price = await db.price.findUnique({
      where: { id: entry.priceId },
      select: {
        id: true, siteId: true, productId: true, label: true, amountCents: true, currency: true,
        interval: true, creditsGranted: true, status: true, stripePriceId: true,
        providerVerifiedAt: true, providerFingerprint: true, effectiveFrom: true, effectiveTo: true
      }
    });
    assert(price && price.siteId === SITE_ID && price.productId === entry.productId, `${entry.priceId}: Price row missing or wrong product`);
    assert.equal(price.amountCents, entry.amountCents, `${entry.priceId}: DB amount mismatch`);
    assert.equal(price.currency.toLowerCase(), entry.currency, `${entry.priceId}: DB currency mismatch`);
    assert.equal(price.interval, "one_time", `${entry.priceId}: DB interval must be one_time`);
    assert.equal(price.creditsGranted, entry.creditsGranted, `${entry.priceId}: DB creditsGranted mismatch`);
    assert.equal(price.status, "active", `${entry.priceId}: DB price must be active`);

    if (price.stripePriceId && /^price_[a-zA-Z0-9_]+$/.test(price.stripePriceId) && price.providerVerifiedAt && price.providerFingerprint) {
      let existing = null;
      try {
        existing = snapshotFromStripePrice(await stripe(`prices/${encodeURIComponent(price.stripePriceId)}`, { account: accountForCalls }));
        assertSnapshotMatches(existing, entry);
        assert.equal(price.providerFingerprint, fingerprintOf(existing), `${entry.priceId}: stored providerFingerprint is stale`);
      } catch (error) {
        if (!rebind) {
          throw new Error(`${entry.priceId}: existing verified Stripe price ${price.stripePriceId} could not be revalidated in mode=${mode} (${error instanceof Error ? error.message : String(error)}). Pass --rebind to replace it with a ${mode} price.`);
        }
        console.log(`[checkout-prices] REBIND ${entry.priceId}: existing Stripe price ${price.stripePriceId} is not reusable in mode=${mode}; will ensure a ${mode} price`);
        existing = null;
      }
      if (existing) {
        console.log(`[checkout-prices] OK ${entry.priceId} -> ${existing.id} (already verified)`);
        planned.push({ entry, status: "verified", stripePriceId: existing.id });
        continue;
      }
    }

    if (price.stripePriceId && !/^price_[a-zA-Z0-9_]+$/.test(price.stripePriceId)) {
      console.log(`[checkout-prices] NOTE ${entry.priceId}: DB has placeholder stripePriceId=${price.stripePriceId}; will replace after Stripe price is ensured`);
    }

    const { product, created: productCreated } = await findOrCreateStripeProduct(entry, accountForCalls, products);
    if (productCreated && apply) createdProducts += 1;
    const { price: stripePrice, created: priceCreated } = await findOrCreateStripePrice(entry, accountForCalls, product);
    if (priceCreated && apply) createdPrices += 1;

    if (!stripePrice) {
      console.log(`[checkout-prices] PLAN create Stripe product + price ${entry.priceId} (${entry.amountCents} ${entry.currency}, ${entry.creditsGranted} credits)`);
      planned.push({ entry, status: "would_create", stripePriceId: null });
      continue;
    }
    assertSnapshotMatches(stripePrice, entry);
    const fingerprint = fingerprintOf(stripePrice);
    if (!apply) {
      console.log(`[checkout-prices] PLAN bind ${entry.priceId} -> ${stripePrice.id} (${stripePrice.amountCents} ${stripePrice.currency}, one_time)`);
      planned.push({ entry, status: "would_bind", stripePriceId: stripePrice.id });
      continue;
    }

    const now = new Date();
    const updated = await db.price.updateMany({
      where: { id: price.id, siteId: SITE_ID, productId: entry.productId, stripePriceId: price.stripePriceId ?? null },
      data: {
        stripePriceId: stripePrice.id,
        providerVerifiedAt: now,
        providerFingerprint: fingerprint,
        effectiveFrom: price.effectiveFrom ?? now,
        effectiveTo: null
      }
    });
    assert.equal(updated.count, 1, `${entry.priceId}: CAS update failed (row changed concurrently)`);

    const readback = await db.price.findUnique({ where: { id: entry.priceId } });
    assert(readback, `${entry.priceId}: readback missing`);
    assert.equal(readback.stripePriceId, stripePrice.id, `${entry.priceId}: readback stripePriceId mismatch`);
    assert.equal(readback.providerFingerprint, fingerprint, `${entry.priceId}: readback fingerprint mismatch`);
    assert(publicPriceFactOk(readback), `${entry.priceId}: readback is not public checkout-ready`);
    activated += 1;
    console.log(`[checkout-prices] APPLIED ${entry.priceId} -> ${stripePrice.id} (${stripePrice.amountCents} ${stripePrice.currency}, one_time, ${entry.creditsGranted} credits)`);
    planned.push({ entry, status: "activated", stripePriceId: stripePrice.id });
  }

  console.log(JSON.stringify({
    ok: true,
    apply,
    mode,
    siteId: SITE_ID,
    connectedAccount: account,
    total: ENTRIES.length,
    verified: planned.filter((item) => item.status === "verified").length,
    activated,
    wouldCreate: planned.filter((item) => item.status === "would_create").length,
    wouldBind: planned.filter((item) => item.status === "would_bind").length,
    createdStripeProductsInThisRun: createdProducts,
    createdStripePricesInThisRun: createdPrices,
    results: planned.map((item) => ({ priceId: item.entry.priceId, status: item.status, stripePriceId: item.stripePriceId }))
  }, null, 2));

  if (!apply) {
    console.log(`[checkout-prices] dry run only. Apply with: --mode=${mode} --apply --confirm=${CONFIRM_NAME}`);
  }
} finally {
  await db.$disconnect();
}
