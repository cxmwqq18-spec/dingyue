import { NextRequest, NextResponse } from "next/server";
import { getCurrentPlatformAdmin, requirePlatformMutation } from "@/lib/api-auth";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import {
  deletePlatformAiModelGroupRelational,
  listPlatformAiModelGroupsRelational,
  upsertPlatformAiModelGroupRelational
} from "@/lib/stores/platform-store";
import { aiProviderStatus } from "@/lib/ai-provider-config";
import { listPlatformAiProvidersRelational } from "@/lib/stores/platform-store";
import { applyModelGroupAssignments, planModelGroupAssignments } from "@/lib/ai-model-groups";
import { normalizePlatformAiProviderType, type PlatformAiProviderType } from "@/lib/ai-provider-type";

async function requirePlatformRead() {
  const current = await getCurrentPlatformAdmin();
  if (!current) return { ok: false as const, response: NextResponse.json({ error: "platform_login_required" }, { status: 401 }) };
  return { ok: true as const, current };
}

function actorOf(current?: { platformAdmin?: { email?: string | null; username?: string | null } }): string | undefined {
  return current?.platformAdmin?.email ?? current?.platformAdmin?.username ?? undefined;
}

function errorResponse(error: unknown) {
  const code = error instanceof Error ? error.message : "model_group_failed";
  const status = code.includes("not_found") ? 404 : code.includes("taken") ? 409 : 400;
  return NextResponse.json({ error: code }, { status });
}

/** Families with the channel counts and price range the admin list shows. */
async function listPayload() {
  const [groups, providers] = await Promise.all([
    listPlatformAiModelGroupsRelational(),
    listPlatformAiProvidersRelational()
  ]);
  return {
    ok: true,
    groups: groups.map((group) => {
      const channels = providers.filter((provider) => provider.groupId === group.id);
      const runnable = channels.filter((provider) => provider.enabled && aiProviderStatus(provider).configured);
      const priced = runnable.filter((provider) => provider.priceEnabled).map((provider) => Number(provider.priceCredits ?? 0));
      return {
        ...group,
        channels: channels.length,
        enabledChannels: channels.filter((provider) => provider.enabled).length,
        runnableChannels: runnable.length,
        fromCredits: priced.length ? Math.min(...priced) : undefined,
        toCredits: priced.length ? Math.max(...priced) : undefined
      };
    }),
    ungrouped: providers
      .filter((provider) => !provider.groupId)
      .map((provider) => ({ id: provider.id, label: provider.label, modelType: provider.modelType, providerType: provider.providerType }))
  };
}

export async function GET() {
  const permission = await requirePlatformRead();
  if (!permission.ok) return permission.response;
  return NextResponse.json(await listPayload());
}

export async function POST(request: NextRequest) {
  const permission = await requirePlatformMutation(request, { roles: ["super_admin", "ops"], rateLimit: RATE_LIMITS.adminProviderConfig });
  if (!permission.ok) return permission.response;
  const body = (await request.json().catch(() => ({}))) as {
    action?: "create" | "reassign" | "assign";
    id?: string;
    providerType?: string;
    key?: string;
    displayName?: string;
    vendor?: string | null;
    logo?: string | null;
    subtitle?: string | null;
    sortOrder?: number;
    enabled?: boolean;
    defaultAspect?: string | null;
    defaultDuration?: number | null;
    defaultResolution?: string | null;
    priceMode?: string;
    priceMarkupPct?: number;
    priceCredits?: number | null;
    providerId?: string;
    groupId?: string | null;
    variantLabel?: string | null;
    isDefaultVariant?: boolean;
    familyOverride?: boolean;
  };
  try {
    if (body.action === "reassign") {
      const plan = await planModelGroupAssignments();
      const result = await applyModelGroupAssignments(plan);
      return NextResponse.json({ ...(await listPayload()), ok: true, ...result });
    }
    if (body.action === "assign") {
      if (!body.providerId) return NextResponse.json({ error: "missing_provider_id" }, { status: 400 });
      const { setPlatformAiProviderGroupRelational } = await import("@/lib/stores/platform-store");
      await setPlatformAiProviderGroupRelational({
        providerId: body.providerId,
        groupId: body.groupId ?? null,
        variantLabel: body.variantLabel,
        isDefaultVariant: body.isDefaultVariant,
        familyOverride: body.familyOverride,
        actor: actorOf(permission.current)
      });
      return NextResponse.json({ ...(await listPayload()), ok: true });
    }
    if (!body.displayName?.trim()) return NextResponse.json({ error: "missing_model_group_name" }, { status: 400 });
    const providerType: PlatformAiProviderType = normalizePlatformAiProviderType(body.providerType, "video");
    const group = await upsertPlatformAiModelGroupRelational({
      id: body.id,
      providerType,
      key: body.key,
      displayName: body.displayName,
      vendor: body.vendor,
      logo: body.logo,
      subtitle: body.subtitle,
      sortOrder: body.sortOrder,
      enabled: body.enabled,
      defaultAspect: body.defaultAspect,
      defaultDuration: body.defaultDuration,
      defaultResolution: body.defaultResolution,
      priceMode: body.priceMode,
      priceMarkupPct: body.priceMarkupPct,
      priceCredits: body.priceCredits,
      actor: actorOf(permission.current)
    });
    return NextResponse.json({ ...(await listPayload()), ok: true, group });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  const permission = await requirePlatformMutation(request, { roles: ["super_admin", "ops"], rateLimit: RATE_LIMITS.adminProviderConfig });
  if (!permission.ok) return permission.response;
  const body = (await request.json().catch(() => ({}))) as { id?: string };
  if (!body.id) return NextResponse.json({ error: "missing_model_group_id" }, { status: 400 });
  try {
    await deletePlatformAiModelGroupRelational({ id: body.id, actor: actorOf(permission.current) });
    return NextResponse.json({ ...(await listPayload()), ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
