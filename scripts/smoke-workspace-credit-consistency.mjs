#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const jobStore = read("src/lib/stores/job-store.ts");
const store = read("src/lib/aidreamcapes-workspace/store.ts");
const runner = read("src/lib/aidreamcapes-workspace/runner.ts");
const reconciler = read("src/lib/stores/workspace-credit-reconciler.ts");
const instrumentation = read("src/instrumentation.ts");
const prisma = read("src/lib/prisma.ts");
const repairScript = read("scripts/reconcile-aidreamcapes-workspace-credit-holds-20261225.mjs");

// 1. A job that transfers credits from a task hold must count the hold before
// rejecting the submit for insufficient available balance.
assert(jobStore.includes("holdTransferable = Math.min(taskHoldAvailable, creditsReserved)"), "job creation must count transferable task hold before balance check");
assert(jobStore.includes("availableBalance + holdTransferable < creditsReserved"), "job creation balance check must include transferable task hold");
assert(jobStore.indexOf("taskHoldAvailable = params.reserveFromTaskHold") > 0, "task hold availability must be read inside createGenerationJobInTx");

// 2. Task state mutations and hold release/reserve share one transaction.
assert(store.includes("export async function saveTaskWithHoldRelease"), "store must expose transactional state + hold release");
assert(store.includes("export async function saveTaskWithHoldReserve"), "store must expose transactional hold reserve + state");
assert(store.includes("export async function deleteTask"), "store must keep deleteTask export");
assert(store.includes('ref: "delete"'), "delete must release the task hold");
assert(store.includes("releaseWorkspaceTaskHoldRemainingTx(tx"), "task hold release must run inside the transaction");
assert(store.includes("reserveWorkspaceTaskHoldTx(tx"), "task hold reserve must run inside the transaction");

// 3. Runner must use the transactional helpers instead of best-effort releases.
assert(runner.includes("saveTaskWithHoldReserve(task, revision, freshStoryboardHoldCredits)"), "storyboard confirm must reserve hold and save operation atomically");
assert(runner.includes("saveTaskWithHoldRelease(task, expectedRevision, { ref: `cancel:${operation.id}` })"), "cancel must save state and release hold atomically");
assert(runner.includes("taskHoldFailureReleaseRef"), "runner must share failure release policy");
assert(runner.includes("saveTaskWithHoldRelease(current, current.revision, { ref: releaseRef })"), "failure path must save fail state and release hold atomically");
assert(!runner.includes("releaseWorkspaceTaskHoldRelational"), "runner must not use best-effort standalone hold release");
assert(runner.includes("completedHoldReleaseRef"), "render completion must release remaining hold in the final state transaction");

// 4. Global reconciler covers stale jobs, expired operations and orphan holds.
assert(reconciler.includes('const SITE_ID = "site_aidreamcapes"'), "reconciler must be site-scoped");
assert(reconciler.includes("WORKSPACE_CREDIT_RECONCILER_MODE"), "reconciler must support off/report/apply modes");
assert(reconciler.includes("releaseStaleActiveGenerationJobsRelational"), "reconciler must repair stale generation jobs");
assert(reconciler.includes("saveTaskWithHoldRelease"), "reconciler must use transactional state + release");
assert(reconciler.includes("integrityMismatches"), "reconciler must audit reserved pool vs ledger");
assert(reconciler.includes("WORKSPACE_TASK_HOLD_TTL_HOURS"), "reconciler must support the idle task hold TTL policy");
assert(reconciler.includes("idle_task_ttl"), "reconciler must release remaining holds from idle non-terminal tasks");
assert(reconciler.includes("workspace_task_hold_ttl_released"), "TTL release must write an audit action");
assert(reconciler.includes("taskRow.updatedAt.getTime() + ttlMs <= nowMs"), "TTL must be based on last task activity");
assert(reconciler.includes('operationState !== "run"') && reconciler.includes('operationState !== "pending"'), "TTL must not release active operations");
assert(instrumentation.includes("scheduleWorkspaceCreditReconciliation"), "live service must schedule periodic credit reconciliation");
assert(instrumentation.includes("WORKSPACE_WORKER_RECOVERY === \"1\""), "reconciler must keep single-instance deployment guard");

// 5. Deadlocks / serialization failures are retried for write paths.
assert(prisma.includes("isRetryablePrismaWriteConflict"), "prisma write retry must detect write conflicts");
assert(prisma.includes('code === "P2034"'), "prisma retry must handle P2034");
assert(prisma.includes('code === "40P01"'), "prisma retry must handle PostgreSQL deadlock 40P01");

// 6. Repair script is site-scoped, dry-run by default, and requires explicit confirmation.
assert(repairScript.includes('const SITE_ID = "site_aidreamcapes"'), "repair script must be site-scoped");
assert(repairScript.includes("Dry-run by default"), "repair script must default to dry-run");
assert(repairScript.includes("--apply --confirm=aidreamcapes-workspace-credit-holds-2026-12-25"), "repair script must require explicit confirmation");
assert(repairScript.includes("type: \"release\""), "repair script must write a release ledger entry");
assert(repairScript.includes("workspace_task_hold_reconciled"), "repair script must write an audit log");
assert(repairScript.includes("FOR UPDATE"), "repair script must lock balance/task rows");
assert(repairScript.includes("revision: task.revision + 1"), "repair script must keep JSON revision in sync with the row revision check");

// 7. Existing job refund and settlement idempotency guards remain intact.
assert(jobStore.includes("alreadyProcessed"), "settlement must remain idempotent");
assert(jobStore.includes("if (existing) return 0;"), "task hold release must remain idempotent by release ref");
assert(jobStore.includes("reconcileDeliveredVideoGenerationJobsRelational"), "delivered video result reconciliation must remain wired");

console.log("smoke-workspace-credit-consistency: ok");
