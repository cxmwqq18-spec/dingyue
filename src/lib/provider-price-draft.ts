import "server-only";

import {
  houseStandardImageCredits,
  houseStandardVideoCredits,
  HOUSE_IMAGE_BASE_RESOLUTION,
  HOUSE_IMAGE_QUALITY_FACTORS,
  HOUSE_IMAGE_RESOLUTION_FACTORS,
  HOUSE_BASE_RESOLUTION
} from "@/lib/aidreamcapes-workspace/price-formula";
import { resolveProviderRate } from "@/lib/aidreamcapes-workspace/provider-rate-card";
import { videoResolutionPriceFactor } from "@/lib/ai-provider-pricing";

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
  /** Absolute credits per duration × resolution ("15@1080p"). */
  priceVideoResolutions?: Record<string, number>;
  priceImageQualities?: Record<string, number>;
  /** Absolute credits per quality × resolution ("high@4K"). */
  priceImageResolutions?: Record<string, number>;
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
    const qualityKeys = Object.keys(HOUSE_IMAGE_QUALITY_FACTORS);
    const resolutionKeys = Object.keys(HOUSE_IMAGE_RESOLUTION_FACTORS);
    const priceCredits = houseStandardImageCredits({ quality: "low", resolution: HOUSE_IMAGE_BASE_RESOLUTION });
    const priceImageQualities = Object.fromEntries(qualityKeys.map((quality) => [
      quality,
      houseStandardImageCredits({ quality, resolution: HOUSE_IMAGE_BASE_RESOLUTION })
    ]));
    const priceImageResolutions: Record<string, number> = {};
    for (const quality of qualityKeys) {
      for (const resolution of resolutionKeys) {
        if (resolution === HOUSE_IMAGE_BASE_RESOLUTION.toLowerCase()) continue;
        priceImageResolutions[`${quality}@${resolution}`] = houseStandardImageCredits({ quality, resolution });
      }
    }
    return {
      providerId: provider.id ?? undefined,
      kind: "image",
      rateSource: rate.source,
      upstreamCost: rate.usdPerImage ?? 0,
      upstreamUnit: "USD/image",
      priceCredits,
      priceImageQualities,
      priceImageResolutions
    };
  }

  // Cover the tiers the workspace actually sells plus whatever the channel
  // declares, so a 6s/10s channel is priced for the clips it can render.
  const durations = [...new Set([...(provider.videoDurations ?? []), 15, 30])]
    .filter((value) => Number.isSafeInteger(value) && value > 0)
    .sort((a, b) => a - b);
  // House standard: 720p 15s = 20 credits, linear per second; other
  // resolutions scale by the relative multiplier.
  const priceVideoDurations = Object.fromEntries(durations.map((duration) => [
    String(duration),
    houseStandardVideoCredits({ durationSeconds: duration, resolution: HOUSE_BASE_RESOLUTION })
  ]));
  const priceVideoResolutions: Record<string, number> = {};
  for (const duration of durations) {
    const baseDurationPrice = priceVideoDurations[String(duration)] ?? 20;
    for (const resolution of ["480p", "1080p", "4k"]) {
      priceVideoResolutions[`${duration}@${resolution}`] = Math.max(1, Math.round(baseDurationPrice * videoResolutionPriceFactor(resolution)));
    }
  }
  const baseDuration = durations.includes(15) ? 15 : durations[0];
  return {
    providerId: provider.id ?? undefined,
    kind: "video",
    rateSource: rate.source,
    upstreamCost: rate.usdPerSecond ?? 0,
    upstreamUnit: "USD/s",
    priceCredits: priceVideoDurations[String(baseDuration)] ?? 0,
    priceVideoDurations,
    priceVideoResolutions
  };
}
