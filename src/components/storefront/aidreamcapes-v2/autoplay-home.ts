/** Homepage-only playback scope. Non-home pages keep the poster-first rule. */

/**
 * The storefront root is `/` in host mode and `/site/<siteId>` in path mode
 * (local development and previews). Treat both as the homepage so local
 * verification matches the public host.
 */
export function isHomepagePathname(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return path === "/" || /^\/site\/[^/]+$/.test(path);
}

export function isHomepagePath(): boolean {
  return typeof window !== "undefined" && isHomepagePathname(window.location.pathname);
}
