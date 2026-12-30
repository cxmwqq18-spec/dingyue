import "server-only";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { readCustomerAssetFileByStorageKey } from "@/lib/stores/asset-store";
import { WorkspaceError } from "./types";

const execute = promisify(execFile);

/** Upstream reference-video ceiling shared by upload, UI and submit checks. */
export const REFERENCE_VIDEO_MAX_SECONDS = 30;
const REFERENCE_VIDEO_FORMATS = "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm";

export type ReferenceVideoInfo = {
  durationSeconds: number;
  width: number;
  height: number;
  hasAudio: boolean;
};

/**
 * Probe an uploaded reference video with ffprobe before it can be costed or
 * handed to a provider. The browser preview is only a hint; the stored bytes
 * are the source of truth, so a direct API call cannot skip the duration cap.
 */
export async function probeReferenceVideoBytes(bytes: Buffer): Promise<ReferenceVideoInfo> {
  if (!bytes.length) throw new WorkspaceError("workspace_reference_video_invalid", 422);
  let directory: string | undefined;
  try {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), "aidreamcapes-reference-video-"));
    const source = path.join(directory, "source.bin");
    await fs.writeFile(source, bytes, { mode: 0o600 });
    let stdout = "";
    try {
      ({ stdout } = await execute(
        process.env.AIVIDEOSUGC_FFPROBE_BIN?.trim() || "ffprobe",
        [
          "-v", "error",
          "-protocol_whitelist", "file,pipe",
          "-format_whitelist", REFERENCE_VIDEO_FORMATS,
          "-show_streams",
          "-show_format",
          "-of", "json",
          source
        ],
        { timeout: 20_000, maxBuffer: 1024 * 1024 }
      ));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new WorkspaceError("workspace_ffprobe_unavailable", 503);
      throw new WorkspaceError("workspace_reference_video_invalid", 422);
    }
    let media: {
      streams?: { codec_type?: string; width?: number; height?: number; disposition?: { attached_pic?: number } }[];
      format?: { duration?: string };
    };
    try {
      media = JSON.parse(stdout);
    } catch {
      throw new WorkspaceError("workspace_reference_video_invalid", 422);
    }
    const durationSeconds = Number(media.format?.duration);
    const video = media.streams?.find((stream) => stream.codec_type === "video" && !stream.disposition?.attached_pic);
    const width = Number(video?.width);
    const height = Number(video?.height);
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || !Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
      throw new WorkspaceError("workspace_reference_video_invalid", 422);
    }
    return {
      durationSeconds,
      width: Math.trunc(width),
      height: Math.trunc(height),
      hasAudio: Boolean(media.streams?.some((stream) => stream.codec_type === "audio"))
    };
  } finally {
    if (directory) await fs.rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function probeReferenceVideoAsset(params: {
  siteId: string;
  customerId: string;
  asset: { storageKey: string; mimeType: string };
}): Promise<ReferenceVideoInfo> {
  const { bytes } = await readCustomerAssetFileByStorageKey({
    siteId: params.siteId,
    customerId: params.customerId,
    asset: params.asset as Parameters<typeof readCustomerAssetFileByStorageKey>[0]["asset"]
  });
  return probeReferenceVideoBytes(bytes);
}

/**
 * Per-model reference duration cap: never above the global 30s ceiling, and
 * clamped to the channel's longest sellable output (e.g. 15s Seedance 2.0).
 */
export function referenceVideoMaxSecondsFor(capability?: { maxDuration?: number | null } | null): number {
  const max = Number(capability?.maxDuration);
  if (!Number.isFinite(max) || max <= 0) return REFERENCE_VIDEO_MAX_SECONDS;
  return Math.min(REFERENCE_VIDEO_MAX_SECONDS, Math.trunc(max));
}
