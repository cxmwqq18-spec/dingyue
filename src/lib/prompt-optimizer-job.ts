import "server-only";

import type { AsyncJobSnapshot } from "@/lib/async-jobs";
import type { PromptOptimizerHooks, PromptOptimizerPhase } from "@/lib/prompt-optimizer-hooks";

const HEARTBEAT_INTERVAL_MS = 10_000;

/**
 * Wraps an optimizer run with a persisted phase and periodic heartbeat so the
 * client can tell a live model call from a dead runner, and the GET route can
 * fail a job quickly after a service restart instead of waiting 15 minutes.
 */
export async function runPromptOptimizerJob<Result>(
  context: {
    signal: AbortSignal;
    update: (patch: { metadata?: Record<string, unknown> }) => Promise<unknown>;
  },
  task: (hooks: PromptOptimizerHooks) => Promise<Result>
): Promise<Result> {
  let writeChain: Promise<void> = Promise.resolve();
  const writeProgress = (phase?: PromptOptimizerPhase): Promise<void> => {
    writeChain = writeChain.then(async () => {
      if (context.signal.aborted) return;
      try {
        await context.update({ metadata: { ...(phase ? { phase } : {}), heartbeatAt: new Date().toISOString() } });
      } catch {
        // A missed heartbeat is surfaced by stale-job detection on the GET route.
      }
    });
    return writeChain;
  };

  void writeProgress("starting");
  if (context.signal.aborted) throw new Error("async_job_cancelled");
  const timer = setInterval(() => { void writeProgress(); }, HEARTBEAT_INTERVAL_MS);
  try {
    const result = await task({ onPhase: (phase) => { void writeProgress(phase); } });
    if (context.signal.aborted) throw new Error("async_job_cancelled");
    return result;
  } finally {
    clearInterval(timer);
  }
}

export function promptOptimizerJobView<Result>(job: AsyncJobSnapshot<Result>) {
  const phase = typeof job.metadata.phase === "string" ? job.metadata.phase : undefined;
  const heartbeatAt = typeof job.metadata.heartbeatAt === "string" ? job.metadata.heartbeatAt : undefined;
  return {
    id: job.id,
    status: job.status,
    result: job.result,
    error: job.error,
    ...(phase ? { phase } : {}),
    ...(heartbeatAt ? { heartbeatAt } : {}),
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt
  };
}
