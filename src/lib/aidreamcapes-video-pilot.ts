import pilot from "./aidreamcapes-video-pilot-2026-11-30.json";

const OLD_PATH_TO_NEW_PATH = new Map<string, string>(Object.entries(pilot.redirects));

/** Migrated video detail addresses. */
export const AIDREAMCAPES_VIDEO_PILOT_OLD_DETAIL_PATHS = new Set<string>(OLD_PATH_TO_NEW_PATH.keys());
/** Permanently retired video detail/watch addresses; these must answer 410. */
export const AIDREAMCAPES_VIDEO_RETIRED_PATHS = new Set<string>(Array.isArray(pilot.retired) ? pilot.retired : []);

/**
 * Public detail link for a migrated video. The old detail route still exists
 * for the internal rewrite, but public navigation points at the final
 * title-based industry address so the permanent redirect is only for legacy
 * inbound links.
 */
export function aidreamcapesVideoPilotDetailHref(kind: "photo" | "video", slug: string | undefined): string | undefined {
  if (kind !== "video" || !slug) return undefined;
  return OLD_PATH_TO_NEW_PATH.get(`/ai-video-generation/${slug}`);
}

const PUBLIC_TITLES = new Map<string, string>(Object.entries(pilot.publicTitles ?? {}));

/** Reviewed visible-title copy for the remediation batch. */
export function aidreamcapesVideoRemediationTitle(slug: string | undefined): string | undefined {
  return slug ? PUBLIC_TITLES.get(slug) : undefined;
}

/** Map an already-built legacy detail path (used when a card has no slug field). */
export function aidreamcapesVideoPilotLegacyHref(path: string | undefined): string | undefined {
  return path ? OLD_PATH_TO_NEW_PATH.get(path) : undefined;
}
