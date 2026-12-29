/** Maximum characters shown for a reference file/name portion in @ chips and menus. */
export const MENTION_LABEL_MAX_CHARS = 16;

export type MentionDisplayLabel = {
  /** Canonical token shown first: @img2, @vid1, @aud1. */
  token: string;
  /** Compact file/name portion, or empty when the reference has no distinct name. */
  shortName: string;
  /** Resource name as supplied by the picker/upload (untruncated). */
  fullName: string;
  /** Inline chip/menu text: `@img2 · Phenylmine…` or just `@img2`. */
  text: string;
  /** Hover tooltip text containing the full resource name. */
  title: string;
};

/**
 * Build the hybrid reference label used by the prompt editor: the canonical
 * `@imgN` token stays visible, followed by a compact file/name label. Long
 * names are ellipsized, while `title` keeps the full name for hover tooltips.
 */
export function mentionDisplayLabel(token: string, label: string, fallback = ""): MentionDisplayLabel {
  const normalizedToken = token.startsWith("@") ? token.trim() : `@${token.trim()}`;
  const tokenBare = normalizedToken.slice(1);
  const fallbackLabel = (fallback || "").replace(/\s+/g, " ").trim() || tokenBare;
  const fullName = (label || "").replace(/\s+/g, " ").trim() || fallbackLabel;
  const comparable = fullName.toLowerCase();
  const isTokenOnly = comparable === normalizedToken.toLowerCase()
    || comparable === tokenBare.toLowerCase()
    || comparable === fallbackLabel.toLowerCase();
  if (isTokenOnly) {
    return { token: normalizedToken, shortName: "", fullName, text: normalizedToken, title: normalizedToken };
  }
  const shortName = compactMentionLabel(fullName, fallbackLabel);
  return {
    token: normalizedToken,
    shortName,
    fullName,
    text: `${normalizedToken} · ${shortName}`,
    title: `${normalizedToken} · ${fullName}`
  };
}

/**
 * Product URL imports store their image under a UUID-prefixed `*-product-link`
 * filename. Those assets should display the unified @imgN token instead of the
 * storage filename in mention chips and menus.
 */
export function isUrlImportedProductImage(url: string): boolean {
  const rawPath = (url || "").split(/[?#]/)[0];
  let path = rawPath;
  try {
    path = decodeURIComponent(rawPath);
  } catch { /* Use the raw path when it contains malformed escapes. */ }
  return /(?:^|\/)[^/]*-product-link\.[a-z0-9]{2,5}$/i.test(path);
}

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
