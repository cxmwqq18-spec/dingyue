import "server-only";

import { prisma } from "@/lib/prisma";
import { releaseStaleActiveGenerationJobsRelational, releaseWorkspaceTaskHoldRelational } from "@/lib/stores/job-store";
import { getTask, saveTask, saveTaskWithHoldRelease } from "@/lib/aidreamcapes-workspace/store";

const SITE_ID = "site_aidreamcapes";
const DEFAULT_INTERVAL_MS = 5 * 60_000;
const OPERATION_LEASE_GRACE_MS = 2 * 60_000;
const PENDING_OPERATION_STALE_MS = 10 * 60_000;
const ACTIVE_JOB_LOOKBACK_MS = 5 * 60_000;

type ReconcilerMode = "off" | "report" | "apply";

export interface WorkspaceCreditReconciliationReport {
  mode: Exclude<ReconcilerMode, "off">;
  scannedAt: string;
  staleJobs: Array<{ customerId: string; activeJobs: number; releasedJobIds?: string[]; error?: string }>;
  staleOperations: Array<{ taskId: string; customerId: string; action: string; operationId: string; status: "planned" | "repaired" | "skipped"; reason: string; releasedCredits?: number }>;
  orphanHolds: Array<{ taskId: string; customerId: string; credits: number; status: "planned" | "released" | "skipped"; reason: string }>;
  integrityMismatches: Array<{ customerId: string; balance: number; reserved: number; activeJobReserved: number; taskHoldRemaining: number; expectedReserved: number; difference: number }>;
}

function readMode(explicit?: ReconcilerMode): ReconcilerMode {
  if (explicit) return explicit;
  const raw = (process.env.WORKSPACE_CREDIT_RECONCILER_MODE ?? "report").trim().toLowerCase();
  return raw === "apply" || raw === "off" || raw === "report" ? raw : "report";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function taskHoldFailureReleaseRef(taskInput: unknown, action: string, operationId: string): string | undefined {
  if (["storyboard", "reroll", "rewrite"].includes(action)) return `plan-fail:${operationId}`;
  if (action === "render" || (Boolean(asRecord(taskInput).direct) && ["generate_shot", "compose_shot"].includes(action))) return `terminal:${operationId}`;
  return undefined;
}

function operationIsStale(operation: Record<string, unknown>, updatedAt: Date, nowMs: number): boolean {
  const state = typeof operation.state === "string" ? operation.state : "";
  if (state === "run") {
    const leaseMs = Date.parse(typeof operation.leaseUntil === "string" ? operation.leaseUntil : "");
    if (Number.isFinite(leaseMs)) return leaseMs + OPERATION_LEASE_GRACE_MS <= nowMs;
    return updatedAt.getTime() + PENDING_OPERATION_STALE_MS <= nowMs;
  }
  if (state === "pending") return updatedAt.getTime() + PENDING_OPERATION_STALE_MS <= nowMs;
  return false;
}

async function releaseOrphanTaskHold(params: {
  mode: Exclude<ReconcilerMode, "off">;
  taskId: string;
  customerId: string;
  credits: number;
  holdKey: string;
  reason: string;
}): Promise<WorkspaceCreditReconciliationReport["orphanHolds"][number]> {
  if (params.mode !== "apply") {
    return { taskId: params.taskId, customerId: params.customerId, credits: params.credits, status: "planned", reason: params.reason };
  }
  const released = await releaseWorkspaceTaskHoldRelational({
    siteId: SITE_ID,
    customerId: params.customerId,
    taskId: params.taskId,
    ref: `reconcile:${params.reason}:${params.holdKey}`
  });
  return {
    taskId: params.taskId,
    customerId: params.customerId,
    credits: released,
    status: released > 0 ? "released" : "skipped",
    reason: params.reason
  };
}

export async function reconcileWorkspaceCredits(options: {
  mode?: ReconcilerMode;
  now?: Date;
  taskLimit?: number;
} = {}): Promise<WorkspaceCreditReconciliationReport> {
  const mode = readMode(options.mode);
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const scannedAt = now.toISOString();
  const report: WorkspaceCreditReconciliationReport = {
    mode: mode === "off" ? "report" : mode,
    scannedAt,
    staleJobs: [],
    staleOperations: [],
    orphanHolds: [],
    integrityMismatches: []
  };
  if (mode === "off") return report;

  // 1. Stale generation jobs: use the existing per-customer watchdog so
  // delivered video slots can be reconciled and timed-out reservations
  // refunded through the same lock/idempotency path as normal settlement.
  const jobCutoff = new Date(nowMs - ACTIVE_JOB_LOOKBACK_MS);
  const staleJobScopes = await prisma.$queryRaw<Array<{ customerId: string; count: bigint }>>`
    SELECT "customerId", count(*)::bigint AS count
    FROM "GenerationJob"
    WHERE "siteId" = ${SITE_ID}
      AND "status" IN ('queued', 'running')
      AND "updatedAt" < ${jobCutoff}
    GROUP BY "customerId"
  `;
  for (const scope of staleJobScopes) {
    const activeJobs = Number(scope.count);
    if (mode !== "apply") {
      report.staleJobs.push({ customerId: scope.customerId, activeJobs });
      continue;
    }
    try {
      await releaseStaleActiveGenerationJobsRelational({ siteId: SITE_ID, customerId: scope.customerId });
      report.staleJobs.push({ customerId: scope.customerId, activeJobs });
    } catch (error) {
      report.staleJobs.push({
        customerId: scope.customerId,
        activeJobs,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  // 2. Outstanding workspace task holds. Group by task id (the sourceId prefix)
  // and reconcile terminal/missing tasks and expired operations. Non-terminal
  // active tasks keep their hold for the remaining shots.
  const holdLedger = await prisma.creditLedger.findMany({
    where: { siteId: SITE_ID, sourceType: "workspace_task_hold" },
    orderBy: { createdAt: "asc" },
    select: { id: true, customerId: true, amount: true, type: true, sourceId: true, createdAt: true }
  });
  const holdsByTask = new Map<string, { customerId: string; credits: number; holdKey: string }>();
  for (const row of holdLedger) {
    const taskId = row.sourceId.split(":")[0];
    if (!taskId) continue;
    const prior = holdsByTask.get(taskId) ?? { customerId: row.customerId, credits: 0, holdKey: row.id };
    prior.credits += -row.amount;
    if (row.type === "reserve" && row.amount < 0) prior.holdKey = row.id;
    if (prior.customerId !== row.customerId) continue;
    holdsByTask.set(taskId, prior);
  }
  let processedTasks = 0;
  const taskLimit = Math.max(1, Math.min(Math.trunc(options.taskLimit ?? 200), 500));
  for (const [taskId, hold] of holdsByTask) {
    if (hold.credits <= 0) continue;
    if (processedTasks >= taskLimit) break;
    processedTasks += 1;
    const taskRow = await prisma.aidreamcapesVideoTask.findFirst({
      where: { id: taskId, siteId: SITE_ID, customerId: hold.customerId },
      select: { id: true, revision: true, data: true, updatedAt: true }
    });
    if (!taskRow) {
      report.orphanHolds.push(await releaseOrphanTaskHold({
        mode,
        taskId,
        customerId: hold.customerId,
        credits: hold.credits,
        holdKey: hold.holdKey,
        reason: "missing_task"
      }));
      continue;
    }
    const data = asRecord(taskRow.data);
    const status = typeof data.status === "string" ? data.status : "";
    const operation = asRecord(data.operation);
    const action = typeof operation.action === "string" ? operation.action : "";
    const operationId = typeof operation.id === "string" ? operation.id : "";
    if (["cancelled", "completed", "failed"].includes(status)) {
      report.orphanHolds.push(await releaseOrphanTaskHold({
        mode,
        taskId,
        customerId: hold.customerId,
        credits: hold.credits,
        holdKey: hold.holdKey,
        reason: `task_${status}`
      }));
      continue;
    }
    if (!operationIsStale(operation, taskRow.updatedAt, nowMs)) continue;
    const releaseRef = taskHoldFailureReleaseRef(data.input, action, operationId);
    if (mode !== "apply") {
      report.staleOperations.push({
        taskId,
        customerId: hold.customerId,
        action,
        operationId,
        status: "planned",
        reason: `expired_operation_${String(operation.state ?? "unknown")}`,
        ...(releaseRef ? { releasedCredits: hold.credits } : {})
      });
      continue;
    }
    try {
      const current = await getTask(SITE_ID, hold.customerId, taskId);
      if (!current.operation || current.operation.id !== operationId || !operationIsStale(asRecord(current.operation), new Date(current.updatedAt), Date.now())) {
        report.staleOperations.push({ taskId, customerId: hold.customerId, action, operationId, status: "skipped", reason: "operation_changed" });
        continue;
      }
      current.operation.state = "fail";
      current.operation.error = "operation_interrupted";
      current.operation.leaseUntil = undefined;
      current.error = "operation_interrupted";
      if (releaseRef) await saveTaskWithHoldRelease(current, current.revision, { ref: releaseRef });
      else await saveTask(current, current.revision);
      report.staleOperations.push({
        taskId,
        customerId: hold.customerId,
        action,
        operationId,
        status: "repaired",
        reason: "expired_operation_reconciled",
        ...(releaseRef ? { releasedCredits: hold.credits } : {})
      });
    } catch (error) {
      report.staleOperations.push({
        taskId,
        customerId: hold.customerId,
        action,
        operationId,
        status: "skipped",
        reason: error instanceof Error ? error.message : String(error)
      });
    }
  }

  // 3. Read-only invariant audit: reserved pool must equal active job reserves
  // plus outstanding task holds. Ambiguous mismatches are reported, never
  // silently adjusted.
  const activeJobLedger = await prisma.$queryRaw<Array<{ customerId: string; amount: bigint }>>`
    SELECT l."customerId", COALESCE(SUM(-l."amount"), 0)::bigint AS amount
    FROM "CreditLedger" l
    JOIN "GenerationJob" j ON j."id" = l."sourceId" AND j."siteId" = l."siteId" AND j."customerId" = l."customerId"
    WHERE l."siteId" = ${SITE_ID}
      AND l."sourceType" = 'generation_job'
      AND l."type" IN ('reserve', 'release')
      AND j."status" IN ('queued', 'running')
    GROUP BY l."customerId"
  `;
  const activeJobReservedByCustomer = new Map(activeJobLedger.map((row) => [row.customerId, Number(row.amount)]));
  const taskHoldByCustomer = new Map<string, number>();
  for (const hold of holdsByTask.values()) {
    taskHoldByCustomer.set(hold.customerId, (taskHoldByCustomer.get(hold.customerId) ?? 0) + Math.max(0, hold.credits));
  }
  const balances = await prisma.creditBalance.findMany({
    where: { siteId: SITE_ID },
    select: { customerId: true, balance: true, reserved: true }
  });
  for (const balance of balances) {
    const activeJobReserved = Math.max(0, activeJobReservedByCustomer.get(balance.customerId) ?? 0);
    const taskHoldRemaining = Math.max(0, taskHoldByCustomer.get(balance.customerId) ?? 0);
    const expectedReserved = activeJobReserved + taskHoldRemaining;
    if (balance.reserved === expectedReserved) continue;
    report.integrityMismatches.push({
      customerId: balance.customerId,
      balance: balance.balance,
      reserved: balance.reserved,
      activeJobReserved,
      taskHoldRemaining,
      expectedReserved,
      difference: balance.reserved - expectedReserved
    });
  }
  if (report.integrityMismatches.length) {
    console.error("workspace_credit_reconciliation_mismatch", { mode: report.mode, mismatches: report.integrityMismatches });
  }
  return report;
}

let reconcileTimer: ReturnType<typeof setInterval> | undefined;

export function scheduleWorkspaceCreditReconciliation(): void {
  const mode = readMode();
  if (mode === "off") return;
  const globalState = globalThis as typeof globalThis & { __workspaceCreditReconcileTimer?: ReturnType<typeof setInterval> };
  if (globalState.__workspaceCreditReconcileTimer) return;
  const intervalMs = Math.max(60_000, Number(process.env.WORKSPACE_CREDIT_RECONCILER_INTERVAL_MS ?? "") || DEFAULT_INTERVAL_MS);
  const run = () => {
    void reconcileWorkspaceCredits({ mode: readMode() })
      .then((result) => {
        if (result.staleJobs.length || result.staleOperations.length || result.orphanHolds.length || result.integrityMismatches.length) {
          console.warn("workspace_credit_reconciliation_report", {
            mode: result.mode,
            staleJobs: result.staleJobs.length,
            staleOperations: result.staleOperations.length,
            orphanHolds: result.orphanHolds.length,
            integrityMismatches: result.integrityMismatches.length
          });
        }
      })
      .catch((error) => console.error("workspace_credit_reconciliation_failed", error instanceof Error ? error.message : String(error)));
  };
  reconcileTimer = setInterval(run, intervalMs);
  reconcileTimer.unref?.();
  globalState.__workspaceCreditReconcileTimer = reconcileTimer;
  const initial = setTimeout(run, 30_000);
  initial.unref?.();
}
