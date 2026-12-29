/**
 * Helpers for reopening an existing prompt-optimization result instead of
 * launching a duplicate model run when the composer already contains an
 * optimized prompt. Context metadata is stored on new optimizer batches and is
 * optional for legacy localStorage history.
 */
export type OptimizerHistoryContext = {
  medium: "video" | "image";
  videoTypeId?: string;
  skillSlug?: string;
  operationSlug?: string;
  durationSeconds?: number;
  aspectRatio?: string;
  resolution?: string;
  workflowSlug?: string;
  referenceUrls?: string[];
};

export type OptimizerHistoryBatchLike = {
  variants: Array<{ prompt: string }>;
  context?: OptimizerHistoryContext;
};

/** Prompts are compared exactly after harmless newline/outer-whitespace normalization. */
export function normalizeOptimizerPromptForMatch(value: string): string {
  return String(value ?? "").replace(/\r\n?/g, "\n").trim();
}

export function parseOptimizerHistoryContext(value: unknown): OptimizerHistoryContext | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const medium = record.medium === "video" || record.medium === "image" ? record.medium : undefined;
  if (!medium) return undefined;
  const text = (input: unknown, max: number): string | undefined => {
    if (typeof input !== "string") return undefined;
    const cleaned = input.trim();
    return cleaned ? cleaned.slice(0, max) : undefined;
  };
  const videoTypeId = text(record.videoTypeId, 80);
  const skillSlug = text(record.skillSlug, 120);
  const operationSlug = text(record.operationSlug, 120);
  const aspectRatio = text(record.aspectRatio, 32);
  const resolution = text(record.resolution, 32);
  const workflowSlug = text(record.workflowSlug, 120);
  const durationSeconds = typeof record.durationSeconds === "number" && Number.isFinite(record.durationSeconds) && record.durationSeconds > 0
    ? Math.round(record.durationSeconds)
    : undefined;
  const referenceUrls = Array.isArray(record.referenceUrls)
    ? record.referenceUrls
        .filter((url): url is string => typeof url === "string" && url.length > 0 && url.length <= 2048)
        .slice(0, 24)
    : undefined;
  return {
    medium,
    ...(videoTypeId ? { videoTypeId } : {}),
    ...(skillSlug ? { skillSlug } : {}),
    ...(operationSlug ? { operationSlug } : {}),
    ...(durationSeconds !== undefined ? { durationSeconds } : {}),
    ...(aspectRatio ? { aspectRatio } : {}),
    ...(resolution ? { resolution } : {}),
    ...(workflowSlug ? { workflowSlug } : {}),
    ...(referenceUrls ? { referenceUrls } : {})
  };
}

/**
 * Legacy history has no context and remains matchable by exact prompt text.
 * New history requires the locked style/workflow/parameter/reference snapshot
 * to match so a style or photo change starts a fresh optimization.
 */
export function optimizerContextsMatch(saved: OptimizerHistoryContext | undefined, current: OptimizerHistoryContext): boolean {
  if (!saved) return true;
  if (saved.medium !== current.medium) return false;
  const matchesOptional = (left: string | number | undefined, right: string | number | undefined) => left === undefined || left === right;
  if (!matchesOptional(saved.videoTypeId, current.videoTypeId)) return false;
  if (!matchesOptional(saved.skillSlug, current.skillSlug)) return false;
  if (!matchesOptional(saved.operationSlug, current.operationSlug)) return false;
  if (!matchesOptional(saved.durationSeconds, current.durationSeconds)) return false;
  if (!matchesOptional(saved.aspectRatio, current.aspectRatio)) return false;
  if (!matchesOptional(saved.resolution, current.resolution)) return false;
  if (!matchesOptional(saved.workflowSlug, current.workflowSlug)) return false;
  if (saved.referenceUrls !== undefined) {
    const currentUrls = current.referenceUrls ?? [];
    if (saved.referenceUrls.length !== currentUrls.length) return false;
    if (saved.referenceUrls.some((url, index) => url !== currentUrls[index])) return false;
  }
  return true;
}

export function findOptimizerPromptMatch<T extends OptimizerHistoryBatchLike>(
  batches: T[],
  prompt: string,
  currentContext: OptimizerHistoryContext
): { batchIndex: number; variantIndex: number } | undefined {
  const normalized = normalizeOptimizerPromptForMatch(prompt);
  if (!normalized) return undefined;
  for (let batchIndex = batches.length - 1; batchIndex >= 0; batchIndex -= 1) {
    const batch = batches[batchIndex];
    if (!batch || !optimizerContextsMatch(batch.context, currentContext)) continue;
    const variantIndex = batch.variants.findIndex((variant) => normalizeOptimizerPromptForMatch(variant.prompt) === normalized);
    if (variantIndex >= 0) return { batchIndex, variantIndex };
  }
  return undefined;
}
