import "server-only";

import { prisma } from "@/lib/prisma";
import { AIVIDEOSUGC_SITE_ID } from "@/lib/aidreamcapes-workspace/types";
import { getTask, saveTask } from "@/lib/aidreamcapes-workspace/store";
import { deleteCustomerAssetFileShared } from "@/lib/customer-asset-storage";
import { WorkspaceError } from "@/lib/aidreamcapes-workspace/types";

// Generated customer media has a bounded 15-day retention window: the Library
// tells creators to download what they want to keep, and this sweep physically
// removes the files once that window has passed. Video shot clips are marked
// expired on their workspace task; generated Library images are soft-deleted so
// the Images tab no longer lists them. Tutorial fixtures and assets referenced
// as album covers / profile avatars are never swept.
const DEFAULT_RETENTION_DAYS = 15;
const RETENTION_ERROR = "workspace_clip_retention_expired";
const BATCH_LIMIT = 100;
const MAX_BATCHES_PER_SWEEP = 20;
const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000;
// Run in the low-traffic night window instead of right after a deploy boot.
const SWEEP_HOUR = 3;
const SWEEP_MINUTE = 30;
const PROTECTED_CUSTOMER_IDS = new Set([
  // Built-in tutorial / demo accounts ship public guide screenshots.
  "cust_aidreamcapes_aria",
  "cust_aidreamcapes_tutorial_clean"
]);

/** Empty / unset means the 15-day default; only an explicit "0" disables the window. */
function retentionDaysFromEnv(value: string | undefined): number {
  const raw = value?.trim();
  if (!raw) return DEFAULT_RETENTION_DAYS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_RETENTION_DAYS;
  return Math.floor(parsed);
}

export function videoRetentionDays(): number {
  return retentionDaysFromEnv(process.env.AIVIDEOSUGC_VIDEO_RETENTION_DAYS);
}

export function imageRetentionDays(): number {
  return retentionDaysFromEnv(process.env.AIVIDEOSUGC_IMAGE_RETENTION_DAYS);
}

function retentionDryRun(): boolean {
  return process.env.AIVIDEOSUGC_VIDEO_RETENTION_DRY_RUN?.trim() === "1";
}

function isProtectedRetentionAsset(asset: { id: string; customerId: string; label?: string | null; jobId?: string | null }): boolean {
  if (PROTECTED_CUSTOMER_IDS.has(asset.customerId)) return true;
  return /tutorial|route portrait album cover/i.test(`${asset.id} ${asset.label ?? ""} ${asset.jobId ?? ""}`);
}

function clipUrlMatches(clipUrl: string | undefined, assetId: string): boolean {
  return typeof clipUrl === "string" && clipUrl.includes(`/assets/${assetId}/download`);
}

async function taskIdForJob(jobId: string): Promise<string> {
  const job = await prisma.generationJob.findUnique({
    where: { id: jobId },
    select: { requestJson: true }
  });
  const workspace = job?.requestJson && typeof job.requestJson === "object" && !Array.isArray(job.requestJson)
    ? (job.requestJson as Record<string, unknown>).workspace
    : undefined;
  const taskId = workspace && typeof workspace === "object" && !Array.isArray(workspace)
    ? (workspace as Record<string, unknown>).taskId
    : undefined;
  return typeof taskId === "string" ? taskId : "";
}

// Flips every version that still points at the purged asset to "expired" so
// the interface explains the missing clip instead of failing to play it.
// Runs before the asset row is soft-deleted: if this update cannot land, the
// asset stays for the next sweep and the clip keeps working.
async function markTaskVersionsExpired(params: { customerId: string; taskId: string; assetId: string }): Promise<boolean> {
  const task = await getTask(AIVIDEOSUGC_SITE_ID, params.customerId, params.taskId);
  let changed = false;
  for (const shot of task.storyboard?.shots ?? []) {
    let shotTouched = false;
    for (const version of shot.versions) {
      if (!clipUrlMatches(version.clipUrl, params.assetId)) continue;
      version.status = "expired";
      version.error = RETENTION_ERROR;
      delete version.clipUrl;
      shotTouched = true;
    }
    if (shotTouched && shot.curVer && shot.versions.some((version) => version.vid === shot.curVer && version.status === "expired")) {
      shot.genStatus = "expired";
      shot.error = RETENTION_ERROR;
    }
    changed = changed || shotTouched;
  }
  if (!changed) return false;
  await saveTask(task, task.revision);
  return true;
}

async function markJobRetentionPurged(jobId: string | null): Promise<void> {
  if (!jobId) return;
  const job = await prisma.generationJob.findUnique({ where: { id: jobId }, select: { resultJson: true, status: true } });
  if (job?.status !== "succeeded") return;
  const previousResult = job.resultJson && typeof job.resultJson === "object" && !Array.isArray(job.resultJson)
    ? job.resultJson as Record<string, unknown>
    : {};
  await prisma.generationJob.updateMany({
    where: { id: jobId, siteId: AIVIDEOSUGC_SITE_ID, status: "succeeded" },
    data: { resultJson: { ...previousResult, retentionPurgedAt: new Date().toISOString() } }
  });
}

export type MediaRetentionSweepResult = { purged: number; skipped: number; dryRun: boolean; remainingDays: number };

export async function purgeExpiredWorkspaceVideoAssets(): Promise<MediaRetentionSweepResult> {
  const retentionDays = videoRetentionDays();
  const dryRun = retentionDryRun();
  if (retentionDays === 0) return { purged: 0, skipped: 0, dryRun, remainingDays: 0 };
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  let purged = 0;
  let skipped = 0;
  // Skipped rows (protected, non-retryable conflicts) never leave the due set,
  // so each following batch must exclude them to keep advancing.
  const skippedIds: string[] = [];

  for (let batch = 0; batch < MAX_BATCHES_PER_SWEEP; batch += 1) {
    const assets = await prisma.assetUpload.findMany({
      where: {
        siteId: AIVIDEOSUGC_SITE_ID,
        role: "output",
        mimeType: { startsWith: "video/" },
        deletedAt: null,
        createdAt: { lt: cutoff },
        ...(skippedIds.length ? { id: { notIn: skippedIds } } : {})
      },
      orderBy: { createdAt: "asc" },
      take: BATCH_LIMIT
    });
    if (!assets.length) break;

    for (const asset of assets) {
      try {
        if (isProtectedRetentionAsset(asset)) {
          skipped += 1;
          skippedIds.push(asset.id);
          continue;
        }
        if (dryRun) {
          console.warn("workspace_video_retention_dry_run_asset", {
            assetId: asset.id, jobId: asset.jobId, storageKey: asset.storageKey, createdAt: asset.createdAt.toISOString()
          });
          purged += 1;
          continue;
        }
        const taskId = asset.jobId ? await taskIdForJob(asset.jobId) : "";
        if (taskId) {
          try {
            await markTaskVersionsExpired({ customerId: asset.customerId, taskId, assetId: asset.id });
          } catch (error) {
            if (error instanceof WorkspaceError && error.code === "revision_conflict") {
              // The customer is editing this task right now; keep the asset
              // and the clip working, the next sweep retries them together.
              console.warn("workspace_video_retention_task_conflict", { assetId: asset.id, taskId });
              skipped += 1;
              skippedIds.push(asset.id);
              continue;
            }
            // A deleted/missing task must not keep its private clip forever.
            if (!(error instanceof WorkspaceError && error.code === "task_not_found")) throw error;
          }
        }
        const removed = await deleteCustomerAssetFileShared(asset.storageKey);
        const updated = await prisma.assetUpload.updateMany({
          where: { id: asset.id, siteId: AIVIDEOSUGC_SITE_ID, deletedAt: null },
          data: { deletedAt: new Date() }
        });
        if (updated.count === 1) await markJobRetentionPurged(asset.jobId);
        purged += 1;
        console.warn("workspace_video_retention_purged", {
          assetId: asset.id, jobId: asset.jobId, hasWorkspaceTask: Boolean(taskId), fileDeleted: removed.deleted, storageKey: asset.storageKey
        });
      } catch (error) {
        skipped += 1;
        skippedIds.push(asset.id);
        console.error("workspace_video_retention_asset_failed", {
          assetId: asset.id,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
    if (dryRun) break;
  }

  if (purged > 0) {
    console.warn(dryRun ? "workspace_video_retention_dry_run" : "workspace_video_retention_sweep_completed", {
      count: purged, skipped, retentionDays
    });
  }
  return { purged, skipped, dryRun, remainingDays: retentionDays };
}

export async function purgeExpiredWorkspaceImageAssets(): Promise<MediaRetentionSweepResult> {
  const retentionDays = imageRetentionDays();
  const dryRun = retentionDryRun();
  if (retentionDays === 0) return { purged: 0, skipped: 0, dryRun, remainingDays: 0 };
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  let purged = 0;
  let skipped = 0;
  const skippedIds: string[] = [];

  for (let batch = 0; batch < MAX_BATCHES_PER_SWEEP; batch += 1) {
    const assets = await prisma.assetUpload.findMany({
      where: {
        siteId: AIVIDEOSUGC_SITE_ID,
        role: "output",
        mimeType: { startsWith: "image/" },
        deletedAt: null,
        createdAt: { lt: cutoff },
        ...(skippedIds.length ? { id: { notIn: skippedIds } } : {})
      },
      orderBy: { createdAt: "asc" },
      take: BATCH_LIMIT,
      include: { _count: { select: { albumCovers: true, profileAvatars: true } } }
    });
    if (!assets.length) break;

    for (const asset of assets) {
      try {
        const inUse = (asset._count?.albumCovers ?? 0) + (asset._count?.profileAvatars ?? 0) > 0;
        if (inUse || isProtectedRetentionAsset(asset)) {
          skipped += 1;
          skippedIds.push(asset.id);
          continue;
        }
        if (dryRun) {
          console.warn("workspace_image_retention_dry_run_asset", {
            assetId: asset.id, jobId: asset.jobId, storageKey: asset.storageKey, createdAt: asset.createdAt.toISOString()
          });
          purged += 1;
          continue;
        }
        const removed = await deleteCustomerAssetFileShared(asset.storageKey);
        const updated = await prisma.assetUpload.updateMany({
          where: { id: asset.id, siteId: AIVIDEOSUGC_SITE_ID, deletedAt: null },
          data: { deletedAt: new Date() }
        });
        if (updated.count === 1) await markJobRetentionPurged(asset.jobId);
        purged += 1;
        console.warn("workspace_image_retention_purged", {
          assetId: asset.id, jobId: asset.jobId, fileDeleted: removed.deleted, storageKey: asset.storageKey
        });
      } catch (error) {
        skipped += 1;
        skippedIds.push(asset.id);
        console.error("workspace_image_retention_asset_failed", {
          assetId: asset.id,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
    if (dryRun) break;
  }

  if (purged > 0) {
    console.warn(dryRun ? "workspace_image_retention_dry_run" : "workspace_image_retention_sweep_completed", {
      count: purged, skipped, retentionDays
    });
  }
  return { purged, skipped, dryRun, remainingDays: retentionDays };
}

function msUntilNextNightWindow(): number {
  const now = new Date();
  const next = new Date(now);
  next.setHours(SWEEP_HOUR, SWEEP_MINUTE, 0, 0);
  if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1);
  return next.getTime() - now.getTime();
}

export function scheduleWorkspaceVideoRetentionSweeps(): void {
  const videoDays = videoRetentionDays();
  const imageDays = imageRetentionDays();
  if (videoDays === 0 && imageDays === 0) return;
  let sweepInProgress = false;
  const runSweep = () => {
    if (sweepInProgress) return;
    sweepInProgress = true;
    const jobs: Promise<unknown>[] = [];
    if (videoDays !== 0) {
      jobs.push(purgeExpiredWorkspaceVideoAssets().catch((error) => {
        console.error("workspace_video_retention_sweep_failed", error instanceof Error ? error.message : String(error));
      }));
    }
    if (imageDays !== 0) {
      jobs.push(purgeExpiredWorkspaceImageAssets().catch((error) => {
        console.error("workspace_image_retention_sweep_failed", error instanceof Error ? error.message : String(error));
      }));
    }
    void Promise.allSettled(jobs).finally(() => { sweepInProgress = false; });
  };
  // Catch up soon after boot as well as every night: production restarts often
  // and a deploy-heavy day must not skip the nightly window indefinitely.
  const startupDelayMs = Math.max(0, Number(process.env.AIVIDEOSUGC_RETENTION_STARTUP_DELAY_MS ?? "60000") || 60_000);
  const startup = setTimeout(runSweep, startupDelayMs);
  startup.unref?.();
  // HTTP traffic keeps the process alive; timers must not hold it themselves.
  const first = setTimeout(() => {
    runSweep();
    const interval = setInterval(runSweep, SWEEP_INTERVAL_MS);
    interval.unref?.();
  }, msUntilNextNightWindow());
  first.unref?.();
}
