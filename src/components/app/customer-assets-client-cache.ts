"use client";

import type { ThemeRuntimeAsset } from "@/lib/types";

type AssetRoleQuery = ThemeRuntimeAsset["role"] | "all" | "workspace-gallery" | "source-picker";

type AssetCacheEntry = {
  expiresAt: number;
  promise: Promise<ThemeRuntimeAsset[]>;
};

const assetCache = new Map<string, AssetCacheEntry>();
const ASSET_CACHE_TTL_MS = 8_000;

function cacheKey(siteId: string, customerId: string, limit: number) {
  return `${siteId}:${customerId}:all:${limit}`;
}

function roleCacheKey(siteId: string, customerId: string, role: AssetRoleQuery, limit: number) {
  return `${siteId}:${customerId}:${role}:${limit}`;
}

export function invalidateCustomerAssets(siteId: string, customerId: string) {
  const prefix = `${siteId}:${customerId}:`;
  for (const key of assetCache.keys()) {
    if (key.startsWith(prefix)) assetCache.delete(key);
  }
  for (const key of pageCache.keys()) {
    if (key.startsWith(prefix)) pageCache.delete(key);
  }
}

export type CustomerAssetLoadOptions = { kind?: "image" | "video" | "audio" };

export function loadCustomerAssets(siteId: string, customerId: string, limit = 100, role: AssetRoleQuery = "all", options: CustomerAssetLoadOptions = {}): Promise<ThemeRuntimeAsset[]> {
  const kind = options.kind;
  const key = `${role === "all" ? cacheKey(siteId, customerId, limit) : roleCacheKey(siteId, customerId, role, limit)}:${kind ?? "any"}`;
  const now = Date.now();
  const cached = assetCache.get(key);
  if (cached && cached.expiresAt > now) return cached.promise;

  const roleParam = role === "all" ? "" : `&role=${encodeURIComponent(role)}`;
  const kindParam = kind ? `&kind=${kind}` : "";
  const promise = fetch(`/api/sites/${siteId}/customers/${customerId}/assets?limit=${limit}${roleParam}${kindParam}`, { credentials: "same-origin" })
    .then(async (response) => {
      const result = (await response.json().catch(() => ({}))) as { assets?: ThemeRuntimeAsset[] };
      if (!response.ok || !Array.isArray(result.assets)) return [];
      return result.assets;
    })
    .catch(() => []);

  assetCache.set(key, { expiresAt: now + ASSET_CACHE_TTL_MS, promise });
  return promise;
}

export type CustomerAssetPageOptions = {
  kind?: "image" | "video" | "audio";
  limit?: number;
  cursor?: string;
  tag?: string;
  q?: string;
  /** Ask the server for the customer's distinct tags (first page only). */
  withTags?: boolean;
};

export type CustomerAssetPage = { assets: ThemeRuntimeAsset[]; nextCursor?: string; tags?: string[] };

// First-page cache used by the composer's media picker. Opening the dialog
// should show thumbnails immediately when the page was prefetched on idle.
const pageCache = new Map<string, { expiresAt: number; promise: Promise<CustomerAssetPage> }>();
const PAGE_CACHE_TTL_MS = 30_000;

function firstPageKey(siteId: string, customerId: string, options: CustomerAssetPageOptions): string | undefined {
  if (options.cursor || options.tag || options.q) return undefined;
  return `${siteId}:${customerId}:page:${options.kind ?? "any"}:${options.limit ?? 40}`;
}

export function prefetchCustomerAssetPage(siteId: string, customerId: string): void {
  void loadCustomerAssetPage(siteId, customerId, { kind: "image", limit: 40, withTags: true }).catch(() => undefined);
}

/**
 * Uncached, keyset-paginated listing used by pickers that need server-side
 * search/tag filters. The cached helper above stays for simple listings.
 */
export async function loadCustomerAssetPage(siteId: string, customerId: string, options: CustomerAssetPageOptions = {}): Promise<CustomerAssetPage> {
  const key = firstPageKey(siteId, customerId, options);
  if (key) {
    const cached = pageCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.promise;
  }
  const request = (async (): Promise<CustomerAssetPage> => {
  const params = new URLSearchParams();
  params.set("role", "source-picker");
  params.set("limit", String(options.limit ?? 40));
  if (options.kind) params.set("kind", options.kind);
  if (options.cursor) params.set("cursor", options.cursor);
  if (options.tag) params.set("tag", options.tag);
  if (options.q) params.set("q", options.q);
  if (options.withTags) params.set("tags", "1");
  const response = await fetch(`/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customerId)}/assets?${params.toString()}`, { credentials: "same-origin" });
  const result = (await response.json().catch(() => ({}))) as { assets?: ThemeRuntimeAsset[]; nextCursor?: string; tags?: string[] };
  if (!response.ok || !Array.isArray(result.assets)) return { assets: [], ...(Array.isArray(result.tags) ? { tags: result.tags } : {}) };
  return {
    assets: result.assets,
    ...(typeof result.nextCursor === "string" ? { nextCursor: result.nextCursor } : {}),
    ...(Array.isArray(result.tags) ? { tags: result.tags } : {})
  };
  })();
  if (key) pageCache.set(key, { expiresAt: Date.now() + PAGE_CACHE_TTL_MS, promise: request });
  return request;
}
