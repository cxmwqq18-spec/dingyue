import { serveAidreamcapesChildSitemap, serveAidreamcapesChildSitemapHead } from "@/lib/aidreamcapes-sitemap-route";
import type { AidreamcapesSitemapKey } from "@/lib/aidreamcapes-sitemap";

export const dynamic = "force-dynamic";

const KEY: AidreamcapesSitemapKey = "category";

export async function GET(request: Request): Promise<Response> {
  return serveAidreamcapesChildSitemap(request, KEY);
}

export async function HEAD(request: Request): Promise<Response> {
  return serveAidreamcapesChildSitemapHead(request, KEY);
}
