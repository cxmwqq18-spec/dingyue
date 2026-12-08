import { NextResponse } from "next/server";
import { requireCustomerMutation } from "@/lib/api-auth";
import { StoreError } from "@/lib/server-store";
import { deleteAssetUploadRelational, toThemeRuntimeAssetRelational, updateCustomerAssetFavoriteRelational, updateCustomerAssetLabelRelational, updateCustomerAssetTagsRelational } from "@/lib/stores/asset-store";
import type { NextRequest } from "next/server";

const MAX_ASSET_TAGS = 12;
const MAX_ASSET_TAG_LENGTH = 32;

/** Trimmed, de-duplicated, capped tag list; undefined when the payload is not a string array. */
function normalizeAssetTags(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") return undefined;
    const tag = entry.trim().replace(/\s+/g, " ");
    if (!tag || tag.length > MAX_ASSET_TAG_LENGTH) return undefined;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length >= MAX_ASSET_TAGS) break;
  }
  return tags;
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ siteId: string; customerId: string; assetId: string }> }
) {
  const { siteId, customerId, assetId } = await params;
  const guard = await requireCustomerMutation(request, siteId, customerId, { key: `${siteId}:${customerId}:asset-update` });
  if (!guard.ok) return guard.response;
  try {
    const body = (await request.json().catch(() => ({}))) as { isFavorite?: unknown; tags?: unknown; label?: unknown };
    if (body.label !== undefined) {
      if (typeof body.label !== "string") {
        return NextResponse.json({ ok: false, error: "asset_label_invalid" }, { status: 400 });
      }
      const result = await updateCustomerAssetLabelRelational({ siteId, customerId, assetId, label: body.label });
      return NextResponse.json({ ok: true, asset: toThemeRuntimeAssetRelational(result.asset) });
    }
    if (body.tags !== undefined) {
      const tags = normalizeAssetTags(body.tags);
      if (!tags) {
        return NextResponse.json({ ok: false, error: "asset_tags_invalid" }, { status: 400 });
      }
      const result = await updateCustomerAssetTagsRelational({ siteId, customerId, assetId, tags });
      return NextResponse.json({ ok: true, asset: toThemeRuntimeAssetRelational(result.asset) });
    }
    if (typeof body.isFavorite !== "boolean") {
      return NextResponse.json({ ok: false, error: "asset_favorite_boolean_required" }, { status: 400 });
    }
    const result = await updateCustomerAssetFavoriteRelational({ siteId, customerId, assetId, isFavorite: body.isFavorite });
    return NextResponse.json({ ok: true, asset: toThemeRuntimeAssetRelational(result.asset) });
  } catch (error) {
    const status = error instanceof StoreError ? error.status : 500;
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "asset_update_failed" }, { status });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ siteId: string; customerId: string; assetId: string }> }
) {
  const { siteId, customerId, assetId } = await params;
  const guard = await requireCustomerMutation(request, siteId, customerId, { key: `${siteId}:${customerId}:asset-delete` });
  if (!guard.ok) return guard.response;
  try {
    const result = await deleteAssetUploadRelational({ siteId, customerId, assetId });
    return NextResponse.json({ ok: true, asset: toThemeRuntimeAssetRelational(result.asset) });
  } catch (error) {
    const status = error instanceof StoreError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "asset_delete_failed" }, { status });
  }
}
