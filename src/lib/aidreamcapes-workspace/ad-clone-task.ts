import type { TaskInput, VideoAspect } from "./types";

export type AdCloneSnapshot = {
  prompt: string;
  videoUrl: string;
  videoName?: string;
  images: string[];
  modelChannelId?: string;
  duration?: number;
  aspect?: VideoAspect;
  resolution?: string;
};

export type AdClonePrefill = AdCloneSnapshot & {
  nonce: string;
  notice?: string;
};

/**
 * Recognize tasks created by Ad Clone. New tasks carry an explicit marker;
 * older direct remix tasks are recognized from their stored prompt/video
 * shape so Library reuse still lands back in the Ad Clone workbench.
 */
export function isAdCloneTask(task: { title?: string; input: TaskInput }): boolean {
  const input = task.input;
  if (input.sourceModule === "ad_clone") return true;
  const prompt = (input.creativeDirection ?? "").trim();
  if (!input.direct || !prompt || !(input.referenceVideos?.length ?? 0)) return false;
  if (input.fields.steps !== prompt && input.fields.description !== prompt) return false;
  const title = (task.title ?? "").trim();
  if (!title) return false;
  const expectedTitle = prompt.slice(0, 80).trim();
  return title === expectedTitle || title.startsWith(expectedTitle.slice(0, Math.min(40, expectedTitle.length)));
}

export function adCloneSnapshotFromTask(task: { title?: string; input: TaskInput }): AdCloneSnapshot | undefined {
  if (!isAdCloneTask(task)) return undefined;
  const input = task.input;
  const prompt = (input.creativeDirection ?? String(input.fields.steps ?? input.fields.description ?? "")).trim();
  const videoUrl = (input.referenceVideos ?? []).find((url) => typeof url === "string" && Boolean(url.trim()));
  if (!prompt || !videoUrl) return undefined;
  const images = Object.values(input.images).flat().filter((url) => typeof url === "string" && Boolean(url.trim()));
  return {
    prompt,
    videoUrl,
    ...(input.options.duration ? { duration: input.options.duration } : {}),
    aspect: input.options.aspect,
    ...(input.options.resolution ? { resolution: input.options.resolution } : {}),
    ...(input.modelId ? { modelChannelId: input.modelId } : {}),
    images
  };
}
/** Extract the customer asset id from a stored reference-video download URL. */
export function adCloneAssetIdFromUrl(url: string | undefined): string {
  if (!url) return "";
  const match = /\/assets\/([^/?#]+)\/download(?:[?#]|$)/.exec(url);
  if (!match?.[1]) return "";
  try { return decodeURIComponent(match[1]); } catch { return match[1]; }
}
