#!/usr/bin/env node
/**
 * Reconcile orphaned workspace_task_hold credits for site_aidreamcapes.
 *
 * Dry-run by default. Apply with:
 *   node scripts/reconcile-aidreamcapes-workspace-credit-holds-20261225.mjs \
 *     --apply --confirm=aidreamcapes-workspace-credit-holds-2026-12-25
 *
 * Optional:
 *   --task-id=<id>   limit to one task
 *   --manifest=<path> write the JSON report to a local manifest file
 *
 * Rules:
 *   - terminal task with remaining hold (cancelled/completed/failed/missing) is released;
 *   - stale operation (expired run lease + 2min grace, or pending > 10min) is
 *     marked operation_interrupted and released only when it is a plan action
 *     (storyboard/reroll/rewrite), render, or direct shot;
 *   - active/non-terminal tasks keep their remaining hold for future shots;
 *   - every mutation locks the task/balance rows, is compare-and-set, writes a
 *     release ledger entry and an AuditLog entry, and is idempotent.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";

dotenv.config({ path: process.env.ENV_FILE || ".env.local" });

const prisma = new PrismaClient();
const SITE_ID = "site_aidreamcapes";
const CONFIRM = "aidreamcapes-workspace-credit-holds-2026-12-25";
const LEAD_GRACE_MS = 2 * 60_000;
const PENDING_STALE_MS = 10 * 60_000;
const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const confirm = process.argv.find((value) => value.startsWith("--confirm="))?.slice("--confirm=".length);
const taskIdFilter = process.argv.find((value) => value.startsWith("--task-id="))?.slice("--task-id=".length);
const manifestPath = process.argv.find((value) => value.startsWith("--manifest="))?.slice("--manifest=".length);
const now = new Date();

function asRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
}
function auditId() {
  return `audit_reconcile_${crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`;
}
function iso(value) {
  return value instanceof Date ? value.toISOString() : value;
}
function holdRefForTask(taskId, holdKey, reason) {
  return `${taskId}:reconcile:${reason}:${holdKey}`;
}
function operationStale(operation, updatedAt) {
  const state = typeof operation.state === "string" ? operation.state : "";
  if (state === "run") {
    const leaseMs = Date.parse(typeof operation.leaseUntil === "string" ? operation.leaseUntil : "");
    if (Number.isFinite(leaseMs)) return leaseMs + LEAD_GRACE_MS <= now.getTime();
    return updatedAt.getTime() + PENDING_STALE_MS <= now.getTime();
  }
  if (state === "pending") return updatedAt.getTime() + PENDING_STALE_MS <= now.getTime();
  return false;
}
function releaseReasonForOperation(taskData, action, operationId) {
  if (["storyboard", "reroll", "rewrite"].includes(action)) return `plan-fail:${operationId}`;
  if (action === "render" || (Boolean(asRecord(asRecord(taskData).input).direct) && ["generate_shot", "compose_shot"].includes(action))) {
    return `terminal:${operationId}`;
  }
  return null;
}

async function scanCandidates(client) {
  const rows = await client.creditLedger.findMany({
    where: { siteId: SITE_ID, sourceType: "workspace_task_hold" },
    orderBy: { createdAt: "asc" },
    select: { id: true, customerId: true, amount: true, type: true, sourceId: true }
  });
  const grouped = new Map();
  for (const row of rows) {
    const taskId = row.sourceId.split(":")[0];
    if (!taskId || (taskIdFilter && taskId !== taskIdFilter)) continue;
    const prior = grouped.get(taskId) ?? { customerId: row.customerId, credits: 0, holdKey: row.id };
    if (prior.customerId !== row.customerId) continue;
    prior.credits += -row.amount;
    if (row.type === "reserve" && row.amount < 0) prior.holdKey = row.id;
    grouped.set(taskId, prior);
  }
  const candidates = [];
  for (const [taskId, hold] of grouped) {
    if (hold.credits <= 0) continue;
    const task = await client.aidreamcapesVideoTask.findFirst({
      where: { id: taskId, siteId: SITE_ID, customerId: hold.customerId },
      select: { id: true, customerId: true, revision: true, data: true, updatedAt: true }
    });
    if (!task) {
      candidates.push({ taskId, customerId: hold.customerId, credits: hold.credits, holdKey: hold.holdKey, reason: "missing_task", releaseRef: `reconcile:missing_task:${hold.holdKey}`, mutateTask: false });
      continue;
    }
    const data = asRecord(task.data);
    const status = typeof data.status === "string" ? data.status : "";
    if (["cancelled", "completed", "failed"].includes(status)) {
      candidates.push({ taskId, customerId: hold.customerId, credits: hold.credits, holdKey: hold.holdKey, reason: `task_${status}`, releaseRef: `reconcile:task_${status}:${hold.holdKey}`, mutateTask: false });
      continue;
    }
    const operation = asRecord(data.operation);
    if (!operationStale(operation, task.updatedAt)) continue;
    const action = typeof operation.action === "string" ? operation.action : "";
    const operationId = typeof operation.id === "string" ? operation.id : "";
    const failureRef = releaseReasonForOperation(data, action, operationId);
    if (!failureRef) continue;
    const activeJobs = await client.generationJob.count({
      where: {
        siteId: SITE_ID,
        customerId: hold.customerId,
        status: { in: ["queued", "running"] },
        requestJson: { path: ["workspace", "taskId"], equals: taskId }
      }
    });
    if (activeJobs > 0) continue;
    candidates.push({
      taskId,
      customerId: hold.customerId,
      credits: hold.credits,
      holdKey: hold.holdKey,
      reason: `expired_operation_${action || "unknown"}`,
      releaseRef: failureRef,
      mutateTask: true,
      operationId,
      action,
      revision: task.revision,
      beforeTask: data
    });
  }
  return candidates;
}

async function applyCandidate(candidate) {
  return prisma.$transaction(async (tx) => {
    // Lock the balance row and the task row in a stable order.
    const balanceRows = await tx.$queryRaw`
      SELECT "id", "balance", "reserved" FROM "CreditBalance"
      WHERE "siteId" = ${SITE_ID} AND "customerId" = ${candidate.customerId}
      FOR UPDATE
    `;
    if (!balanceRows[0]) throw new Error(`balance_not_found:${candidate.customerId}`);
    const taskRows = await tx.$queryRaw`
      SELECT "id", "customerId", "revision", "data", "updatedAt" FROM "AidreamcapesVideoTask"
      WHERE "id" = ${candidate.taskId} AND "siteId" = ${SITE_ID} AND "customerId" = ${candidate.customerId}
      FOR UPDATE
    `;
    const task = taskRows[0];
    if (candidate.mutateTask && !task) throw new Error(`task_disappeared:${candidate.taskId}`);

    const ledgerRows = await tx.creditLedger.findMany({
      where: {
        siteId: SITE_ID,
        customerId: candidate.customerId,
        sourceType: "workspace_task_hold",
        OR: [{ sourceId: candidate.taskId }, { sourceId: { startsWith: `${candidate.taskId}:` } }]
      },
      select: { amount: true, type: true, sourceId: true }
    });
    const remaining = Math.max(0, ledgerRows.reduce((sum, row) => sum - row.amount, 0));
    if (remaining <= 0) return { ...candidate, applied: false, skipped: "no_remaining_hold" };

    const activeJobs = await tx.generationJob.count({
      where: {
        siteId: SITE_ID,
        customerId: candidate.customerId,
        status: { in: ["queued", "running"] },
        requestJson: { path: ["workspace", "taskId"], equals: candidate.taskId }
      }
    });
    if (activeJobs > 0) return { ...candidate, applied: false, skipped: "active_task_jobs" };

    if (candidate.mutateTask) {
      const currentData = asRecord(task.data);
      const currentOp = asRecord(currentData.operation);
      if (!operationStale(currentOp, task.updatedAt) || !releaseReasonForOperation(currentData, candidate.action, candidate.operationId)) {
        return { ...candidate, applied: false, skipped: "operation_changed" };
      }
    } else if (task) {
      const currentData = asRecord(task.data);
      const status = typeof currentData.status === "string" ? currentData.status : "";
      if (!["cancelled", "completed", "failed"].includes(status)) {
        return { ...candidate, applied: false, skipped: "task_not_terminal" };
      }
    }

    const sourceId = `${candidate.taskId}:${candidate.releaseRef}`;
    const existingRelease = await tx.creditLedger.findFirst({
      where: { siteId: SITE_ID, customerId: candidate.customerId, type: "release", sourceType: "workspace_task_hold", sourceId }
    });
    if (existingRelease) return { ...candidate, applied: false, skipped: "already_released" };

    const balanceBefore = { balance: Number(balanceRows[0].balance), reserved: Number(balanceRows[0].reserved) };
    const releaseAmount = Math.min(remaining, Math.max(0, balanceBefore.reserved));
    if (releaseAmount <= 0) return { ...candidate, applied: false, skipped: "reserved_pool_empty" };
    const updatedBalance = await tx.creditBalance.updateMany({
      where: {
        id: balanceRows[0].id,
        siteId: SITE_ID,
        customerId: candidate.customerId,
        balance: balanceBefore.balance,
        reserved: balanceBefore.reserved
      },
      data: { balance: { increment: releaseAmount }, reserved: { decrement: releaseAmount } }
    });
    if (updatedBalance.count !== 1) throw new Error("balance_cas_failed");
    const ledger = await tx.creditLedger.create({
      data: {
        id: uid("led"),
        siteId: SITE_ID,
        customerId: candidate.customerId,
        amount: releaseAmount,
        type: "release",
        sourceType: "workspace_task_hold",
        sourceId
      }
    });

    let nextTaskData = null;
    if (candidate.mutateTask) {
      const currentData = asRecord(task.data);
      const operation = asRecord(currentData.operation);
      nextTaskData = {
        ...currentData,
        revision: task.revision + 1,
        operation: { ...operation, state: "fail", error: "operation_interrupted", leaseUntil: undefined },
        error: "operation_interrupted"
      };
      const updatedTask = await tx.$executeRaw`
        UPDATE "AidreamcapesVideoTask"
        SET "data" = ${JSON.stringify(nextTaskData)}::jsonb, "revision" = "revision" + 1, "updatedAt" = now()
        WHERE "id" = ${candidate.taskId} AND "siteId" = ${SITE_ID} AND "customerId" = ${candidate.customerId} AND "revision" = ${task.revision}
      `;
      if (updatedTask !== 1) throw new Error("task_revision_cas_failed");
    }

    await tx.auditLog.create({
      data: {
        id: auditId(),
        siteId: SITE_ID,
        actorType: "system_reconciliation",
        actorId: "system_reconciliation",
        action: "workspace_task_hold_reconciled",
        targetType: "workspace_task",
        targetId: candidate.taskId,
        metadata: {
          reason: candidate.reason,
          customerId: candidate.customerId,
          ledger: { release: releaseAmount, ledgerId: ledger.id, sourceId, amount: -releaseAmount },
          before: { balance: balanceBefore.balance, reserved: balanceBefore.reserved },
          after: { balance: balanceBefore.balance + releaseAmount, reserved: balanceBefore.reserved - releaseAmount },
          ...(candidate.mutateTask ? { operation: { action: candidate.action, operationId: candidate.operationId, stateBefore: "run/pending", stateAfter: "fail", error: "operation_interrupted" } } : {})
        }
      }
    });
    return {
      ...candidate,
      applied: true,
      releaseAmount,
      ledgerId: ledger.id,
      sourceId,
      balanceBefore,
      balanceAfter: { balance: balanceBefore.balance + releaseAmount, reserved: balanceBefore.reserved - releaseAmount }
    };
  }, { isolationLevel: "Serializable", timeout: 30_000 });
}

async function main() {
  if (apply && confirm !== CONFIRM) {
    throw new Error(`missing_or_wrong_confirmation_expected_${CONFIRM}`);
  }
  const planned = await scanCandidates(prisma);
  const report = { siteId: SITE_ID, apply, scannedAt: now.toISOString(), plannedCount: planned.length, candidates: planned, applied: [] };
  if (apply) {
    for (const candidate of planned) report.applied.push(await applyCandidate(candidate));
  }
  if (manifestPath) {
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    fs.writeFileSync(manifestPath, JSON.stringify(report, null, 2) + "\n");
  }
  console.log(JSON.stringify(report, null, 2));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
