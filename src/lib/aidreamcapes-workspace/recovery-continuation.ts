import "server-only";

import { after } from "next/server";
import { resolveWorkerBaseUrls } from "@/lib/worker";

function recordValue(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function workspaceTaskIdFromJob(job: { requestJson?: unknown }): string {
  const workspace = recordValue(recordValue(job.requestJson)?.workspace);
  return typeof workspace?.taskId === "string" ? workspace.taskId.trim() : "";
}

// Recovery restores a provider output after the watchdog already marked the
// shot failed. Advance a direct task to its final render the same way a normal
// worker result does, so the library card does not stay on the old error.
export async function continueRecoveredWorkspaceTask(job: { siteId: string; customerId: string; requestJson: unknown }): Promise<void> {
  if (job.siteId !== "site_aidreamcapes") return;
  const taskId = workspaceTaskIdFromJob(job);
  if (!taskId) return;
  const [{ getTask }, { refreshTask, continueDirectTask, directTaskNeedsServerContinuation }] = await Promise.all([
    import("@/lib/aidreamcapes-workspace/store"),
    import("@/lib/aidreamcapes-workspace/runner")
  ]);
  const task = await getTask(job.siteId, job.customerId, taskId);
  const refreshed = await refreshTask(task, { refreshFailedJobs: true });
  if (directTaskNeedsServerContinuation(refreshed)) await continueDirectTask(refreshed, resolveWorkerBaseUrls(""));
}

export function scheduleRecoveredWorkspaceTaskContinuation(job: { siteId: string; customerId: string; requestJson: unknown }): void {
  if (job.siteId !== "site_aidreamcapes") return;
  if (!workspaceTaskIdFromJob(job)) return;
  after(async () => {
    try {
      await continueRecoveredWorkspaceTask(job);
    } catch (error) {
      console.error("[aivideosugc-workspace] recovered-task continuation", error);
    }
  });
}
