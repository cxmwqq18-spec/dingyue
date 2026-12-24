import "server-only";

import { prisma } from "@/lib/prisma";
import { relationalUid } from "@/lib/stores/prisma-mappers";
import {
  CHANNEL_DURATION_BANDS,
  DEFAULT_SMART_POLICY,
  durationBandFor,
  latencyBucketFor,
  latencyPercentileMs,
  normalizeSmartPolicy,
  type ChannelDurationBand,
  type ChannelSmartStats,
  type ChannelStatPoint,
  type LatencyBuckets,
  type SmartPolicy
} from "@/lib/ai-channel-smart-core";
import { getCachedSmartPolicy, setCachedChannelStats } from "@/lib/provider-selection-strategy";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

function hourStartUtc(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours()));
}

function emptyBuckets() {
  return {} as LatencyBuckets;
}

function mergeBuckets(target: LatencyBuckets, source: unknown): void {
  if (!source || typeof source !== "object" || Array.isArray(source)) return;
  for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
    const count = Number(value);
    if (Number.isFinite(count) && count > 0) target[key] = (target[key] ?? 0) + count;
  }
}

export type RecordChannelStatInput = {
  providerId: string;
  providerType?: string | null;
  durationSeconds?: number | null;
  ok: boolean;
  /** providerCreateStartedAt → settledAt, when known. */
  latencyMs?: number | null;
  errorCode?: string | null;
  fallbackIn?: boolean;
};

/**
 * Increment the hourly outcome rows for one channel. Writes both the duration
 * band and the `all` roll-up so a sparse band can fall back to overall history.
 * Failures are swallowed: stats must never break billing or dispatch.
 */
export async function recordChannelStat(input: RecordChannelStatInput): Promise<void> {
  const providerId = input.providerId?.trim();
  if (!providerId) return;
  try {
    const now = new Date();
    const hourStart = hourStartUtc(now);
    const band = input.fallbackIn ? "all" : durationBandFor(input.durationSeconds);
    const bands: ChannelDurationBand[] = Array.from(new Set<ChannelDurationBand>(["all", band]));
    const latency = input.latencyMs !== null && input.latencyMs !== undefined && Number.isFinite(Number(input.latencyMs)) && Number(input.latencyMs) > 0
      ? Math.round(Number(input.latencyMs)) : null;
    const bucketKey = latency !== null && !input.fallbackIn ? latencyBucketFor(latency) : null;
    const providerType = (input.providerType ?? "video").trim() || "video";
    const errorCode = input.ok ? null : (input.errorCode ?? "failed").slice(0, 120);

    for (const durationBand of bands) {
      await prisma.$transaction(async (tx) => {
        const existing = await tx.platformAiChannelStat.findUnique({
          where: { providerId_hourStart_durationBand: { providerId, hourStart, durationBand } },
          select: { id: true, latencyBucket: true }
        });
        if (!existing) {
          const buckets = emptyBuckets();
          if (bucketKey) buckets[bucketKey] = 1;
          await tx.platformAiChannelStat.create({
            data: {
              id: relationalUid("aistat"),
              providerId,
              providerType,
              hourStart,
              durationBand,
              ok: input.ok ? 1 : 0,
              failed: input.ok || input.fallbackIn ? 0 : 1,
              fallbackIn: input.fallbackIn ? 1 : 0,
              latencySamples: latency !== null && !input.fallbackIn ? 1 : 0,
              latencyMaxMs: latency ?? 0,
              latencyBucket: Object.keys(buckets).length ? buckets : undefined,
              lastErrorCode: input.fallbackIn ? null : errorCode
            }
          });
          return;
        }
        const buckets = emptyBuckets();
        mergeBuckets(buckets, existing.latencyBucket);
        if (bucketKey) buckets[bucketKey] = (buckets[bucketKey] ?? 0) + 1;
        await tx.platformAiChannelStat.update({
          where: { id: existing.id },
          data: {
            ...(input.ok ? { ok: { increment: 1 } } : {}),
            ...(!input.ok && !input.fallbackIn ? { failed: { increment: 1 } } : {}),
            ...(input.fallbackIn ? { fallbackIn: { increment: 1 } } : {}),
            ...(latency !== null && !input.fallbackIn ? { latencySamples: { increment: 1 }, latencyMaxMs: latency } : {}),
            ...(bucketKey ? { latencyBucket: buckets } : {}),
            ...(errorCode ? { lastErrorCode: errorCode } : {})
          }
        });
      });
    }
  } catch (error) {
    console.error("[ai-channel-stats] record failed", error instanceof Error ? error.message : error);
  }
}

function pointFromRow(row: {
  ok: number; failed: number; fallbackIn: number; latencySamples: number; latencyBucket: unknown;
}): ChannelStatPoint {
  const samples = row.ok + row.failed;
  const buckets = {} as LatencyBuckets;
  mergeBuckets(buckets, row.latencyBucket);
  return {
    samples,
    ok: row.ok,
    failed: row.failed,
    fallbackIn: row.fallbackIn,
    successRate: samples > 0 ? row.ok / samples : 0,
    p50Ms: latencyPercentileMs(buckets, 0.5, row.latencySamples),
    p95Ms: latencyPercentileMs(buckets, 0.95, row.latencySamples)
  };
}

type StatRow = {
  providerId: string;
  durationBand: string;
  ok: number;
  failed: number;
  fallbackIn: number;
  latencySamples: number;
  latencyBucket: unknown;
  lastErrorCode: string | null;
  updatedAt: Date;
};

function aggregateRows(rows: StatRow[]): Record<string, ChannelSmartStats> {
  const perProvider = new Map<string, Record<string, { ok: number; failed: number; fallbackIn: number; latencySamples: number; buckets: LatencyBuckets; lastError: string | null; lastAt: number }>>();
  for (const row of rows) {
    let bands = perProvider.get(row.providerId);
    if (!bands) { bands = {}; perProvider.set(row.providerId, bands); }
    const current = bands[row.durationBand] ?? { ok: 0, failed: 0, fallbackIn: 0, latencySamples: 0, buckets: emptyBuckets(), lastError: null, lastAt: 0 };
    current.ok += row.ok;
    current.failed += row.failed;
    current.fallbackIn += row.fallbackIn;
    current.latencySamples += row.latencySamples;
    mergeBuckets(current.buckets, row.latencyBucket);
    const at = row.updatedAt instanceof Date ? row.updatedAt.getTime() : new Date(row.updatedAt).getTime();
    if (at > current.lastAt) {
      current.lastAt = at;
      current.lastError = row.lastErrorCode ?? current.lastError;
    }
    bands[row.durationBand] = current;
  }
  const result: Record<string, ChannelSmartStats> = {};
  for (const [providerId, bands] of perProvider) {
    const stats: ChannelSmartStats = {};
    for (const [band, value] of Object.entries(bands)) {
      if (!CHANNEL_DURATION_BANDS.includes(band as ChannelDurationBand)) continue;
      const samples = value.ok + value.failed;
      stats[band as ChannelDurationBand] = {
        samples,
        ok: value.ok,
        failed: value.failed,
        fallbackIn: value.fallbackIn,
        successRate: samples > 0 ? value.ok / samples : 0,
        p50Ms: latencyPercentileMs(value.buckets, 0.5, value.latencySamples),
        p95Ms: latencyPercentileMs(value.buckets, 0.95, value.latencySamples),
        lastErrorCode: value.lastError
      };
    }
    result[providerId] = stats;
  }
  return result;
}

/** Aggregate the last `windowDays` of hourly rows per provider and band. */
export async function loadChannelStatsSnapshot(params: { providerType?: string; windowDays?: number } = {}): Promise<Record<string, ChannelSmartStats>> {
  const policy = getCachedSmartPolicy();
  const windowDays = Math.min(90, Math.max(1, Math.trunc(params.windowDays ?? policy.windowDays ?? DEFAULT_SMART_POLICY.windowDays)));
  const since = new Date(Date.now() - windowDays * 24 * HOUR_MS);
  const rows = await prisma.platformAiChannelStat.findMany({
    where: {
      hourStart: { gte: since },
      ...(params.providerType ? { providerType: params.providerType } : {})
    },
    select: { providerId: true, durationBand: true, ok: true, failed: true, fallbackIn: true, latencySamples: true, latencyBucket: true, lastErrorCode: true, updatedAt: true }
  }).catch(() => [] as StatRow[]);
  return aggregateRows(rows as StatRow[]);
}

let statsRefreshInFlight: Promise<Record<string, ChannelSmartStats>> | null = null;

/** Refresh the in-memory stats cache used by sync selection paths. */
export async function refreshChannelStatsCache(): Promise<Record<string, ChannelSmartStats>> {
  if (statsRefreshInFlight) return statsRefreshInFlight;
  statsRefreshInFlight = loadChannelStatsSnapshot({})
    .then((snapshot) => {
      setCachedChannelStats(snapshot);
      return snapshot;
    })
    .catch(() => ({}))
    .finally(() => {
      statsRefreshInFlight = null;
    });
  return statsRefreshInFlight;
}

/**
 * Sliding-window health: after writing an outcome, recompute the channel state
 * from the recent window. Immediate auth/404 cooldowns set elsewhere win until
 * their cooldown expires.
 */
export async function recomputeChannelHealthFromWindow(providerId: string): Promise<void> {
  try {
    const provider = await prisma.platformAiProvider.findUnique({
      where: { id: providerId },
      select: { id: true, healthState: true, cooldownUntil: true }
    });
    if (!provider) return;
    const now = Date.now();
    if (provider.healthState === "down" && provider.cooldownUntil && new Date(provider.cooldownUntil).getTime() > now) return;

    const policy: SmartPolicy = normalizeSmartPolicy(getCachedSmartPolicy());
    const since = new Date(now - policy.windowDays * 24 * HOUR_MS);
    const rows = await prisma.platformAiChannelStat.findMany({
      where: { providerId, hourStart: { gte: since }, durationBand: "all" },
      select: { ok: true, failed: true, fallbackIn: true, latencySamples: true, latencyBucket: true }
    });
    const ok = rows.reduce((sum, row) => sum + row.ok, 0);
    const failed = rows.reduce((sum, row) => sum + row.failed, 0);
    const samples = ok + failed;
    if (samples < policy.minSamples) return;
    const failRate = failed / samples;
    if (failRate > policy.downFailRate) {
      await prisma.platformAiProvider.update({
        where: { id: providerId },
        data: { healthState: "down", cooldownUntil: new Date(now + 15 * MINUTE_MS) }
      });
    } else if (failRate > policy.degradedFailRate) {
      await prisma.platformAiProvider.update({ where: { id: providerId }, data: { healthState: "degraded", cooldownUntil: null } });
    } else if (failRate <= 0.2) {
      await prisma.platformAiProvider.update({
        where: { id: providerId },
        data: { healthState: "healthy", consecutiveFailures: 0, cooldownUntil: null, lastProbeError: null }
      });
    }
  } catch (error) {
    console.error("[ai-channel-stats] health recompute failed", error instanceof Error ? error.message : error);
  }
}

/** Record one real outcome and refresh the rolling-window health. */
export async function recordChannelOutcome(input: RecordChannelStatInput): Promise<void> {
  await recordChannelStat(input);
  if (input.providerId) void recomputeChannelHealthFromWindow(input.providerId);
}


type JobLike = {
  status?: string | null;
  requestJson?: unknown;
  resultJson?: unknown;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
};

/**
 * Record the outcome of a settled generation job (success, worker failure,
 * dispatch failure or stale timeout) against the channel that ran it. The
 * provider id and duration live in requestJson; timing lives in resultJson.
 */
export async function recordChannelOutcomeFromJob(job: JobLike | null | undefined): Promise<void> {
  if (!job) return;
  const requestJson = job.requestJson && typeof job.requestJson === "object" && !Array.isArray(job.requestJson)
    ? job.requestJson as Record<string, unknown> : {};
  const workspace = requestJson.workspace && typeof requestJson.workspace === "object" && !Array.isArray(requestJson.workspace)
    ? requestJson.workspace as Record<string, unknown> : {};
  const selection = requestJson.providerSelection && typeof requestJson.providerSelection === "object" && !Array.isArray(requestJson.providerSelection)
    ? requestJson.providerSelection as Record<string, unknown> : {};
  const providerId = typeof workspace.providerId === "string" ? workspace.providerId
    : typeof selection.providerId === "string" ? selection.providerId : "";
  if (!providerId) return;
  const input = requestJson.input && typeof requestJson.input === "object" && !Array.isArray(requestJson.input)
    ? requestJson.input as Record<string, unknown> : {};
  const options = input.options && typeof input.options === "object" && !Array.isArray(input.options)
    ? input.options as Record<string, unknown> : {};
  const durationRaw = Number(workspace.providerDuration ?? workspace.plannedDuration ?? options.duration ?? 0);
  const durationSeconds = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : null;
  const resultJson = job.resultJson && typeof job.resultJson === "object" && !Array.isArray(job.resultJson)
    ? job.resultJson as Record<string, unknown> : {};
  const timing = resultJson.timing && typeof resultJson.timing === "object" && !Array.isArray(resultJson.timing)
    ? resultJson.timing as Record<string, unknown> : {};
  const parseTime = (value: unknown) => typeof value === "string" ? Date.parse(value) : NaN;
  const startedAt = parseTime(timing.providerCreateStartedAt) || parseTime(timing.workerAcceptedAt);
  const settledAt = parseTime(timing.settledAt);
  let latencyMs: number | null = Number.isFinite(startedAt) && Number.isFinite(settledAt) && settledAt >= startedAt ? settledAt - startedAt : null;
  if (latencyMs === null && job.createdAt && job.updatedAt) {
    const created = new Date(job.createdAt).getTime();
    const updated = new Date(job.updatedAt).getTime();
    if (Number.isFinite(created) && Number.isFinite(updated) && updated >= created) latencyMs = updated - created;
  }
  const ok = job.status === "succeeded";
  const failure = resultJson.providerFailure;
  const failureCode = failure && typeof failure === "object" && !Array.isArray(failure)
    ? (failure as Record<string, unknown>).code : undefined;
  const errorCode = ok ? null : String(failureCode ?? resultJson.error ?? "failed").slice(0, 120);
  const provider = await prisma.platformAiProvider.findUnique({ where: { id: providerId }, select: { providerType: true } }).catch(() => null);
  await recordChannelOutcome({ providerId, providerType: provider?.providerType ?? "video", durationSeconds, ok, latencyMs, errorCode });
}
