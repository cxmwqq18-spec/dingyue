import "server-only";

import { computeDefaultCredits, computeDurationTiers } from "@/lib/aidreamcapes-workspace/price-formula";
import { resolveProviderRate } from "@/lib/aidreamcapes-workspace/provider-rate-card";

/**
 * Draft prices for an existing channel from the shared cost formula.
 *
 * This is the admin-UI counterpart of `scripts/compute-provider-prices.mjs`:
 * the operator clicks "按成本公式计算" inside the channel editor, sees the
 * numbers, and only the normal save writes them. Nothing here touches the
 * database.
 */

export type ProviderPriceDraftInput = {
  id?: string | null;
  label?: string | null;
  modelType?: string | null;
  upstreamModelId?: string | null;
  videoModelFamily?: string | null;
  providerType?: string | null;
  videoDurations?: number[] | null;
  enabled?: boolean | null;
};

export type ProviderPriceDraft = {
  providerId?: string;
  kind: "video" | "image";
  rateSource: string;
  upstreamCost: number;
  upstreamUnit: "USD/s" | "USD/image";
  reason?: string;
  priceCredits: number;
  priceVideoDurations?: Record<string, number>;
};

/** Storyboard/LLM rows are billed per token by their own channel. */
const TEXT_ROW = /gpt-(?:3|4|5)|turbo|storyboard|claude|llm/;
const MEDIA_ROW = /image|video|seedance|kling|wan|grok|veo/;

export function draftProviderPrice(provider: ProviderPriceDraftInput): ProviderPriceDraft {
  const descriptor = `${provider.label ?? ""} ${provider.modelType ?? ""} ${provider.upstreamModelId ?? ""}`.toLowerCase();
  if (TEXT_ROW.test(descriptor) && !MEDIA_ROW.test(descriptor)) {
    return {
      providerId: provider.id ?? undefined,
      kind: "video",
      rateSource: "skipped",
      upstreamCost: 0,
      upstreamUnit: "USD/s",
      reason: "文本/分镜通道按令牌计费，不使用生成秒数公式",
      priceCredits: 0
    };
  }
  const rate = resolveProviderRate({
    label: provider.label,
    modelType: provider.modelType,
    upstreamModelId: provider.upstreamModelId,
    videoModelFamily: provider.videoModelFamily
  });

  if (rate.kind === "image") {
    const priceCredits = computeDefaultCredits({ kind: "image", upstreamCostUsd: rate.usdPerImage });
    return {
      providerId: provider.id ?? undefined,
      kind: "image",
      rateSource: rate.source,
      upstreamCost: rate.usdPerImage ?? 0,
      upstreamUnit: "USD/image",
      priceCredits
    };
  }

  // Cover the tiers the workspace actually sells plus whatever the channel
  // declares, so a 6s/10s channel is priced for the clips it can render.
  const durations = [...new Set([...(provider.videoDurations ?? []), 15, 30])]
    .filter((value) => Number.isSafeInteger(value) && value > 0)
    .sort((a, b) => a - b);
  const priceVideoDurations = computeDurationTiers({
    upstreamCostPerSecondUsd: rate.usdPerSecond ?? 0,
    resolution: "720p"
  }, durations);
  const baseDuration = durations.includes(15) ? 15 : durations[0];
  return {
    providerId: provider.id ?? undefined,
    kind: "video",
    rateSource: rate.source,
    upstreamCost: rate.usdPerSecond ?? 0,
    upstreamUnit: "USD/s",
    priceCredits: priceVideoDurations[String(baseDuration)] ?? 0,
    priceVideoDurations
  };
}
