/** Homepage-only playback scope. Non-home pages keep the poster-first rule. */
export function isHomepagePath(): boolean {
  return typeof window !== "undefined" && window.location.pathname === "/";
}
