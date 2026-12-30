import "server-only";

import { prisma } from "@/lib/prisma";
import { publishCustomerJobEventForJob } from "@/lib/customer-job-events";
import { continueRecoveredWorkspaceTask } from "@/lib/aidreamcapes-workspace/recovery-continuation";
import { recoverVideoProviderOutput } from "@/lib/video-provider-result-recovery";
import type { WorkerOutputSlot } from "@/lib/worker";

// Failed video jobs are left untouched by the active-job watchdog once it has
// refunded them. The provider task may still finish afterwards, so poll those
// tasks for one day with backoff and recover any completed output. Recovery
// re-charges the customer's available balance inside settlement; when credits
// are insufficient the job stays failed and the next retry is scheduled later.
const SITE_ID = "site_aidreamcapes";
const DEFAULT_INTERVAL_MS = 2 * 60_000;
const DEFAULT_INITIAL_DELAY_MS = 60_000;
const DEFAULT_LOOKBACK_MS = 24 * 60 * 60_000;
const DEFAULT_MAX_JOBS_PER_SWEEP = 8;
const CANDIDATE_LIMIT = 200;
const RETRY_DELAYS_MS = [2, 5, 10, 20, 30, 60].map((minutes) => minutes * 60_000);
const INSUFFICIENT_CREDITS_RETRY_MS = 60 * 60_000;

type RecoverySweepState = {
  attempts?: number;
  checkedAt?: string;
  nextCheckAt?: string;
  lastError?: string;
  terminal?: boolean;
  outcome?: string;
};

function recordValue(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function textValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isVideoRequest(requestJson: unknown): boolean {
  const request = recordValue(requestJson) ?? {};
  const fields = recordValue(request.fields) ?? {};
  return request.mode === "video" ||
    request.outputType === "video" ||
    typeof request.videoThemeId === "string" ||
    fields.mode === "video" ||
    fields.outputType === "video" ||
    typeof fields.videoThemeId === "string";
}

function providerTaskIdFromResult(resultJson: unknown): string {
  const result = recordValue(resultJson) ?? {};
  const direct = textValue(result.providerTaskId);
  if (direct) return direct;
  const slots = Array.isArray(result.outputSlots) ? result.outputSlots : [];
  for (const slot of slots) {
    const slotTaskId = textValue(recordValue(slot)?.providerTaskId);
    if (slotTaskId) return slotTaskId;
  }
  return "";
}

function sweepStateFromResult(resultJson: unknown): RecoverySweepState {
  const raw = recordValue(recordValue(resultJson)?.providerRecoverySweep);
  if (!raw) return {};
  return {
    attempts: Number.isFinite(Number(raw.attempts)) ? Math.max(0, Math.trunc(Number(raw.attempts))) : 0,
    checkedAt: textValue(raw.checkedAt) || undefined,
    nextCheckAt: textValue(raw.nextCheckAt) || undefined,
    lastError: textValue(raw.lastError) || undefined,
    terminal: raw.terminal === true,
    outcome: textValue(raw.outcome) || undefined
  };
}

function isTerminalRecoveryError(message: string): boolean {
  return message.startsWith("video_recovery_task_failed_") || message === "job_not_found";
}

function retryDelayMs(attempts: number, errorMessage: string): number {
  if (errorMessage.includes("insufficient_credits")) return INSUFFICIENT_CREDITS_RETRY_MS;
  return RETRY_DELAYS_MS[Math.min(Math.max(attempts - 1, 0), RETRY_DELAYS_MS.length - 1)];
}

async function writeSweepState(jobId: string, state: RecoverySweepState): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "GenerationJob"
    SET "resultJson" = jsonb_set(COALESCE("resultJson", '{}'::jsonb), '{providerRecoverySweep}', ${JSON.stringify(state)}::jsonb, true)
    WHERE "id" = ${jobId}
      AND "siteId" = ${SITE_ID}
      AND "status" = 'failed'
  `;
}

function outputSlotsFromResult(value: unknown): WorkerOutputSlot[] | undefined {
  const slots = recordValue(value)?.outputSlots;
  if (!Array.isArray(slots)) return undefined;
  return slots.filter((slot): slot is WorkerOutputSlot => Boolean(slot) && typeof slot === "object" && !Array.isArray(slot));
}

function timingFromResult(value: unknown): Record<string, string> | undefined {
  const timing = recordValue(recordValue(value)?.timing);
  if (!timing) return undefined;
  const entries = Object.entries(timing).filter((entry): entry is [string, string] => typeof entry[1] === "string" && Boolean(entry[1]));
  return entries.length ? Object.fromEntries(entries) : undefined;
}

let sweepRunning = false;

export interface FailedVideoRecoverySweepResult {
  checked: number;
  recovered: number;
  pending: number;
  terminal: number;
  skipped: number;
}

export async function sweepFailedVideoProviderJobs(options: { now?: Date; maxJobs?: number } = {}): Promise<FailedVideoRecoverySweepResult> {
  const result: FailedVideoRecoverySweepResult = { checked: 0, recovered: 0, pending: 0, terminal: 0, skipped: 0 };
  if (sweepRunning) return result;
  sweepRunning = true;
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const lookbackMs = Math.max(60_000, Number(process.env.AI_VIDEO_FAILED_RECOVERY_LOOKBACK_MS ?? "") || DEFAULT_LOOKBACK_MS);
  const maxJobs = Math.min(Math.max(1, Math.trunc(options.maxJobs ?? (Number(process.env.AI_VIDEO_FAILED_RECOVERY_MAX_JOBS ?? "") || DEFAULT_MAX_JOBS_PER_SWEEP))), 50);
  try {
    const candidates = await prisma.generationJob.findMany({
      where: {
        siteId: SITE_ID,
        status: "failed",
        updatedAt: { gte: new Date(nowMs - lookbackMs) }
      },
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: CANDIDATE_LIMIT,
      select: {
        id: true,
        siteId: true,
        customerId: true,
        requestJson: true,
        resultJson: true
      }
    });
    for (const job of candidates) {
      if (result.checked >= maxJobs) break;
      if (!isVideoRequest(job.requestJson)) continue;
      const jobResult = recordValue(job.resultJson) ?? {};
      if (recordValue(jobResult.termination)) continue;
      const providerTaskId = providerTaskIdFromResult(job.resultJson);
      if (!providerTaskId) continue;
      const state = sweepStateFromResult(job.resultJson);
      if (state.terminal) continue;
      if (state.nextCheckAt) {
        const nextCheckMs = Date.parse(state.nextCheckAt);
        if (Number.isFinite(nextCheckMs) && nextCheckMs > nowMs) continue;
      }
      result.checked += 1;
      const attempts = (state.attempts ?? 0) + 1;
      try {
        const recovered = await recoverVideoProviderOutput({
          siteId: job.siteId,
          jobId: job.id,
          providerTaskId
        });
        if (recovered.skipped) {
          result.skipped += 1;
          continue;
        }
        await publishRecoveredJobEvent(recovered.job);
        try {
          await continueRecoveredWorkspaceTask(recovered.job);
        } catch (continuationError) {
          console.error("video_failed_job_auto_recovery_continuation_failed", {
            jobId: job.id,
            providerTaskId,
            error: continuationError instanceof Error ? continuationError.message : String(continuationError)
          });
        }
        result.recovered += 1;
        console.warn("video_failed_job_auto_recovered", {
          jobId: job.id,
          providerTaskId,
          attempts,
          ledgerAction: recovered.ledger?.type ?? null,
          creditsConsumed: recovered.ledger?.amount ? Math.abs(recovered.ledger.amount) : 0
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const terminal = isTerminalRecoveryError(message);
        const checkedAt = now.toISOString();
        const nextCheckAt = terminal ? undefined : new Date(nowMs + retryDelayMs(attempts, message)).toISOString();
        await writeSweepState(job.id, {
          attempts,
          checkedAt,
          nextCheckAt,
          lastError: message.slice(0, 240),
          terminal,
          outcome: terminal ? "provider_terminal" : "retry"
        }).catch((writeError) => {
          console.error("video_failed_job_auto_recovery_state_write_failed", {
            jobId: job.id,
            error: writeError instanceof Error ? writeError.message : String(writeError)
          });
        });
        if (terminal) {
          result.terminal += 1;
          console.warn("video_failed_job_auto_recovery_terminal", { jobId: job.id, providerTaskId, attempts, error: message.slice(0, 240) });
        } else {
          result.pending += 1;
          console.warn("video_failed_job_auto_recovery_pending", {
            jobId: job.id,
            providerTaskId,
            attempts,
            nextCheckAt,
            error: message.slice(0, 240)
          });
        }
      }
    }
    return result;
  } finally {
    sweepRunning = false;
  }
}

async function publishRecoveredJobEvent(job: Awaited<ReturnType<typeof recoverVideoProviderOutput>>["job"]): Promise<void> {
  publishCustomerJobEventForJob("result", job, {
    eventKind: "final",
    stage: "video_result_received",
    outputSlots: outputSlotsFromResult(job.resultJson),
    timing: timingFromResult(job.resultJson)
  });
}

export function scheduleFailedVideoProviderRecovery(): void {
  if (process.env.AI_VIDEO_FAILED_RECOVERY_DISABLED === "1") return;
  const globalState = globalThis as typeof globalThis & {
    __failedVideoProviderRecoveryTimer?: ReturnType<typeof setInterval>;
    __failedVideoProviderRecoveryInitial?: ReturnType<typeof setTimeout>;
  };
  if (globalState.__failedVideoProviderRecoveryTimer) return;
  const intervalMs = Math.max(60_000, Number(process.env.AI_VIDEO_FAILED_RECOVERY_INTERVAL_MS ?? "") || DEFAULT_INTERVAL_MS);
  const initialDelayMs = Math.max(10_000, Number(process.env.AI_VIDEO_FAILED_RECOVERY_INITIAL_DELAY_MS ?? "") || DEFAULT_INITIAL_DELAY_MS);
  const run = () => {
    void sweepFailedVideoProviderJobs()
      .then((result) => {
        if (result.recovered || result.terminal) {
          console.warn("video_failed_job_auto_recovery_sweep", result);
        }
      })
      .catch((error) => console.error("video_failed_job_auto_recovery_sweep_failed", error instanceof Error ? error.message : String(error)));
  };
  globalState.__failedVideoProviderRecoveryTimer = setInterval(run, intervalMs);
  globalState.__failedVideoProviderRecoveryTimer.unref?.();
  globalState.__failedVideoProviderRecoveryInitial = setTimeout(run, initialDelayMs);
  globalState.__failedVideoProviderRecoveryInitial.unref?.();
}
