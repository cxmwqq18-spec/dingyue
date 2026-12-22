import type { Price, Product } from "@/lib/types";
import { AIDREAMCAPES_VISIBLE_PRICING_TERMS } from "@/lib/aidreamcapes-pricing-terms";

export const AIDREAMCAPES_CHECKOUT_SITE_ID = "site_aidreamcapes";

const CURRENT_CHECKOUT_KINDS = new Set([
  "credit_package",
  "credit_pack_purchase",
  "first_video_trial"
]);

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function isCurrentAidreamcapesCheckoutProduct(product: Pick<Product, "siteId" | "metadata" | "status">): boolean {
  if (product.siteId !== AIDREAMCAPES_CHECKOUT_SITE_ID) return false;
  const metadata = record(product.metadata);
  return CURRENT_CHECKOUT_KINDS.has(String(metadata.kind ?? ""));
}

export function isVerifiedStripePrice(price: Pick<Price, "status" | "stripePriceId" | "providerVerifiedAt" | "providerFingerprint">): boolean {
  return price.status === "active"
    && /^price_[a-zA-Z0-9_]+$/.test(price.stripePriceId ?? "")
    && Boolean(price.providerVerifiedAt && price.providerFingerprint);
}

export type CatalogConsistencyIssue = {
  severity: "error" | "warning";
  code: string;
  message: string;
};

export type CatalogConsistencySummary = {
  sellableProducts: number;
  activePrices: number;
  verifiedPrices: number;
  pendingPrices: number;
  issues: CatalogConsistencyIssue[];
};

function parseDollarLabel(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const match = value.replace(/,/g, "").trim().match(/^\$?(\d+(?:\.\d{1,2})?)$/);
  if (!match) return undefined;
  return Math.round(Number.parseFloat(match[1]) * 100);
}

function checkoutPricingData(contentJson: unknown): { tiers: unknown[]; packs: unknown[] } {
  const sections = record(record(contentJson).sections);
  const v2Main = record(sections.v2_main);
  const settings = record(v2Main.settings);
  const data = record(settings.data);
  return {
    tiers: Array.isArray(data.tiers) ? data.tiers : [],
    packs: Array.isArray(data.packs) ? data.packs : []
  };
}

export function checkCheckoutCatalogConsistency(args: {
  products: Product[];
  pricingContent: unknown;
}): CatalogConsistencySummary {
  const sellable = args.products.filter(isCurrentAidreamcapesCheckoutProduct);
  const activePrices = sellable.flatMap((product) => product.prices.filter((price) => price.status === "active"));
  const verifiedPrices = activePrices.filter(isVerifiedStripePrice);
  const issues: CatalogConsistencyIssue[] = [];
  const { tiers, packs } = checkoutPricingData(args.pricingContent);

  const activeProductById = new Map(sellable.filter((product) => product.status === "active").map((product) => [product.id, product]));
  const findProduct = (field: "planId" | "packId", value: unknown) =>
    sellable.find((product) => product.status === "active" && String(record(product.metadata)[field] ?? "") === String(value ?? ""));

  for (const tierValue of tiers) {
    const tier = record(tierValue);
    const tierId = typeof tier.id === "string" ? tier.id : "";
    if (!tierId) continue;
    const terms = record(tier.terms);
    for (const termKey of AIDREAMCAPES_VISIBLE_PRICING_TERMS) {
      const term = record(terms[termKey]);
      if (!Object.keys(term).length) continue;
      const cents = parseDollarLabel(term.price);
      if (cents === undefined) {
        issues.push({ severity: "error", code: `tier:${tierId}:${termKey}:price_invalid`, message: `${tierId} ${termKey} 个月前台价格无法解析。` });
        continue;
      }
      const product = findProduct("planId", tierId);
      if (!product) {
        issues.push({ severity: "error", code: `tier:${tierId}:${termKey}:product_missing`, message: `${tierId} ${termKey} 个月前台有展示，但没有对应 active 套餐商品。` });
        continue;
      }
      const price = product.prices.find((item) => item.status === "active" && item.amountCents === cents && item.interval === "one_time");
      if (!price) {
        issues.push({ severity: "error", code: `tier:${tierId}:${termKey}:price_missing`, message: `${tierId} ${termKey} 个月前台展示价格为 ${term.price}，数据库没有对应 active 一次性价格。` });
        continue;
      }
      if (!isVerifiedStripePrice(price)) {
        issues.push({ severity: "warning", code: `tier:${tierId}:${termKey}:stripe_unverified`, message: `${tierId} ${termKey} 个月价格 ${term.price} 已存在，但 Stripe Price 尚未验证。` });
      }
      const creditsPerMonth = Number(record(product.metadata).creditsPerMonth);
      if (Number.isFinite(creditsPerMonth) && creditsPerMonth > 0 && creditsPerMonth !== price.creditsGranted) {
        issues.push({ severity: "error", code: `tier:${tierId}:${termKey}:credits_mismatch`, message: `${tierId} 商品月积分 ${creditsPerMonth} 与价格到账积分 ${price.creditsGranted} 不一致。` });
      }
    }
  }

  for (const packValue of packs) {
    const pack = record(packValue);
    const packId = typeof pack.id === "string" ? pack.id : "";
    if (!packId) continue;
    const cents = parseDollarLabel(pack.price);
    if (cents === undefined) {
      issues.push({ severity: "error", code: `pack:${packId}:price_invalid`, message: `${packId} 积分包前台价格无法解析。` });
      continue;
    }
    const product = findProduct("packId", packId);
    if (!product) {
      issues.push({ severity: "error", code: `pack:${packId}:product_missing`, message: `${packId} 积分包前台有展示，但没有对应 active 积分包商品。` });
      continue;
    }
    const price = product.prices.find((item) => item.status === "active" && item.amountCents === cents && item.interval === "one_time");
    if (!price) {
      issues.push({ severity: "error", code: `pack:${packId}:price_missing`, message: `${packId} 积分包前台展示价格为 ${pack.price}，数据库没有对应 active 一次性价格。` });
      continue;
    }
    if (!isVerifiedStripePrice(price)) {
      issues.push({ severity: "warning", code: `pack:${packId}:stripe_unverified`, message: `${packId} 积分包价格 ${pack.price} 已存在，但 Stripe Price 尚未验证。` });
    }
    const credits = Number(pack.credits);
    if (Number.isFinite(credits) && credits > 0 && credits !== price.creditsGranted) {
      issues.push({ severity: "error", code: `pack:${packId}:credits_mismatch`, message: `${packId} 前台展示 ${credits} credits，但价格到账积分是 ${price.creditsGranted}。` });
    }
  }

  // Active products outside the current checkout catalog are legacy rows and
  // not part of the storefront promise; only report them as an informational
  // count in the admin UI rather than consistency errors.
  void activeProductById;

  return {
    sellableProducts: sellable.length,
    activePrices: activePrices.length,
    verifiedPrices: verifiedPrices.length,
    pendingPrices: activePrices.length - verifiedPrices.length,
    issues
  };
}
