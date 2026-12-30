import "server-only";
import { randomUUID } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { releaseStaleActiveGenerationJobsRelational, releaseWorkspaceTaskHoldRemainingTx } from "@/lib/stores/job-store";
import { getTask, saveTask, saveTaskWithHoldRelease } from "@/lib/aidreamcapes-workspace/store";
import { scanOrphanedWorkspaceJobs } from "@/lib/stores/workspace-worker-recovery";

const SITE_ID = "site_aidreamcapes";
const DEFAULT_INTERVAL_MS = 5 * 60_000;
const OPERATION_LEASE_GRACE_MS = 2 * 60_000;
const PENDING_OPERATION_STALE_MS = 10 * 60_000;
const ACTIVE_JOB_LOOKBACK_MS = 5 * 60_000;
const DEFAULT_TASK_HOLD_TTL_HOURS = 24;
const TASK_WRITE_TRANSACTION_OPTIONS = { timeout: 30_000 };

type ReconcilerMode = "off" | "report" | "apply";

export interface WorkspaceCreditReconciliationReport {
  mode: Exclude<ReconcilerMode, "off">;
  scannedAt: string;
  taskHoldTtlHours: number;
  staleJobs: Array<{ customerId: string; activeJobs: number; releasedJobIds?: string[]; error?: string }>;
  staleOperations: Array<{ taskId: string; customerId: string; action: string; operationId: string; status: "planned" | "repaired" | "skipped"; reason: string; releasedCredits?: number }>;
  orphanHolds: Array<{ taskId: string; customerId: string; credits: number; status: "planned" | "released" | "skipped"; reason: string }>;
  idleHolds: Array<{ taskId: string; customerId: string; credits: number; status: "planned" | "released" | "skipped"; reason: string; lastActivityAt: string }>;
  integrityMismatches: Array<{ customerId: string; balance: number; reserved: number; activeJobReserved: number; taskHoldRemaining: number; expectedReserved: number; difference: number }>;
}

function taskHoldTtlMs(): number {
  const raw = Number(process.env.WORKSPACE_TASK_HOLD_TTL_HOURS ?? DEFAULT_TASK_HOLD_TTL_HOURS);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.trunc(raw * 60 * 60_000);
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

type HoldReconcileResult = WorkspaceCreditReconciliationReport["orphanHolds"][number] & { lastActivityAt?: string };

async function releaseOrphanTaskHold(params: {
  mode: Exclude<ReconcilerMode, "off">;
  taskId: string;
  customerId: string;
  credits: number;
  holdKey: string;
  reason: string;
  auditAction?: string;
  metadata?: Record<string, unknown>;
}): Promise<HoldReconcileResult> {
  if (params.mode !== "apply") {
    return { taskId: params.taskId, customerId: params.customerId, credits: params.credits, status: "planned", reason: params.reason };
  }
  const released = await prisma.$transaction(async (tx) => {
    const before = await tx.creditBalance.findFirst({
      where: { siteId: SITE_ID, customerId: params.customerId },
      select: { balance: true, reserved: true }
    });
    const amount = await releaseWorkspaceTaskHoldRemainingTx(tx, {
      siteId: SITE_ID,
      customerId: params.customerId,
      taskId: params.taskId,
      ref: `reconcile:${params.reason}:${params.holdKey}`
    });
    if (amount <= 0) return 0;
    const after = await tx.creditBalance.findFirst({
      where: { siteId: SITE_ID, customerId: params.customerId },
      select: { balance: true, reserved: true }
    });
    await tx.auditLog.create({
      data: {
        id: `audit_reconcile_${randomUUID().replaceAll("-", "").slice(0, 20)}`,
        siteId: SITE_ID,
        actorType: "system_reconciliation",
        actorId: "system_reconciliation",
        action: params.auditAction ?? "workspace_task_hold_reconciled",
        targetType: "workspace_task",
        targetId: params.taskId,
        metadata: {
          reason: params.reason,
          customerId: params.customerId,
          holdKey: params.holdKey,
          releasedCredits: amount,
          before: before ? { balance: before.balance, reserved: before.reserved } : undefined,
          after: after ? { balance: after.balance, reserved: after.reserved } : undefined,
          ...(params.metadata ?? {})
        }
      }
    });
    return amount;
  }, TASK_WRITE_TRANSACTION_OPTIONS);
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
  const ttlMs = taskHoldTtlMs();
  const report: WorkspaceCreditReconciliationReport = {
    mode: mode === "off" ? "report" : mode,
    scannedAt,
    taskHoldTtlHours: ttlMs / (60 * 60_000),
    staleJobs: [],
    staleOperations: [],
    orphanHolds: [],
    idleHolds: [],
    integrityMismatches: []
  };
  if (mode === "off") return report;

  // 1. Stale generation jobs: resume accepted provider tasks whose in-process
  // runner vanished before the stall watchdog expires, then use the existing
  // per-customer watchdog so delivered video slots can be reconciled and
  // timed-out reservations refunded through the same lock/idempotency path as
  // normal settlement.
  if (mode === "apply") {
    try {
      await scanOrphanedWorkspaceJobs({ requireProviderTaskId: true });
    } catch (error) {
      console.error("workspace_credit_reconciliation_recovery_failed", error instanceof Error ? error.message : String(error));
    }
  }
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
    if (operationIsStale(operation, taskRow.updatedAt, nowMs)) {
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
      continue;
    }
    // Non-terminal tasks that have been idle for the configured TTL release
    // their remaining hold. Active operations or active child jobs are never
    // expired here; the next paid action validates a fresh quote and reserves
    // that shot from available credits.
    const operationState = typeof operation.state === "string" ? operation.state : "";
    if (
      ttlMs > 0 &&
      taskRow.updatedAt.getTime() + ttlMs <= nowMs &&
      operationState !== "run" &&
      operationState !== "pending"
    ) {
      const activeJobs = await prisma.generationJob.count({
        where: {
          siteId: SITE_ID,
          customerId: hold.customerId,
          status: { in: ["queued", "running"] },
          requestJson: { path: ["workspace", "taskId"], equals: taskId }
        }
      });
      if (activeJobs > 0) continue;
      const result = await releaseOrphanTaskHold({
        mode,
        taskId,
        customerId: hold.customerId,
        credits: hold.credits,
        holdKey: hold.holdKey,
        reason: "idle_task_ttl",
        auditAction: "workspace_task_hold_ttl_released",
        metadata: {
          ttlHours: ttlMs / (60 * 60_000),
          lastActivityAt: taskRow.updatedAt.toISOString(),
          taskStatus: status
        }
      });
      report.idleHolds.push({
        taskId: result.taskId,
        customerId: result.customerId,
        credits: result.credits,
        status: result.status,
        reason: result.reason,
        lastActivityAt: taskRow.updatedAt.toISOString()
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
  // Re-read the hold ledger after apply-mode fixes so the integrity audit
  // compares the post-repair state instead of the pre-repair snapshot.
  const effectiveHoldLedger = mode === "apply"
    ? await prisma.creditLedger.findMany({
        where: { siteId: SITE_ID, sourceType: "workspace_task_hold" },
        select: { customerId: true, amount: true }
      })
    : holdLedger;
  const taskHoldByCustomer = new Map<string, number>();
  for (const row of effectiveHoldLedger) {
    taskHoldByCustomer.set(row.customerId, (taskHoldByCustomer.get(row.customerId) ?? 0) - row.amount);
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
        if (result.staleJobs.length || result.staleOperations.length || result.orphanHolds.length || result.idleHolds.length || result.integrityMismatches.length) {
          console.warn("workspace_credit_reconciliation_report", {
            mode: result.mode,
            taskHoldTtlHours: result.taskHoldTtlHours,
            staleJobs: result.staleJobs.length,
            staleOperations: result.staleOperations.length,
            orphanHolds: result.orphanHolds.length,
            idleHolds: result.idleHolds.length,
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
