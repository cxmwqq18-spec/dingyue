import { serveAidreamcapesChildSitemap, serveAidreamcapesChildSitemapHead } from "@/lib/aidreamcapes-sitemap-route";
import type { AidreamcapesSitemapKey } from "@/lib/aidreamcapes-sitemap";

export const dynamic = "force-dynamic";

const KEY: AidreamcapesSitemapKey = "category";

type RouteParams = Promise<{ siteSlug: string }>;

export async function GET(request: Request, { params }: { params: RouteParams }): Promise<Response> {
  const { siteSlug } = await params;
  return serveAidreamcapesChildSitemap(request, KEY, siteSlug);
}

export async function HEAD(request: Request, { params }: { params: RouteParams }): Promise<Response> {
  const { siteSlug } = await params;
  return serveAidreamcapesChildSitemapHead(request, KEY, siteSlug);
}
