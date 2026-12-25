import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { releaseWorkspaceTaskHoldRemainingTx, reserveWorkspaceTaskHoldTx } from "@/lib/stores/job-store";
import { AIVIDEOSUGC_SITE_ID, WorkspaceError, type WorkspaceTask, type TaskInput, type SceneId, type ActorAsset, type ProductBriefSnapshot } from "./types";
import { createActorVoiceSnapshot } from "./pipeline";
import { normalizeActor } from "./actor-looks";
import type { WorkspacePreset } from "./preset-contract";

export interface TaskOperation {
  id: string; action: string; shotId?: string; versionId?: string; language?: string;
  state: "pending" | "run" | "done" | "fail" | "cancelled"; leaseUntil?: string; attempts: number; error?: string;
  quoteToken?: string; quotedRevision?: number; expectedCredits?: number;
}
export type StoredTask = WorkspaceTask & { operation?: TaskOperation; creationHash?: string };
type Row = { data: StoredTask; revision: number; createdAt: Date; updatedAt: Date };
function stripLegacyTaskVoiceSelection(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripLegacyTaskVoiceSelection);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => key !== "vocalTimbre" && key !== "vocalRef")
    .map(([key, nested]) => [key, stripLegacyTaskVoiceSelection(nested)]));
}
function read(row: Row): StoredTask {
  // A role card now owns its voice profile. Drop the old task/shot-level voice
  // overrides when reading pre-migration JSON so they cannot surface or drift.
  const data = stripLegacyTaskVoiceSelection(row.data) as StoredTask;
  return { ...data, revision: row.revision, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}
export function assertWorkspaceSite(siteId: string) {
  if (siteId !== AIVIDEOSUGC_SITE_ID) throw new WorkspaceError("workspace_site_not_found", 404);
}
function assertWritable() {
  if ([process.env.DATABASE_TARGET, process.env.DINGYUE_ENV].some(value => value?.trim().toLowerCase() === "remote-readonly")) throw new WorkspaceError("workspace_database_readonly", 403);
}
/**
 * The Library pages one screen at a time, so the list request also reports how
 * many tasks the filter matches. Both queries share one WHERE fragment; the
 * count is a single indexed aggregate over the same customer/site scope.
 */
function taskListScope(options: { filter?: "subtitle_ready"; query?: string; subtitle?: "with" | "without" } = {}): Prisma.Sql {
  // subtitle_ready keeps the Subtitle Studio pager meaningful: it pages over
  // the finished videos themselves instead of the whole task window, so the
  // studio shows the same complete set on every visit.
  const ready = options.filter === "subtitle_ready"
    ? Prisma.sql`AND "data"->'video'->>'status' = 'done' AND COALESCE("data"->'video'->>'finalUrl','') <> '' AND COALESCE("data"->'video'->>'stale','false') <> 'true'`
    : Prisma.sql``;
  // Captions live on the current render or on any kept version; the studio
  // filter must see both.
  const captioned = Prisma.sql`(jsonb_array_length(COALESCE("data"->'video'->'captionLines', '[]'::jsonb)) > 0 OR EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE("data"->'videoHistory', '[]'::jsonb)) AS entry WHERE jsonb_array_length(COALESCE(entry->'captionLines', '[]'::jsonb)) > 0))`;
  const subtitle = options.subtitle === "with"
    ? Prisma.sql`AND ${captioned}`
    : options.subtitle === "without"
      ? Prisma.sql`AND NOT ${captioned}`
      : Prisma.sql``;
  const rawQuery = options.query?.trim();
  // Search matches the title and any prompt/brief text stored in the input.
  const search = rawQuery
    ? Prisma.sql`AND ("data"->>'title' ILIKE ${`%${rawQuery.replace(/([%_\\])/g, "\\$1")}%`} OR ("data"->'input')::text ILIKE ${`%${rawQuery.replace(/([%_\\])/g, "\\$1")}%`})`
    : Prisma.sql``;
  return Prisma.sql`${ready} ${subtitle} ${search}`;
}
export async function listTasks(siteId: string, customerId: string, options: { limit?: number; offset?: number; filter?: "subtitle_ready"; query?: string; subtitle?: "with" | "without" } = {}): Promise<StoredTask[]> {
  assertWorkspaceSite(siteId);
  const limit = Math.min(Math.max(Math.trunc(options.limit ?? 100), 1), 100);
  const offset = Math.max(Math.trunc(options.offset ?? 0), 0);
  const rows = await prisma.$queryRaw<Row[]>`SELECT "data", "revision", "createdAt", "updatedAt" FROM "AidreamcapesVideoTask" WHERE "siteId" = ${AIVIDEOSUGC_SITE_ID} AND "customerId" = ${customerId} ${taskListScope(options)} ORDER BY "updatedAt" DESC, "id" DESC LIMIT ${limit} OFFSET ${offset}`;
  return rows.map(read);
}
export async function countTasks(siteId: string, customerId: string, options: { filter?: "subtitle_ready"; query?: string; subtitle?: "with" | "without" } = {}): Promise<number> {
  assertWorkspaceSite(siteId);
  const rows = await prisma.$queryRaw<{ total: bigint }[]>`SELECT count(*)::bigint AS "total" FROM "AidreamcapesVideoTask" WHERE "siteId" = ${AIVIDEOSUGC_SITE_ID} AND "customerId" = ${customerId} ${taskListScope(options)}`;
  return Number(rows[0]?.total ?? 0);
}
export async function getTask(siteId: string, customerId: string, taskId: string): Promise<StoredTask> {
  assertWorkspaceSite(siteId);
  const rows = await prisma.$queryRaw<Row[]>`SELECT "data", "revision", "createdAt", "updatedAt" FROM "AidreamcapesVideoTask" WHERE "id" = ${taskId} AND "siteId" = ${AIVIDEOSUGC_SITE_ID} AND "customerId" = ${customerId}`;
  if (!rows[0]) throw new WorkspaceError("task_not_found", 404);
  return read(rows[0]);
}
export async function createTask(siteId: string, customerId: string, sceneId: SceneId, input: TaskInput, actors: ActorAsset[], title?: string, creationKey?: string, productBrief?: ProductBriefSnapshot, sourceTemplate?: WorkspacePreset): Promise<StoredTask> {
  assertWorkspaceSite(siteId);
  assertWritable();
  const now = new Date().toISOString();
  const taskId = creationKey ? `ugc-${createHash("sha256").update(`${siteId}:${customerId}:${creationKey}`).digest("hex")}` : randomUUID();
  const creationHash = createHash("sha256").update(JSON.stringify({ sceneId, input, title, productBrief, sourceTemplate })).digest("hex");
  const voiceSnapshot = input.actorId ? createActorVoiceSnapshot(actors.find((actor) => actor.actorId === input.actorId)) : undefined;
  const task: StoredTask = { taskId, siteId: AIVIDEOSUGC_SITE_ID, customerId, sceneId, creationHash,
    title: title?.trim().slice(0, 160) || "Untitled video", status: "draft", createdAt: now, updatedAt: now,
    revision: 1, input, voiceSnapshot, productBrief: productBrief ? structuredClone(productBrief) : undefined,
    sourceTemplate: sourceTemplate ? structuredClone(sourceTemplate) : undefined,
    storyboardStale: false, storyboardHistory: [], revisions: productBrief ? [{ at: now, field: "productBrief", before: null, after: structuredClone(productBrief) }] : [], videoHistory: [] };
  const rows = await prisma.$queryRaw<Row[]>`INSERT INTO "AidreamcapesVideoTask" ("id", "siteId", "customerId", "revision", "data") SELECT ${task.taskId}, ${AIVIDEOSUGC_SITE_ID}, ${customerId}, 1, ${JSON.stringify(task)}::jsonb FROM "Customer" WHERE "id" = ${customerId} AND "siteId" = ${AIVIDEOSUGC_SITE_ID} ON CONFLICT ("id") DO NOTHING RETURNING "data", "revision", "createdAt", "updatedAt"`;
  if (!rows[0]) {
    if (!creationKey) throw new WorkspaceError("customer_site_mismatch", 403);
    const existing = await getTask(siteId, customerId, taskId);
    if (existing.creationHash !== creationHash) throw new WorkspaceError("idempotency_conflict", 409);
    return existing;
  }
  return read(rows[0]);
}
const TASK_WRITE_TRANSACTION_OPTIONS = {
  timeout: Math.max(5000, Number(process.env.AI_JOB_STORE_TIMEOUT_MS ?? "60000") || 60000),
  maxWait: 5000
};

function assertTaskRevision(expectedRevision: number) {
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new WorkspaceError("revision_required", 428);
}

async function updateTaskRow(tx: Prisma.TransactionClient, task: StoredTask, expectedRevision: number): Promise<StoredTask> {
  assertTaskRevision(expectedRevision);
  const next = { ...task, revision: expectedRevision + 1, updatedAt: new Date().toISOString() };
  const rows = await tx.$queryRaw<Row[]>`UPDATE "AidreamcapesVideoTask" SET "data" = ${JSON.stringify(next)}::jsonb, "revision" = "revision" + 1, "updatedAt" = now() WHERE "id" = ${task.taskId} AND "siteId" = ${AIVIDEOSUGC_SITE_ID} AND "customerId" = ${task.customerId} AND "revision" = ${expectedRevision} AND (COALESCE("data"->>'status', '') <> 'cancelled' OR ${next.status} = 'cancelled') RETURNING "data", "revision", "createdAt", "updatedAt"`;
  if (!rows[0]) throw new WorkspaceError("revision_conflict", 409);
  return read(rows[0]);
}

export async function saveTask(task: StoredTask, expectedRevision: number): Promise<StoredTask> {
  assertWorkspaceSite(task.siteId);
  assertWritable();
  assertTaskRevision(expectedRevision);
  return prisma.$transaction((tx) => updateTaskRow(tx, task, expectedRevision), TASK_WRITE_TRANSACTION_OPTIONS);
}

/**
 * Atomically persist a task state and release its remaining workspace hold.
 * A crash between the two writes used to leave frozen credits behind; both
 * now happen in one transaction, so either both commit or both roll back.
 */
export async function saveTaskWithHoldRelease(
  task: StoredTask,
  expectedRevision: number,
  release: { ref: string; amount?: number }
): Promise<StoredTask> {
  assertWorkspaceSite(task.siteId);
  assertWritable();
  assertTaskRevision(expectedRevision);
  return prisma.$transaction(async (tx) => {
    await releaseWorkspaceTaskHoldRemainingTx(tx, {
      siteId: task.siteId,
      customerId: task.customerId,
      taskId: task.taskId,
      ref: release.ref,
      amount: release.amount
    });
    return updateTaskRow(tx, task, expectedRevision);
  }, TASK_WRITE_TRANSACTION_OPTIONS);
}

/**
 * Atomically reserve the whole-task hold and persist the queued operation.
 * The quote/reserve and the task operation marker can never diverge on crash.
 */
export async function saveTaskWithHoldReserve(
  task: StoredTask,
  expectedRevision: number,
  credits: number
): Promise<{ task: StoredTask; hold: { holdCredits: number; remaining: number; added: number } }> {
  assertWorkspaceSite(task.siteId);
  assertWritable();
  assertTaskRevision(expectedRevision);
  try {
    return await prisma.$transaction(async (tx) => {
      const hold = await reserveWorkspaceTaskHoldTx(tx, {
        siteId: task.siteId,
        customerId: task.customerId,
        taskId: task.taskId,
        credits
      });
      const saved = await updateTaskRow(tx, task, expectedRevision);
      return { task: saved, hold };
    }, TASK_WRITE_TRANSACTION_OPTIONS);
  } catch (error) {
    if (error instanceof Error && error.message === "insufficient_credits") throw new WorkspaceError("insufficient_credits", 402);
    throw error;
  }
}

export async function deleteTask(task: StoredTask, expectedRevision: number): Promise<void> {
  assertWritable();
  if (task.operation?.state === "run" || task.operation?.state === "pending" || task.storyboard?.shots.some(s => s.genStatus === "run" || s.compositeStatus === "run")) throw new WorkspaceError("task_busy", 409);
  await prisma.$transaction(async (tx) => {
    await releaseWorkspaceTaskHoldRemainingTx(tx, {
      siteId: task.siteId,
      customerId: task.customerId,
      taskId: task.taskId,
      ref: "delete"
    });
    const count = await tx.$executeRaw`DELETE FROM "AidreamcapesVideoTask" WHERE "id" = ${task.taskId} AND "siteId" = ${AIVIDEOSUGC_SITE_ID} AND "customerId" = ${task.customerId} AND "revision" = ${expectedRevision}`;
    if (!count) throw new WorkspaceError("revision_conflict", 409);
  }, TASK_WRITE_TRANSACTION_OPTIONS);
}
export function publicTask(task: StoredTask): WorkspaceTask & { operation?: Pick<TaskOperation, "action" | "state" | "error"> } {
  const { operation, creationHash: _creationHash, ...result } = task;
  const interrupted = operation?.state === "run" && Date.parse(operation.leaseUntil || "") <= Date.now();
  return operation ? { ...result, operation: { action: operation.action, state: operation.state, error: interrupted ? "operation_interrupted" : operation.error } } : result;
}

/** Library payload: everything the cards and the detail drawer render, minus
 * the editor-only histories and the per-version input snapshots that dominate
 * the stored blob. The editor always re-fetches the full task by id, so the
 * list can travel light — a 20-task page otherwise carries every shot's
 * cloned input several times over. */
export function publicTaskSummary(task: StoredTask): WorkspaceTask & { operation?: Pick<TaskOperation, "action" | "state" | "error"> } {
  const skip = new Set(["inputSnapshot", "storyboardHistory", "revisions", "videoHistory"]);
  const slim = JSON.parse(JSON.stringify(publicTask(task), (key, value) => (skip.has(key) ? undefined : value)));
  return slim;
}

export async function listActors(siteId: string, customerId: string): Promise<ActorAsset[]> {
  assertWorkspaceSite(siteId);
  const rows = await prisma.$queryRaw<{ data: ActorAsset }[]>`SELECT "data" FROM "AidreamcapesWorkspaceActor" WHERE "siteId" = ${AIVIDEOSUGC_SITE_ID} AND "customerId" = ${customerId} ORDER BY "createdAt" DESC LIMIT 100`;
  return rows.map(row => normalizeActor(row.data));
}
export async function createActor(siteId: string, customerId: string, actor: ActorAsset): Promise<ActorAsset> {
  assertWorkspaceSite(siteId);
  assertWritable();
  const normalized = normalizeActor(actor);
  const count = await prisma.$executeRaw`INSERT INTO "AidreamcapesWorkspaceActor" ("id", "siteId", "customerId", "data") SELECT ${normalized.actorId}, ${AIVIDEOSUGC_SITE_ID}, ${customerId}, ${JSON.stringify(normalized)}::jsonb FROM "Customer" WHERE "id" = ${customerId} AND "siteId" = ${AIVIDEOSUGC_SITE_ID}`;
  if (!count) throw new WorkspaceError("customer_site_mismatch", 403);
  return normalized;
}
export async function deleteActor(siteId: string, customerId: string, actorId: string): Promise<void> {
  assertWorkspaceSite(siteId);
  assertWritable();
  const used = await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "AidreamcapesVideoTask" WHERE "siteId" = ${AIVIDEOSUGC_SITE_ID} AND "customerId" = ${customerId} AND ("data"->'input'->>'actorId' = ${actorId} OR "data"::text LIKE ${`%${actorId}%`}) LIMIT 1`;
  if (used.length) throw new WorkspaceError("actor_in_use", 409);
  const count = await prisma.$executeRaw`DELETE FROM "AidreamcapesWorkspaceActor" WHERE "id" = ${actorId} AND "siteId" = ${AIVIDEOSUGC_SITE_ID} AND "customerId" = ${customerId}`;
  if (!count) throw new WorkspaceError("actor_not_found", 404);
}
