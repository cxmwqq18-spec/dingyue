import pilot from "./aidreamcapes-video-pilot-2026-11-30.json";

const OLD_PATH_TO_NEW_PATH = new Map<string, string>(Object.entries(pilot.redirects));

/** Old detail addresses in the temporary 20-page pilot. */
export const AIDREAMCAPES_VIDEO_PILOT_OLD_DETAIL_PATHS = new Set<string>(OLD_PATH_TO_NEW_PATH.keys());

/**
 * Public card/detail link for a pilot video. The old detail route still exists
 * for the internal rewrite, but public navigation points at the primary
 * industry address so the permanent redirect is only for inbound legacy links.
 */
export function aidreamcapesVideoPilotDetailHref(kind: "photo" | "video", slug: string | undefined): string | undefined {
  if (kind !== "video" || !slug) return undefined;
  return OLD_PATH_TO_NEW_PATH.get(`/ai-video-generation/${slug}`);
}

/** Map an already-built legacy detail path (used when a card has no slug field). */
export function aidreamcapesVideoPilotLegacyHref(path: string | undefined): string | undefined {
  return path ? OLD_PATH_TO_NEW_PATH.get(path) : undefined;
}
