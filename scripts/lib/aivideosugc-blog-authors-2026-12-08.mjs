// AIVideosUGC blog author archive — shared constants — 2026-12-08.
//
// The author roster is explicit and reviewed. Person authors are matched to the
// About Us team by name; the two organisation bylines already printed on the
// article pages get their own archives. Copy reused here is already public on
// /about-us; nothing internal belongs in these strings.

export const APPLY_DATE = "2026-12-08";
export const APPLY_DATETIME = "2026-12-08T00:00:00Z";
export const ORIGIN = "https://www.aivideosugc.com";
export const SITE_ID = "site_aidreamcapes";

export const AUTHOR_DIRECTORY_COPY = {
  title: "Browse by author",
  lead: "Every guide and tutorial on this blog, grouped by the person or team that wrote it."
};

/**
 * Organisation bylines. `aliases` are matched after normalising to lowercase
 * letters and digits only, so "AIVIDEOSUGC", "AIVideosUGC" and
 * "AIVideosUGC · Industry Guide" all land on the same archive.
 */
export const ORG_AUTHORS = [
  {
    slug: "aivideosugc",
    name: "AIVideosUGC",
    role: "Editorial team",
    aliases: ["AIVideosUGC", "AIVIDEOSUGC"],
    bioSource: "overview",
    profileHref: "/about-us"
  },
  {
    slug: "blydeyus-inc",
    name: "BLYDEYUS INC",
    role: "Operating company",
    aliases: ["BLYDEYUS INC", "BLYDey INC", "BLYDEY INC"],
    // Reused from the About Us company overview: AIVideosUGC is an online
    // service operated by BLYDEY INC.
    bio: "AIVideosUGC is an online service operated by BLYDEY INC. The company handles platform operations, support, and service delivery for the workspace.",
    profileHref: "/about-us#team"
  }
];

/** Lowercase, punctuation-free key used to match display names to one author. */
export function authorAliasKey(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export function blogAuthorSlug(value) {
  const key = String(value ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return key || "editorial";
}

export function plainText(value) {
  return String(value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
