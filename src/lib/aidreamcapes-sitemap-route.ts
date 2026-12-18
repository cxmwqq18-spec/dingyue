import { getStorefrontSitemapPayloadForHost } from "@/lib/seo-indexing";
import { sitemapXml } from "@/lib/sitemap-xml";
import {
  AIDREAMCAPES_SITEMAP_SITE_ID,
  splitAidreamcapesSitemapEntries,
  type AidreamcapesSitemapKey
} from "@/lib/aidreamcapes-sitemap";

const SITEMAP_CACHE_CONTROL = "public, max-age=300, s-maxage=900, stale-while-revalidate=86400";
const SITEMAP_CDN_CACHE_CONTROL = "public, s-maxage=900, stale-while-revalidate=86400";

export const AIDREAMCAPES_PATH_SITE_HOSTS: Record<string, string> = {
  aidreamshoots: "aidreamshoots.eu",
  "aidreamshoots-eu": "aidreamshoots.eu",
  "aidreamcapes-eu": "aidreamcapes.eu",
  aidreamcapes: "www.aivideosugc.com",
  mydreamshoots: "mydreamshoots.com",
  grownstride: "grownstride.com"
};

function hostHeaderValue(request: Request, name: string): string {
  return String(request.headers.get(name) ?? "").split(",")[0].trim().toLowerCase();
}

function isNonProductionHost(value: string): boolean {
  const normalized = value.split(":")[0];
  return /^(?:localhost|127\.0\.0\.1|\[::1\])$/i.test(normalized)
    || /(?:^|\.)(?:localhost)$/i.test(normalized)
    || /(?:^|[.-])(staging|preview)(?:[.-]|$)/i.test(normalized);
}

function unavailableResponse(localOrStaging: boolean): Response {
  return new Response("Sitemap temporarily unavailable\n", {
    status: 503,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "retry-after": "60",
      "vary": "Host, X-Forwarded-Host",
      ...(localOrStaging ? { "x-robots-tag": "noindex, nofollow" } : {})
    }
  });
}

function childSitemapHeaders(localOrStaging: boolean): HeadersInit {
  return {
    "content-type": "application/xml; charset=utf-8",
    "cache-control": SITEMAP_CACHE_CONTROL,
    "cdn-cache-control": SITEMAP_CDN_CACHE_CONTROL,
    "cloudflare-cdn-cache-control": SITEMAP_CDN_CACHE_CONTROL,
    "vary": "Host, X-Forwarded-Host",
    ...(localOrStaging ? { "x-robots-tag": "noindex, nofollow" } : {})
  };
}

/** Serve one Aidreamcapes child sitemap. Host routes omit `siteSlug`; path-mode
 * routes pass the slug so `/site/aidreamcapes/sitemap-*.xml` works locally. */
export async function serveAidreamcapesChildSitemap(
  request: Request,
  key: AidreamcapesSitemapKey,
  siteSlug?: string
): Promise<Response> {
  let hostCandidates: Array<string | null>;
  let localOrStaging: boolean;
  if (siteSlug !== undefined) {
    const normalizedSlug = siteSlug.toLowerCase();
    if (normalizedSlug !== "aidreamcapes") return new Response("Not found\n", { status: 404 });
    hostCandidates = [AIDREAMCAPES_PATH_SITE_HOSTS[normalizedSlug]];
    const requestHosts = [
      hostHeaderValue(request, "x-forwarded-host"),
      hostHeaderValue(request, "host")
    ].filter(Boolean);
    localOrStaging = requestHosts.length > 0 && requestHosts.every(isNonProductionHost);
  } else {
    const forwardedHost = request.headers.get("x-forwarded-host");
    const host = request.headers.get("host");
    hostCandidates = [forwardedHost, host];
    localOrStaging = [forwardedHost, host].some((value) => value ? isNonProductionHost(String(value).split(",")[0]?.trim().toLowerCase()) : false);
  }
  const payload = await getStorefrontSitemapPayloadForHost(hostCandidates);
  if (!payload.resolved) return unavailableResponse(localOrStaging);
  if (payload.siteId !== AIDREAMCAPES_SITEMAP_SITE_ID) return new Response("Not found\n", { status: 404 });
  const entries = splitAidreamcapesSitemapEntries(payload.entries)[key] ?? [];
  // Google ignores changefreq and priority; Aidreamcapes stops publishing them.
  const shedEntries = entries.map((entry) => {
    const next = { ...entry };
    delete next.changefreq;
    delete next.priority;
    return next;
  });
  return new Response(sitemapXml(shedEntries), { headers: childSitemapHeaders(localOrStaging) });
}

export async function serveAidreamcapesChildSitemapHead(
  request: Request,
  key: AidreamcapesSitemapKey,
  siteSlug?: string
): Promise<Response> {
  const response = await serveAidreamcapesChildSitemap(request, key, siteSlug);
  return new Response(null, { status: response.status, headers: response.headers });
}
