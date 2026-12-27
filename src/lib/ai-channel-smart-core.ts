/**
 * Pure rules for the "smart" channel-selection strategy.
 *
 * No database and no server-only imports: the same comparator runs on the
 * server (quote / charge / dispatch) and in the browser catalog helper, so the
 * channel a customer sees is the channel that is quoted and charged.
 */

export type ProviderSelectionStrategy = "priority" | "price" | "speed" | "stability" | "smart";

export const CHANNEL_DURATION_BANDS = ["le6", "7to15", "gt15", "all"] as const;
export type ChannelDurationBand = (typeof CHANNEL_DURATION_BANDS)[number];

/** Duration bucket a request belongs to: ≤6s, 7–15s, >15s, plus an `all` roll-up. */
export function durationBandFor(seconds?: number | null): ChannelDurationBand {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0) return "le6";
  if (value <= 6) return "le6";
  if (value <= 15) return "7to15";
  return "gt15";
}

/** Latency histogram buckets (milliseconds). */
export const LATENCY_BUCKETS = [
  { key: "le30s", maxMs: 30_000 },
  { key: "30to60s", maxMs: 60_000 },
  { key: "60to120s", maxMs: 120_000 },
  { key: "120to300s", maxMs: 300_000 },
  { key: "gt300s", maxMs: Number.POSITIVE_INFINITY }
] as const;

export type LatencyBuckets = Record<string, number>;

export function latencyBucketFor(latencyMs: number): string {
  const value = Number.isFinite(latencyMs) && latencyMs > 0 ? latencyMs : 0;
  for (const bucket of LATENCY_BUCKETS) {
    if (value <= bucket.maxMs) return bucket.key;
  }
  return "gt300s";
}

/** Estimate a percentile (0–1) from histogram buckets, using each bucket's upper edge. */
export function latencyPercentileMs(buckets: LatencyBuckets | null | undefined, percentile: number, sampleCount?: number): number | null {
  if (!buckets) return null;
  const entries = LATENCY_BUCKETS.map((bucket) => ({ maxMs: bucket.maxMs, count: Math.max(0, Number(buckets[bucket.key] ?? 0) || 0) }))
    .filter((entry) => entry.count > 0);
  const total = sampleCount && sampleCount > 0 ? sampleCount : entries.reduce((sum, entry) => sum + entry.count, 0);
  if (!total) return null;
  const target = Math.min(total, Math.max(1, Math.ceil(total * percentile)));
  let running = 0;
  for (const entry of entries) {
    running += entry.count;
    if (running >= target) {
      const edge = Number.isFinite(entry.maxMs) ? entry.maxMs : 600_000;
      // Use the bucket midpoint-ish value (70% of the upper edge) instead of the edge,
      // so a bucket that only holds fast jobs does not report its worst-case bound.
      return Math.round(edge * 0.7);
    }
  }
  return null;
}

export type ChannelStatPoint = {
  /** Number of completed outcomes (ok + failed) in the window. */
  samples: number;
  ok: number;
  failed: number;
  fallbackIn: number;
  successRate: number;
  p50Ms: number | null;
  p95Ms: number | null;
  lastErrorCode?: string | null;
};

export type ChannelSmartStats = Partial<Record<ChannelDurationBand, ChannelStatPoint>>;

export type SmartPolicy = {
  /** Stats window in days. */
  windowDays: number;
  /** Minimum samples before a channel's measured success rate is trusted. */
  minSamples: number;
  /** Prior weight (pseudo-counts) for Bayesian smoothing. */
  priorWeight: number;
  /** Two P50 values within this percentage are treated as a tie. */
  latencyTolerancePct: number;
  /** Rolling failure rate that marks a channel degraded. */
  degradedFailRate: number;
  /** Rolling failure rate that marks a channel down. */
  downFailRate: number;
};

export const DEFAULT_SMART_POLICY: SmartPolicy = {
  windowDays: 7,
  minSamples: 8,
  priorWeight: 8,
  latencyTolerancePct: 15,
  degradedFailRate: 0.5,
  downFailRate: 0.8
};

export function normalizeSmartPolicy(input: unknown): SmartPolicy {
  const raw = (input && typeof input === "object" && !Array.isArray(input) ? input : {}) as Record<string, unknown>;
  const integer = (value: unknown, fallback: number, min: number, max: number) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.min(max, Math.max(min, Math.trunc(parsed))) : fallback;
  };
  const rate = (value: unknown, fallback: number) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.min(1, Math.max(0.01, parsed)) : fallback;
  };
  return {
    windowDays: integer(raw.windowDays, DEFAULT_SMART_POLICY.windowDays, 1, 90),
    minSamples: integer(raw.minSamples, DEFAULT_SMART_POLICY.minSamples, 1, 500),
    priorWeight: integer(raw.priorWeight, DEFAULT_SMART_POLICY.priorWeight, 0, 500),
    latencyTolerancePct: integer(raw.latencyTolerancePct, DEFAULT_SMART_POLICY.latencyTolerancePct, 0, 100),
    degradedFailRate: rate(raw.degradedFailRate, DEFAULT_SMART_POLICY.degradedFailRate),
    downFailRate: rate(raw.downFailRate, DEFAULT_SMART_POLICY.downFailRate)
  };
}

export function parseSmartPolicy(value: unknown): SmartPolicy | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return normalizeSmartPolicy(value);
}

/**
 * Effective point for a duration band:
 * band stats when they have enough samples → `all` roll-up when that does →
 * null (unknown; caller applies the prior and falls through to tie-breaks).
 */
export function resolveBandPoint(stats: ChannelSmartStats | undefined | null, band: ChannelDurationBand, policy: SmartPolicy): ChannelStatPoint | null {
  if (!stats) return null;
  const direct = band === "all" ? undefined : stats[band];
  if (direct && direct.samples >= policy.minSamples) return direct;
  const all = stats.all;
  if (all && all.samples >= policy.minSamples) return all;
  return null;
}

type RankableChannel = {
  id?: string;
  label?: string | null;
  priority?: number | null;
  preferred?: boolean | null;
  isDefaultVariant?: boolean | null;
  priceEnabled?: boolean | null;
  priceCredits?: number | null;
  healthState?: string | null;
  cooldownUntil?: string | Date | null;
};

export type SmartSortContext = {
  stats: Record<string, ChannelSmartStats | undefined>;
  durationSeconds?: number | null;
  /** Success-rate prior for the family (default 0.8 when no family history exists). */
  priorRate?: number;
  policy?: SmartPolicy;
  /** Price for this exact request; falls back to priceCredits when omitted. */
  creditsOf?: (channel: RankableChannel) => number | null | undefined;
  now?: number;
};

function isCooling(provider: RankableChannel, now: number): boolean {
  if (provider.healthState !== "down" && provider.healthState !== "degraded") return false;
  if (!provider.cooldownUntil) return true;
  const until = provider.cooldownUntil instanceof Date ? provider.cooldownUntil.getTime() : new Date(provider.cooldownUntil).getTime();
  return Number.isFinite(until) ? until > now : true;
}

function creditsOf(provider: RankableChannel, ctx: SmartSortContext): number {
  const exact = ctx.creditsOf?.(provider) ?? null;
  if (typeof exact === "number" && Number.isFinite(exact) && exact > 0) return exact;
  if (!provider.priceEnabled) return Number.MAX_SAFE_INTEGER;
  const credits = Number(provider.priceCredits);
  return Number.isFinite(credits) && credits > 0 ? credits : Number.MAX_SAFE_INTEGER;
}

function smoothedRate(stats: ChannelSmartStats | undefined, band: ChannelDurationBand, prior: number, policy: SmartPolicy): { rate: number; point: ChannelStatPoint | null } {
  const point = resolveBandPoint(stats, band, policy);
  if (!point) return { rate: prior, point: null };
  const n = point.samples;
  const rate = (point.successRate * n + prior * policy.priorWeight) / (n + policy.priorWeight);
  return { rate, point };
}

function numericPriority(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : Number.MAX_SAFE_INTEGER;
}

/** Comparator for the smart strategy; smaller = better (matches the sort conventions). */
export function compareProvidersSmart(left: RankableChannel, right: RankableChannel, ctx: SmartSortContext): number {
  const now = ctx.now ?? Date.now();
  const policy = ctx.policy ?? DEFAULT_SMART_POLICY;
  const band = durationBandFor(ctx.durationSeconds);

  const coolingDelta = Number(isCooling(left, now)) - Number(isCooling(right, now));
  if (coolingDelta) return coolingDelta;

  const prior = Number.isFinite(ctx.priorRate) ? Number(ctx.priorRate) : 0.8;
  const leftScore = smoothedRate(ctx.stats[left.id ?? ""], band, prior, policy);
  const rightScore = smoothedRate(ctx.stats[right.id ?? ""], band, prior, policy);

  // 1. higher smoothed success rate first (both untested → both = prior → tie)
  const rateDelta = rightScore.rate - leftScore.rate;
  if (Math.abs(rateDelta) > 1e-9) return rateDelta;

  // 2. faster P50 first, unless within the tolerance band
  const leftP50 = leftScore.point?.p50Ms ?? null;
  const rightP50 = rightScore.point?.p50Ms ?? null;
  if (leftP50 !== null && rightP50 !== null) {
    const worst = Math.max(leftP50, rightP50, 1);
    const diffPct = (Math.abs(leftP50 - rightP50) / worst) * 100;
    if (diffPct > policy.latencyTolerancePct && leftP50 !== rightP50) return leftP50 - rightP50;
  }

  // 3. cheaper for this exact request first
  const priceDelta = creditsOf(left, ctx) - creditsOf(right, ctx);
  if (priceDelta) return priceDelta;

  // 4. operator preferences, then alphabetical as a stable last resort
  const preferred = Number(Boolean(right.preferred)) - Number(Boolean(left.preferred));
  if (preferred) return preferred;
  const defaultVariant = Number(Boolean(right.isDefaultVariant)) - Number(Boolean(left.isDefaultVariant));
  if (defaultVariant) return defaultVariant;
  const priority = numericPriority(left.priority) - numericPriority(right.priority);
  if (priority) return priority;
  return String(left.label ?? "").localeCompare(String(right.label ?? ""));
}

export function sortProvidersSmart<T extends RankableChannel>(providers: ReadonlyArray<T>, ctx: SmartSortContext): T[] {
  return [...providers].sort((left, right) => compareProvidersSmart(left, right, ctx));
}

/** Family-level success-rate summary for admin / preview surfaces. */
export function summarizeStats(stats: ChannelSmartStats | undefined, band: ChannelDurationBand = "all"): ChannelStatPoint | null {
  if (!stats) return null;
  return stats[band] ?? stats.all ?? null;
}
