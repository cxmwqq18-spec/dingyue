import type { Price } from "@/lib/types";
import type { ProviderPriceSnapshot, StripePriceReadAdapter } from "@/lib/stripe-price-verification";

type StripePricePayload = {
  id?: unknown;
  unit_amount?: unknown;
  currency?: unknown;
  active?: unknown;
  type?: unknown;
  recurring?: unknown;
  error?: { message?: unknown };
};

const keyAccountCache = new Map<string, Promise<string | null>>();

/** Resolve which Stripe account owns the configured secret key. */
export function stripeKeyAccountId(apiKey: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  const cached = keyAccountCache.get(apiKey);
  if (cached) return cached;
  const request = fetcher("https://api.stripe.com/v1/account", {
    headers: { Authorization: `Bearer ${apiKey}` },
    cache: "no-store"
  }).then(async (response) => {
    const payload = await response.json().catch(() => ({})) as { id?: unknown };
    return response.ok && typeof payload.id === "string" && payload.id.startsWith("acct_") ? payload.id : null;
  }).catch(() => null);
  keyAccountCache.set(apiKey, request);
  return request;
}

export function normalizeStripePriceInterval(price: { type?: unknown; recurring?: unknown }): Price["interval"] | null {
  if (price.type === "one_time" || !price.recurring) return "one_time";
  const recurring = price.recurring as { interval?: unknown; interval_count?: unknown };
  const interval = typeof recurring.interval === "string" ? recurring.interval : "";
  const count = typeof recurring.interval_count === "number" && Number.isFinite(recurring.interval_count)
    ? recurring.interval_count
    : 1;
  if (interval === "month") {
    if (count === 1) return "month";
    if (count === 3) return "quarter";
    if (count === 6) return "half_year";
    if (count === 12) return "year";
    return null;
  }
  if (interval === "year" && count === 1) return "year";
  return null;
}

/**
 * Read-only Stripe Price adapter used by admin price activation. It reads the
 * price from the connected account that owns the checkout session; the client
 * never supplies the provider snapshot in production.
 */
export class StripeApiPriceReadAdapter implements StripePriceReadAdapter {
  constructor(
    private readonly stripeAccountId: string,
    private readonly fetcher: typeof fetch = fetch
  ) {}

  async retrievePrice(priceId: string): Promise<ProviderPriceSnapshot> {
    const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!apiKey) throw new Error("stripe_secret_key_missing");
    if (!/^acct_[A-Za-z0-9]+$/.test(this.stripeAccountId)) throw new Error("stripe_account_invalid");
    const keyAccount = await stripeKeyAccountId(apiKey, this.fetcher);
    if (!keyAccount) throw new Error("stripe_account_resolution_failed");

    const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}` };
    if (keyAccount !== this.stripeAccountId) headers["Stripe-Account"] = this.stripeAccountId;
    let response: Response;
    try {
      response = await this.fetcher(`https://api.stripe.com/v1/prices/${encodeURIComponent(priceId)}`, {
        method: "GET",
        headers,
        cache: "no-store"
      });
    } catch {
      throw new Error("stripe_price_read_failed");
    }
    const payload = await response.json().catch(() => ({})) as StripePricePayload;
    if (!response.ok) {
      if (response.status === 404) throw new Error("stripe_price_not_found");
      throw new Error("stripe_price_read_failed");
    }
    if (typeof payload.id !== "string" || payload.id !== priceId ||
        typeof payload.unit_amount !== "number" || !Number.isFinite(payload.unit_amount) ||
        typeof payload.currency !== "string" || !payload.currency.trim()) {
      throw new Error("stripe_price_snapshot_invalid");
    }
    const interval = normalizeStripePriceInterval(payload);
    if (!interval) throw new Error("stripe_price_interval_unsupported");
    return {
      id: payload.id,
      amountCents: payload.unit_amount,
      currency: payload.currency.toLowerCase(),
      interval,
      active: payload.active !== false
    };
  }
}

/** Read the configured Stripe key mode without exposing the secret. */
export function stripeSecretKeyMode(): "test" | "live" | "unconfigured" {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (key.startsWith("sk_live_")) return "live";
  if (key.startsWith("sk_test_")) return "test";
  return "unconfigured";
}
