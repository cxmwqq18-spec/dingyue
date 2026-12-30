/**
 * Structured Review brief collected before prompt optimization. It is sent as a
 * concise structured input field alongside the user's original prompt; the
 * optimizer still writes one final prompt directly (no local rendering).
 */
export type ReviewUsageMode = "not-shown" | "shown";
export type ReviewUsageSource = "from-bottle" | "pre-placed";
export type ReviewPacing = "natural" | "extra-time";
export type ReviewBeforeAfterMode = "none" | "split-screen" | "sequential";
export type ReviewReferenceDisplay = "facts-only" | "show-exact-cards";
export type ReviewClaimMode = "confirmed-facts" | "personal-feeling" | "none";

export type ReviewBriefForm = {
  usageMode: ReviewUsageMode;
  usageDetails: string;
  usageSource: ReviewUsageSource;
  usagePace: ReviewPacing;
  beforeAfterMode: ReviewBeforeAfterMode;
  beforeAfterDetails: string;
  referenceDisplay: ReviewReferenceDisplay;
  claimMode: ReviewClaimMode;
  claimDetails: string;
};

export type ReviewBriefPayload = {
  usage?: {
    mode: ReviewUsageMode;
    source?: ReviewUsageSource;
    details?: string;
    pace?: ReviewPacing;
  };
  beforeAfter?: { mode: ReviewBeforeAfterMode; details?: string };
  referenceDisplay?: ReviewReferenceDisplay;
  claims?: { mode: ReviewClaimMode; details?: string };
  authenticity?: "natural-ugc";
};

export const EMPTY_REVIEW_BRIEF_FORM: ReviewBriefForm = {
  usageMode: "not-shown",
  usageDetails: "",
  usageSource: "from-bottle",
  usagePace: "natural",
  beforeAfterMode: "none",
  beforeAfterDetails: "",
  referenceDisplay: "facts-only",
  claimMode: "confirmed-facts",
  claimDetails: "",
};

const USAGE_MODES = new Set<ReviewUsageMode>(["not-shown", "shown"]);
const USAGE_SOURCES = new Set<ReviewUsageSource>(["from-bottle", "pre-placed"]);
const PACINGS = new Set<ReviewPacing>(["natural", "extra-time"]);
const BEFORE_AFTER_MODES = new Set<ReviewBeforeAfterMode>(["none", "split-screen", "sequential"]);
const REFERENCE_DISPLAYS = new Set<ReviewReferenceDisplay>(["facts-only", "show-exact-cards"]);
const CLAIM_MODES = new Set<ReviewClaimMode>(["confirmed-facts", "personal-feeling", "none"]);
const MAX_DETAIL_CHARS = 300;

function cleanDetail(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_DETAIL_CHARS) : "";
}

/** Convert the composer form into the optional structured payload sent to the optimizer. */
export function buildReviewBriefPayload(form: ReviewBriefForm | undefined | null): ReviewBriefPayload | undefined {
  if (!form) return undefined;
  const usageMode = USAGE_MODES.has(form.usageMode) ? form.usageMode : "not-shown";
  const usageSource = USAGE_SOURCES.has(form.usageSource) ? form.usageSource : "from-bottle";
  const usagePace = PACINGS.has(form.usagePace) ? form.usagePace : "natural";
  const beforeAfterMode = BEFORE_AFTER_MODES.has(form.beforeAfterMode) ? form.beforeAfterMode : "none";
  const referenceDisplay = REFERENCE_DISPLAYS.has(form.referenceDisplay) ? form.referenceDisplay : "facts-only";
  const claimMode = CLAIM_MODES.has(form.claimMode) ? form.claimMode : "confirmed-facts";
  const usageDetails = usageMode === "shown" ? cleanDetail(form.usageDetails) : "";
  const beforeAfterDetails = beforeAfterMode !== "none" ? cleanDetail(form.beforeAfterDetails) : "";
  const claimDetails = claimMode !== "none" ? cleanDetail(form.claimDetails) : "";
  const hasIntent =
    usageMode === "shown" ||
    beforeAfterMode !== "none" ||
    referenceDisplay !== "facts-only" ||
    claimMode !== "confirmed-facts" ||
    Boolean(claimDetails);
  if (!hasIntent) return undefined;

  const payload: ReviewBriefPayload = { authenticity: "natural-ugc" };
  if (usageMode === "shown") {
    payload.usage = {
      mode: usageMode,
      source: usageSource,
      pace: usagePace,
      ...(usageDetails ? { details: usageDetails } : {}),
    };
  }
  if (beforeAfterMode !== "none") {
    payload.beforeAfter = {
      mode: beforeAfterMode,
      ...(beforeAfterDetails ? { details: beforeAfterDetails } : {}),
    };
  }
  if (referenceDisplay !== "facts-only") payload.referenceDisplay = referenceDisplay;
  if (claimMode !== "confirmed-facts" || claimDetails) {
    payload.claims = { mode: claimMode, ...(claimDetails ? { details: claimDetails } : {}) };
  }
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
  const usageModeRaw = usageRecord.mode ?? "not-shown";
  const beforeAfterModeRaw = beforeAfterRecord.mode ?? "none";
  if (typeof usageModeRaw !== "string" || !USAGE_MODES.has(usageModeRaw as ReviewUsageMode)) throw new Error("review_brief_invalid");
  if (typeof beforeAfterModeRaw !== "string" || !BEFORE_AFTER_MODES.has(beforeAfterModeRaw as ReviewBeforeAfterMode)) throw new Error("review_brief_invalid");
  const usageSourceRaw = usageRecord.source ?? "from-bottle";
  const usagePaceRaw = usageRecord.pace ?? "natural";
  if (typeof usageSourceRaw !== "string" || !USAGE_SOURCES.has(usageSourceRaw as ReviewUsageSource)) throw new Error("review_brief_invalid");
  if (typeof usagePaceRaw !== "string" || !PACINGS.has(usagePaceRaw as ReviewPacing)) throw new Error("review_brief_invalid");
  const referenceDisplayRaw = record.referenceDisplay ?? "facts-only";
  if (typeof referenceDisplayRaw !== "string" || !REFERENCE_DISPLAYS.has(referenceDisplayRaw as ReviewReferenceDisplay)) throw new Error("review_brief_invalid");
  const rawClaims = record.claims;
  if (rawClaims !== undefined && (typeof rawClaims !== "object" || rawClaims === null || Array.isArray(rawClaims))) throw new Error("review_brief_invalid");
  const claimsRecord = (rawClaims as Record<string, unknown> | undefined) ?? {};
  const claimModeRaw = claimsRecord.mode ?? "confirmed-facts";
  if (typeof claimModeRaw !== "string" || !CLAIM_MODES.has(claimModeRaw as ReviewClaimMode)) throw new Error("review_brief_invalid");
  for (const [label, value] of [["usage details", usageRecord.details], ["beforeAfter details", beforeAfterRecord.details], ["claim details", claimsRecord.details]] as const) {
    if (value !== undefined && (typeof value !== "string" || value.length > MAX_DETAIL_CHARS)) throw new Error(`review_brief_invalid_${label}`);
  }
  const authenticity = record.authenticity;
  if (authenticity !== undefined && authenticity !== "natural-ugc") throw new Error("review_brief_invalid");
  const usageMode = usageModeRaw as ReviewUsageMode;
  const beforeAfterMode = beforeAfterModeRaw as ReviewBeforeAfterMode;
  const claimMode = claimModeRaw as ReviewClaimMode;
  const usageDetails = usageMode === "shown" ? cleanDetail(usageRecord.details) : "";
  const beforeAfterDetails = beforeAfterMode !== "none" ? cleanDetail(beforeAfterRecord.details) : "";
  const claimDetails = claimMode !== "none" ? cleanDetail(claimsRecord.details) : "";
  const payload: ReviewBriefPayload = {};
  if (usageMode === "shown") {
    payload.usage = {
      mode: usageMode,
      source: usageSourceRaw as ReviewUsageSource,
      pace: usagePaceRaw as ReviewPacing,
      ...(usageDetails ? { details: usageDetails } : {}),
    };
  }
  if (beforeAfterMode !== "none") {
    payload.beforeAfter = { mode: beforeAfterMode, ...(beforeAfterDetails ? { details: beforeAfterDetails } : {}) };
  }
  if (referenceDisplayRaw !== "facts-only") payload.referenceDisplay = referenceDisplayRaw as ReviewReferenceDisplay;
  if (claimMode !== "confirmed-facts" || claimDetails) {
    payload.claims = { mode: claimMode, ...(claimDetails ? { details: claimDetails } : {}) };
  }
  if (authenticity === "natural-ugc" || Object.keys(payload).length) payload.authenticity = "natural-ugc";
  return Object.keys(payload).length ? payload : undefined;
}

/**
 * Deterministic pre-generation conflict notes derived from structured intent
 * versus stale conflicting source instructions. They are sent as explicit
 * resolution guidance to the model, not rendered into the final prompt.
 */
export function reviewBriefConflictNotes(
  brief: ReviewBriefPayload | undefined,
  sourcePrompt: string,
  durationSeconds: number,
): string[] {
  if (!brief) return [];
  const notes: string[] = [];
  const source = sourcePrompt.toLowerCase();
  if (brief.usage?.mode === "shown") {
    if (brief.usage.source === "pre-placed") {
      notes.push("Structured brief says the tablet/item is already placed on the table before recording: keep the bottle closed, do not show an opening/dispensing action for it, and state the tablet is already out.");
      if (/(open|twist|uncap|remove the cap|打开|拧开|开盖)/i.test(source)) {
        notes.push("Conflict resolved: the source mentions opening, but structured usage.source=pre-placed wins; keep the bottle closed and use the pre-placed item.");
      }
    } else if (/(do not open|never open|keep it closed|closed bottle|keep the cap|不要打开|不打开|保持关闭|瓶盖不要)/i.test(source)) {
      notes.push("Conflict resolved: structured usage.source=from-bottle wins over stale 'do not open' wording; show opening/dispensing from the bottle, then keep the removed cap out of all later Cuts.");
    }
    if (durationSeconds <= 15) {
      notes.push("The requested use/eating action needs enough screen time: assign the consumption Cut at least ~4 seconds (or split across adjacent Cuts); never cram opening, tablet-to-mouth, water sip and swallow into under 3 seconds.");
    }
    if (brief.usage.pace === "extra-time") {
      notes.push("Structured pacing=extra-time: give the use/swallow Cuts extra screen time and keep non-action Cuts brief.");
    }
    if (brief.usage.source === "from-bottle" && brief.beforeAfter?.mode && brief.claims?.mode === "none") {
      notes.push("Before/after visuals are illustrative only because claims.mode=none; do not state a verified weight-loss or medical outcome.");
    }
  }
  if (brief.referenceDisplay === "show-exact-cards") {
    notes.push("Structured brief override: show @img3/@img4/@img5 only as unmodified exact cards under the skill's exact-card layout. Use a full-frame exact-card canvas: card at maximum full width in the upper area at original aspect ratio, original card background color/gradient extended to frame edges (no kitchen background around the card), card colors/background flat and exact (no tint, recolor, color grade, grain, blur, relight, border or shadow; live-action UGC light/grain applies only to live footage and presenter inset). Any bottom-right presenter inset must sit entirely below the card's actual bottom edge in a reserved clear safe area with zero overlap, maximum 24% frame width, maximum 28% frame height, 4% margin, at least 8% frame-height gap, fixed size/position across card Cuts, matching live-action kitchen light. Never use picture-in-picture over the card; if no clear safe area, use stacked split-screen or full-frame card with voiceover only. State the full layout once in the first card Cut, a short 'same full-frame exact-card zero-overlap layout' phrase later, and consolidated prohibitions in Avoid; this overrides generic 'never show facts-only images' wording.");
  }
  if (brief.beforeAfter?.mode && brief.beforeAfter.mode !== "none") {
    if (brief.claims?.mode === "none") {
      notes.push("Before/after visual change is requested without a claim: keep it illustrative and avoid outcome claims.");
    } else if (brief.claims?.mode !== "personal-feeling" && !brief.claims?.details) {
      notes.push("Do not invent weight-loss figures, timeframes or medical outcomes; use only confirmed facts supplied in the brief/source.");
    }
  }
  if (brief.claims?.mode === "personal-feeling") {
    notes.push("Phrase the after-use feeling as a subjective first-person impression only, never as a guaranteed, medical or weight-loss outcome.");
  } else if (brief.claims?.mode === "none") {
    notes.push("Do not add after-use efficacy or outcome claims; keep only the requested visual action.");
  }
  return notes;
}
