/**
 * 模型通道级价格计算（平台 AI 网关的唯一价格事实源）。
 *
 * 纯函数、无 IO、可单测。调用方在两个地方必须使用同一个函数：
 *   1. 任务预扣费（src/lib/stores/job-store.ts）
 *   2. 工作台报价（src/lib/aidreamcapes-workspace/provider.ts）
 * 否则会出现报价与扣费不一致，导致 workspace_price_quote_changed 409。
 */

export type AiProviderPriceCapability = "image" | "video" | "audio" | "text";

export type AiProviderPriceInput = {
  /** 是否启用模型级计价；未启用返回 null 表示"本模型未定价" */
  priceEnabled?: boolean | null;
  priceCredits?: number | null;
  /** 上游计费形态；per_second 通道按秒折算未被档位表覆盖的时长。 */
  billingMode?: string | null;
  priceVideoDurations?: unknown;
  priceVideoResolutions?: unknown;
  priceImageQualities?: unknown;
  priceImageResolutions?: unknown;
  priceAudioPerSecond?: number | null;
  priceVideoInputPerSecond?: number | null;
  priceImageInput?: number | null;
  priceAudioInput?: number | null;
  priceAudioInputPerSecond?: number | null;
  priceVideoInput?: number | null;
  capabilityType: AiProviderPriceCapability;
  durationSeconds?: number | null;
  resolution?: string | null;
  quality?: string | null;
  imageInputCount?: number | null;
  videoInputCount?: number | null;
  videoInputSeconds?: number | null;
  audioInputCount?: number | null;
  audioInputSeconds?: number | null;
  outputCount?: number | null;
};

export type AiProviderPriceBreakdown = {
  /** null 表示该模型未启用模型级计价，调用方应回落到主题价/应用价 */
  credits: number | null;
  baseCredits: number;
  /** 命中的维度价来源，用于后台展示与审计 */
  appliedDimension: "base" | "duration" | "resolution" | "quality" | "image_resolution";
  inputSurcharge: number;
  unitCredits: number;
  outputCount: number;
};

function safeCount(value: unknown): number {
  const parsed = typeof value === "number" || typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.trunc(parsed));
}

function nonNegative(value: unknown): number {
  return safeCount(value);
}

/** 读取 { "6": 24, "10": 40 } 这类维度价格表。 */
export function readAiProviderPriceMatrix(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const matrix: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const trimmed = key.trim();
    if (!trimmed) continue;
    const parsed = typeof raw === "number" || typeof raw === "string" ? Number(raw) : Number.NaN;
    if (!Number.isFinite(parsed) || parsed < 0) continue;
    matrix[trimmed] = Math.trunc(parsed);
  }
  return matrix;
}

function lookupMatrixPrice(matrix: Record<string, number>, key: string | number | null | undefined): number | undefined {
  if (key === null || key === undefined) return undefined;
  const normalized = String(key).trim();
  if (!normalized) return undefined;
  const direct = matrix[normalized];
  if (typeof direct === "number") return direct;
  // 时长类键位允许 "6" 与 6 等价，浮点秒数按整数秒匹配。
  const numeric = Number(normalized);
  if (Number.isFinite(numeric)) {
    const integerKey = String(Math.trunc(numeric));
    const byInteger = matrix[integerKey];
    if (typeof byInteger === "number") return byInteger;
  }
  return undefined;
}

/**
 * 计算模型级价格。
 * 返回 credits = null 表示该模型未启用模型级计价，调用方必须回落到主题价/应用价。
 */
export function resolveAiProviderPrice(input: AiProviderPriceInput): AiProviderPriceBreakdown {
  const outputCount = Math.max(1, safeCount(input.outputCount) || 1);
  const baseCredits = nonNegative(input.priceCredits);
  if (!input.priceEnabled) {
    return { credits: null, baseCredits, appliedDimension: "base", inputSurcharge: 0, unitCredits: baseCredits, outputCount };
  }

  const durationMatrix = readAiProviderPriceMatrix(input.priceVideoDurations);
  const videoResolutionMatrix = readAiProviderPriceMatrix(input.priceVideoResolutions);
  const imageQualityMatrix = readAiProviderPriceMatrix(input.priceImageQualities);
  const imageResolutionMatrix = readAiProviderPriceMatrix(input.priceImageResolutions);

  let unitCredits = baseCredits;
  let appliedDimension: AiProviderPriceBreakdown["appliedDimension"] = "base";

  if (input.capabilityType === "video") {
    const durationPrice = lookupMatrixPrice(durationMatrix, input.durationSeconds);
    if (durationPrice !== undefined) {
      unitCredits = durationPrice;
      appliedDimension = "duration";
    } else if (input.billingMode === "per_second") {
      // Per-second channels sell any whole second, but the tier table only
      // lists the anchor lengths. Derive the price from the channel's own
      // per-second rate (the 15s tier is the house standard) instead of
      // charging a flat base price for a longer-or-shorter clip.
      const perSecondPrice = perSecondDurationPrice(input.durationSeconds, durationMatrix, baseCredits);
      if (perSecondPrice !== undefined) {
        unitCredits = perSecondPrice;
        appliedDimension = "duration";
      }
    }
    // Duration × resolution is stored as a composite key ("15@1080p") so a
    // longer clip at a higher tier never collapses to one flat price.
    const compositeKey = input.durationSeconds !== null && input.durationSeconds !== undefined && input.resolution
      ? `${Math.trunc(Number(input.durationSeconds))}@${String(input.resolution).trim().toLowerCase()}`
      : "";
    const compositePrice = compositeKey ? lookupMatrixPrice(videoResolutionMatrix, compositeKey) : undefined;
    if (compositePrice !== undefined) {
      unitCredits = compositePrice;
      appliedDimension = "resolution";
    } else {
      const resolutionPrice = lookupMatrixPrice(videoResolutionMatrix, input.resolution);
      if (resolutionPrice !== undefined) {
        unitCredits = resolutionPrice;
        appliedDimension = "resolution";
      }
    }
  }

  if (input.capabilityType === "image") {
    const qualityKey = String(input.quality ?? "").trim().toLowerCase();
    const resolutionKey = String(input.resolution ?? "").trim().toLowerCase();
    // Quality × resolution composites live in priceImageResolutions
    // ("high@4K"), so high quality at a bigger size can cost more than either
    // dimension alone.
    const compositePrice = qualityKey && resolutionKey
      ? lookupMatrixPrice(imageResolutionMatrix, `${qualityKey}@${resolutionKey}`)
      : undefined;
    if (compositePrice !== undefined) {
      unitCredits = compositePrice;
      appliedDimension = "image_resolution";
    } else {
      const qualityPrice = lookupMatrixPrice(imageQualityMatrix, input.quality);
      if (qualityPrice !== undefined) {
        unitCredits = qualityPrice;
        appliedDimension = "quality";
      }
      // Resolution tiers arrive from the composer in display casing ("4K")
      // while house price matrices use lower-case keys ("4k"); accept both so a
      // tier price is never skipped because of letter case.
      const resolutionPrice = lookupMatrixPrice(imageResolutionMatrix, input.resolution)
        ?? (input.resolution && String(input.resolution).trim().toLowerCase() !== String(input.resolution).trim()
          ? lookupMatrixPrice(imageResolutionMatrix, String(input.resolution).trim().toLowerCase())
          : undefined);
      if (resolutionPrice !== undefined) {
        unitCredits = resolutionPrice;
        appliedDimension = "image_resolution";
      }
    }
  }

  if (input.capabilityType === "audio") {
    const audioSeconds = nonNegative(input.audioInputSeconds);
    const perSecond = nonNegative(input.priceAudioPerSecond);
    if (perSecond > 0 && audioSeconds > 0) {
      unitCredits += perSecond * audioSeconds;
    }
  }

  // 上游按秒成本随分辨率等比放大（1080p 售价按 owner 2026-12-25 决定为 720p 的 1.8×），
  // 售价必须同步，否则客户选高分辨率就会倒挂。只在价格来自时长/基础价时应用；
  // 若通道显式配置了分辨率价（appliedDimension === "resolution"），以显式价为准。
  if (input.capabilityType === "video" && appliedDimension !== "resolution" && unitCredits > 0) {
    const factor = videoResolutionPriceFactor(input.resolution);
    if (factor !== 1) unitCredits = Math.max(1, Math.round(unitCredits * factor));
  }

  // 输入模态一律为附加项，不覆盖基础价。
  let inputSurcharge = 0;
  inputSurcharge += nonNegative(input.priceImageInput) * nonNegative(input.imageInputCount);
  inputSurcharge += nonNegative(input.priceVideoInput) * nonNegative(input.videoInputCount);
  inputSurcharge += nonNegative(input.priceVideoInputPerSecond) * nonNegative(input.videoInputSeconds);
  inputSurcharge += nonNegative(input.priceAudioInput) * nonNegative(input.audioInputCount);
  inputSurcharge += nonNegative(input.priceAudioInputPerSecond) * nonNegative(input.audioInputSeconds);

  const finalUnit = Math.max(0, unitCredits + inputSurcharge);
  return {
    credits: finalUnit * outputCount,
    baseCredits,
    appliedDimension,
    inputSurcharge,
    unitCredits: finalUnit,
    outputCount
  };
}

/**
 * Price of an arbitrary whole-second clip on a per-second channel.
 *
 * Anchors on the channel's own published rate card: the 15s tier is the house
 * standard (15s = 20 credits), the 30s tier its doubling, and otherwise the
 * longest tier's own rate. `baseCredits` is the channel's 15s base price when
 * no tier table exists. Returns undefined when there is nothing to anchor on,
 * which leaves the caller on the base price exactly as before.
 */
function perSecondDurationPrice(seconds: unknown, matrix: Record<string, number>, baseCredits: number): number | undefined {
  const parsed = Number(seconds);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 120) return undefined;
  const anchors: Array<[number, number | undefined]> = [
    [15, matrix["15"]],
    [30, matrix["30"]],
    [10, matrix["10"]],
    [6, matrix["6"]]
  ];
  const anchor = anchors.find(([, price]) => typeof price === "number" && price > 0);
  const rate = anchor
    ? anchor[1]! / anchor[0]
    : baseCredits > 0 ? baseCredits / 15 : undefined;
  if (rate === undefined) return undefined;
  return Math.max(1, Math.round(parsed * rate));
}

/** 便捷封装：只关心最终积分。 */
export function resolveAiProviderCredits(input: AiProviderPriceInput): number | null {
  return resolveAiProviderPrice(input).credits;
}

/** 汇总通道上已配置的维度，供后台展示可编辑的价格档位。 */
export function summarizeAiProviderPriceDimensions(source: {
  priceVideoDurations?: unknown;
  priceVideoResolutions?: unknown;
  priceImageQualities?: unknown;
  priceImageResolutions?: unknown;
}) {
  return {
    videoDurations: readAiProviderPriceMatrix(source.priceVideoDurations),
    videoResolutions: readAiProviderPriceMatrix(source.priceVideoResolutions),
    imageQualities: readAiProviderPriceMatrix(source.priceImageQualities),
    imageResolutions: readAiProviderPriceMatrix(source.priceImageResolutions)
  };
}

/**
 * 分辨率售价系数（owner 2026-12-25 调整）。
 *
 * 1080p 定价为 720p 的 1.8 倍（+80%，接近两倍）；480p 为 720p 的 0.7 倍。
 * 客户售价按该表放大，避免“分辨率越高越亏”；同步自动定价也复用同一张表。
 * 需要调整时只改这张表，历史报价与扣费共用同一函数。
 */
export const VIDEO_RESOLUTION_PRICE_FACTORS: Readonly<Record<string, number>> = {
  "360p": 0.55,
  "480p": 0.7,
  "540p": 0.8,
  "720p": 1,
  "768p": 1,
  "1080p": 1.8,
  "2k": 1.9,
  "4k": 2.5
};

export function videoResolutionPriceFactor(resolution: unknown): number {
  const key = String(resolution ?? "").trim().toLowerCase();
  return VIDEO_RESOLUTION_PRICE_FACTORS[key] ?? 1;
}
