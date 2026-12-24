import "server-only";

import { prisma, runPrismaReadWithReconnect } from "@/lib/prisma";
import { defaultProviderCapabilities } from "@/lib/ai-model-capability-defaults";
import { maskAiProviderKey } from "@/lib/ai-provider-config";
import type { RelayModelClassification } from "@/lib/relay-model-catalog";
import type { RelayPricingRow } from "@/lib/relay-pricing";
import { parseRelayVideoSettings, planRelayVideoCapabilityUpdate } from "@/lib/relay-video-capabilities";
import { parseRelayImageSettings, planRelayImageCapabilityUpdate, type RelayImageCapabilityTarget } from "@/lib/relay-image-capabilities";
import { normalizeAiProviderProtocol } from "@/lib/video-provider-family";
import { logoForVendor, modelFamilyFor } from "@/lib/ai-model-family";
import { videoResolutionPriceFactor } from "@/lib/ai-provider-pricing";
import {
  houseStandardImageCredits,
  houseStandardVideoCredits,
  HOUSE_BASE_RESOLUTION,
  HOUSE_IMAGE_BASE_RESOLUTION,
  HOUSE_IMAGE_QUALITY_FACTORS,
  HOUSE_IMAGE_RESOLUTION_FACTORS
} from "@/lib/aidreamcapes-workspace/price-formula";
import { addAuditLogRelational, relationalUid, toPlatformAiProvider } from "./prisma-mappers";
import type { PlatformAiProvider, PlatformAiRelay } from "@/lib/types";
import { clearPlatformReadCache } from "./platform-store";

const relayTransactionOptions = {
  maxWait: Number(process.env.PLATFORM_AI_RELAY_TX_MAX_WAIT_MS ?? 10_000),
  timeout: Number(process.env.PLATFORM_AI_RELAY_TX_TIMEOUT_MS ?? 30_000)
} as const;

type SyncPriceableProviderType = "image" | "video";

/**
 * Auto-provision newly discovered / still-unpriced synced generation channels.
 * Owner decision 2026-12-25: sync may write the default price and enable the
 * channel so upstream additions (for example Seedance 2.6) appear without a
 * manual pricing pass. Existing priced channels keep their custom price card
 * and manual enabled state; manual disabling of a priced channel is preserved.
 */
function syncStandardPricing(
  providerType: SyncPriceableProviderType,
  videoDurations?: number[] | null,
  videoResolutions?: string[] | null
) {
  if (providerType === "image") {
    const qualityKeys = Object.keys(HOUSE_IMAGE_QUALITY_FACTORS);
    const resolutionKeys = Object.keys(HOUSE_IMAGE_RESOLUTION_FACTORS);
    const priceImageQualities = Object.fromEntries(qualityKeys.map((quality) => [
      quality,
      houseStandardImageCredits({ quality, resolution: HOUSE_IMAGE_BASE_RESOLUTION })
    ]));
    const priceImageResolutions: Record<string, number> = {};
    for (const quality of qualityKeys) {
      for (const resolution of resolutionKeys) {
        if (resolution === HOUSE_IMAGE_BASE_RESOLUTION.toLowerCase()) continue;
        priceImageResolutions[`${quality}@${resolution}`] = houseStandardImageCredits({ quality, resolution });
      }
    }
    return {
      enabled: true,
      priceEnabled: true,
      priceCredits: houseStandardImageCredits({ quality: "low", resolution: HOUSE_IMAGE_BASE_RESOLUTION }),
      priceImageQualities,
      priceImageResolutions,
      priceReviewedAt: new Date()
    };
  }
  const durations = [...new Set([...(videoDurations ?? []), 15, 30])]
    .filter((value) => Number.isSafeInteger(value) && value > 0)
    .sort((left, right) => left - right);
  const priceVideoDurations = Object.fromEntries(durations.map((duration) => [
    String(duration),
    houseStandardVideoCredits({ durationSeconds: duration, resolution: HOUSE_BASE_RESOLUTION })
  ]));
  const baseDuration = durations.includes(15) ? 15 : durations[0];
  const sellableResolutions = [...new Set((videoResolutions ?? []).map((value) => String(value).trim().toLowerCase()).filter(Boolean))];
  const priceVideoResolutions: Record<string, number> = {};
  for (const duration of durations) {
    const basePrice = priceVideoDurations[String(duration)] ?? 20;
    for (const resolution of sellableResolutions) {
      priceVideoResolutions[`${duration}@${resolution}`] = Math.max(1, Math.round(basePrice * videoResolutionPriceFactor(resolution)));
    }
  }
  return {
    enabled: true,
    priceEnabled: true,
    priceCredits: priceVideoDurations[String(baseDuration)] ?? 20,
    priceVideoDurations,
    priceVideoResolutions,
    priceReviewedAt: new Date()
  };
}

function needsSyncAutoProvision(provider: { providerType: string; priceEnabled: boolean; priceCredits: number }): provider is {
  providerType: SyncPriceableProviderType;
  priceEnabled: boolean;
  priceCredits: number;
} {
  return (provider.providerType === "image" || provider.providerType === "video")
    && (!provider.priceEnabled || !(Number(provider.priceCredits) > 0));
}

function toPlatformAiRelay(record: {
  id: string;
  label: string;
  baseUrl: string;
  apiKey?: string | null;
  pricingApiToken?: string | null;
  protocol: string;
  enabled: boolean;
  lastSyncedAt?: Date | null;
  lastSyncStatus?: string | null;
  lastSyncError?: string | null;
  lastSyncModelCount: number;
  updatedBy?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}): PlatformAiRelay {
  return {
    id: record.id,
    label: record.label,
    baseUrl: record.baseUrl,
    apiKey: record.apiKey ?? undefined,
    pricingApiToken: record.pricingApiToken ?? undefined,
    protocol: "newapi",
    enabled: record.enabled,
    lastSyncedAt: record.lastSyncedAt ? new Date(record.lastSyncedAt).toISOString() : undefined,
    lastSyncStatus: record.lastSyncStatus === "succeeded" ? "succeeded" : record.lastSyncStatus === "failed" ? "failed" : undefined,
    lastSyncError: record.lastSyncError ?? undefined,
    lastSyncModelCount: record.lastSyncModelCount ?? 0,
    createdAt: new Date(record.createdAt).toISOString(),
    updatedAt: new Date(record.updatedAt).toISOString(),
    updatedBy: record.updatedBy ?? undefined
  };
}

export async function listPlatformAiRelaysRelational(): Promise<PlatformAiRelay[]> {
  const records = await runPrismaReadWithReconnect(
    () => prisma.platformAiRelay.findMany({ orderBy: [{ enabled: "desc" }, { createdAt: "asc" }] }),
    { label: "platform AI relays list" }
  );
  return records.map(toPlatformAiRelay);
}

export async function getPlatformAiRelayRelational(relayId?: string): Promise<PlatformAiRelay | undefined> {
  if (!relayId) return undefined;
  const record = await runPrismaReadWithReconnect(
    () => prisma.platformAiRelay.findUnique({ where: { id: relayId } }),
    { label: "platform AI relay lookup" }
  );
  return record ? toPlatformAiRelay(record) : undefined;
}

export async function upsertPlatformAiRelayRelational(params: {
  id?: string;
  label: string;
  baseUrl: string;
  apiKey?: string;
  pricingApiToken?: string;
  enabled?: boolean;
  actor?: string;
}): Promise<PlatformAiRelay> {
  const existing = params.id ? await prisma.platformAiRelay.findUnique({ where: { id: params.id } }) : null;
  const record = await prisma.platformAiRelay.upsert({
    where: { id: params.id ?? relationalUid("airelay") },
    create: {
      id: params.id ?? relationalUid("airelay"),
      label: params.label.trim(),
      baseUrl: params.baseUrl.trim(),
      apiKey: params.apiKey?.trim() || undefined,
      pricingApiToken: params.pricingApiToken?.trim() || undefined,
      protocol: "newapi",
      enabled: params.enabled ?? true,
      updatedBy: params.actor
    },
    update: {
      label: params.label.trim(),
      baseUrl: params.baseUrl.trim(),
      apiKey: params.apiKey?.trim() || existing?.apiKey || undefined,
      // 计费令牌与调用 Key 同一规则：留空表示保留已保存的值，避免编辑其他字段时被清空。
      pricingApiToken: params.pricingApiToken?.trim() || existing?.pricingApiToken || undefined,
      enabled: params.enabled ?? existing?.enabled ?? true,
      updatedBy: params.actor
    }
  });
  // 中转是凭据的权威来源：key 一旦变化立即传播到它名下的全部通道，
  // 避免“网关已换新 key、通道仍发旧 key”导致的账号错配。中转没有 key 时
  // 不回写，避免清空通道凭据（与 planPlatformAiRelaySyncRelational 的规则一致）。
  let channelsSynced = 0;
  const relayKey = record.apiKey?.trim() ?? "";
  const keyChanged = Boolean(relayKey) && existing?.apiKey !== record.apiKey;
  if (keyChanged) {
    const synced = await prisma.platformAiProvider.updateMany({
      where: { relayId: record.id },
      data: { apiKey: relayKey, syncState: "synced", updatedBy: params.actor }
    });
    channelsSynced = synced.count;
  }
  await addAuditLogRelational(prisma, {
    actorType: "platform_admin",
    actorId: params.actor ?? "platform",
    action: params.id ? "platform_ai_relay_updated" : "platform_ai_relay_created",
    targetType: "platform_ai_relay",
    targetId: record.id,
    metadata: {
      label: record.label,
      baseUrl: record.baseUrl,
      enabled: record.enabled,
      apiKeyUpdated: Boolean(params.apiKey?.trim()),
      pricingTokenUpdated: Boolean(params.pricingApiToken?.trim()),
      channelsSynced
    }
  }, { syncPlatformState: false });
  clearPlatformReadCache();
  return toPlatformAiRelay(record);
}

export async function deletePlatformAiRelayRelational(params: { relayId: string; actor?: string }): Promise<PlatformAiRelay> {
  const existing = await prisma.platformAiRelay.findUnique({ where: { id: params.relayId } });
  if (!existing) throw new Error("ai_relay_not_found");
  const record = await prisma.$transaction(async (tx) => {
    // 中转被删除后，其同步出来的通道失去归属与凭据来源：
    // 清空密钥并把同步状态改回人工维护，避免留下无来源的凭据和错误的 synced 标记。
    await tx.platformAiProvider.updateMany({
      where: { relayId: params.relayId },
      data: { apiKey: null, syncState: "manual", relayId: null, updatedBy: params.actor }
    });
    return tx.platformAiRelay.delete({ where: { id: params.relayId } });
  }, relayTransactionOptions);
  await addAuditLogRelational(prisma, {
    actorType: "platform_admin",
    actorId: params.actor ?? "platform",
    action: "platform_ai_relay_deleted",
    targetType: "platform_ai_relay",
    targetId: record.id,
    metadata: { label: record.label, baseUrl: record.baseUrl }
  }, { syncPlatformState: false });
  clearPlatformReadCache();
  return toPlatformAiRelay(record);
}

export type RelaySyncCapabilities = {
  /** 后台 videoDurations：按档售卖档位，或按秒计费时的价格锚点。 */
  durations: number[];
  aspects: string[];
  resolutions: string[];
  /** 连续时长窗口；null = 只卖离散档位（按次通道永远为 null）。 */
  minDuration: number | null;
  maxDuration: number | null;
  durationMode: "range" | "tiers";
  maxImages: number;
  maxVideoInputs: number;
  maxAudioInputs: number;
  /** 上游发布但平台暂不上架的清晰度（2k/4k 等），供预览与审计。 */
  filteredResolutions: string[];
  source: string;
  notes: string[];
  needsReview: boolean;
};

export type RelaySyncPlanEntry = {
  upstreamModelId: string;
  label: string;
  providerType: "image" | "video" | "audio" | "text";
  apiProtocol: string;
  videoModelFamily: "auto" | "grok" | "gemini";
  action: "create" | "update" | "unchanged" | "remove";
  needsReview: boolean;
  reason: string;
  providerId?: string;
  /** Upstream billing shape, derived from the relay pricing metadata. */
  billingMode?: "per_request" | "per_second";
  billingExpr?: string;
  /** Capabilities the sync will write (durations/aspects/resolutions/refs). */
  capabilities?: RelaySyncCapabilities;
  /** Non-empty when upstream `video_settings` change fields on an existing channel. */
  capabilityChanges?: string[];
  /** Image output tiers from upstream `image_settings` (image channels only). */
  imageCapabilities?: RelaySyncImageCapabilities;
  /** Non-empty when upstream `image_settings` change fields on an existing channel. */
  imageCapabilityChanges?: string[];
};

/** 上游 `image_settings` 映射出的生图档位（写库前的预览形状）。 */
export type RelaySyncImageCapabilities = {
  resolutions: string[];
  qualities: string[];
  aspects: string[];
  maxImages: number;
  defaultResolution?: string;
  defaultQuality?: string;
  /** 上游发布但平台暂不上架的画幅，供预览与审计。 */
  unsoldAspects: string[];
  notes: string[];
};

export type RelaySyncPlan = {
  relayId: string;
  entries: RelaySyncPlanEntry[];
  created: number;
  updated: number;
  unchanged: number;
  removed: number;
  /** text/audio channels on this relay that the sync deliberately leaves alone. */
  preservedNonGeneration: number;
  /** Upstream billing metadata coverage: non-fatal, the model sync stands either way. */
  pricing?: { ok: boolean; matched: number; total: number; message: string };
};

/**
 * 依据中转目录计算与当前关系数据的差异。
 * 只做计划，不写库；写库由 syncPlatformAiRelayModelsRelational 执行。
 *
 * `pricing` 是上游计费元数据（按 model_name 精确匹配）：只写进预览供操作员确认，
 * 未命中或读取失败都不影响模型差异本身。
 *
 * 下线判定只覆盖 image/video：同步不拥有 text/audio 通道，它们不参与「上游已下线」。
 */
export async function planPlatformAiRelaySyncRelational(params: {
  relayId: string;
  models: RelayModelClassification[];
  pricing?: Map<string, RelayPricingRow> | null;
  pricingNote?: { ok: boolean; message: string; total: number };
}): Promise<RelaySyncPlan> {
  const relay = await prisma.platformAiRelay.findUnique({ where: { id: params.relayId } });
  if (!relay) throw new Error("ai_relay_not_found");
  const existing = await prisma.platformAiProvider.findMany({ where: { relayId: params.relayId } });
  const existingByModelId = new Map(existing.map((provider) => [provider.upstreamModelId ?? "", provider]));
  // 改名后的 model id 通过别名表指回原通道，预览里就不会显示成"新增 + 下线"。
  const aliases = await prisma.platformAiChannelAlias.findMany({ where: { relayId: params.relayId }, select: { modelId: true, providerId: true } });
  const aliasByModelId = new Map(aliases.map((alias) => [alias.modelId, alias.providerId]));
  const seen = new Set<string>();
  const entries: RelaySyncPlanEntry[] = [];
  let pricingMatched = 0;
  const pricingFor = (modelId: string) => {
    const row = params.pricing?.get(modelId);
    if (!row) return undefined;
    pricingMatched += 1;
    // 没有计费表达式时上游没给形态：保留通道现有 billingMode，不用 "per_request" 覆盖。
    return {
      billingMode: row.billingExpr.trim() ? row.billingMode : undefined,
      billingExpr: row.billingExpr || undefined,
      videoSettings: row.videoSettings,
      imageSettings: row.imageSettings
    };
  };
  /** 把上游 video_settings 合并到通道现有能力；没有 video_settings 时返回 null（保留现值）。 */
  const capabilityTargetFor = (input: {
    model: RelayModelClassification;
    videoSettings: unknown;
    billingMode: "per_request" | "per_second";
    current: {
      videoDurations: number[];
      minDuration: number | null;
      maxDuration: number | null;
      videoAspectRatios: string[];
      videoResolutions: string[];
      maxImagesPerRequest: number;
      maxVideoInputs: number;
      maxAudioInputs: number;
    };
  }) => {
    if (input.model.capability !== "video") return null;
    const parsed = parseRelayVideoSettings({ videoSettings: input.videoSettings, billingMode: input.billingMode, modelId: input.model.modelId });
    return parsed ? planRelayVideoCapabilityUpdate({ parse: parsed, current: input.current }) : null;
  };
  const capabilityPayload = (target: NonNullable<ReturnType<typeof capabilityTargetFor>>, needsReview: boolean): RelaySyncCapabilities => ({
    durations: target.videoDurations,
    aspects: target.videoAspectRatios,
    resolutions: target.videoResolutions,
    minDuration: target.minDuration,
    maxDuration: target.maxDuration,
    durationMode: target.minDuration !== null && target.maxDuration !== null ? "range" : "tiers",
    maxImages: target.maxImagesPerRequest,
    maxVideoInputs: target.maxVideoInputs,
    maxAudioInputs: target.maxAudioInputs,
    filteredResolutions: target.filteredResolutions,
    source: "upstream-video-settings",
    notes: target.notes,
    needsReview
  });

  /**
   * 生图档位：上游 `image_settings` 优先；缺失时保留通道现值（或能力表默认）。
   * 与视频能力分开计算，避免一次同步把图像的参考图上限写进视频字段。
   */
  const imageCapabilityTargetFor = (input: {
    model: RelayModelClassification;
    imageSettings: unknown;
    current: {
      imageResolutions: string[];
      imageQualities: string[];
      imageAspectRatios: string[];
      maxImagesPerRequest: number;
    };
  }) => {
    if (input.model.capability !== "image") return null;
    const parsed = parseRelayImageSettings({ imageSettings: input.imageSettings, modelId: input.model.modelId });
    return parsed ? planRelayImageCapabilityUpdate({ parse: parsed, current: input.current }) : null;
  };
  const imageCapabilityPayload = (target: RelayImageCapabilityTarget): RelaySyncImageCapabilities => ({
    resolutions: target.resolutions,
    qualities: target.qualities,
    aspects: target.aspectRatios,
    maxImages: target.maxImagesPerRequest ?? 1,
    ...(target.defaultResolution ? { defaultResolution: target.defaultResolution } : {}),
    ...(target.defaultQuality ? { defaultQuality: target.defaultQuality } : {}),
    unsoldAspects: target.unsoldAspects,
    notes: target.notes
  });

  for (const model of params.models) {
    seen.add(model.modelId);
    const matched = existingByModelId.get(model.modelId)
      ?? (aliasByModelId.get(model.modelId) ? existing.find((provider) => provider.id === aliasByModelId.get(model.modelId)) : undefined);
    if (matched) {
      // 中转是凭据的权威来源：通道 key 与中转当前 key 不一致即视为需要更新，
      // 保证换 key 后一次同步即可全线统一。中转没有 key 时不回写，避免清空通道凭据。
      const relayKey = relay.apiKey?.trim() ?? "";
      const credentialsChanged = Boolean(relayKey) && matched.apiKey !== relayKey;
      const pricing = pricingFor(model.modelId);
      const currentBillingMode: "per_request" | "per_second" = matched.billingMode === "per_second" ? "per_second" : "per_request";
      const target = capabilityTargetFor({
        model,
        videoSettings: pricing?.videoSettings,
        billingMode: pricing?.billingMode ?? currentBillingMode,
        current: {
          videoDurations: matched.videoDurations,
          minDuration: matched.minDuration,
          maxDuration: matched.maxDuration,
          videoAspectRatios: matched.videoAspectRatios,
          videoResolutions: matched.videoResolutions,
          maxImagesPerRequest: matched.maxImagesPerRequest,
          maxVideoInputs: matched.maxVideoInputs,
          maxAudioInputs: matched.maxAudioInputs
        }
      });
      const capabilityChanges = target?.changed ?? [];
      const imageTarget = imageCapabilityTargetFor({
        model,
        imageSettings: pricing?.imageSettings,
        current: {
          imageResolutions: matched.imageResolutions,
          imageQualities: matched.imageQualities,
          imageAspectRatios: matched.imageAspectRatios,
          maxImagesPerRequest: matched.maxImagesPerRequest
        }
      });
      const imageCapabilityChanges = imageTarget?.changed ?? [];
      const changed = matched.providerType !== model.capability
        || normalizeAiProviderProtocol(matched.apiProtocol) !== normalizeAiProviderProtocol(model.protocol)
        || (model.capability === "video" && matched.videoModelFamily !== model.modelFamily)
        || credentialsChanged
        || capabilityChanges.length > 0
        || imageCapabilityChanges.length > 0;
      const reasons: string[] = [];
      if (credentialsChanged) reasons.push("凭据已同步为当前中转 key");
      if (capabilityChanges.length) reasons.push(`上游能力变更：${capabilityChanges.join("/")}`);
      if (imageCapabilityChanges.length) reasons.push(`上游生图档位变更：${imageCapabilityChanges.join("/")}`);
      if (target?.filteredResolutions.length) reasons.push(`暂不上架清晰度：${target.filteredResolutions.join("/")}`);
      if (imageTarget?.unsoldAspects.length) reasons.push(`暂不上架画幅：${imageTarget.unsoldAspects.join("/")}`);
      entries.push({
        upstreamModelId: model.modelId,
        label: matched.label,
        providerType: model.capability,
        apiProtocol: model.protocol,
        videoModelFamily: model.modelFamily,
        action: changed ? "update" : "unchanged",
        needsReview: model.needsReview,
        reason: reasons.length ? `${reasons.join("；")}；${model.reason}` : model.reason,
        providerId: matched.id,
        ...pricing,
        ...(target ? { capabilities: capabilityPayload(target, model.needsReview), capabilityChanges } : {}),
        ...(imageTarget ? { imageCapabilities: imageCapabilityPayload(imageTarget), imageCapabilityChanges } : {})
      });
      continue;
    }
    const defaults = defaultProviderCapabilities({ modelId: model.modelId, providerType: model.capability });
    const pricing = pricingFor(model.modelId);
    // 新建通道的能力：上游 video_settings 优先；缺失时才用能力表默认值。
    const target = capabilityTargetFor({
      model,
      videoSettings: pricing?.videoSettings,
      billingMode: pricing?.billingMode ?? defaults.billingMode,
      current: {
        videoDurations: defaults.videoDurations,
        minDuration: defaults.minDuration,
        maxDuration: defaults.maxDuration,
        videoAspectRatios: defaults.videoAspectRatios,
        videoResolutions: defaults.videoResolutions,
        maxImagesPerRequest: defaults.maxImagesPerRequest,
        maxVideoInputs: defaults.maxVideoInputs,
        maxAudioInputs: defaults.maxAudioInputs
      }
    });
    const capabilities: RelaySyncCapabilities = target
      ? capabilityPayload(target, defaults.needsReview || model.needsReview)
      : {
        durations: defaults.videoDurations,
        aspects: defaults.videoAspectRatios,
        resolutions: defaults.videoResolutions,
        minDuration: defaults.minDuration,
        maxDuration: defaults.maxDuration,
        durationMode: defaults.durationMode,
        maxImages: defaults.maxImagesPerRequest,
        maxVideoInputs: defaults.maxVideoInputs,
        maxAudioInputs: defaults.maxAudioInputs,
        filteredResolutions: [],
        source: defaults.source,
        notes: [],
        needsReview: defaults.needsReview
      };
    // 新建图像通道：上游 image_settings 优先；缺失时才用能力表的参考图上限，
    // 分辨率/画质留空（通道自己的 imageResolution / imageQuality 默认值仍在）。
    const imageTarget = imageCapabilityTargetFor({
      model,
      imageSettings: pricing?.imageSettings,
      current: {
        imageResolutions: [],
        imageQualities: [],
        imageAspectRatios: [],
        maxImagesPerRequest: defaults.maxImagesPerRequest
      }
    });
    const imageCapabilityChanges = imageTarget?.changed ?? [];
    entries.push({
      upstreamModelId: model.modelId,
      label: model.modelId,
      providerType: model.capability,
      apiProtocol: model.protocol,
      videoModelFamily: model.modelFamily,
      action: "create",
      needsReview: model.needsReview || defaults.needsReview,
      reason: defaults.needsReview ? `${model.reason}；能力参数待确认` : model.reason,
      ...pricing,
      capabilities,
      ...(imageTarget ? { imageCapabilities: imageCapabilityPayload(imageTarget), imageCapabilityChanges } : {})
    });
  }

  let preservedNonGeneration = 0;
  for (const provider of existing) {
    // 中转同步只拥有生成通道：路由只把 image/video 模型交进来，text/audio 永远不会出现在
    // 「本次上游清单」里。若不在这里跳过，它们会被判成「上游已下线」并全部停用
    // （2026-12-14：一次同步停用了 74 个文本通道，Agent 对话与提示词优化全部 503）。
    if (provider.providerType !== "image" && provider.providerType !== "video") { preservedNonGeneration += 1; continue; }
    const upstreamModelId = provider.upstreamModelId ?? "";
    if (upstreamModelId && seen.has(upstreamModelId)) continue;
    entries.push({
      upstreamModelId,
      label: provider.label,
      providerType: provider.providerType as RelaySyncPlanEntry["providerType"],
      apiProtocol: normalizeAiProviderProtocol(provider.apiProtocol),
      videoModelFamily: provider.videoModelFamily === "grok" || provider.videoModelFamily === "gemini" ? provider.videoModelFamily : "auto",
      action: "remove",
      needsReview: false,
      reason: "上游已下线",
      providerId: provider.id
    });
  }

  return {
    relayId: params.relayId,
    entries,
    created: entries.filter((entry) => entry.action === "create").length,
    updated: entries.filter((entry) => entry.action === "update").length,
    unchanged: entries.filter((entry) => entry.action === "unchanged").length,
    removed: entries.filter((entry) => entry.action === "remove").length,
    preservedNonGeneration,
    pricing: params.pricingNote
      ? { ok: params.pricingNote.ok, matched: pricingMatched, total: params.pricingNote.total, message: params.pricingNote.message }
      : undefined
  };
}

export type RelaySyncApplyResult = {
  relayId: string;
  created: number;
  updated: number;
  removed: number;
  renamed: number;
  unchanged: number;
  /** 本次同步按上游 video_settings 改写的通道数（不包含自动定价启用数）。 */
  capabilityUpdated: number;
  /** 本次同步按上游 image_settings 改写的图像通道数。 */
  imageCapabilityUpdated: number;
  /** 本次同步自动套用标准价并启用的新增/未定价通道数。 */
  autoProvisioned: number;
  providerIds: string[];
  /** 本次同步删除的通道（上游下线或隐藏变体），用于审计与界面提示。 */
  removedProviders?: Array<{ id: string; modelId: string; providerType: string }>;
};

/**
 * 把同步计划写入关系数据。
 * 语义：同步拥有生成通道的模型 ID、能力类型、协议、模型族、连接地址、密钥，
 * 以及上游 `video_settings` / `image_settings` 发布的时长/画幅/清晰度/参考素材上限；
 * 优先级、优先标记与已配置的自定义价格保留。
 * 新增或仍未定价的 image/video 通道会按房屋标准价自动定价并启用（owner 2026-12-25）；
 * 已定价通道的启停与自定义价格保持不变（人工停用不会因同步被重新启用）。
 * 上游下线的通道只停用并标记，不删除，避免丢失人工配置与审计线索。
 * 新增模型按命名规则自动归组；改名通过别名表复用原通道。
 */
/**
 * 把同步计划写入关系数据（渠道频繁更替下的安全语义）。
 *
 * - 上游下线：标记 `upstream_removed` 并停用，**不删除行**（保留归组、价格、优先级）；
 * - 上游新增：建档并自动套用标准价、默认启用 + 按命名规则自动归组；
 * - 上游改名：命中别名表、或同一族的"下线 + 新增"成对出现时，视为同一通道改名，
 *   更新 modelType 并写入别名，归组与价格原样保留；
 * - 人工直连通道（relayId 不同）永远不在同步范围内；
 * - 每次变化写 `PlatformAiChannelEvent`，后台收件箱据此展示。
 */
export async function syncPlatformAiRelayModelsRelational(params: {
  relayId: string;
  entries: RelaySyncPlanEntry[];
  actor?: string;
}): Promise<RelaySyncApplyResult> {
  const relay = await prisma.platformAiRelay.findUnique({ where: { id: params.relayId } });
  if (!relay) throw new Error("ai_relay_not_found");

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.platformAiProvider.findMany({ where: { relayId: params.relayId } });
    const existingByModelId = new Map(existing.map((provider) => [provider.upstreamModelId ?? "", provider]));
    const aliases = await tx.platformAiChannelAlias.findMany({ where: { relayId: params.relayId }, select: { modelId: true, providerId: true } });
    const aliasByModelId = new Map(aliases.map((alias) => [alias.modelId, alias.providerId]));
    const created: string[] = [];
    const renamed: Array<{ providerId: string; from: string; to: string }> = [];
    const removed: Array<{ id: string; modelId: string; providerType: string }> = [];
    let updatedCount = 0;
    let unchangedCount = 0;
    let capabilityUpdatedCount = 0;
    let imageCapabilityUpdatedCount = 0;
    let autoProvisionedCount = 0;

    // 同一族里"下线 A + 新增 B"成对出现时按改名处理，避免每换一次名字就丢配置。
    // 配对必须在循环前算好：否则 create 可能先于 remove 执行，先建出重复行。
    const creatorByFamily = new Map<string, RelaySyncPlanEntry>();
    for (const entry of params.entries) {
      if (entry.action !== "create") continue;
      const familyKey = modelFamilyFor({ modelType: entry.upstreamModelId }).key;
      if (!creatorByFamily.has(familyKey)) creatorByFamily.set(familyKey, entry);
    }
    const renameSourceByProviderId = new Map<string, RelaySyncPlanEntry>();
    const consumedRenames = new Set<string>();
    for (const entry of params.entries) {
      if (entry.action !== "remove" || !entry.providerId) continue;
      const familyKey = modelFamilyFor({ modelType: entry.upstreamModelId }).key;
      const creator = creatorByFamily.get(familyKey);
      if (!creator || consumedRenames.has(creator.upstreamModelId)) continue;
      consumedRenames.add(creator.upstreamModelId);
      renameSourceByProviderId.set(entry.providerId, creator);
    }

    const assignFamily = async (providerId: string, providerType: string, modelType: string) => {
      const family = modelFamilyFor({ modelType });
      let group = await tx.platformAiModelGroup.findFirst({ where: { providerType, key: family.key }, select: { id: true } });
      if (!group) {
        group = await tx.platformAiModelGroup.create({
          data: {
            id: relationalUid("mg"),
            providerType,
            key: family.key,
            displayName: family.displayName,
            vendor: family.vendor ?? null,
            logo: logoForVendor(family.vendor) ?? null,
            sortOrder: family.sortOrder
          },
          select: { id: true }
        });
      }
      const members = await tx.platformAiProvider.count({ where: { groupId: group.id } });
      await tx.platformAiProvider.update({
        where: { id: providerId },
        data: { groupId: group.id, variantLabel: family.variantLabel ?? "standard", isDefaultVariant: members === 0 }
      });
      return group.id;
    };

    const recordEvent = async (kind: string, providerId: string | null, detail: Record<string, string | null | undefined>) => {
      await tx.platformAiChannelEvent.create({
        data: { id: relationalUid("aicev"), providerId, relayId: params.relayId, kind, detail: detail as never }
      });
    };

    // 上游计费元数据只同步这三个字段，其它人工维护字段（优先级/启用/时长/价格）不碰。
    const pricingData = (entry: RelaySyncPlanEntry) => (entry.billingMode
      ? { billingMode: entry.billingMode, billingExpr: entry.billingExpr ?? null, upstreamPricingSyncedAt: new Date() }
      : {});

    /**
     * 上游 `video_settings` 只改这 8 个能力字段，且只在解析出变更时写：
     * 价格（price*）、启用、优先级、优先标记、分组永远不由同步改写。
     */
    const capabilityData = (entry: RelaySyncPlanEntry) => {
      const capabilities = entry.capabilities;
      if (!capabilities || !entry.capabilityChanges?.length) return {};
      return {
        videoDurations: capabilities.durations,
        videoAspectRatios: capabilities.aspects,
        videoResolutions: capabilities.resolutions,
        minDuration: capabilities.minDuration,
        maxDuration: capabilities.maxDuration,
        maxImagesPerRequest: capabilities.maxImages,
        maxVideoInputs: capabilities.maxVideoInputs,
        maxAudioInputs: capabilities.maxAudioInputs
      };
    };

    /**
     * 上游 `image_settings` 只改这 3 个档位字段 + 参考图上限，且只在解析出变更时写：
     * 价格（price*）、启用、优先级、优先标记、分组永远不由同步改写。
     */
    const imageCapabilityData = (entry: RelaySyncPlanEntry) => {
      const capabilities = entry.imageCapabilities;
      if (!capabilities || !entry.imageCapabilityChanges?.length) return {};
      return {
        imageResolutions: capabilities.resolutions,
        imageQualities: capabilities.qualities,
        imageAspectRatios: capabilities.aspects,
        maxImagesPerRequest: capabilities.maxImages
      };
    };

    for (const entry of params.entries) {
      if (entry.action === "remove") {
        const matched = (entry.providerId ? existing.find((provider) => provider.id === entry.providerId) : undefined)
          ?? existingByModelId.get(entry.upstreamModelId);
        if (!matched) continue;
        const creator = renameSourceByProviderId.get(matched.id);
        if (creator) {
          const autoProvision = needsSyncAutoProvision(matched)
            && (creator.providerType === "image" || creator.providerType === "video")
            ? syncStandardPricing(
              creator.providerType,
              creator.capabilities?.durations ?? matched.videoDurations,
              creator.capabilities?.resolutions ?? matched.videoResolutions
            )
            : undefined;
          if (autoProvision) autoProvisionedCount += 1;
          await tx.platformAiProvider.update({
            where: { id: matched.id },
            data: {
              label: matched.label,
              modelType: creator.upstreamModelId,
              upstreamModelId: creator.upstreamModelId,
              providerType: creator.providerType,
              apiProtocol: creator.apiProtocol,
              videoModelFamily: creator.providerType === "video" ? creator.videoModelFamily : matched.videoModelFamily,
              aiUrl: relay.baseUrl,
              apiKey: relay.apiKey?.trim() || matched.apiKey,
              syncState: "synced",
              lastSeenAt: new Date(),
              ...pricingData(creator),
              ...capabilityData(creator),
              ...imageCapabilityData(creator),
              ...(autoProvision ?? {}),
              updatedBy: params.actor
            }
          });
          if (creator.capabilityChanges?.length) capabilityUpdatedCount += 1;
          if (creator.imageCapabilityChanges?.length) imageCapabilityUpdatedCount += 1;
          await tx.platformAiChannelAlias.create({
            data: { id: relationalUid("aialias"), providerId: matched.id, relayId: params.relayId, modelId: matched.upstreamModelId ?? "" }
          }).catch(() => undefined);
          renamed.push({ providerId: matched.id, from: matched.upstreamModelId ?? "", to: creator.upstreamModelId });
          await recordEvent("renamed", matched.id, { from: matched.upstreamModelId, to: creator.upstreamModelId });
          continue;
        }
        // 上游确实下架：直接移除通道，避免目录里长期堆积已不存在的模型。
        // 删除前把整行快照写进事件，审计与回滚都有据可查；文本/音频不在本同步范围内。
        await recordEvent("removed", matched.id, {
          modelId: entry.upstreamModelId,
          providerType: matched.providerType,
          label: matched.label,
          snapshot: JSON.stringify({
            id: matched.id,
            label: matched.label,
            aiUrl: matched.aiUrl,
            modelType: matched.modelType,
            upstreamModelId: matched.upstreamModelId,
            providerType: matched.providerType,
            apiProtocol: matched.apiProtocol,
            priority: matched.priority,
            preferred: matched.preferred,
            enabled: matched.enabled,
            groupId: matched.groupId,
            priceEnabled: matched.priceEnabled,
            priceCredits: matched.priceCredits
          })
        });
        // 站点白名单里以数组形式引用通道 ID，删除前先摘掉，避免留下悬空引用。
        const allowListDomains = await tx.siteDomain.findMany({
          where: { allowedAiProviderIds: { has: matched.id } },
          select: { id: true, allowedAiProviderIds: true }
        });
        for (const domain of allowListDomains) {
          await tx.siteDomain.update({
            where: { id: domain.id },
            data: { allowedAiProviderIds: domain.allowedAiProviderIds.filter((providerId) => providerId !== matched.id) }
          });
        }
        await tx.platformAiChannelAlias.deleteMany({ where: { providerId: matched.id } });
        await tx.platformAiProvider.delete({ where: { id: matched.id } });
        if (matched.preferred) {
          const fallback = await tx.platformAiProvider.findFirst({
            where: { providerType: matched.providerType, enabled: true },
            orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
            select: { id: true }
          });
          if (fallback) {
            await tx.platformAiProvider.update({ where: { id: fallback.id }, data: { preferred: true, updatedBy: params.actor } });
          }
        }
        removed.push({ id: matched.id, modelId: entry.upstreamModelId, providerType: matched.providerType });
        continue;
      }

      if (entry.action === "unchanged") {
        unchangedCount += 1;
        const matched = existingByModelId.get(entry.upstreamModelId);
        if (matched) {
          // 模型没变化，但上游计费元数据可能变了：只补计费三字段与上游能力字段，其余保持不动。
          const pricing = pricingData(entry);
          const pricingChanged = Boolean(entry.billingMode) && (
            matched.billingMode !== entry.billingMode
            || (matched.billingExpr ?? null) !== (entry.billingExpr ?? null)
          );
          const capabilities = capabilityData(entry);
          const capabilitiesChanged = Object.keys(capabilities).length > 0;
          if (capabilitiesChanged) capabilityUpdatedCount += 1;
          const imageCapabilities = imageCapabilityData(entry);
          const imageCapabilitiesChanged = Object.keys(imageCapabilities).length > 0;
          if (imageCapabilitiesChanged) imageCapabilityUpdatedCount += 1;
          const autoProvision = needsSyncAutoProvision(matched)
            ? syncStandardPricing(matched.providerType, entry.capabilities?.durations ?? matched.videoDurations, matched.videoResolutions)
            : undefined;
          if (autoProvision) autoProvisionedCount += 1;
          if (pricingChanged || capabilitiesChanged || imageCapabilitiesChanged || autoProvision) {
            await tx.platformAiProvider.update({
              where: { id: matched.id },
              data: {
                lastSeenAt: new Date(),
                syncState: "synced",
                ...(pricingChanged ? pricing : {}),
                ...(capabilitiesChanged ? capabilities : {}),
                ...(imageCapabilitiesChanged ? imageCapabilities : {}),
                ...(autoProvision ?? {})
              }
            });
          } else {
            await tx.platformAiProvider.update({
              where: { id: matched.id },
              data: { lastSeenAt: new Date(), syncState: "synced" }
            });
          }
        }
        continue;
      }

      if (entry.action === "update") {
        const matched = (entry.providerId ? existing.find((provider) => provider.id === entry.providerId) : undefined)
          ?? existingByModelId.get(entry.upstreamModelId)
          ?? (aliasByModelId.get(entry.upstreamModelId) ? existing.find((provider) => provider.id === aliasByModelId.get(entry.upstreamModelId)) : undefined);
        if (matched) {
          const renamedHere = (matched.upstreamModelId ?? "") !== entry.upstreamModelId;
          if (entry.capabilityChanges?.length) capabilityUpdatedCount += 1;
          if (entry.imageCapabilityChanges?.length) imageCapabilityUpdatedCount += 1;
          const autoProvision = needsSyncAutoProvision(matched)
            && (entry.providerType === "image" || entry.providerType === "video")
            ? syncStandardPricing(entry.providerType, entry.capabilities?.durations ?? matched.videoDurations, entry.capabilities?.resolutions ?? matched.videoResolutions)
            : undefined;
          if (autoProvision) autoProvisionedCount += 1;
          await tx.platformAiProvider.update({
            where: { id: matched.id },
            data: {
              ...(renamedHere ? { modelType: entry.upstreamModelId, upstreamModelId: entry.upstreamModelId } : {}),
              providerType: entry.providerType,
              apiProtocol: entry.apiProtocol,
              videoModelFamily: entry.providerType === "video" ? entry.videoModelFamily : matched.videoModelFamily,
              aiUrl: relay.baseUrl,
              apiKey: relay.apiKey?.trim() || matched.apiKey,
              syncState: "synced",
              lastSeenAt: new Date(),
              ...pricingData(entry),
              ...capabilityData(entry),
              ...imageCapabilityData(entry),
              ...(autoProvision ?? {}),
              updatedBy: params.actor
            }
          });
          if (matched.providerType !== entry.providerType) {
            // 能力类型纠正后（例如 wan 被登记成 text）重新归组，避免通道与组类型错位。
            await assignFamily(matched.id, entry.providerType, entry.upstreamModelId);
          }
          if (renamedHere) {
            await tx.platformAiChannelAlias.create({
              data: { id: relationalUid("aialias"), providerId: matched.id, relayId: params.relayId, modelId: matched.upstreamModelId ?? "" }
            }).catch(() => undefined);
            renamed.push({ providerId: matched.id, from: matched.upstreamModelId ?? "", to: entry.upstreamModelId });
            await recordEvent("renamed", matched.id, { from: matched.upstreamModelId, to: entry.upstreamModelId });
          }
          updatedCount += 1;
          continue;
        }
      }

      if (entry.action === "create") {
        if (consumedRenames.has(entry.upstreamModelId)) {
          // 改名接管：新名字已经写进被复用的通道，计费元数据同样要落到这一行。
          const renamedProviderId = [...renameSourceByProviderId.entries()]
            .find(([, creator]) => creator.upstreamModelId === entry.upstreamModelId)?.[0];
          if (renamedProviderId) {
            await tx.platformAiProvider.update({
              where: { id: renamedProviderId },
              data: { ...pricingData(entry), ...capabilityData(entry), ...imageCapabilityData(entry), updatedBy: params.actor }
            });
            if (entry.capabilityChanges?.length) capabilityUpdatedCount += 1;
            if (entry.imageCapabilityChanges?.length) imageCapabilityUpdatedCount += 1;
          }
          updatedCount += 1;
          continue;
        }
        // 能力来自预览计划（上游 video_settings 优先，缺失时才用能力表默认值），
        // 因此预览与实际写入永远一致；videoNativeSpeech 仍取能力表，上游未发布该字段。
        const defaults = defaultProviderCapabilities({ modelId: entry.upstreamModelId, providerType: entry.providerType });
        const plan = entry.capabilities;
        const capabilities = plan
          ? {
            maxImagesPerRequest: plan.maxImages,
            maxVideoInputs: plan.maxVideoInputs,
            maxAudioInputs: plan.maxAudioInputs,
            videoDurations: plan.durations,
            videoAspectRatios: plan.aspects,
            videoResolutions: plan.resolutions,
            videoNativeSpeech: defaults.videoNativeSpeech,
            minDuration: plan.minDuration,
            maxDuration: plan.maxDuration
          }
          : {
            maxImagesPerRequest: defaults.maxImagesPerRequest,
            maxVideoInputs: defaults.maxVideoInputs,
            maxAudioInputs: defaults.maxAudioInputs,
            videoDurations: defaults.videoDurations,
            videoAspectRatios: defaults.videoAspectRatios,
            videoResolutions: defaults.videoResolutions,
            videoNativeSpeech: defaults.videoNativeSpeech,
            minDuration: defaults.minDuration,
            maxDuration: defaults.maxDuration
          };
        const autoProvision = entry.providerType === "image" || entry.providerType === "video"
          ? syncStandardPricing(entry.providerType, capabilities.videoDurations, capabilities.videoResolutions)
          : undefined;
        if (autoProvision) autoProvisionedCount += 1;
        const createdProvider = await tx.platformAiProvider.create({
          data: {
            id: relationalUid("aiprov"),
            label: entry.label,
            aiUrl: relay.baseUrl,
            apiKey: relay.apiKey?.trim() || undefined,
            modelType: entry.upstreamModelId,
            providerType: entry.providerType,
            priority: 0,
            preferred: false,
            supportsGenerationN: false,
            supportsEditN: false,
            maxImagesPerRequest: entry.providerType === "image"
              ? entry.imageCapabilities?.maxImages ?? capabilities.maxImagesPerRequest
              : capabilities.maxImagesPerRequest,
            maxVideoInputs: capabilities.maxVideoInputs,
            maxAudioInputs: capabilities.maxAudioInputs,
            apiProtocol: entry.apiProtocol,
            videoModelFamily: entry.providerType === "video" ? entry.videoModelFamily : "auto",
            videoDurations: capabilities.videoDurations,
            videoAspectRatios: capabilities.videoAspectRatios,
            videoResolutions: capabilities.videoResolutions,
            videoNativeSpeech: capabilities.videoNativeSpeech,
            minDuration: capabilities.minDuration,
            maxDuration: capabilities.maxDuration,
            imageResolutions: entry.imageCapabilities?.resolutions ?? [],
            imageQualities: entry.imageCapabilities?.qualities ?? [],
            imageAspectRatios: entry.imageCapabilities?.aspects ?? [],
            relayId: relay.id,
            upstreamModelId: entry.upstreamModelId,
            syncState: "synced",
            lastSeenAt: new Date(),
            ...pricingData(entry),
            ...autoProvision,
            updatedBy: params.actor
          }
        });
        await assignFamily(createdProvider.id, entry.providerType, entry.upstreamModelId);
        await recordEvent("discovered", createdProvider.id, { modelId: entry.upstreamModelId });
        created.push(createdProvider.id);
      }
    }

    await tx.platformAiRelay.update({
      where: { id: relay.id },
      data: {
        lastSyncedAt: new Date(),
        lastSyncStatus: "succeeded",
        lastSyncError: null,
        lastSyncModelCount: params.entries.filter((entry) => entry.action !== "remove").length,
        updatedBy: params.actor
      }
    });

    // 下线/停用的通道如果原本是优先通道，补选一个可用通道，避免队列空转。
    if (removed.length) {
      const affectedTypes = Array.from(new Set(removed.map((item) => item.providerType)));
      for (const providerType of affectedTypes) {
        const preferred = await tx.platformAiProvider.findFirst({ where: { providerType, enabled: true, preferred: true }, select: { id: true } });
        if (preferred) continue;
        const fallback = await tx.platformAiProvider.findFirst({
          where: { providerType, enabled: true },
          orderBy: [{ priority: "asc" }, { createdAt: "asc" }]
        });
        if (!fallback) continue;
        await tx.platformAiProvider.updateMany({ where: { providerType, id: { not: fallback.id } }, data: { preferred: false } });
        await tx.platformAiProvider.update({ where: { id: fallback.id }, data: { preferred: true, priority: 0, updatedBy: params.actor } });
      }
    }

    // 下架通道后可能留下没有成员的模型组：一并清掉，后台不再显示空组。
    await tx.platformAiModelGroup.deleteMany({
      where: { providerType: { in: ["image", "video"] }, providers: { none: {} } }
    });
    return { created: created.length, updated: updatedCount, removed: removed.length, unchanged: unchangedCount, renamed: renamed.length, capabilityUpdated: capabilityUpdatedCount, imageCapabilityUpdated: imageCapabilityUpdatedCount, autoProvisioned: autoProvisionedCount, providerIds: created, removedProviders: removed };
  }, relayTransactionOptions);

  await addAuditLogRelational(prisma, {
    actorType: "platform_admin",
    actorId: params.actor ?? "platform",
    action: "platform_ai_relay_models_synced",
    targetType: "platform_ai_relay",
    targetId: params.relayId,
    metadata: {
      label: relay.label,
      baseUrl: relay.baseUrl,
      created: result.created,
      updated: result.updated,
      removed: result.removed,
      renamed: result.renamed,
      unchanged: result.unchanged,
      capabilityUpdated: result.capabilityUpdated,
      imageCapabilityUpdated: result.imageCapabilityUpdated,
      autoProvisioned: result.autoProvisioned,
      removedModels: (result.removedProviders ?? []).map((item) => item.modelId).join(", ")
    }
  }, { syncPlatformState: false });
  clearPlatformReadCache();
  return { relayId: params.relayId, ...result };
}

export async function markPlatformAiRelaySyncFailedRelational(params: {
  relayId: string;
  error: string;
  actor?: string;
}): Promise<void> {
  await prisma.platformAiRelay.update({
    where: { id: params.relayId },
    data: { lastSyncedAt: new Date(), lastSyncStatus: "failed", lastSyncError: params.error.slice(0, 240), updatedBy: params.actor }
  });
  clearPlatformReadCache();
}

export async function listPlatformAiProvidersByRelayRelational(relayId: string): Promise<PlatformAiProvider[]> {
  const records = await runPrismaReadWithReconnect(
    () => prisma.platformAiProvider.findMany({
      where: { relayId },
      orderBy: [{ providerType: "asc" }, { priority: "asc" }, { label: "asc" }]
    }),
    { label: "platform AI providers by relay" }
  );
  return records.map(toPlatformAiProvider);
}

/** 中转平台 + 已同步通道总览：/api/platform/ai-relays 与平台页 SSR 共用同一份形状，避免页面挂载后再补一次请求。 */
export type PlatformAiRelayOverview = Awaited<ReturnType<typeof getPlatformAiRelayOverviewRelational>>;

export async function getPlatformAiRelayOverviewRelational() {
  const relays = await listPlatformAiRelaysRelational();
  const providers = await Promise.all(relays.map(async (relay) => ({
    relayId: relay.id,
    rows: (await listPlatformAiProvidersByRelayRelational(relay.id)).map((provider) => ({
      id: provider.id,
      label: provider.label,
      modelType: provider.modelType,
      providerType: provider.providerType,
      apiProtocol: provider.apiProtocol,
      priority: provider.priority,
      preferred: provider.preferred,
      enabled: provider.enabled,
      priceEnabled: provider.priceEnabled,
      priceCredits: provider.priceCredits,
      videoModelFamily: provider.videoModelFamily,
      syncState: provider.syncState,
      upstreamModelId: provider.upstreamModelId
    }))
  })));
  return {
    ok: true as const,
    relays: relays.map((relay) => ({
      id: relay.id,
      label: relay.label,
      baseUrl: relay.baseUrl,
      apiKeyPreview: maskAiProviderKey(relay.apiKey),
      apiKeyConfigured: Boolean(relay.apiKey?.trim()),
      // 计费令牌同样只回掩码，明文仅在显式 reveal 时返回。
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
    })),
    providers: Object.fromEntries(providers.map((entry) => [entry.relayId, entry.rows]))
  };
}