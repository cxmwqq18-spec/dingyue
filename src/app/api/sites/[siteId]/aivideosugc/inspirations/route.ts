import type { NextRequest } from "next/server";
import { assertWorkspaceSite } from "@/lib/aidreamcapes-workspace/store";
import { workspaceResponse, workspaceFailure } from "@/lib/aidreamcapes-workspace/api";
import { getWorkspaceInspirationPage } from "@/lib/aidreamcapes-workspace/inspirations-page.server";
export const dynamic = "force-dynamic";

// Public example gallery used by the workspace's embedded Inspiration tab.
// Same relational source as the embedded /app/create/inspirations gallery.
// Short server-side cache: the inspiration page is read-only and identical for
// every customer of a site, so a 60s cache removes repeated render work.
const inspirationCache = new Map<string, { expiresAt: number; value: unknown }>();
const INSPIRATION_CACHE_TTL_MS = 60_000;

export async function GET(_request: NextRequest, { params }: { params: Promise<{ siteId: string }> }) {
  try {
    const { siteId } = await params;
    assertWorkspaceSite(siteId);
    const query = new URL(_request.url).searchParams;
    const basePath = query.get("basePath") ?? "";
    if (!["", "/site/aidreamcapes", "/site/aivideosugc"].includes(basePath)) return workspaceResponse({ error: "Invalid base path" }, 400);
    const cacheKey = [siteId, basePath, query.get("offset") ?? "0", query.get("kind") ?? "", query.get("category") ?? "", query.get("q") ?? ""].join("|");
    const cached = inspirationCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return workspaceResponse(cached.value);
    const value = await getWorkspaceInspirationPage({
      offset: Number(query.get("offset") ?? 0), kind: query.get("kind") ?? undefined,
      category: query.get("category") ?? undefined, q: query.get("q") ?? undefined, basePath
    });
    inspirationCache.set(cacheKey, { expiresAt: Date.now() + INSPIRATION_CACHE_TTL_MS, value });
    if (inspirationCache.size > 200) {
      const now = Date.now();
      for (const [key, entry] of inspirationCache) if (entry.expiresAt <= now) inspirationCache.delete(key);
    }
    return workspaceResponse(value);
  } catch (error) {
    return workspaceFailure(error);
  }
}
