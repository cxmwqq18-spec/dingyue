/**
 * Deterministic default price formula for synced video/image providers.
 *
 * The admin sync flow imports provider rows (see `PlatformAiProvider` in
 * `prisma/schema.prisma`) with `priceEnabled = false`. Rather than hand-pricing
 * every imported channel, the admin can seed `priceCredits`,
 * `priceVideoDurations` and `priceVideoResolutions` from this formula and then
 * review/override individual rows.
 *
 * The formula is intentionally pure (no imports, no DB access, no env reads) so
 * it can be transpiled and exercised by `scripts/smoke-price-formula.mjs`
 * under plain Node.
 *
 * Video: upstream cost is USD per generated second.
 *   credits = upstreamUsdPerSecond
 *           × durationSeconds
 *           × resolutionMultiplier
 *           × (nativeAudio ? 1.1 : 1)
 *           × (1 + referenceSurcharge)
 *           × creditsPerUsd
 *           × (1 + margin)
 * Image: upstream cost is USD per generated image.
 *   credits = upstreamUsdPerImage
 *           × (1 + referenceSurcharge)
 *           × creditsPerUsd
 *           × (1 + margin)
 * referenceSurcharge = min(0.20, 0.02 × max(0, imageRefs + videoRefs − 1)).
 *
 * Both branches are then clamped to `minimumCredits` and rounded up to the
 * nearest multiple of `rounding`. Missing, non-finite or negative inputs never
 * produce NaN, Infinity or a negative price: they degrade to the minimum.
 *
 * Audio references are accepted on the input (they are a real provider input,
 * see `maxAudioInputs`) but they do not add a reference surcharge: reference
 * audio is priced per request by the provider row's `priceAudioInput` field,
 * and the published surcharge is defined for image/video references only.
 */

export type PriceFormulaInput = {
  /** Upstream cost in USD per generated second (video) or per image. */
  upstreamCostUsd?: number | null;
  durationSeconds?: number | null;
  /** "480p" | "720p" | "1080p" | "4k" */
  resolution?: string | null;
  kind: "video" | "image";
  referenceImages?: number | null;
  videoReferences?: number | null;
  audioReferences?: number | null;
  nativeAudio?: boolean | null;
};

export type PriceFormulaOptions = {
  /** Credits per USD; default 20. */
  creditsPerUsd?: number;
  /** Gross margin on top of upstream cost; default 0.45 (45%). */
  margin?: number;
  /** Minimum chargeable credits; default 5. */
  minimumCredits?: number;
  /** Round to the nearest N credits; default 1. */
  rounding?: number;
  /** Multipliers by resolution, default { "480p": 1, "720p": 1.35, "1080p": 1.8, "4k": 3.2 }. */
  resolutionMultipliers?: Record<string, number>;
};

export const DEFAULT_CREDITS_PER_USD = 20;
export const DEFAULT_PRICE_MARGIN = 0.45;
export const DEFAULT_MINIMUM_CREDITS = 5;
export const DEFAULT_PRICE_ROUNDING = 1;

/** 0.02 surcharge per reference beyond the first. */
export const REFERENCE_SURCHARGE_STEP = 0.02;
/** Reference surcharge never exceeds 20% of the base cost. */
export const REFERENCE_SURCHARGE_CAP = 0.2;
/** Native (model-generated) audio adds 10%. */
export const NATIVE_AUDIO_MULTIPLIER = 1.1;

export const DEFAULT_RESOLUTION_MULTIPLIERS: Record<string, number> = {
  "480p": 1,
  "720p": 1.35,
  "1080p": 1.8,
  "4k": 3.2
};

/** UHD is the same output tier as 4k; accept the common alternate spelling. */
const RESOLUTION_ALIASES: Record<string, string> = { "2160p": "4k", uhd: "4k" };

type ResolvedPriceFormulaOptions = {
  creditsPerUsd: number;
  margin: number;
  minimumCredits: number;
  rounding: number;
  resolutionMultipliers: Record<string, number>;
};

/** Coerce a nullable number-ish value into a finite number, else undefined. */
function finiteNumber(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function nonNegativeInteger(value: unknown): number {
  const parsed = finiteNumber(value);
  if (parsed === undefined) return 0;
  return Math.max(0, Math.trunc(parsed));
}

function resolveResolutionMultipliers(
  overrides: Record<string, number> | undefined
): Record<string, number> {
  const source = overrides && typeof overrides === "object" && !Array.isArray(overrides)
    ? overrides
    : DEFAULT_RESOLUTION_MULTIPLIERS;
  const resolved: Record<string, number> = {};
  for (const [rawKey, rawValue] of Object.entries(source)) {
    const key = typeof rawKey === "string" ? rawKey.trim().toLowerCase() : "";
    if (!key) continue;
    const value = finiteNumber(rawValue);
    if (value === undefined || value <= 0) continue;
    resolved[key] = value;
  }
  // A fully invalid override map must not silently price everything at 1×.
  return Object.keys(resolved).length ? resolved : { ...DEFAULT_RESOLUTION_MULTIPLIERS };
}

function resolveOptions(options?: PriceFormulaOptions): ResolvedPriceFormulaOptions {
  const creditsPerUsd = finiteNumber(options?.creditsPerUsd);
  const margin = finiteNumber(options?.margin);
  const minimumCredits = finiteNumber(options?.minimumCredits);
  const rounding = finiteNumber(options?.rounding);
  return {
    creditsPerUsd: creditsPerUsd !== undefined && creditsPerUsd > 0
      ? creditsPerUsd
      : DEFAULT_CREDITS_PER_USD,
    margin: margin !== undefined && margin >= 0 ? margin : DEFAULT_PRICE_MARGIN,
    minimumCredits: minimumCredits !== undefined && minimumCredits >= 0
      ? Math.ceil(minimumCredits)
      : DEFAULT_MINIMUM_CREDITS,
    rounding: rounding !== undefined && rounding > 0
      ? Math.max(1, Math.ceil(rounding))
      : DEFAULT_PRICE_ROUNDING,
    resolutionMultipliers: resolveResolutionMultipliers(options?.resolutionMultipliers)
  };
}

function normalizeResolution(resolution: unknown): string {
  if (typeof resolution !== "string") return "";
  const normalized = resolution.trim().toLowerCase();
  if (!normalized) return "";
  return RESOLUTION_ALIASES[normalized] ?? normalized;
}

/**
 * Multiplier for a resolution tier. Unknown or missing tiers are neutral (1×),
 * so a newly synced provider is never silently over-priced.
 */
export function resolutionMultiplier(
  resolution: string | null | undefined,
  options?: PriceFormulaOptions
): number {
  const multipliers = resolveOptions(options).resolutionMultipliers;
  const key = normalizeResolution(resolution);
  const value = key ? multipliers[key] : undefined;
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : 1;
}

/**
 * Reference surcharge: 2% per extra image/video reference above the first,
 * capped at 20%. Missing counts are treated as zero.
 */
export function referenceSurcharge(input: Pick<PriceFormulaInput, "referenceImages" | "videoReferences">): number {
  const extras = Math.max(
    0,
    nonNegativeInteger(input.referenceImages) + nonNegativeInteger(input.videoReferences) - 1
  );
  return Math.min(REFERENCE_SURCHARGE_CAP, extras * REFERENCE_SURCHARGE_STEP);
}

function finalizeCredits(raw: number, options: ResolvedPriceFormulaOptions): number {
  const value = Number.isFinite(raw) ? Math.max(0, raw) : 0;
  const clamped = Math.max(options.minimumCredits, value);
  const rounded = Math.ceil(clamped / options.rounding) * options.rounding;
  if (!Number.isFinite(rounded)) return options.minimumCredits;
  return Math.max(options.minimumCredits, Math.round(rounded));
}

/**
 * Compute the default credit price for one generated unit (one video clip or
 * one image). Deterministic for identical input; missing/invalid input yields
 * the configured minimum instead of NaN or a negative price.
 */
export function computeDefaultCredits(
  input: PriceFormulaInput,
  options?: PriceFormulaOptions
): number {
  const resolved = resolveOptions(options);
  const upstream = finiteNumber(input?.upstreamCostUsd);
  const surcharge = referenceSurcharge(input ?? {});
  const kind = input?.kind;
  let raw = 0;

  if (upstream !== undefined && upstream > 0) {
    if (kind === "video") {
      const duration = finiteNumber(input?.durationSeconds);
      if (duration !== undefined && duration > 0) {
        raw = upstream
          * duration
          * resolutionMultiplier(input?.resolution, options)
          * (input?.nativeAudio ? NATIVE_AUDIO_MULTIPLIER : 1)
          * (1 + surcharge)
          * resolved.creditsPerUsd
          * (1 + resolved.margin);
      }
    } else if (kind === "image") {
      raw = upstream
        * (1 + surcharge)
        * resolved.creditsPerUsd
        * (1 + resolved.margin);
    }
  }

  return finalizeCredits(raw, resolved);
}

/* ------------------------------------------------------------------ *
 * House standard prices (owner-approved baseline)
 *
 * 720p is the reference tier: 15s = 20 credits, 30s = 40 credits, i.e. a
 * linear 20/15 credits per second. Other resolutions scale by the relative
 * multiplier (480p / 720p / 1080p / 4k), native audio adds 10%, and each
 * extra image/video reference adds 2% (capped at 20%).
 * ------------------------------------------------------------------ */

export const HOUSE_BASE_CREDITS_PER_15S = 20;
export const HOUSE_BASE_SECONDS = 15;
export const HOUSE_BASE_RESOLUTION = "720p";
export const HOUSE_IMAGE_BASE_CREDITS = 5;
export const HOUSE_IMAGE_BASE_QUALITY = "low";
export const HOUSE_IMAGE_BASE_RESOLUTION = "1K";
export const HOUSE_IMAGE_QUALITY_FACTORS: Record<string, number> = {
  auto: 1,
  low: 1,
  medium: 1.5,
  high: 2.2
};
export const HOUSE_IMAGE_RESOLUTION_FACTORS: Record<string, number> = {
  "1k": 1,
  "2k": 1.6,
  "4k": 2.6
};

/** Resolution multiplier relative to the 720p baseline. */
export function houseResolutionFactor(resolution?: string | null, options?: PriceFormulaOptions): number {
  const base = resolutionMultiplier(HOUSE_BASE_RESOLUTION, options);
  const target = resolutionMultiplier(resolution, options);
  return base > 0 ? target / base : 1;
}

/** Credits for one generated video clip under the house standard. */
export function houseStandardVideoCredits(input: {
  durationSeconds: number;
  resolution?: string | null;
  nativeAudio?: boolean | null;
  referenceImages?: number | null;
  videoReferences?: number | null;
}, options?: PriceFormulaOptions): number {
  const duration = finiteNumber(input?.durationSeconds);
  if (duration === undefined || duration <= 0) return resolveOptions(options).minimumCredits;
  const perSecond = HOUSE_BASE_CREDITS_PER_15S / HOUSE_BASE_SECONDS;
  const raw = perSecond
    * duration
    * houseResolutionFactor(input?.resolution, options)
    * (input?.nativeAudio ? NATIVE_AUDIO_MULTIPLIER : 1)
    * (1 + referenceSurcharge(input ?? {}));
  return finalizeCredits(raw, resolveOptions(options));
}

/** Credits for one generated image under the house standard. */
export function houseStandardImageCredits(input: {
  quality?: string | null;
  resolution?: string | null;
  referenceImages?: number | null;
  videoReferences?: number | null;
} = {}, options?: PriceFormulaOptions): number {
  const qualityKey = String(input.quality ?? HOUSE_IMAGE_BASE_QUALITY).trim().toLowerCase();
  const resolutionKey = String(input.resolution ?? HOUSE_IMAGE_BASE_RESOLUTION).trim().toLowerCase();
  const qualityFactor = HOUSE_IMAGE_QUALITY_FACTORS[qualityKey] ?? 1;
  const resolutionFactor = HOUSE_IMAGE_RESOLUTION_FACTORS[resolutionKey] ?? 1;
  const raw = HOUSE_IMAGE_BASE_CREDITS
    * qualityFactor
    * resolutionFactor
    * (1 + referenceSurcharge(input ?? {}));
  return finalizeCredits(raw, resolveOptions(options));
}

/**
 * Build the `priceVideoDurations` JSON table: `{ "15": 20, "30": 40 }`.
 * Keys are the requested durations (as strings, matching
 * `readAiProviderPriceMatrix` lookups in `src/lib/ai-provider-pricing.ts`), so
 * the table never invents a tier the provider does not offer.
 */
export function computeDurationTiers(
  base: {
    upstreamCostPerSecondUsd: number;
    resolution?: string | null;
    nativeAudio?: boolean | null;
  },
  durations: number[],
  options?: PriceFormulaOptions
): Record<string, number> {
  const tiers: Record<string, number> = {};
  const seen = new Set<string>();
  for (const duration of Array.isArray(durations) ? durations : []) {
    const key = String(duration);
    if (seen.has(key)) continue;
    seen.add(key);
    tiers[key] = computeDefaultCredits(
      {
        kind: "video",
        upstreamCostUsd: base?.upstreamCostPerSecondUsd,
        durationSeconds: duration,
        resolution: base?.resolution,
        nativeAudio: base?.nativeAudio
      },
      options
    );
  }
  return tiers;
}

function formatPercent(value: number): string {
  const percent = value * 100;
  const rounded = Math.round(percent * 100) / 100;
  return `${rounded}%`;
}

/**
 * Human-readable description of the currently configured formula. The admin UI
 * shows this next to the "apply default prices" action so the seed values are
 * never unexplained.
 */
export function describePriceFormula(options?: PriceFormulaOptions): string {
  const resolved = resolveOptions(options);
  const multipliers = Object.keys(resolved.resolutionMultipliers)
    .sort()
    .map((key) => `${key}×${resolved.resolutionMultipliers[key]}`)
    .join(", ");
  return [
    `video credits = ceil( upstream USD/second × seconds × resolution × nativeAudio × (1 + referenceSurcharge) × ${resolved.creditsPerUsd} credits/USD × (1 + ${resolved.margin} margin) ) up to a multiple of ${resolved.rounding}`,
    `image credits = ceil( upstream USD/image × (1 + referenceSurcharge) × ${resolved.creditsPerUsd} credits/USD × (1 + ${resolved.margin} margin) ) up to a multiple of ${resolved.rounding}`,
    `referenceSurcharge = min(${REFERENCE_SURCHARGE_CAP}, ${REFERENCE_SURCHARGE_STEP} × extra image/video references)`,
    `nativeAudio × ${NATIVE_AUDIO_MULTIPLIER}`,
    `resolution multipliers: ${multipliers}`,
    `minimum: ${resolved.minimumCredits} credits (${formatPercent(resolved.margin)} margin)`
  ].join("; ");
}
