/** Maximum characters shown for an inline @ reference chip/menu label. */
export const MENTION_LABEL_MAX_CHARS = 32;

/**
 * Keep a reference label compact enough for inline prompt chips without
 * losing the full name from search, tooltips or serialized @imgN tokens.
 */
export function compactMentionLabel(label: string, fallback = ""): string {
  const normalized = (label || "").replace(/\s+/g, " ").trim() || fallback.replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  if (Array.from(normalized).length <= MENTION_LABEL_MAX_CHARS) return normalized;

  const suffixMatch = /^(.*?)(-\d+)$/.exec(normalized);
  const suffix = suffixMatch?.[2] ?? "";
  const core = Array.from((suffixMatch?.[1] ?? normalized).trim());
  const budget = Math.max(8, MENTION_LABEL_MAX_CHARS - Array.from(suffix).length - 1);
  const slice = core.slice(0, Math.max(1, budget - 1)).join("");
  const boundary = Math.max(slice.lastIndexOf(" "), slice.lastIndexOf("–"), slice.lastIndexOf("—"), slice.lastIndexOf(" - "));
  const cut = boundary >= Math.floor(slice.length * 0.55) ? slice.slice(0, boundary) : slice;
  const base = cut.trimEnd().replace(/[-–—:,;]+$/, "");
  return `${base}…${suffix}`;
}
