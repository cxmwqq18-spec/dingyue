/**
 * Channel-selection strategy for a model family with several channels.
 *
 * One family can point at several upstream channels (same model, different
 * resellers). Which one runs the job is a policy decision:
 *
 * - `priority`  (default) priority → preferred → label. Stability first: the
 *   operator promotes a channel and it keeps the traffic until demoted.
 * - `price`     cheapest priced channel first, then priority.
 * - `stability` a channel that is not cooling down wins over a cheaper one,
 *   then priority.
 *
 * Configured with `AI_PROVIDER_SELECTION_STRATEGY`; read at request time so an
 * operator can flip it without a code change. The same comparator is used by
 * the picker, the billing pick and the family ordering, so the channel the
 * customer sees is the channel that is quoted and dispatched.
 */

export type ProviderSelectionStrategy = "priority" | "price" | "speed" | "stability" | "smart";

import { DEFAULT_SMART_POLICY, normalizeSmartPolicy, resolveBandPoint, sortProvidersSmart, type ChannelSmartStats, type SmartPolicy } from "@/lib/ai-channel-smart-core";

export type RankableProvider = {
  id?: string;
  label?: string | null;
  priority?: number | null;
  preferred?: boolean | null;
  isDefaultVariant?: boolean | null;
  priceEnabled?: boolean | null;
  priceCredits?: number | null;
  healthState?: string | null;
  cooldownUntil?: Date | string | null;
};

/** Key of the PlatformSetting row that stores the admin-selected strategy. */
export const PROVIDER_SELECTION_SETTING_KEY = "ai_provider_selection_strategy";

const STRATEGIES: readonly ProviderSelectionStrategy[] = ["priority", "price", "speed", "stability", "smart"];

export function isProviderSelectionStrategy(value: unknown): value is ProviderSelectionStrategy {
  return typeof value === "string" && (STRATEGIES as readonly string[]).includes(value);
}

/** Env fallback, used before the database value is read. */
export function providerSelectionStrategy(env: Record<string, string | undefined> = process.env): ProviderSelectionStrategy {
  const value = (env.AI_PROVIDER_SELECTION_STRATEGY ?? "").trim().toLowerCase();
  return isProviderSelectionStrategy(value) ? value : "price";
}

/**
 * The database value is cached for a minute: the comparator runs inside
 * synchronous billing/dispatch paths that cannot await a query. The cache is
 * refreshed on every workspace catalog load and whenever an admin saves the
 * setting, so a change reaches customers within one page load.
 */
export const PROVIDER_SELECTION_CACHE_TTL_MS = 60_000;
let cachedStrategy: ProviderSelectionStrategy | null = null;
let cachedAt = 0;

export function setCachedProviderSelectionStrategy(strategy: ProviderSelectionStrategy | null): void {
  cachedStrategy = strategy;
  cachedAt = strategy ? Date.now() : 0;
}

export function getCachedProviderSelectionStrategy(env: Record<string, string | undefined> = process.env): ProviderSelectionStrategy {
  return cachedStrategy ?? providerSelectionStrategy(env);
}

/** True when the cache is missing or older than the TTL (caller refreshes). */
export function providerSelectionCacheStale(now = Date.now()): boolean {
  return !cachedStrategy || now - cachedAt > PROVIDER_SELECTION_CACHE_TTL_MS;
}

export function parseStoredProviderSelectionStrategy(value: unknown): ProviderSelectionStrategy | null {
  if (typeof value === "string" && isProviderSelectionStrategy(value)) return value;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const strategy = (value as { strategy?: unknown }).strategy;
    if (isProviderSelectionStrategy(strategy)) return strategy;
  }
  return null;
}

function numericPriority(value: unknown): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(0, Math.trunc(numeric)) : Number.MAX_SAFE_INTEGER;
}

function cooling(provider: RankableProvider, now = Date.now()): boolean {
  if (provider.healthState !== "down" && provider.healthState !== "degraded") return false;
  if (!provider.cooldownUntil) return true;
  const until = provider.cooldownUntil instanceof Date ? provider.cooldownUntil.getTime() : new Date(provider.cooldownUntil).getTime();
  return Number.isFinite(until) ? until > now : true;
}

/** Sort key for price: exact request price first, then configured base price;
 * unpriced channels go last. */
function priceRank(provider: RankableProvider, context?: ProviderSortContext): number {
  const exact = context?.creditsOf?.(provider);
  if (typeof exact === "number" && Number.isFinite(exact) && exact > 0) return exact;
  if (!provider.priceEnabled) return Number.MAX_SAFE_INTEGER;
  const credits = Number(provider.priceCredits);
  return Number.isFinite(credits) && credits > 0 ? credits : Number.MAX_SAFE_INTEGER;
}

function labelOf(provider: RankableProvider): string {
  return typeof provider.label === "string" ? provider.label : "";
}

function speedPoint(provider: RankableProvider, context?: ProviderSortContext) {
  const stats = context?.stats ?? cachedChannelStats;
  const policy = context?.policy ?? cachedSmartPolicy;
  const providerStats = stats[provider.id ?? ""];
  if (!providerStats) return null;
  const seconds = context?.durationSeconds;
  const band = !seconds ? "all" : seconds <= 6 ? "le6" : seconds <= 15 ? "7to15" : "gt15";
  return resolveBandPoint(providerStats, band, policy) ?? providerStats.all ?? null;
}

function speedTieBreak(left: RankableProvider, right: RankableProvider, context?: ProviderSortContext): number {
  const preferred = Number(Boolean(right.preferred)) - Number(Boolean(left.preferred));
  if (preferred) return preferred;
  const defaultVariant = Number(Boolean(right.isDefaultVariant)) - Number(Boolean(left.isDefaultVariant));
  if (defaultVariant) return defaultVariant;
  const price = priceRank(left, context) - priceRank(right, context);
  if (price) return price;
  const priority = numericPriority(left.priority) - numericPriority(right.priority);
  if (priority) return priority;
  return labelOf(left).localeCompare(labelOf(right));
}

export function compareProvidersForSelection(
  left: RankableProvider,
  right: RankableProvider,
  strategy: ProviderSelectionStrategy = getCachedProviderSelectionStrategy(),
  now = Date.now(),
  context?: ProviderSortContext
): number {
  const preferred = Number(Boolean(right.preferred)) - Number(Boolean(left.preferred));
  const priority = numericPriority(left.priority) - numericPriority(right.priority);

  if (strategy === "price") {
    const delta = priceRank(left, context) - priceRank(right, context);
    if (delta) return delta;
    if (preferred) return preferred;
    if (priority) return priority;
    return labelOf(left).localeCompare(labelOf(right));
  }

  if (strategy === "speed") {
    const coolDelta = Number(cooling(left, now)) - Number(cooling(right, now));
    if (coolDelta) return coolDelta;
    const leftPoint = speedPoint(left, context);
    const rightPoint = speedPoint(right, context);
    const leftTested = Boolean(leftPoint && leftPoint.samples > 0);
    const rightTested = Boolean(rightPoint && rightPoint.samples > 0);
    if (leftTested !== rightTested) return leftTested ? -1 : 1;
    if (leftTested && rightTested) {
      const leftP50 = leftPoint?.p50Ms ?? Number.MAX_SAFE_INTEGER;
      const rightP50 = rightPoint?.p50Ms ?? Number.MAX_SAFE_INTEGER;
      if (leftP50 !== rightP50) return leftP50 - rightP50;
      const rate = (rightPoint?.successRate ?? 0) - (leftPoint?.successRate ?? 0);
      if (Math.abs(rate) > 1e-9) return rate;
    }
    return speedTieBreak(left, right, context);
  }

  if (strategy === "stability") {
    const delta = Number(cooling(left, now)) - Number(cooling(right, now));
    if (delta) return delta;
    if (preferred) return preferred;
    if (priority) return priority;
    const price = priceRank(left, context) - priceRank(right, context);
    if (price) return price;
    return labelOf(left).localeCompare(labelOf(right));
  }

  // manual priority order: P0 → P99 is authoritative; badges/labels only break ties.
  if (priority) return priority;
  if (preferred) return preferred;
  const delta = Number(Boolean(right.isDefaultVariant)) - Number(Boolean(left.isDefaultVariant));
  if (delta) return delta;
  return labelOf(left).localeCompare(labelOf(right));
}

/** Cached per-channel outcome stats (loaded from PlatformAiChannelStat by ai-channel-stats). */
let cachedChannelStats: Record<string, ChannelSmartStats> = {};
let cachedStatsAt = 0;

export function setCachedChannelStats(stats: Record<string, ChannelSmartStats>): void {
  cachedChannelStats = stats;
  cachedStatsAt = Date.now();
}

export function getCachedChannelStats(): Record<string, ChannelSmartStats> {
  return cachedChannelStats;
}

export function channelStatsCacheStale(now = Date.now()): boolean {
  return now - cachedStatsAt > PROVIDER_SELECTION_CACHE_TTL_MS;
}

let cachedSmartPolicy: SmartPolicy = DEFAULT_SMART_POLICY;

export function setCachedSmartPolicy(policy: unknown): void {
  cachedSmartPolicy = normalizeSmartPolicy(policy);
}

export function getCachedSmartPolicy(): SmartPolicy {
  return cachedSmartPolicy;
}

export type ProviderSortContext = {
  durationSeconds?: number | null;
  /** Success-rate prior for the family; defaults to the family's measured rate or 0.8. */
  priorRate?: number;
  /** Exact price for this request; falls back to priceCredits when omitted. */
  creditsOf?: (provider: RankableProvider) => number | null | undefined;
  stats?: Record<string, ChannelSmartStats>;
  policy?: SmartPolicy;
};

function familyPriorRate(providers: ReadonlyArray<RankableProvider>, stats: Record<string, ChannelSmartStats>, policy: SmartPolicy): number {
  let ok = 0;
  let failed = 0;
  for (const provider of providers) {
    const point = resolveBandPoint(stats[provider.id ?? ""], "all", policy);
    if (!point) continue;
    ok += point.ok;
    failed += point.failed;
  }
  const samples = ok + failed;
  return samples >= policy.minSamples ? ok / samples : 0.8;
}

export function sortProvidersForSelection<T extends RankableProvider>(
  providers: ReadonlyArray<T>,
  strategy: ProviderSelectionStrategy = getCachedProviderSelectionStrategy(),
  context?: ProviderSortContext
): T[] {
  if (strategy === "smart") {
    const stats = context?.stats ?? cachedChannelStats;
    const policy = context?.policy ?? cachedSmartPolicy;
    const priorRate = context?.priorRate ?? familyPriorRate(providers, stats, policy);
    return sortProvidersSmart(providers, {
      stats,
      policy,
      durationSeconds: context?.durationSeconds,
      priorRate,
      creditsOf: context?.creditsOf
    });
  }
  return [...providers].sort((left, right) => compareProvidersForSelection(left, right, strategy, Date.now(), context));
}
