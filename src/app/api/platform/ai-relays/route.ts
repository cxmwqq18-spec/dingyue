import { NextRequest, NextResponse } from "next/server";
import { getCurrentPlatformAdmin, requirePlatformMutation } from "@/lib/api-auth";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { fetchRelayModelList } from "@/lib/relay-model-list";
import { fetchRelayPricing } from "@/lib/relay-pricing";
import { splitRelayModelsByVisibility, splitRelayModelsForSync } from "@/lib/relay-model-catalog";
import { isYinglingApiBaseUrl } from "@/lib/video-provider-family";
import {
  deletePlatformAiRelayRelational,
  getPlatformAiRelayOverviewRelational,
  getPlatformAiRelayRelational,
  markPlatformAiRelaySyncFailedRelational,
  planPlatformAiRelaySyncRelational,
  syncPlatformAiRelayModelsRelational,
  upsertPlatformAiRelayRelational
} from "@/lib/stores/ai-relay-store";
import { maskAiProviderKey } from "@/lib/ai-provider-config";
import type { PlatformAiRelay } from "@/lib/types";

async function requirePlatformRead() {
  const current = await getCurrentPlatformAdmin();
  if (!current) return { ok: false as const, response: NextResponse.json({ error: "platform_login_required" }, { status: 401 }) };
  return { ok: true as const, current };
}

function relayPayload(relay: PlatformAiRelay) {
  return {
    id: relay.id,
    label: relay.label,
    baseUrl: relay.baseUrl,
    apiKeyPreview: maskAiProviderKey(relay.apiKey),
    apiKeyConfigured: Boolean(relay.apiKey?.trim()),
    pricingTokenPreview: maskAiProviderKey(relay.pricingApiToken),
    pricingTokenConfigured: Boolean(relay.pricingApiToken?.trim()),
    protocol: relay.protocol,
    enabled: relay.enabled,
    lastSyncedAt: relay.lastSyncedAt,
    lastSyncStatus: relay.lastSyncStatus,
    lastSyncError: relay.lastSyncError,
    lastSyncModelCount: relay.lastSyncModelCount,
    createdAt: relay.createdAt,
    updatedAt: relay.updatedAt,
    updatedBy: relay.updatedBy
  };
}

export async function GET() {
  const permission = await requirePlatformRead();
  if (!permission.ok) return permission.response;
  return NextResponse.json(await getPlatformAiRelayOverviewRelational());
}

export async function PUT(request: NextRequest) {
  const permission = await requirePlatformMutation(request, { roles: ["super_admin", "ops"], rateLimit: RATE_LIMITS.adminProviderConfig });
  if (!permission.ok) return permission.response;
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    label?: string;
    baseUrl?: string;
    apiKey?: string;
    pricingApiToken?: string;
    enabled?: boolean;
  };
  if (!body.label?.trim()) return NextResponse.json({ error: "missing_ai_relay_label" }, { status: 400 });
  if (!body.baseUrl?.trim()) return NextResponse.json({ error: "missing_ai_relay_url" }, { status: 400 });
  let parsed: URL;
  try {
    parsed = new URL(body.baseUrl.trim());
  } catch {
    return NextResponse.json({ error: "invalid_ai_relay_url" }, { status: 400 });
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return NextResponse.json({ error: "invalid_ai_relay_url" }, { status: 400 });
  }
  if (body.id) {
    const existing = await getPlatformAiRelayRelational(body.id);
    if (!existing) return NextResponse.json({ error: "ai_relay_not_found" }, { status: 404 });
    if (!body.apiKey?.trim() && !existing.apiKey) {
      return NextResponse.json({ error: "missing_ai_relay_api_key" }, { status: 400 });
    }
  } else if (!body.apiKey?.trim()) {
    return NextResponse.json({ error: "missing_ai_relay_api_key" }, { status: 400 });
  }
  const relay = await upsertPlatformAiRelayRelational({
    id: body.id,
    label: body.label.trim(),
    baseUrl: body.baseUrl.trim(),
    apiKey: body.apiKey?.trim() || undefined,
    pricingApiToken: body.pricingApiToken?.trim() || undefined,
    enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
    actor: permission.current.platformAdmin.id
  });
  return NextResponse.json({ ok: true, relay: relayPayload(relay) });
}

export async function POST(request: NextRequest) {
  const permission = await requirePlatformMutation(request, { roles: ["super_admin", "ops"], rateLimit: RATE_LIMITS.adminProviderConfig });
  if (!permission.ok) return permission.response;
  const body = (await request.json().catch(() => ({}))) as {
    action?: "sync" | "preview" | "reveal" | "reveal_pricing" | "pricing_preview";
    relayId?: string;
  };
  const relayId = body.relayId?.trim();
  if (!relayId) return NextResponse.json({ error: "missing_ai_relay" }, { status: 400 });
  const relay = await getPlatformAiRelayRelational(relayId);
  if (!relay) return NextResponse.json({ error: "ai_relay_not_found" }, { status: 404 });

  if (body.action === "reveal") {
    return NextResponse.json({ ok: true, relayId: relay.id, apiKey: relay.apiKey ?? "" });
  }
  if (body.action === "reveal_pricing") {
    return NextResponse.json({ ok: true, relayId: relay.id, pricingApiToken: relay.pricingApiToken ?? "" });
  }

  // 只读计费元数据：验证令牌是否可用，并报告命中多少模型（不写库）。
  if (body.action === "pricing_preview") {
    const pricing = await fetchRelayPricing({ baseUrl: relay.baseUrl, pricingApiToken: relay.pricingApiToken });
    const listing = await fetchRelayModelList({ baseUrl: relay.baseUrl, apiKey: relay.apiKey });
    const visibleModels = listing.ok ? splitRelayModelsByVisibility(listing.models).visible : [];
    const matched = visibleModels.filter((model) => pricing.byModel.has(model.modelId)).length;
    return NextResponse.json({
      ok: pricing.ok,
      relayId: relay.id,
      pricing: {
        ok: pricing.ok,
        total: pricing.total,
        matched,
        catalogueSize: visibleModels.length,
        message: pricing.message,
        samples: pricing.rows.slice(0, 12).map((row) => ({
          modelName: row.modelName,
          billingMode: row.billingMode,
          billingExpr: row.billingExpr,
          upstreamBillingMode: row.upstreamBillingMode,
          videoSettings: row.videoSettings ?? null,
          imageSettings: row.imageSettings ?? null
        }))
      }
      // 读取失败也返回 200：这是一次只读探测，前端需要在面板里展示上游原文而不是一个错误码。
    });
  }

  const listing = await fetchRelayModelList({ baseUrl: relay.baseUrl, apiKey: relay.apiKey });
  if (!listing.ok) {
    await markPlatformAiRelaySyncFailedRelational({ relayId: relay.id, error: listing.message, actor: permission.current.platformAdmin.id });
    return NextResponse.json({ error: "ai_relay_model_list_failed", message: listing.message }, { status: 502 });
  }
  // 只同步上游公开的模型：内部变体（-15s、workflow、dola-* 等）不进入平台目录，
  // 并在预览里逐条列出，避免把隐藏的视频模型当成正式通道。
  // Only generation channels are synced: text chat and audio models stay in the
  // relay catalogue but never become platform channels.
  // yinglingapi 目前只限制视频模型族，图片模型和文本模型保持原有同步行为。
  const yinglingFamilyScope = isYinglingApiBaseUrl(relay.baseUrl);
  const { hidden, visible, outOfScope } = splitRelayModelsForSync(listing.models, {
    yinglingFamilyScope
  });
  if (!visible.length) {
    const message = yinglingFamilyScope
      ? "上游目录没有符合当前 yinglingapi 同步范围的生成模型，已跳过本次同步。"
      : "上游目录只返回隐藏模型，已跳过本次同步。";
    await markPlatformAiRelaySyncFailedRelational({ relayId: relay.id, error: message, actor: permission.current.platformAdmin.id });
    return NextResponse.json({ error: "ai_relay_only_hidden_models", message, hidden }, { status: 422 });
  }

  // 计费元数据是增强步骤：没有令牌或上游报错（401/403/超时）都不阻断模型同步。
  const pricing = await fetchRelayPricing({ baseUrl: relay.baseUrl, pricingApiToken: relay.pricingApiToken });
  const pricingNote = {
    ok: pricing.ok,
    total: pricing.total,
    message: pricing.message
  };

  const plan = await planPlatformAiRelaySyncRelational({
    relayId: relay.id,
    models: visible,
    pricing: pricing.ok ? pricing.byModel : null,
    pricingNote
  });
  const responsePlan = yinglingFamilyScope ? { ...plan, outOfScope } : plan;
  const hiddenNote = hidden.length ? `，跳过 ${hidden.length} 个隐藏模型` : "";
  const outOfScopeNote = outOfScope ? `，范围外跳过 ${outOfScope} 个视频模型` : "";
  const preservedNote = plan.preservedNonGeneration ? `，保留 ${plan.preservedNonGeneration} 个非生成通道` : "";
  const pricingNoteText = pricing.ok
    ? `，计费元数据命中 ${plan.pricing?.matched ?? 0}/${visible.length} 个模型`
    : `，计费元数据未同步（${pricing.message}）`;
  if (body.action === "preview") {
    return NextResponse.json({ ok: true, plan: responsePlan, hidden, message: `${listing.message}${hiddenNote}${outOfScopeNote}${preservedNote}${pricingNoteText}` });
  }

  const applied = await syncPlatformAiRelayModelsRelational({
    relayId: relay.id,
    entries: plan.entries,
    actor: permission.current.platformAdmin.id
  });
  // 同步结果直接带回最新总览，前端不再追加一次 GET（远程访问下每次往返都要 1 秒上下）。
  const overview = await getPlatformAiRelayOverviewRelational();
  return NextResponse.json({
    ok: true,
    message: `同步完成：新增 ${applied.created}，更新 ${applied.updated}，移除 ${applied.removed}，未变 ${applied.unchanged}，能力更新 ${applied.capabilityUpdated}，生图档位更新 ${applied.imageCapabilityUpdated}，自动定价启用 ${applied.autoProvisioned}${hiddenNote}${outOfScopeNote}${preservedNote}${pricingNoteText}`,
    plan: responsePlan,
    hidden,
    applied,
    relays: overview.relays,
    providers: overview.providers
  });
}

export async function DELETE(request: NextRequest) {
  const permission = await requirePlatformMutation(request, { roles: ["super_admin", "ops"], rateLimit: RATE_LIMITS.adminProviderConfig });
  if (!permission.ok) return permission.response;
  const body = (await request.json().catch(() => ({}))) as { relayId?: string };
  const relayId = body.relayId?.trim();
  if (!relayId) return NextResponse.json({ error: "missing_ai_relay" }, { status: 400 });
  try {
    const relay = await deletePlatformAiRelayRelational({ relayId, actor: permission.current.platformAdmin.id });
    return NextResponse.json({ ok: true, relay: relayPayload(relay) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "ai_relay_delete_failed";
    return NextResponse.json({ error: message }, { status: message === "ai_relay_not_found" ? 404 : 400 });
  }
}
