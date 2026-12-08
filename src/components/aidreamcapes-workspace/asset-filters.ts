import type { ActorAsset } from "@/lib/aidreamcapes-workspace/types";
import type { ThemeRuntimeAsset } from "@/lib/types";

/** Lower-cased file basenames of every built-in presenter portrait. */
export function presenterPortraitNames(actors: ActorAsset[]): Set<string> {
  const names = new Set<string>();
  for (const actor of actors) {
    for (const url of [actor.imageUrl, actor.portraitFallbackUrl]) {
      if (!url) continue;
      const name = url.split(/[?#]/)[0].split("/").pop() ?? "";
      const base = name.replace(/\.[a-z0-9]{2,5}$/i, "").toLowerCase();
      if (base) names.add(base);
    }
  }
  return names;
}

/**
 * Seeded demo imagery that ships with the workspace (presenter cards, scene
 * stills and their responsive variants). It is reference material, not the
 * customer's own upload, so it stays out of the Assets library.
 */
const SEED_ASSET_LABEL_PATTERNS: RegExp[] = [
  /^ac1-actor-card-/,                                   // generated presenter cards
  /-r\d+-\d+$/,                                         // responsive variant suffix (-r1-640)
  /^(?:indoor|outdoor|studio|terrace|home|office|beach|street|cafe)-\d+$/ // seeded scene stills
];

/**
 * Uploads that should not appear in the customer's own library:
 * - copies of a built-in presenter portrait (system imagery),
 * - seeded demo imagery (see patterns above), and
 * - rows whose preview cannot be read (legacy seed rows without a file).
 */
export function isSystemOrUnreadableAsset(asset: ThemeRuntimeAsset, portraitNames: Set<string>): boolean {
  if (asset.previewStatus === "loading") return true;
  const label = (asset.label || "").toLowerCase().replace(/\.[a-z0-9]{2,5}$/i, "").trim();
  if (!label) return false;
  for (const name of portraitNames) {
    if (label === name || label.startsWith(`${name}-`)) return true;
  }
  return SEED_ASSET_LABEL_PATTERNS.some((pattern) => pattern.test(label));
}
