/**
 * Structured Review brief collected before prompt optimization. It is sent as a
 * concise structured input field alongside the user's original prompt; the
 * optimizer still writes one final prompt directly (no local rendering).
 */
export type ReviewUsageMode = "not-shown" | "shown";
export type ReviewBeforeAfterMode = "none" | "split-screen" | "sequential";

export type ReviewBriefForm = {
  usageMode: ReviewUsageMode;
  usageDetails: string;
  beforeAfterMode: ReviewBeforeAfterMode;
  beforeAfterDetails: string;
};

export type ReviewBriefPayload = {
  usage?: { mode: ReviewUsageMode; details?: string };
  beforeAfter?: { mode: ReviewBeforeAfterMode; details?: string };
  authenticity?: "natural-ugc";
};

export const EMPTY_REVIEW_BRIEF_FORM: ReviewBriefForm = {
  usageMode: "not-shown",
  usageDetails: "",
  beforeAfterMode: "none",
  beforeAfterDetails: "",
};

const USAGE_MODES = new Set<ReviewUsageMode>(["not-shown", "shown"]);
const BEFORE_AFTER_MODES = new Set<ReviewBeforeAfterMode>(["none", "split-screen", "sequential"]);
const MAX_DETAIL_CHARS = 300;

function cleanDetail(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_DETAIL_CHARS) : "";
}

/** Convert the composer form into the optional structured payload sent to the optimizer. */
export function buildReviewBriefPayload(form: ReviewBriefForm | undefined | null): ReviewBriefPayload | undefined {
  if (!form) return undefined;
  const usageMode = USAGE_MODES.has(form.usageMode) ? form.usageMode : "not-shown";
  const beforeAfterMode = BEFORE_AFTER_MODES.has(form.beforeAfterMode) ? form.beforeAfterMode : "none";
  const usageDetails = usageMode === "shown" ? cleanDetail(form.usageDetails) : "";
  const beforeAfterDetails = beforeAfterMode !== "none" ? cleanDetail(form.beforeAfterDetails) : "";
  if (usageMode !== "shown" && beforeAfterMode === "none") return undefined;
  const payload: ReviewBriefPayload = { authenticity: "natural-ugc" };
  payload.usage = { mode: usageMode, ...(usageDetails ? { details: usageDetails } : {}) };
  payload.beforeAfter = { mode: beforeAfterMode, ...(beforeAfterDetails ? { details: beforeAfterDetails } : {}) };
  return payload;
}

/** Server-side normalization of the optional structured review brief. */
export function normalizeReviewBriefPayload(raw: unknown): ReviewBriefPayload | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "object" || Array.isArray(raw)) throw new Error("review_brief_invalid");
  const record = raw as Record<string, unknown>;
  const rawUsage = record.usage;
  const rawBeforeAfter = record.beforeAfter;
  if (rawUsage !== undefined && (typeof rawUsage !== "object" || rawUsage === null || Array.isArray(rawUsage))) throw new Error("review_brief_invalid");
  if (rawBeforeAfter !== undefined && (typeof rawBeforeAfter !== "object" || rawBeforeAfter === null || Array.isArray(rawBeforeAfter))) throw new Error("review_brief_invalid");
  const usageRecord = (rawUsage as Record<string, unknown> | undefined) ?? {};
  const beforeAfterRecord = (rawBeforeAfter as Record<string, unknown> | undefined) ?? {};
  const usageModeRaw = usageRecord.mode;
  const beforeAfterModeRaw = beforeAfterRecord.mode;
  const usageMode = usageModeRaw === undefined ? "not-shown" : usageModeRaw;
  const beforeAfterMode = beforeAfterModeRaw === undefined ? "none" : beforeAfterModeRaw;
  if (typeof usageMode !== "string" || !USAGE_MODES.has(usageMode as ReviewUsageMode)) throw new Error("review_brief_invalid");
  if (typeof beforeAfterMode !== "string" || !BEFORE_AFTER_MODES.has(beforeAfterMode as ReviewBeforeAfterMode)) throw new Error("review_brief_invalid");
  const usageDetailsRaw = usageRecord.details;
  const beforeAfterDetailsRaw = beforeAfterRecord.details;
  if (usageDetailsRaw !== undefined && (typeof usageDetailsRaw !== "string" || usageDetailsRaw.length > MAX_DETAIL_CHARS)) throw new Error("review_brief_invalid");
  if (beforeAfterDetailsRaw !== undefined && (typeof beforeAfterDetailsRaw !== "string" || beforeAfterDetailsRaw.length > MAX_DETAIL_CHARS)) throw new Error("review_brief_invalid");
  const usageDetails = cleanDetail(usageDetailsRaw);
  const beforeAfterDetails = cleanDetail(beforeAfterDetailsRaw);
  const authenticity = record.authenticity;
  if (authenticity !== undefined && authenticity !== "natural-ugc") throw new Error("review_brief_invalid");
  const payload: ReviewBriefPayload = {
    usage: { mode: usageMode as ReviewUsageMode, ...(usageDetails ? { details: usageDetails } : {}) },
    beforeAfter: { mode: beforeAfterMode as ReviewBeforeAfterMode, ...(beforeAfterDetails ? { details: beforeAfterDetails } : {}) },
    ...(authenticity === "natural-ugc" ? { authenticity } : {}),
  };
  return payload;
}
