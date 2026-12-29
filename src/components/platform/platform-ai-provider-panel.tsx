"use client";

import { useEffect, useMemo, useRef, useState, type Dispatch, type DragEvent as ReactDragEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type SetStateAction } from "react";
import { useRouter } from "next/navigation";
import { Activity, Bot, ChevronDown, ChevronRight, Clock, Coins, Cpu, Eye, EyeOff, GripVertical, KeyRound, Layers, Pencil, PlugZap, Power, PowerOff, Plus, Save, Search, ShieldCheck, Trash2, X } from "lucide-react";
import {
  ErpCheckboxRow,
  ErpField,
  ErpFormGrid,
  ErpInput,
  ErpSection,
  ErpSelect,
  ErpStatGrid,
  ErpToolbar,
  ErpToolbarField
} from "@/components/admin/erp-primitives";
import { StatusPill } from "@/components/ui";
import { PlatformListPager, usePlatformListPagination } from "@/components/platform/platform-list-pagination";
import { platformAiProviderTypeLabel, platformAiProviderTypes, type PlatformAiProviderType } from "@/lib/ai-provider-type";
import { platformJsonHeaders } from "@/lib/client-csrf";
import {
  IMAGE_PROVIDER_ASPECT_RATIOS,
  IMAGE_PROVIDER_OUTPUT_FORMATS,
  IMAGE_PROVIDER_QUALITIES,
  IMAGE_PROVIDER_RESOLUTIONS,
  type ImageProviderAspectRatio,
  type ImageProviderOutputFormat,
  type ImageProviderQuality,
  type ImageProviderResolution
} from "@/lib/tokengo-image";
import type { AiProviderProtocolSetting } from "@/lib/video-provider-family";
import {
  AI_PROVIDER_REFERENCE_LIMIT_MAX,
  AI_PROVIDER_VIDEO_ASPECT_OPTIONS,
  AI_PROVIDER_VIDEO_DURATION_MAX,
  AI_PROVIDER_VIDEO_DURATION_MIN,
  AI_PROVIDER_VIDEO_DURATION_OPTIONS,
  AI_PROVIDER_VIDEO_RESOLUTION_DEFAULTS,
  AI_PROVIDER_VIDEO_RESOLUTION_OPTIONS,
  deriveAiProviderVideoDurationAnchors,
  isValidAiProviderVideoDurationRange
} from "@/lib/ai-provider-video-options";
import { resolveAiProviderPrice } from "@/lib/ai-provider-pricing";
import { sortProvidersForSelection, type ProviderSelectionStrategy } from "@/lib/provider-selection-strategy";
import { groupProvidersByFamily } from "@/lib/ai-model-family";
import type { PlatformAiModelGroup } from "@/lib/types";
import { MODEL_LOGO_OPTIONS, ModelLogo } from "@/components/model-logo";

type AiProviderRow = {
  id: string;
  label: string;
  aiUrl: string;
  modelType: string;
  providerType: PlatformAiProviderType;
  priority: number;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
  isCurrent: boolean;
  preferred: boolean;
  enabled: boolean;
  supportsGenerationN: boolean;
  supportsEditN: boolean;
  maxImagesPerRequest: number;
  maxVideoInputs?: number;
  maxAudioInputs?: number;
  imageAspectRatio: ImageProviderAspectRatio;
  imageResolution: ImageProviderResolution;
  imageQuality: ImageProviderQuality;
  imageOutputFormat: ImageProviderOutputFormat;
  apiProtocol?: AiProviderProtocolSetting;
  videoModelFamily?: "auto" | "grok" | "gemini";
  videoDurations?: number[];
  videoAspectRatios?: string[];
  videoResolutions?: string[];
  videoNativeSpeech?: boolean | null;
  groupId?: string | null;
  variantLabel?: string | null;
  isDefaultVariant?: boolean;
  familyOverride?: boolean;
  healthState?: "unknown" | "healthy" | "degraded" | "down";
  channelStats?: Record<string, { samples: number; ok: number; failed: number; fallbackIn: number; successRate: number; p50Ms: number | null; p95Ms?: number | null }> | null;
  consecutiveFailures?: number;
  cooldownUntil?: string | null;
  lastProbeAt?: string | null;
  lastProbeError?: string | null;
  priceReviewedAt?: string | null;
  syncState?: "manual" | "synced" | "upstream_removed";
  priceEnabled?: boolean;
  priceCredits?: number;
  priceVideoDurations?: Record<string, number>;
  priceVideoResolutions?: Record<string, number>;
  priceImageQualities?: Record<string, number>;
  priceImageResolutions?: Record<string, number>;
  priceImageInput?: number;
  priceVideoInput?: number;
  priceVideoInputPerSecond?: number;
  priceAudioInput?: number;
  priceAudioInputPerSecond?: number;
  /** 上游计费形态：按次选择固定秒数档位，按秒维护连续时长范围。 */
  billingMode?: "per_request" | "per_second";
  minDuration?: number | null;
  maxDuration?: number | null;
  billingExpr?: string | null;
  upstreamPricingSyncedAt?: string | null;
  status: {
    configured: boolean;
    enabled: boolean;
    runnable: boolean;
    aiUrlConfigured: boolean;
    apiKeyConfigured: boolean;
    apiKeyPreview: string;
    label: string;
    aiUrl: string;
    modelType: string;
    protocol: string;
  };
};

type ModelGroupRow = PlatformAiModelGroup & {
  channels: number;
  enabledChannels: number;
  runnableChannels: number;
  fromCredits?: number;
  toCredits?: number;
};

type ModelGroupsPayload = {
  ok?: boolean;
  groups?: ModelGroupRow[];
  ungrouped?: Array<{ id: string; label: string; modelType: string; providerType: string }>;
};

type AiProviderPayload = {
  ok: boolean;
  selectionStrategy?: ProviderSelectionStrategy;
  smartPolicy?: { windowDays: number; minSamples: number; priorWeight: number; latencyTolerancePct: number; degradedFailRate: number; downFailRate: number };
  source?: "relational" | "json-fallback";
  message?: string;
  accepted?: boolean;
  jobId?: string;
  currentProviderId: string;
  currentProviderIds?: Record<PlatformAiProviderType, string>;
  modelTypes: string[];
  providers: AiProviderRow[];
  summary: {
    totalProviders: number;
    enabledProviders: number;
    configuredProviders: number;
    runnableProviders: number;
    currentConfigured: boolean;
    byType?: Record<PlatformAiProviderType, {
      totalProviders: number;
      enabledProviders: number;
      configuredProviders: number;
      runnableProviders: number;
      currentProviderId: string;
      currentConfigured: boolean;
    }>;
  };
  test?: { ok: boolean; status?: number; method?: "HEAD" | "GET"; message: string };
  apiKey?: string;
};

type ProviderFormState = {
  id: string;
  label: string;
  aiUrl: string;
  apiKey: string;
  modelType: string;
  providerType: PlatformAiProviderType;
  apiProtocol: AiProviderProtocolSetting;
  videoModelFamily: "auto" | "grok" | "gemini";
  videoDurations: number[];
  minDuration: number;
  maxDuration: number;
  videoAspectRatios: string[];
  videoResolutions: string[];
  videoNativeSpeech: boolean | null;
  priority: number;
  makeCurrent: boolean;
  enabled: boolean;
  supportsGenerationN: boolean;
  supportsEditN: boolean;
  maxImagesPerRequest: number;
  maxVideoInputs: number;
  maxAudioInputs: number;
  imageAspectRatio: ImageProviderAspectRatio;
  imageResolution: ImageProviderResolution;
  imageQuality: ImageProviderQuality;
  imageOutputFormat: ImageProviderOutputFormat;
  priceEnabled: boolean;
  priceCredits: number;
  priceVideoDurations: Record<string, number>;
  priceVideoResolutions: Record<string, number>;
  priceImageQualities: Record<string, number>;
  priceImageResolutions: Record<string, number>;
  priceImageInput: number;
  priceVideoInput: number;
  priceVideoInputPerSecond: number;
  priceAudioInput: number;
  priceAudioInputPerSecond: number;
  /** 计费方式：按次维护固定档位，按秒维护连续时长范围。 */
  billingMode: "per_request" | "per_second";
  billingExpr?: string;
  upstreamPricingSyncedAt?: string;
  groupId: string | null;
  variantLabel: string;
  isDefaultVariant: boolean;
  familyOverride: boolean;
};

type EditorMode = "create" | "edit";

const videoProtocolOptions: Array<[AiProviderProtocolSetting, string]> = [
  ["auto", "自动识别旧通道"],
  ["lk888-media", "LK888 Media Task"],
  ["openai-videos", "OpenAI Videos 兼容"],
  ["huitu-openapi", "Huitu OpenAPI"],
  ["tokengo-media", "TokenGo Media"]
];

/** 视频可选档位：与 API 校验、存储归一化共用同一份选项。 */
const durationOptions: number[] = [...AI_PROVIDER_VIDEO_DURATION_OPTIONS];
const aspectOptions: string[] = [...AI_PROVIDER_VIDEO_ASPECT_OPTIONS];
/** 视频分辨率档位（独立于图片分辨率）。 */
const videoResolutionOptions: string[] = [...AI_PROVIDER_VIDEO_RESOLUTION_OPTIONS];
/** 图片画质档位。 */
const imageQualityOptions = ["auto", "low", "medium", "high"] as const;

function durationRangeFromProvider(
  durations: number[] | undefined,
  minDuration?: number | null,
  maxDuration?: number | null
): { minDuration: number; maxDuration: number } {
  const sorted = [...new Set((durations ?? [6, 10, 15]).filter((value) => Number.isSafeInteger(value) && value > 0))].sort((left, right) => left - right);
  const min = Number(minDuration);
  const max = Number(maxDuration);
  if (Number.isSafeInteger(min) && Number.isSafeInteger(max)
    && min >= AI_PROVIDER_VIDEO_DURATION_MIN && max <= AI_PROVIDER_VIDEO_DURATION_MAX && min <= max) {
    return { minDuration: min, maxDuration: max };
  }
  return {
    minDuration: Math.max(AI_PROVIDER_VIDEO_DURATION_MIN, sorted[0] ?? 4),
    maxDuration: Math.min(AI_PROVIDER_VIDEO_DURATION_MAX, sorted.at(-1) ?? 30)
  };
}

function emptyProviderForm(providerType: PlatformAiProviderType, priority = 0): ProviderFormState {
  return {
    id: "", label: "", aiUrl: "", apiKey: "", modelType: "", providerType,
    apiProtocol: "auto", videoModelFamily: "auto", videoDurations: [6, 10, 15], minDuration: 4, maxDuration: 30, billingMode: "per_request",
    videoAspectRatios: ["9:16", "1:1", "16:9"], videoResolutions: [...AI_PROVIDER_VIDEO_RESOLUTION_DEFAULTS], videoNativeSpeech: null, priority,
    makeCurrent: true, enabled: true, supportsGenerationN: false,
    supportsEditN: providerType === "image", maxImagesPerRequest: providerType === "image" ? 8 : 1,
    maxVideoInputs: 1, maxAudioInputs: 1,
    groupId: null, variantLabel: "", isDefaultVariant: false, familyOverride: false,
    imageAspectRatio: "auto", imageResolution: "1K", imageQuality: "low", imageOutputFormat: "png",
    priceEnabled: false, priceCredits: 0,
    priceVideoDurations: {}, priceVideoResolutions: {}, priceImageQualities: {}, priceImageResolutions: {},
    priceImageInput: 0, priceVideoInput: 0, priceVideoInputPerSecond: 0, priceAudioInput: 0, priceAudioInputPerSecond: 0
  };
}

function providerForm(provider: AiProviderRow): ProviderFormState {
  const videoDurations = provider.videoDurations?.length ? provider.videoDurations : [6, 10, 15];
  const durationRange = durationRangeFromProvider(videoDurations, provider.minDuration, provider.maxDuration);
  return {
    ...emptyProviderForm(provider.providerType, provider.priority),
    id: provider.id,
    label: provider.label,
    aiUrl: provider.aiUrl,
    modelType: provider.modelType,
    apiProtocol: provider.apiProtocol ?? "auto",
    videoModelFamily: provider.videoModelFamily ?? "auto",
    videoDurations,
    minDuration: durationRange.minDuration,
    maxDuration: durationRange.maxDuration,
    videoAspectRatios: provider.videoAspectRatios?.length ? provider.videoAspectRatios : ["9:16", "1:1", "16:9"],
    videoResolutions: provider.videoResolutions?.length ? provider.videoResolutions : [...AI_PROVIDER_VIDEO_RESOLUTION_DEFAULTS],
    videoNativeSpeech: provider.videoNativeSpeech ?? null,
    makeCurrent: provider.isCurrent,
    enabled: provider.enabled,
    supportsGenerationN: provider.supportsGenerationN,
    supportsEditN: provider.supportsEditN,
    maxImagesPerRequest: provider.maxImagesPerRequest || 1,
    maxVideoInputs: provider.maxVideoInputs ?? 1,
    maxAudioInputs: provider.maxAudioInputs ?? 1,
    groupId: provider.groupId ?? null,
    variantLabel: provider.variantLabel ?? "",
    isDefaultVariant: Boolean(provider.isDefaultVariant),
    familyOverride: Boolean(provider.familyOverride),
    imageAspectRatio: provider.imageAspectRatio ?? "auto",
    imageResolution: provider.imageResolution ?? "1K",
    imageQuality: provider.imageQuality ?? "low",
    imageOutputFormat: provider.imageOutputFormat ?? "png",
    priceEnabled: Boolean(provider.priceEnabled),
    priceCredits: provider.priceCredits ?? 0,
    priceVideoDurations: { ...(provider.priceVideoDurations ?? {}) },
    priceVideoResolutions: { ...(provider.priceVideoResolutions ?? {}) },
    priceImageQualities: { ...(provider.priceImageQualities ?? {}) },
    priceImageResolutions: { ...(provider.priceImageResolutions ?? {}) },
    priceImageInput: provider.priceImageInput ?? 0,
    priceVideoInput: provider.priceVideoInput ?? 0,
    priceVideoInputPerSecond: provider.priceVideoInputPerSecond ?? 0,
    priceAudioInput: provider.priceAudioInput ?? 0,
    priceAudioInputPerSecond: provider.priceAudioInputPerSecond ?? 0,
    billingMode: provider.billingMode ?? "per_request",
    billingExpr: provider.billingExpr ?? undefined,
    upstreamPricingSyncedAt: provider.upstreamPricingSyncedAt ?? undefined
  };
}

function errorLabel(code?: string): string {
  return {
    platform_login_required: "平台登录已失效，请重新登录后再保存。",
    platform_forbidden: "当前平台账号没有权限修改 AI 供应商配置。",
    csrf_token_required: "安全令牌缺失，请刷新页面后重试。",
    csrf_token_mismatch: "安全令牌不匹配，请刷新页面后重试。",
    rate_limited: "操作太频繁，请稍等后重试。",
    missing_ai_provider_label: "请输入供应商名称。",
    missing_ai_provider_url: "请输入 AI URL。",
    invalid_ai_provider_url: "请输入有效的 http/https AI URL。",
    missing_ai_provider_api_key: "请输入 API Key，或编辑已有供应商时保留原密钥。",
    missing_ai_provider_model_type: "请输入模型 ID。",
    invalid_ai_provider_priority: "执行顺序必须是 P0–P99 的整数。",
    invalid_ai_provider_video_durations: "视频时长必须是 1–120 秒之间的整数，至少保留一个。",
    invalid_ai_provider_video_duration_range: "按秒计费的时长范围需为 1–120 之间的整数，且最短时长不能大于最长时长。",
    invalid_ai_provider_billing_mode: "计费方式不正确，请选择按次或按秒。",
    invalid_ai_provider_video_aspects: "视频画幅格式不正确，请使用「宽:高」格式，例如 9:16。",
    invalid_ai_provider_video_resolutions: "视频分辨率格式不正确，请使用 720p 这类档位，至少保留一个。",
    invalid_ai_provider_reference_limit: `参考素材上限必须是 0–${AI_PROVIDER_REFERENCE_LIMIT_MAX} 的整数（0 表示不支持）。`,
    missing_ai_provider: "请选择 AI 供应商。",
    ai_provider_not_found: "AI 供应商不存在。",
    ai_provider_delete_last: "至少需要保留一个 AI 供应商。",
    ai_provider_delete_failed: "AI 供应商删除失败。"
  }[code ?? ""] ?? code ?? "unknown error";
}

function normalizeProviderPriority(value: unknown, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.min(99, Math.max(0, Math.trunc(numeric))) : Math.min(99, Math.max(0, Math.trunc(fallback)));
}

function providerDurationText(provider: Pick<AiProviderRow, "billingMode" | "minDuration" | "maxDuration" | "videoDurations">) {
  const min = Number(provider.minDuration);
  const max = Number(provider.maxDuration);
  if (provider.billingMode === "per_second"
    && Number.isSafeInteger(min) && Number.isSafeInteger(max) && min > 0 && max >= min) {
    return `${min}–${max}s 按秒`;
  }
  return `${(provider.videoDurations ?? [6, 10, 15]).join("/")}s`;
}

function providerCapabilityText(provider: AiProviderRow) {
  if (provider.providerType === "video") {
    const speech = provider.videoNativeSpeech === null || provider.videoNativeSpeech === undefined ? "音频自动识别" : provider.videoNativeSpeech ? "原生音频" : "无原生音频";
    const references = `参考素材 图${provider.maxImagesPerRequest}/视频${provider.maxVideoInputs ?? 1}/音频${provider.maxAudioInputs ?? 1}`;
    return `${providerDurationText(provider)} · ${(provider.videoAspectRatios ?? ["9:16", "1:1", "16:9"]).join("/")} · ${(provider.videoResolutions ?? [...AI_PROVIDER_VIDEO_RESOLUTION_DEFAULTS]).join("/")} · ${speech} · ${references}`;
  }
  if (provider.providerType === "image") {
    const mode = provider.supportsEditN ? "支持图生图" : "纯文生图";
    return `${mode} · 最多 ${provider.maxImagesPerRequest} 张参考图`;
  }
  if (provider.providerType === "audio") return "独立音频供应商 · 仅配置";
  return "Chat Completions";
}

/** 上游计费形态的展示文案；按秒与按次在后台列表和详情里统一用中文标识。 */
function billingModeLabel(mode?: "per_request" | "per_second") {
  return mode === "per_second" ? "按秒计费" : "按次计费";
}

function billingModePillClass(mode?: "per_request" | "per_second") {
  return mode === "per_second"
    ? "border-[#c7d7fb] bg-[#eef4ff] text-[#245bd3]"
    : "border-[#f1d3a4] bg-[#fff7ea] text-[#a35a12]";
}

function providerBillingDurations(provider: AiProviderRow): number[] {
  return [...new Set((provider.videoDurations ?? []).map(Number).filter((value) => Number.isSafeInteger(value) && value > 0))]
    .sort((left, right) => left - right);
}

function providerBillingResolutions(provider: AiProviderRow): string[] {
  return [...new Set((provider.videoResolutions ?? [...AI_PROVIDER_VIDEO_RESOLUTION_DEFAULTS]).map((value) => String(value).trim()).filter(Boolean))];
}

/** 列表价格下方的计费摘要：按秒显示连续范围，按次显示固定秒数与分辨率档位。 */
function providerBillingHint(provider: AiProviderRow) {
  if (provider.providerType !== "video") return "";
  if (provider.billingMode === "per_second") {
    const min = Number(provider.minDuration);
    const max = Number(provider.maxDuration);
    if (Number.isSafeInteger(min) && Number.isSafeInteger(max) && min > 0 && max >= min) return `${min}–${max} 秒可选`;
    const durations = providerBillingDurations(provider);
    return durations.length ? `${durations.join("/")} 秒档位` : "连续时长";
  }
  const durations = providerBillingDurations(provider);
  const resolutions = providerBillingResolutions(provider);
  const durationText = !durations.length
    ? "时长未配置"
    : durations.length <= 4
      ? `${durations.join("/")} 秒`
      : `${durations[0]}–${durations[durations.length - 1]} 秒（${durations.length} 档）`;
  return `固定 ${durationText}${resolutions.length ? ` · ${resolutions.join("/")}` : ""}`;
}

function providerBillingTitle(provider: AiProviderRow) {
  if (provider.providerType !== "video") return "";
  const durations = providerBillingDurations(provider);
  const resolutions = providerBillingResolutions(provider);
  const resolutionText = resolutions.length ? resolutions.join("/") : "未配置";
  if (provider.billingMode === "per_second") {
    const min = Number(provider.minDuration);
    const max = Number(provider.maxDuration);
    const rangeText = Number.isSafeInteger(min) && Number.isSafeInteger(max) && min > 0 && max >= min
      ? `${min}–${max} 秒内任意整秒可生成`
      : `可选时长 ${durations.join("/")} 秒`;
    return `按秒计费：${rangeText} · 分辨率 ${resolutionText}`;
  }
  return `按次计费：固定 ${durations.join("/")} 秒档位 · 分辨率 ${resolutionText}`;
}

function providerBillingSummary(providers: AiProviderRow[]) {
  const video = providers.filter((provider) => provider.providerType === "video");
  if (!video.length) return "";
  const perSecond = video.filter((provider) => provider.billingMode === "per_second").length;
  const perRequest = video.length - perSecond;
  if (perSecond && perRequest) return `按秒 ${perSecond} 个 / 按次 ${perRequest} 个`;
  return perSecond ? "全部按秒计费" : "全部按次计费";
}

/** 列表上的价格摘要：显示基础价与已配置的档位数量。 */
function providerPriceText(provider: AiProviderRow) {
  if (!provider.priceEnabled) return "沿用主题价";
  const matrix = provider.providerType === "video"
    ? { ...(provider.priceVideoDurations ?? {}), ...(provider.priceVideoResolutions ?? {}) }
    : provider.providerType === "image"
      ? { ...(provider.priceImageQualities ?? {}), ...(provider.priceImageResolutions ?? {}) }
      : {};
  const tierCount = Object.keys(matrix).length;
  const base = provider.priceCredits ?? 0;
  return tierCount ? `基础 ${base} 分 · ${tierCount} 个档位价` : `基础 ${base} 分`;
}

function protocolText(protocol: string) {
  return ({
    "lk888-media": "LK888 Media Task",
    "openai-videos": "OpenAI Videos 兼容",
    "huitu-openapi": "Huitu OpenAPI",
    "tokengo-media": "TokenGo Media",
    "tokengo-image": "TokenGo Images",
    "openai-compatible": "OpenAI 兼容",
    auto: "自动识别旧通道"
  } as Record<string, string>)[protocol] ?? protocol ?? "未知";
}

function providerRunnable(provider?: AiProviderRow) {
  return Boolean(provider?.enabled && provider.status.configured);
}


function detailDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}

function priceMatrixRows(record?: Record<string, number> | null) {
  return Object.entries(record ?? {})
    .sort(([left], [right]) => {
      const leftNumber = Number(left);
      const rightNumber = Number(right);
      if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) return leftNumber - rightNumber;
      return left.localeCompare(right);
    })
    .map(([key, value]) => ({ key, value: Number(value) || 0 }));
}

function syncStateLabel(value?: AiProviderRow["syncState"]) {
  if (value === "synced") return "上游同步";
  if (value === "upstream_removed") return "上游已下线";
  return "手动维护";
}

function healthStateLabel(value?: AiProviderRow["healthState"]) {
  if (value === "healthy") return "健康";
  if (value === "degraded") return "不稳定";
  if (value === "down") return "已熔断";
  return "未检测";
}

function nativeSpeechLabel(value?: boolean | null) {
  if (value === true) return "原生音频";
  if (value === false) return "无原生音频";
  return "自动识别";
}

function DetailField({ label, children, mono = false, className = "" }: { label: string; children: ReactNode; mono?: boolean; className?: string }) {
  return <div className={`min-w-0 rounded-lg border border-[#edf1f6] bg-[#fbfcfe] px-3 py-2.5 ${className}`}>
    <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#98a2b3]">{label}</dt>
    <dd className={`mt-1 min-w-0 break-words text-[12px] leading-5 text-[#344054] ${mono ? "font-mono text-[11px]" : ""}`}>{children}</dd>
  </div>;
}

function DetailSection({ title, description, icon, children }: { title: string; description?: string; icon: ReactNode; children: ReactNode }) {
  return <section className="rounded-xl border border-[#e5eaf1] bg-white p-4 shadow-[0_10px_24px_-28px_rgba(15,23,42,0.25)]">
    <div className="flex items-start gap-2.5 border-b border-[#edf1f6] pb-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eef4ff] text-[#245bd3]">{icon}</span>
      <div className="min-w-0">
        <h4 className="text-[13px] font-semibold text-[#1d2939]">{title}</h4>
        {description ? <p className="mt-0.5 text-[11px] leading-4 text-[#8a94a6]">{description}</p> : null}
      </div>
    </div>
    <div className="pt-3">{children}</div>
  </section>;
}

function MatrixBadges({ record }: { record?: Record<string, number> | null }) {
  const rows = priceMatrixRows(record);
  if (!rows.length) return <span className="text-[11px] text-[#98a2b3]">未配置档位价</span>;
  return <div className="flex flex-wrap gap-1.5">{rows.map((row) => <span className="inline-flex items-center gap-1 rounded-md border border-[#e3eaf3] bg-white px-2 py-1 font-mono text-[10.5px] text-[#475467]" key={row.key}><span className="text-[#98a2b3]">{row.key}</span><span className="text-[#98a2b3]">·</span><span className="font-semibold text-[#1d2939]">{row.value} 分</span></span>)}</div>;
}

function ProviderDetailDrawer({ provider, group, onClose, onEdit }: { provider: AiProviderRow; group?: ModelGroupRow | null; onClose: () => void; onEdit: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const stats = provider.channelStats ?? {};
  const statBands: Array<[string, string]> = [["all", "全部时长"], ["le6", "≤6 秒"], ["7to15", "7–15 秒"], ["gt15", ">15 秒"]];
  const statRows = statBands.flatMap(([key, label]) => {
    const point = stats[key];
    return point ? [{ key, label, point }] : [];
  });
  const rawDetail = JSON.stringify({
    ...provider,
    channelStats: provider.channelStats ?? null,
    status: { ...provider.status, apiKeyPreview: provider.status.apiKeyConfigured ? provider.status.apiKeyPreview : "未配置" }
  }, null, 2);
  const groupLabel = group ? `${group.displayName} · ${group.providerType}/${group.key}` : provider.groupId ? `已归组（${provider.groupId}）` : "未归组（客户不可见）";

  return <div className="fixed inset-0 z-[1300] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside aria-label={`${provider.label} 模型详情`} aria-modal="true" className="flex h-[min(90vh,920px)] w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border border-[#dbe3ef] bg-[#f4f7fb] shadow-[0_30px_90px_-35px_rgba(15,23,42,0.65)]" role="dialog">
      <header className="shrink-0 border-b border-[#e3e9f2] bg-white px-5 py-4 sm:px-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7f8ca0]">DreamOps · AI Gateway · 模型详情</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#e1e8f2] bg-[#f8fbff] text-[#18212f]"><ModelLogo name={group?.logo} size={22} /></span>
              <h3 className="min-w-0 break-words text-[20px] font-semibold leading-tight text-[#14213a]">{provider.label}</h3>
              {provider.variantLabel ? <span className="rounded-full border border-[#e5eaf1] bg-[#f8fafc] px-2 py-0.5 text-[10px] font-medium text-[#667085]">{provider.variantLabel}</span> : null}
              {provider.isDefaultVariant ? <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10px] font-medium text-[#245bd3]">默认通道</span> : null}
              <StatusPill label={provider.enabled ? "启用" : "禁用"} tone={provider.enabled ? "good" : "warn"} />
              <StatusPill label={healthStateLabel(provider.healthState)} tone={provider.healthState === "healthy" ? "good" : provider.healthState === "down" ? "warn" : "neutral"} />
            </div>
            <p className="mt-1.5 break-all font-mono text-[11px] text-[#7b8799]">{provider.modelType || "未填写模型 ID"} · {provider.id}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button className="admin_btn inline-flex h-[34px] items-center gap-1.5 px-3 text-[12px]" onClick={onEdit} type="button"><Pencil className="h-3.5 w-3.5" />编辑配置</button>
            <button aria-label="关闭模型详情" className="admin_btn inline-flex h-[34px] w-[34px] items-center justify-center p-0" onClick={onClose} type="button"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border border-[#e8edf4] bg-[#fbfcfe] px-3 py-2"><span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#98a2b3]">执行顺序</span><span className="mt-0.5 block font-mono text-[13px] font-semibold text-[#1d2939]">P{provider.priority}</span></div>
          <div className="rounded-lg border border-[#e8edf4] bg-[#fbfcfe] px-3 py-2"><span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#98a2b3]">价格摘要</span><span className="mt-0.5 block truncate text-[12px] font-semibold text-[#1d2939]">{providerPriceText(provider)}</span></div>
          <div className="rounded-lg border border-[#e8edf4] bg-[#fbfcfe] px-3 py-2"><span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#98a2b3]">7 天成功率</span><span className="mt-0.5 block text-[12px] font-semibold text-[#1d2939]">{stats.all?.samples ? `${Math.round((stats.all.successRate ?? 0) * 100)}%（${stats.all.samples} 单）` : "暂无样本"}</span></div>
          <div className="rounded-lg border border-[#e8edf4] bg-[#fbfcfe] px-3 py-2"><span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#98a2b3]">所属模型族</span><span className="mt-0.5 block truncate text-[12px] font-semibold text-[#1d2939]">{group?.displayName ?? "未归组"}</span></div>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
        <div className="grid gap-4">
          <DetailSection description="模型身份、归属与状态标记" icon={<Bot className="h-3.5 w-3.5" />} title="基础信息">
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              <DetailField label="展示名称">{provider.label}</DetailField>
              <DetailField label="模型 ID" mono>{provider.modelType || "未填写"}</DetailField>
              <DetailField label="能力类型">{platformAiProviderTypeLabel(provider.providerType)}（{provider.providerType}）</DetailField>
              <DetailField label="所属模型族" className="sm:col-span-2 xl:col-span-1">{groupLabel}</DetailField>
              <DetailField label="变体标签">{provider.variantLabel || "标准"}</DetailField>
              <DetailField label="默认变体">{provider.isDefaultVariant ? "是" : "否"}</DetailField>
              <DetailField label="锁定归组">{provider.familyOverride ? "是（重新归组时不移动）" : "否"}</DetailField>
              <DetailField label="启用 / 优先">{provider.enabled ? "启用" : "禁用"} · {provider.isCurrent ? "当前类型优先" : provider.preferred ? "优先标记" : "普通通道"}</DetailField>
              <DetailField label="创建时间">{detailDate(provider.createdAt)}</DetailField>
              <DetailField label="更新时间">{detailDate(provider.updatedAt)}</DetailField>
              <DetailField label="更新人">{provider.updatedBy || "—"}</DetailField>
              <DetailField label="通道 ID" mono className="sm:col-span-2 xl:col-span-2">{provider.id}</DetailField>
            </dl>
          </DetailSection>

          <DetailSection description="上游地址、协议、密钥掩码与连接可用性" icon={<KeyRound className="h-3.5 w-3.5" />} title="接入与鉴权">
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              <DetailField label="API Base URL" mono className="sm:col-span-2 xl:col-span-2">{provider.aiUrl || "未配置"}</DetailField>
              <DetailField label="API 协议">{protocolText(provider.status.protocol)}<span className="ml-1 text-[10px] text-[#98a2b3]">({provider.status.protocol} · 设置：{provider.apiProtocol ?? "auto"})</span></DetailField>
              <DetailField label="API Key" mono>{provider.status.apiKeyConfigured ? provider.status.apiKeyPreview : "未配置"}</DetailField>
              <DetailField label="配置状态">{provider.status.configured ? "配置完整" : "存在缺失配置"} · {provider.status.runnable ? "可调度" : "当前不可调度"}</DetailField>
              <DetailField label="视频模型族">{provider.videoModelFamily ?? "auto"}</DetailField>
              <DetailField label="上游同步状态">{syncStateLabel(provider.syncState)}</DetailField>
              <DetailField label="上游计费同步时间">{detailDate(provider.upstreamPricingSyncedAt)}</DetailField>
              <DetailField label="价格复核时间">{detailDate(provider.priceReviewedAt)}</DetailField>
            </dl>
          </DetailSection>

          <DetailSection description="该模型支持的时长、画幅、清晰度与参考素材上限" icon={<Cpu className="h-3.5 w-3.5" />} title="能力与规格">
            <div className="mb-3 rounded-lg border border-[#e5eaf1] bg-[#f8fafc] px-3 py-2 text-[12px] leading-5 text-[#475467]">{protocolText(provider.status.protocol)} · {providerCapabilityText(provider)}</div>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {provider.providerType === "video" ? <>
                <DetailField label="计费方式">{billingModeLabel(provider.billingMode)}</DetailField>
                <DetailField label="计费规格">{providerBillingHint(provider)}</DetailField>
                <DetailField label="计费时长">{providerDurationText(provider)}</DetailField>
                <DetailField label="可选时长档位">{(provider.videoDurations ?? [6, 10, 15]).join(" / ")} 秒</DetailField>
                <DetailField label="连续时长范围">{provider.billingMode === "per_second" && provider.minDuration && provider.maxDuration ? `${provider.minDuration}–${provider.maxDuration} 秒` : "按固定档位"}</DetailField>
                <DetailField label="支持画幅">{(provider.videoAspectRatios ?? ["9:16", "1:1", "16:9"]).join(" · ")}</DetailField>
                <DetailField label="支持分辨率">{(provider.videoResolutions ?? [...AI_PROVIDER_VIDEO_RESOLUTION_DEFAULTS]).join(" · ")}</DetailField>
                <DetailField label="音频能力">{nativeSpeechLabel(provider.videoNativeSpeech)}</DetailField>
                <DetailField label="参考素材上限">图片 {provider.maxImagesPerRequest} · 视频 {provider.maxVideoInputs ?? 1} · 音频 {provider.maxAudioInputs ?? 1}</DetailField>
              </> : provider.providerType === "image" ? <>
                <DetailField label="图片画幅">{provider.imageAspectRatio}</DetailField>
                <DetailField label="图片分辨率">{provider.imageResolution}</DetailField>
                <DetailField label="图片画质">{provider.imageQuality}</DetailField>
                <DetailField label="输出格式">{provider.imageOutputFormat}</DetailField>
                <DetailField label="参考图上限">{provider.maxImagesPerRequest} 张</DetailField>
                <DetailField label="图片编辑能力">{provider.supportsEditN ? "支持图生图 / 参考图编辑" : "纯文生图"}</DetailField>
              </> : <>
                <DetailField label="多图返回">{provider.supportsGenerationN ? "支持" : "不支持"}</DetailField>
                <DetailField label="参考图编辑">{provider.supportsEditN ? "支持" : "不支持"}</DetailField>
                <DetailField label="参考图上限">{provider.maxImagesPerRequest} 张</DetailField>
              </>}
              {provider.providerType !== "image" ? <>
                <DetailField label="多图生成">{provider.supportsGenerationN ? "支持" : "不支持"}</DetailField>
                <DetailField label="参考图编辑">{provider.supportsEditN ? "支持" : "不支持"}</DetailField>
              </> : null}
            </dl>
          </DetailSection>

          <DetailSection description="基础积分、计费方式、上游公式与全部档位价" icon={<Coins className="h-3.5 w-3.5" />} title="计费与价格">
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              <DetailField label="计价状态">{provider.priceEnabled ? "已启用平台计价" : "沿用主题价"}</DetailField>
              <DetailField label="基础积分">{provider.priceEnabled ? `${provider.priceCredits ?? 0} 分` : "—"}</DetailField>
              <DetailField label="计费方式">{billingModeLabel(provider.billingMode)}</DetailField>
              <DetailField label="图片输入价">{provider.priceImageInput ?? 0} 分</DetailField>
              <DetailField label="视频输入价">{provider.priceVideoInput ?? 0} 分</DetailField>
              <DetailField label="视频按秒输入价">{provider.priceVideoInputPerSecond ?? 0} 分 / 秒</DetailField>
              <DetailField label="音频输入价">{provider.priceAudioInput ?? 0} 分</DetailField>
              <DetailField label="音频按秒输入价">{provider.priceAudioInputPerSecond ?? 0} 分 / 秒</DetailField>
              <DetailField label="平台价格摘要">{providerPriceText(provider)}</DetailField>
              <div className="min-w-0 rounded-lg border border-[#edf1f6] bg-[#fbfcfe] px-3 py-2.5 sm:col-span-2 xl:col-span-3">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#98a2b3]">视频时长档位价</dt>
                <dd className="mt-2 min-w-0"><MatrixBadges record={provider.priceVideoDurations} /></dd>
              </div>
              <div className="min-w-0 rounded-lg border border-[#edf1f6] bg-[#fbfcfe] px-3 py-2.5">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#98a2b3]">视频分辨率档位价</dt>
                <dd className="mt-2 min-w-0"><MatrixBadges record={provider.priceVideoResolutions} /></dd>
              </div>
              <div className="min-w-0 rounded-lg border border-[#edf1f6] bg-[#fbfcfe] px-3 py-2.5">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#98a2b3]">图片画质档位价</dt>
                <dd className="mt-2 min-w-0"><MatrixBadges record={provider.priceImageQualities} /></dd>
              </div>
              <div className="min-w-0 rounded-lg border border-[#edf1f6] bg-[#fbfcfe] px-3 py-2.5">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#98a2b3]">图片分辨率档位价</dt>
                <dd className="mt-2 min-w-0"><MatrixBadges record={provider.priceImageResolutions} /></dd>
              </div>
              {provider.billingExpr ? <div className="min-w-0 rounded-lg border border-[#edf1f6] bg-[#fbfcfe] px-3 py-2.5 sm:col-span-2 xl:col-span-3">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#98a2b3]">上游计费公式</dt>
                <dd className="mt-2 min-w-0"><code className="block max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-md border border-[#e5eaf1] bg-white px-2.5 py-2 font-mono text-[10.5px] leading-5 text-[#667085]">{provider.billingExpr}</code></dd>
              </div> : null}
            </dl>
          </DetailSection>

          <DetailSection description="熔断状态、探活记录与近 7 天分时长桶统计" icon={<Activity className="h-3.5 w-3.5" />} title="健康与统计">
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              <DetailField label="健康状态">{healthStateLabel(provider.healthState)}</DetailField>
              <DetailField label="连续失败次数">{provider.consecutiveFailures ?? 0}</DetailField>
              <DetailField label="熔断冷却截止">{detailDate(provider.cooldownUntil)}</DetailField>
              <DetailField label="最近探活时间">{detailDate(provider.lastProbeAt)}</DetailField>
              <DetailField label="最近探活错误" className="sm:col-span-2 xl:col-span-2">{provider.lastProbeError || "无"}</DetailField>
            </dl>
            {statRows.length ? <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{statRows.map(({ key, label, point }) => <div className="rounded-lg border border-[#e5eaf1] bg-[#fbfcfe] px-3 py-2.5" key={key}>
              <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-semibold text-[#344054]">{label}</span><span className="font-mono text-[10px] text-[#98a2b3]">{point.samples} 单</span></div>
              <div className="mt-2 text-[18px] font-semibold leading-6 text-[#18212f]">{Math.round((point.successRate ?? 0) * 100)}%</div>
              <p className="mt-1 text-[10.5px] leading-4 text-[#667085]">成功 {point.ok} · 失败 {point.failed} · 兜底 {point.fallbackIn}</p>
              <p className="text-[10.5px] leading-4 text-[#667085]">P50 {point.p50Ms ? `${Math.round(point.p50Ms / 1000)}s` : "—"} · P95 {point.p95Ms ? `${Math.round(point.p95Ms / 1000)}s` : "—"}</p>
            </div>)}</div> : <p className="mt-3 rounded-lg border border-dashed border-[#dbe3ef] bg-[#fbfcfe] px-3 py-3 text-[12px] text-[#98a2b3]">近 7 天暂无调用样本。</p>}
          </DetailSection>

          <section className="rounded-xl border border-[#e5eaf1] bg-white p-4">
            <details>
              <summary className="cursor-pointer list-none text-[12px] font-semibold text-[#344054] [&::-webkit-details-marker]:hidden">查看原始配置数据（脱敏）<span className="ml-1 text-[11px] font-normal text-[#98a2b3]">用于排障核对字段</span></summary>
              <pre className="mt-3 max-h-[360px] overflow-auto rounded-lg border border-[#e5eaf1] bg-[#0f172a] p-3 font-mono text-[10.5px] leading-5 text-[#dbe7f7]">{rawDetail}</pre>
            </details>
          </section>
        </div>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#e3e9f2] bg-white px-5 py-3 sm:px-6">
        <p className="text-[11px] leading-5 text-[#7b8799]">这里展示该模型通道的全部配置、能力、价格与运行统计。</p>
        <div className="flex gap-2">
          <button className="admin_btn inline-flex h-[34px] items-center px-3 text-[12px]" onClick={onClose} type="button">关闭</button>
          <button className="input_btn inline-flex h-[34px] items-center gap-1.5 px-4 text-[12px]" onClick={onEdit} type="button"><Pencil className="h-3.5 w-3.5" />编辑配置</button>
        </div>
      </footer>
    </aside>
  </div>;
}

function compareProviderRows(left: AiProviderRow, right: AiProviderRow) {
  return left.providerType.localeCompare(right.providerType) ||
    Number(right.enabled) - Number(left.enabled) ||
    Number(right.status.configured) - Number(left.status.configured) ||
    normalizeProviderPriority(left.priority, Number.MAX_SAFE_INTEGER) - normalizeProviderPriority(right.priority, Number.MAX_SAFE_INTEGER) ||
    Number(right.preferred) - Number(left.preferred) ||
    left.label.localeCompare(right.label);
}

function currentProviderIdsFromProviders(providers: AiProviderRow[]): Record<PlatformAiProviderType, string> {
  const ordered = [...providers].sort(compareProviderRows);
  return Object.fromEntries(platformAiProviderTypes.map((providerType) => {
    const current = ordered.find((provider) => provider.providerType === providerType && provider.enabled);
    return [providerType, current?.id ?? ""];
  })) as Record<PlatformAiProviderType, string>;
}

/** 能力卡片：统一标题、留白与底部输入区，三列高度一致、底边对齐。 */
function CapabilityCard({
  label,
  aside,
  children,
  footer
}: {
  label: string;
  aside?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-[220px] min-w-0 flex-col rounded-xl border border-[#e5eaf1] bg-[#fbfcfe] p-3.5">
      <div className="flex min-h-[28px] items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-[#344054]">{label}</span>
        <div className="flex shrink-0 items-center gap-1.5">{aside}</div>
      </div>
      <div className="mt-2.5 min-w-0 flex-1">{children}</div>
      {footer ? <div className="mt-3 border-t border-dashed border-[#e5eaf1] pt-2.5">{footer}</div> : null}
    </div>
  );
}

/** 计费方式切换：按次选固定档位，按秒维护连续范围。 */
function BillingModeSwitch({
  value,
  onChange,
  disabled = false
}: {
  value: "per_request" | "per_second";
  onChange: (value: "per_request" | "per_second") => void;
  disabled?: boolean;
}) {
  return (
    <div
      aria-label="计费方式"
      className={`inline-flex h-7 items-center rounded-md border border-[#dbe3ef] bg-white p-0.5 ${disabled ? "opacity-90" : ""}`}
      role="group"
      title={disabled ? "计费方式由上游计费元数据决定" : undefined}
    >
      {(["per_request", "per_second"] as const).map((mode) => (
        <button
          aria-pressed={value === mode}
          className={`inline-flex h-6 items-center rounded px-2 text-[10px] font-semibold transition ${value === mode ? "bg-[#eef4ff] text-[#245bd3]" : disabled ? "text-[#98a2b3]" : "text-[#667085] hover:text-[#344054]"}`}
          disabled={disabled}
          key={mode}
          onClick={() => onChange(mode)}
          title={disabled ? "计费方式由上游计费元数据决定" : mode === "per_request" ? "按次计费：选择固定时长档位" : "按秒计费：维护连续时长范围"}
          type="button"
        >
          {mode === "per_request" ? "按次" : "按秒"}
        </button>
      ))}
    </div>
  );
}

/** 能力多选：与时长/画幅一致的轻量按钮组，避免复选框换行后高度参差。 */
function CapabilityOptionGroup<T extends string | number>({
  label,
  options,
  selected,
  format = (value) => String(value),
  onToggle,
  addPlaceholder,
  onAdd,
  aside
}: {
  label: string;
  options: readonly T[];
  selected: readonly T[];
  format?: (value: T) => string;
  onToggle: (value: T) => void;
  addPlaceholder?: string;
  /** 返回错误文案表示添加失败；返回 null 表示已写入表单。 */
  onAdd?: (rawValue: string) => string | null;
  aside?: ReactNode;
}) {
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  // 供应商可能已保存自定义档位；把它们追加进选项，保证能显示也能取消勾选。
  const extras = selected.filter((value) => !options.includes(value));
  const effectiveOptions = [...options, ...extras];
  const submitDraft = () => {
    if (!onAdd) return;
    const failure = onAdd(draft);
    if (failure) {
      setDraftError(failure);
      return;
    }
    setDraft("");
    setDraftError("");
  };
  return (
    <CapabilityCard
      aside={aside ?? <span className="font-mono text-[10px] text-[#98a2b3]">已选 {selected.length}</span>}
      footer={onAdd ? (
        <>
          <div className="flex gap-1.5">
            <input
              aria-label={`${label}自定义档位`}
              className="erp-input h-7 min-w-0 flex-1 text-[12px]"
              onChange={(event) => { setDraft(event.target.value); setDraftError(""); }}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); submitDraft(); } }}
              placeholder={addPlaceholder}
              type="text"
              value={draft}
            />
            <button className="inline-flex h-7 shrink-0 items-center rounded-md border border-[#c7d2e4] bg-white px-2 text-[12px] font-medium text-[#344054] hover:border-[#245bd3] hover:text-[#245bd3]" onClick={submitDraft} type="button">+ 添加</button>
          </div>
          <p className={`mt-1 min-h-[28px] text-[10px] leading-[14px] ${draftError ? "text-[#b42318]" : "text-[#98a2b3]"}`}>{draftError || "可添加供应商支持的任意档位，格式不合法会提示"}</p>
        </>
      ) : undefined}
      label={label}
    >
      <div className="flex flex-wrap gap-1.5">
        {effectiveOptions.map((option) => {
          const active = selected.includes(option);
          const custom = !options.includes(option);
          return (
            <button
              aria-pressed={active}
              className={`inline-flex h-7 items-center rounded-md border px-2.5 text-[12px] font-medium transition ${active ? "border-[#245bd3] bg-[#eef4ff] text-[#245bd3]" : "border-[#e2e8f0] bg-white text-[#667085] hover:border-[#c7d2e4] hover:text-[#344054]"} ${custom ? "border-dashed" : ""}`}
              key={String(option)}
              onClick={() => onToggle(option)}
              title={custom ? "自定义档位，再次点击取消勾选" : undefined}
              type="button"
            >
              {format(option)}
            </button>
          );
        })}
      </div>
    </CapabilityCard>
  );
}

/** 档位价表：固定两列，输入框右对齐，留空即回落到基础价。 */
function PriceTierTable({
  title,
  caption,
  rows,
  matrix,
  onChange
}: {
  title: string;
  caption: string;
  rows: Array<{ key: string; label: string }>;
  matrix: Record<string, number>;
  onChange: (key: string, rawValue: string) => void;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#e5eaf1]">
      <div className="flex items-baseline justify-between gap-2 border-b border-[#e5eaf1] bg-[#f8fafc] px-3 py-2">
        <span className="text-[12px] font-semibold text-[#344054]">{title}</span>
        <span className="text-[10px] leading-4 text-[#98a2b3]">{caption}</span>
      </div>
      <table className="w-full table-fixed">
        <colgroup><col /><col className="w-[104px]" /></colgroup>
        <tbody>
          {rows.map((row) => (
            <tr className="border-t border-[#edf1f6] first:border-t-0" key={row.key}>
              <td className="px-3 py-1.5 text-[12px] text-[#475467]">{row.label}</td>
              <td className="px-2 py-1.5">
                <input
                  aria-label={`${title}：${row.label}`}
                  className="erp-input text-right"
                  min={0}
                  onChange={(event) => onChange(row.key, event.target.value)}
                  placeholder="基础价"
                  type="number"
                  value={matrix[row.key] ?? ""}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 基础积分/附加费输入：统一高度与单位位置，避免同一行控件高低不一。 */
function PriceField({
  label,
  unit,
  hint,
  value,
  onChange
}: {
  label: string;
  unit: string;
  hint: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid gap-1.5 rounded-lg border border-[#e5eaf1] bg-white px-3 py-2">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-medium text-[#475467]">{label}</span>
        <span className="shrink-0 text-[10px] text-[#98a2b3]">{unit}</span>
      </span>
      <input className="erp-input text-right" min={0} onChange={(event) => onChange(Math.max(0, Math.trunc(Number(event.target.value) || 0)))} type="number" value={value} />
      <span className="text-[10px] leading-4 text-[#98a2b3]">{hint}</span>
    </label>
  );
}

/** 用与扣费完全相同的纯函数试算，避免说明与实际价格不一致。 */
function pricePreviewText(form: ProviderFormState): { headline: string; detail: string } {
  if (!form.priceEnabled) {
    return { headline: "未启用模型级计价", detail: "当前沿用主题价与应用价，下方档位不会生效。" };
  }
  const capabilityType = form.providerType;
  const durationSeconds = form.providerType === "video"
    ? form.billingMode === "per_second"
      ? Math.min(form.maxDuration, Math.max(form.minDuration, 15))
      : [...form.videoDurations].sort((left, right) => left - right)[0] ?? 6
    : null;
  const resolution = form.providerType === "video"
    ? form.videoResolutions[0] ?? null
    : form.providerType === "image"
      ? form.imageResolution
      : null;
  const quality = form.providerType === "image" ? form.imageQuality : null;
  const breakdown = resolveAiProviderPrice({
    ...form,
    capabilityType,
    durationSeconds,
    resolution,
    quality,
    imageInputCount: 0,
    videoInputCount: 0,
    videoInputSeconds: 0,
    audioInputCount: 0,
    audioInputSeconds: 0,
    outputCount: 1
  });
  if (breakdown.credits === null) return { headline: "未启用模型级计价", detail: "当前沿用主题价与应用价，下方档位不会生效。" };
  const example = form.providerType === "video"
    ? `${durationSeconds} 秒 · ${resolution ?? "默认分辨率"}`
    : form.providerType === "image"
      ? `${resolution ?? "默认分辨率"} · ${form.imageQuality}`
      : "单次生成";
  const source = ({ base: "基础价", duration: "时长档位价", resolution: "分辨率档位价", quality: "画质档位价", image_resolution: "分辨率档位价" } as Record<string, string>)[breakdown.appliedDimension] ?? "基础价";
  const surcharges = [
    form.priceImageInput > 0 ? `参考图 +${form.priceImageInput}/张` : "",
    form.priceVideoInput > 0 ? `参考视频 +${form.priceVideoInput}/条` : "",
    form.priceVideoInputPerSecond > 0 ? `参考视频 +${form.priceVideoInputPerSecond}/秒` : "",
    form.priceAudioInput > 0 ? `参考音频 +${form.priceAudioInput}/条` : "",
    form.priceAudioInputPerSecond > 0 ? `参考音频 +${form.priceAudioInputPerSecond}/秒` : ""
  ].filter(Boolean);
  return {
    headline: `示例：${example} = ${breakdown.credits} 积分`,
    detail: `命中${source}${surcharges.length ? `；参考素材另计：${surcharges.join("、")}` : "；参考素材不额外计费"}。`
  };
}

function ProviderEditor({
  mode,
  form,
  setForm,
  modelTypes,
  modelGroups,
  saving,
  testing,
  keyVisible,
  revealingKey,
  message,
  onClose,
  onSave,
  onTest,
  onReveal
}: {
  mode: EditorMode;
  form: ProviderFormState;
  setForm: Dispatch<SetStateAction<ProviderFormState | null>>;
  modelTypes: string[];
  modelGroups: ModelGroupRow[];
  saving: boolean;
  testing: boolean;
  keyVisible: boolean;
  revealingKey: boolean;
  message: string;
  onClose: () => void;
  onSave: () => void;
  onTest: () => void;
  onReveal: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape" && !saving) onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, saving]);

  // Cost-formula draft: computed server-side, only the normal save writes it.
  const [formulaBusy, setFormulaBusy] = useState(false);
  const [formulaNote, setFormulaNote] = useState("");
  async function draftFormulaPrice() {
    if (!form.id) {
      setFormulaNote("先保存通道，再按成本公式计算。");
      return;
    }
    setFormulaBusy(true);
    try {
      const response = await fetch("/api/platform/ai-providers", {
        method: "POST",
        credentials: "same-origin",
        headers: platformJsonHeaders(),
        body: JSON.stringify({ action: "draft_formula_price", providerId: form.id })
      });
      const result = (await response.json().catch(() => ({}))) as { draft?: { priceCredits: number; priceVideoDurations?: Record<string, number>; priceVideoResolutions?: Record<string, number>; priceImageQualities?: Record<string, number>; priceImageResolutions?: Record<string, number>; rateSource: string; upstreamCost: number; upstreamUnit: string; reason?: string }; error?: string };
      if (!response.ok) throw new Error(result.error ?? `HTTP ${response.status}`);
      const draft = result.draft;
      if (!draft) throw new Error("empty draft");
      if (draft.reason) {
        setFormulaNote(draft.reason);
        return;
      }
      setForm((current) => current ? {
        ...current,
        priceEnabled: true,
        priceCredits: draft.priceCredits,
        ...(draft.priceVideoDurations ? { priceVideoDurations: draft.priceVideoDurations } : {}),
        ...(draft.priceVideoResolutions ? { priceVideoResolutions: draft.priceVideoResolutions } : {}),
        ...(draft.priceImageQualities ? { priceImageQualities: draft.priceImageQualities } : {}),
        ...(draft.priceImageResolutions ? { priceImageResolutions: draft.priceImageResolutions } : {})
      } : current);
      const tiers = draft.priceVideoDurations ? ` · 时长档 ${JSON.stringify(draft.priceVideoDurations)}` : "";
      const specs = draft.priceImageQualities ? ` · 画质档 ${JSON.stringify(draft.priceImageQualities)}` : "";
      setFormulaNote(`按房屋标准（720p 15s=20 积分）→ 基础价 ${draft.priceCredits} 积分${tiers}${specs}。保存后生效。`);
    } catch (error) {
      setFormulaNote(`计算失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setFormulaBusy(false);
    }
  }

  const update = <K extends keyof ProviderFormState>(key: K, value: ProviderFormState[K]) => {
    setForm((current) => current ? { ...current, [key]: value } : current);
  };
  const toggleNumber = (key: "videoDurations" | "videoAspectRatios" | "videoResolutions", value: number | string) => {
    setForm((current) => {
      if (!current) return current;
      const list = current[key] as Array<number | string>;
      const next = list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
      return { ...current, [key]: next } as ProviderFormState;
    });
  };
  const changeBillingMode = (billingMode: "per_request" | "per_second") => {
    setForm((current) => {
      if (!current || current.billingMode === billingMode) return current;
      if (billingMode === "per_second") {
        // 从按次切换到按秒时，用当前固定档位初始化范围，保存前可继续调整。
        const sorted = [...current.videoDurations].sort((left, right) => left - right);
        return {
          ...current,
          billingMode,
          minDuration: sorted[0] ?? current.minDuration,
          maxDuration: sorted.at(-1) ?? current.maxDuration
        };
      }
      return { ...current, billingMode };
    });
  };
  const setDurationBound = (key: "minDuration" | "maxDuration", rawValue: string) => {
    const parsed = Number(rawValue);
    if (!rawValue.trim() || !Number.isFinite(parsed)) return;
    const next = Math.max(AI_PROVIDER_VIDEO_DURATION_MIN, Math.min(AI_PROVIDER_VIDEO_DURATION_MAX, Math.trunc(parsed)));
    update(key, next);
  };
  // 自定义档位与接口校验共用同一套规则，避免“后台能加、保存被拒”。
  const addCustomNumber = (key: "videoDurations", rawValue: string): string | null => {
    const parsed = Math.trunc(Number(rawValue.trim()));
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 120) return "时长需为 1–120 之间的整数秒，例如 8";
    if ((form.videoDurations as number[]).includes(parsed)) return `${parsed} 秒已在列表中`;
    setForm((current) => current ? { ...current, videoDurations: [...current.videoDurations, parsed] } : current);
    return null;
  };
  const addCustomAspect = (rawValue: string): string | null => {
    const value = rawValue.trim();
    if (!/^\d{1,2}:\d{1,2}$/.test(value)) return "画幅需为「宽:高」格式，例如 4:5";
    if (form.videoAspectRatios.includes(value)) return `${value} 已在列表中`;
    setForm((current) => current ? { ...current, videoAspectRatios: [...current.videoAspectRatios, value] } : current);
    return null;
  };
  const addCustomResolution = (rawValue: string): string | null => {
    const value = rawValue.trim().toLowerCase();
    if (!/^\d{3,4}p$/.test(value)) return "分辨率需为 720p / 1440p 这类档位";
    if (form.videoResolutions.includes(value)) return `${value} 已在列表中`;
    setForm((current) => current ? { ...current, videoResolutions: [...current.videoResolutions, value] } : current);
    return null;
  };
  const updatePriceMatrix = (key: "priceVideoDurations" | "priceVideoResolutions" | "priceImageQualities" | "priceImageResolutions", priceKey: string, rawValue: string) => {
    setForm((current) => {
      if (!current) return current;
      const matrix = { ...current[key] };
      const parsed = Math.trunc(Number(rawValue));
      if (!rawValue.trim() || !Number.isFinite(parsed) || parsed < 0) {
        delete matrix[priceKey];
      } else {
        matrix[priceKey] = parsed;
      }
      return { ...current, [key]: matrix } as ProviderFormState;
    });
  };
  const protocolOptions = form.providerType === "video"
    ? videoProtocolOptions
    : form.providerType === "image"
      ? [["auto", "自动识别旧通道"], ["tokengo-image", "TokenGo Images"], ["openai-compatible", "OpenAI 兼容"]] as Array<[AiProviderProtocolSetting, string]>
      : [["auto", "自动识别旧通道"], ["openai-compatible", "OpenAI 兼容"]] as Array<[AiProviderProtocolSetting, string]>;
  const pricePreview = pricePreviewText(form);
  const isPerSecondVideo = form.providerType === "video" && form.billingMode === "per_second";
  const billingModeLocked = Boolean(form.upstreamPricingSyncedAt || form.billingExpr);
  const durationRangeInvalid = isPerSecondVideo && !isValidAiProviderVideoDurationRange(form.minDuration, form.maxDuration);
  const priceDurationRows = form.providerType === "video"
    ? isPerSecondVideo
      ? deriveAiProviderVideoDurationAnchors(form.videoDurations, form.minDuration, form.maxDuration)
      : [...form.videoDurations].sort((left, right) => left - right)
    : [];

  return (
    <div className="fixed inset-0 z-[1200] flex justify-end bg-slate-950/45 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
      <section aria-label={mode === "create" ? "新增 AI 供应商" : `编辑 ${form.label || "AI 供应商"}`} aria-modal="true" className="flex h-full w-full max-w-[760px] flex-col border-l border-[#dbe3ef] bg-white shadow-[-24px_0_70px_-36px_rgba(15,23,42,0.5)]" role="dialog">
        <header className="flex items-start justify-between gap-4 border-b border-[#e8edf4] px-6 py-5">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7f8ca0]">DreamOps · AI Gateway</p>
            <h2 className="mt-1 text-[21px] font-semibold tracking-[-0.03em] text-[#152238]">{mode === "create" ? "接入 AI 供应商" : "编辑 AI 供应商"}</h2>
            <p className="mt-1 max-w-[600px] text-[12px] leading-5 text-[#667085]">使用统一配置维护模型 ID、协议适配器与实际能力。自动识别可继续运行已有供应商。</p>
          </div>
          <button aria-label="关闭面板" className="admin_btn inline-flex h-9 w-9 shrink-0 items-center justify-center p-0" disabled={saving} onClick={onClose} type="button"><X className="h-4 w-4" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div className="mb-4 rounded-lg border border-[#e5eaf1] bg-[#f8fafc] px-3 py-2">
            <p className="text-[11px] font-semibold text-[#344054]">上线检查（客户是否能看到这个模型）</p>
            <div className="mt-1.5 flex flex-wrap gap-2 text-[11px]">
              <span className={form.groupId ? "rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700" : "rounded-full bg-amber-50 px-2 py-0.5 text-amber-800"}>{form.groupId ? "✓ 已归组" : "✕ 未归组：客户不可见"}</span>
              <span className={form.priceEnabled && form.priceCredits > 0 ? "rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700" : "rounded-full bg-amber-50 px-2 py-0.5 text-amber-800"}>{form.priceEnabled && form.priceCredits > 0 ? `✓ 价格 ${form.priceCredits} 积分起` : "✕ 未启用价格：工作台无报价"}</span>
              <span className={form.enabled ? "rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700" : "rounded-full bg-amber-50 px-2 py-0.5 text-amber-800"}>{form.enabled ? "✓ 已启用" : "✕ 已禁用：不会派发"}</span>
            </div>
          </div>
          <div className="grid gap-6">
            <section>
              <div className="mb-3 flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-md bg-blue-50 text-[11px] font-semibold text-blue-700">01</span><h3 className="text-[14px] font-semibold text-[#1d2939]">连接信息</h3></div>
              <ErpFormGrid>
                <ErpField label="供应商名称"><ErpInput autoComplete="off" onChange={(event) => update("label", event.target.value)} placeholder="例如：2Ken Grok Imagine Video" value={form.label} /></ErpField>
                <ErpField label="能力类型"><ErpSelect onChange={(event) => { const providerType = event.target.value as PlatformAiProviderType; setForm((current) => current ? { ...emptyProviderForm(providerType, current.priority), ...current, providerType, apiProtocol: "auto", supportsEditN: providerType === "image" ? current.supportsEditN : false } : current); }} value={form.providerType}><option value="image">AI 生图</option><option value="video">AI 生成视频</option><option value="text">AI 文本生成</option><option value="audio">AI 音频</option></ErpSelect></ErpField>
                <ErpField label="模型 ID" hint="优先从已同步的中转模型中选择，也可直接填写供应商要求的 model 值。"><ErpSelect onChange={(event) => update("modelType", event.target.value)} value={modelTypes.includes(form.modelType) ? form.modelType : "__custom__"}>{modelTypes.map((model) => <option key={model} value={model}>{model}</option>)}<option value="__custom__">其他模型（手动填写）</option></ErpSelect></ErpField>
                {modelTypes.includes(form.modelType) ? null : <ErpField label="自定义模型 ID" hint="填写供应商 API 要求的 model 值，例如 grok-imagine-video-1.5。"><ErpInput autoComplete="off" onChange={(event) => update("modelType", event.target.value)} placeholder={form.providerType === "video" ? "例如：grok-imagine-video-1.5" : form.providerType === "image" ? "例如：gpt-image-2" : form.providerType === "audio" ? "填写供应商音频模型 ID" : "例如：gpt-5.5"} value={form.modelType} /></ErpField>}
                <ErpField label="接口协议" hint="自动模式保留旧通道的域名与模型识别规则。"><ErpSelect onChange={(event) => update("apiProtocol", event.target.value as AiProviderProtocolSetting)} value={form.apiProtocol}>{protocolOptions.map(([protocol, label]) => <option key={protocol} value={protocol}>{label}</option>)}</ErpSelect></ErpField>
                <ErpField label="所属模型族" hint="客户只会看到模型族；通道留在组内，能力与价格仍按本行生效。"><ErpSelect onChange={(event) => update("groupId", event.target.value || null)} value={form.groupId ?? ""}><option value="">未归组（客户不可见）</option>{modelGroups.filter((group) => group.providerType === form.providerType).map((group) => <option key={group.id} value={group.id}>{group.displayName}</option>)}</ErpSelect></ErpField>
                <ErpField label="变体名" hint="仅后台可见，例如 720p / fast / bukalian；客户看到的是模型族名。"><ErpInput autoComplete="off" onChange={(event) => update("variantLabel", event.target.value)} placeholder="720p" value={form.variantLabel} /></ErpField>
                <ErpField label="API Base URL" hint="填写供应商的 API 根地址；适配器会负责拼接任务端点。" span="full"><ErpInput autoComplete="url" className="erp-input font-mono" onChange={(event) => update("aiUrl", event.target.value)} placeholder="https://api.example.com/v1" value={form.aiUrl} /></ErpField>
                <ErpField label="API Key" hint={mode === "edit" ? "留空保留已保存的密钥；可通过显示按钮读取当前密钥。" : "密钥仅保存于服务端，列表只显示掩码。"} span="full">
                  <div className="flex gap-2"><ErpInput autoComplete="new-password" className="erp-input min-w-0 flex-1 font-mono" onChange={(event) => update("apiKey", event.target.value)} placeholder={mode === "edit" ? "留空保留当前 key" : "粘贴供应商 API Key"} type={keyVisible ? "text" : "password"} value={form.apiKey} /><button aria-label={keyVisible ? "隐藏 API Key" : "显示 API Key"} className="admin_btn inline-flex h-[38px] shrink-0 items-center gap-1 px-3" disabled={revealingKey || saving} onClick={onReveal} type="button">{keyVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}{revealingKey ? "读取中" : keyVisible ? "隐藏" : "显示"}</button></div>
                </ErpField>
              </ErpFormGrid>
            </section>

            {form.providerType === "video" ? (
              <section className="border-t border-[#edf1f6] pt-5">
                <div className="mb-1 flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-md bg-violet-50 text-[11px] font-semibold text-violet-700">02</span><h3 className="text-[14px] font-semibold text-[#1d2939]">视频模型能力</h3></div>
                <p className="mb-4 pl-8 text-[11px] leading-5 text-[#667085]">只勾选供应商文档已确认支持的参数；工作台目录与实际派发会遵守这些设置。</p>
                <ErpFormGrid>
                  <ErpField label="模型系列" hint="影响 Grok / Gemini 的模型家族分派与计价。"><ErpSelect onChange={(event) => update("videoModelFamily", event.target.value as ProviderFormState["videoModelFamily"])} value={form.videoModelFamily}><option value="auto">按模型 ID 自动识别</option><option value="grok">Grok 系列</option><option value="gemini">Gemini / Veo 系列</option></ErpSelect></ErpField>
                  <ErpField label="原生语音" hint="角色口播场景只会开放给确认支持原生音频的模型。"><ErpSelect onChange={(event) => update("videoNativeSpeech", event.target.value === "auto" ? null : event.target.value === "yes")} value={form.videoNativeSpeech === null || form.videoNativeSpeech === undefined ? "auto" : form.videoNativeSpeech ? "yes" : "no"}><option value="auto">自动识别（兼容旧模型）</option><option value="yes">支持原生语音</option><option value="no">不支持原生语音</option></ErpSelect></ErpField>
                </ErpFormGrid>
                <div className="mt-4 rounded-lg border border-[#e5eaf1] bg-white">
                  <div className="border-b border-[#edf1f6] px-3 py-2">
                    <span className="text-[12px] font-semibold text-[#344054]">单次参考素材上限</span>
                    <span className="ml-2 text-[10px] leading-4 text-[#98a2b3]">0 表示该通道不支持这类参考素材</span>
                  </div>
                  <div className="grid gap-3 p-3 sm:grid-cols-3">
                    <label className="grid gap-1.5"><span className="text-[12px] text-[#475467]">参考图</span><input className="erp-input" max={20} min={1} onChange={(event) => update("maxImagesPerRequest", Math.max(1, Math.min(20, Math.trunc(Number(event.target.value) || 1))))} type="number" value={form.maxImagesPerRequest} /><span className="text-[10px] leading-4 text-[#98a2b3]">张 / 次</span></label>
                    <label className="grid gap-1.5"><span className="text-[12px] text-[#475467]">参考视频</span><input className="erp-input" max={AI_PROVIDER_REFERENCE_LIMIT_MAX} min={0} onChange={(event) => update("maxVideoInputs", Math.max(0, Math.min(AI_PROVIDER_REFERENCE_LIMIT_MAX, Math.trunc(Number(event.target.value) || 0))))} type="number" value={form.maxVideoInputs} /><span className="text-[10px] leading-4 text-[#98a2b3]">条 / 次</span></label>
                    <label className="grid gap-1.5"><span className="text-[12px] text-[#475467]">参考音频</span><input className="erp-input" max={AI_PROVIDER_REFERENCE_LIMIT_MAX} min={0} onChange={(event) => update("maxAudioInputs", Math.max(0, Math.min(AI_PROVIDER_REFERENCE_LIMIT_MAX, Math.trunc(Number(event.target.value) || 0))))} type="number" value={form.maxAudioInputs} /><span className="text-[10px] leading-4 text-[#98a2b3]">条 / 次</span></label>
                  </div>
                </div>
                <div className="mt-3 grid items-stretch gap-3 lg:grid-cols-3">
                  {isPerSecondVideo ? (
                    <CapabilityCard
                      aside={<BillingModeSwitch disabled={billingModeLocked} onChange={changeBillingMode} value={form.billingMode} />}
                      footer={(
                        <p className={`min-h-[28px] text-[10px] leading-[14px] ${durationRangeInvalid ? "text-[#b42318]" : "text-[#98a2b3]"}`}>
                          {durationRangeInvalid ? "最短时长不能大于最长时长" : "按秒计费：范围内任意整秒均可选择"}
                        </p>
                      )}
                      label="支持时长"
                    >
                      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
                        <label className="grid gap-1.5">
                          <span className="text-[10px] font-medium text-[#98a2b3]">最短（秒）</span>
                          <input
                            aria-label="最短时长"
                            className={`erp-input text-right font-mono ${durationRangeInvalid ? "!border-[#fda29b]" : ""}`}
                            max={AI_PROVIDER_VIDEO_DURATION_MAX}
                            min={AI_PROVIDER_VIDEO_DURATION_MIN}
                            onChange={(event) => setDurationBound("minDuration", event.target.value)}
                            type="number"
                            value={form.minDuration}
                          />
                        </label>
                        <span className="pb-2.5 text-[12px] text-[#98a2b3]">–</span>
                        <label className="grid gap-1.5">
                          <span className="text-[10px] font-medium text-[#98a2b3]">最长（秒）</span>
                          <input
                            aria-label="最长时长"
                            className={`erp-input text-right font-mono ${durationRangeInvalid ? "!border-[#fda29b]" : ""}`}
                            max={AI_PROVIDER_VIDEO_DURATION_MAX}
                            min={AI_PROVIDER_VIDEO_DURATION_MIN}
                            onChange={(event) => setDurationBound("maxDuration", event.target.value)}
                            type="number"
                            value={form.maxDuration}
                          />
                        </label>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-md border border-[#dbe7ff] bg-[#f4f8ff] px-2.5 py-2">
                        <span className="text-[11px] font-semibold text-[#245bd3]">{form.minDuration}–{form.maxDuration} 秒</span>
                        <span className="text-[10px] text-[#5b73a5]">连续范围</span>
                      </div>
                    </CapabilityCard>
                  ) : (
                    <CapabilityOptionGroup
                      addPlaceholder="如 8，回车添加"
                      aside={<BillingModeSwitch disabled={billingModeLocked} onChange={changeBillingMode} value={form.billingMode} />}
                      format={(duration) => `${duration} 秒`}
                      label="支持时长"
                      onAdd={(raw) => addCustomNumber("videoDurations", raw)}
                      onToggle={(duration) => toggleNumber("videoDurations", duration)}
                      options={durationOptions}
                      selected={form.videoDurations}
                    />
                  )}
                  <CapabilityOptionGroup addPlaceholder="如 4:5，回车添加" label="支持画幅" onAdd={addCustomAspect} onToggle={(aspect) => toggleNumber("videoAspectRatios", aspect)} options={aspectOptions} selected={form.videoAspectRatios} />
                  <CapabilityOptionGroup addPlaceholder="如 1440p，回车添加" label="支持分辨率" onAdd={addCustomResolution} onToggle={(resolution) => toggleNumber("videoResolutions", resolution)} options={videoResolutionOptions} selected={form.videoResolutions} />
                </div>
                <p className="mt-3 rounded-md border border-amber-100 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-900">按次计费模型选择固定秒数档位；按秒计费模型直接维护连续时长范围（例如 4–30 秒），范围内任意整秒可用。画幅和分辨率可添加自定义档位（如 4:5、1440p）。参考音频克隆和首尾帧传输尚未接入这些旧通道；参考素材上限用于能力展示与任务派发校验。</p>
              </section>
            ) : null}

            {form.providerType === "image" ? (
              <section className="border-t border-[#edf1f6] pt-5">
                <div className="mb-1 flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-md bg-emerald-50 text-[11px] font-semibold text-emerald-700">02</span><h3 className="text-[14px] font-semibold text-[#1d2939]">图片能力</h3></div>
                <p className="mb-4 pl-8 text-[11px] leading-5 text-[#667085]">图片参数会作为该供应商的默认值传给 worker。</p>
                <ErpFormGrid>
                  <ErpField label="图片比例"><ErpSelect onChange={(event) => update("imageAspectRatio", event.target.value as ImageProviderAspectRatio)} value={form.imageAspectRatio}>{IMAGE_PROVIDER_ASPECT_RATIOS.map((ratio) => <option key={ratio} value={ratio}>{ratio === "auto" ? "自动" : ratio}</option>)}</ErpSelect></ErpField>
                  <ErpField label="分辨率"><ErpSelect onChange={(event) => update("imageResolution", event.target.value as ImageProviderResolution)} value={form.imageResolution}>{IMAGE_PROVIDER_RESOLUTIONS.map((value) => <option key={value}>{value}</option>)}</ErpSelect></ErpField>
                  <ErpField label="生成质量"><ErpSelect onChange={(event) => update("imageQuality", event.target.value as ImageProviderQuality)} value={form.imageQuality}>{IMAGE_PROVIDER_QUALITIES.map((value) => <option key={value} value={value}>{({ auto: "自动", low: "低", medium: "中", high: "高" } as Record<ImageProviderQuality, string>)[value]}</option>)}</ErpSelect></ErpField>
                  <ErpField label="输出格式"><ErpSelect onChange={(event) => update("imageOutputFormat", event.target.value as ImageProviderOutputFormat)} value={form.imageOutputFormat}>{IMAGE_PROVIDER_OUTPUT_FORMATS.map((value) => <option key={value}>{value.toUpperCase()}</option>)}</ErpSelect></ErpField>
                </ErpFormGrid>
                <div className="mt-4 flex flex-wrap gap-2"><ErpCheckboxRow checked={form.supportsGenerationN} label="文生图支持多图返回" onChange={(value) => update("supportsGenerationN", value)} /><ErpCheckboxRow checked={form.supportsEditN} label="支持参考图编辑" onChange={(value) => update("supportsEditN", value)} /><ErpCheckboxRow checked={form.makeCurrent} label="保存后设为类型优先" onChange={(value) => setForm((current) => current ? { ...current, makeCurrent: value, enabled: value || current.enabled, priority: value ? 0 : current.priority } : current)} /></div>
              </section>
            ) : null}

            {form.providerType === "text" ? <section className="border-t border-[#edf1f6] pt-5"><h3 className="text-[14px] font-semibold text-[#1d2939]">文本模型能力</h3><p className="mt-1 text-[11px] leading-5 text-[#667085]">目前通过 OpenAI 兼容的 Chat Completions 接口生成结构化分镜。</p></section> : null}

            {form.providerType === "audio" ? <section className="border-t border-[#edf1f6] pt-5"><h3 className="text-[14px] font-semibold text-[#1d2939]">音频供应商配置</h3><p className="mt-1 text-[11px] leading-5 text-[#667085]">保存独立音频供应商的连接信息与模型 ID；音频任务适配器尚未接入，启用配置不会触发音频生成。</p></section> : null}

            <section className="border-t border-[#edf1f6] pt-5">
              <div className="mb-1 flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-md bg-amber-50 text-[11px] font-semibold text-amber-700">03</span><h3 className="text-[14px] font-semibold text-[#1d2939]">价格与计费</h3></div>
              <div className="mb-4 ml-8 grid gap-1 text-[11px] leading-5 text-[#667085]">
                <p>1. 填「基础价」：每次生成固定收取的积分，工作台直接展示这个数。</p>
                <p>2. 需要差异价再填「档位价」：例如 15 秒比 6 秒贵、1080p 比 720p 贵；按秒计费时未单独填写的时长按基础价折算，分辨率档位优先于时长档位。</p>
                <p>3. 「参考素材附加费」可选：客户上传参考图 / 视频 / 音频时按条或按秒加收，不填就不加收。</p>
                <p className="text-[#98a2b3]">关闭开关则全部沿用主题价与应用价；关闭不会清除已保存的价格。</p>
              </div>
              <div className="rounded-xl border border-[#e5eaf1] bg-[#fbfcfe]">
                <div className="border-b border-[#e5eaf1] px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#1d2939]">模型级计价</p>
                      <p className="mt-0.5 text-[11px] leading-5 text-[#667085]">{form.priceEnabled ? "本模型价格覆盖主题价，工作台会直接展示下面的积分。" : "当前沿用主题价与应用价，下面的档位价不会生效。"}</p>
                      {formulaNote ? <p className="mt-1 text-[11px] leading-5 text-[#245bd3]">{formulaNote}</p> : null}
                      {form.upstreamPricingSyncedAt ? <p className="mt-1 text-[11px] leading-5 text-[#667085]">上游计费：<span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10px] font-medium text-[#245bd3]">{billingModeLabel(form.billingMode)}</span>{form.billingExpr ? <span className="ml-1.5 break-all font-mono text-[10px] text-[#98a2b3]">{form.billingExpr}</span> : null}</p> : null}
                    </div>
                    <button aria-checked={form.priceEnabled} className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-[12px] font-medium transition ${form.priceEnabled ? "border-[#245bd3] bg-[#eef4ff] text-[#245bd3]" : "border-[#e2e8f0] bg-white text-[#667085] hover:border-[#c7d2e4]"}`} onClick={() => update("priceEnabled", !form.priceEnabled)} role="switch" type="button">
                      <span aria-hidden="true" className={`flex h-4 w-7 items-center rounded-full p-0.5 transition ${form.priceEnabled ? "justify-end bg-[#245bd3]" : "justify-start bg-[#cbd5e1]"}`}><span className="h-3 w-3 rounded-full bg-white" /></span>
                      {form.priceEnabled ? "已启用" : "已关闭"}
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button className="admin_btn inline-flex h-8 items-center gap-1 px-3 text-[11px]" disabled={formulaBusy} onClick={() => void draftFormulaPrice()} type="button" title="按上游成本公式（USD/秒 × 时长 × 分辨率倍数 × 毛利）试算，保存后才生效">{formulaBusy ? "计算中…" : "按成本公式计算"}</button>
                    {form.providerType === "video" ? <button className="admin_btn inline-flex h-8 items-center gap-1 px-3 text-[11px]" onClick={() => {
                      const durations = [...new Set([...priceDurationRows, 15, 30])].sort((left, right) => left - right);
                      const tiers = Object.fromEntries(durations.map((seconds) => [String(seconds), Math.max(1, Math.round(seconds * 20 / 15))]));
                      setForm((current) => current ? { ...current, priceEnabled: true, priceCredits: tiers["15"], priceVideoDurations: tiers, priceVideoResolutions: {} } : current);
                    }} type="button" title="15 秒 20 积分、30 秒 40 积分，其他时长按同一秒单价换算">套用标准价 15s=20 / 30s=40</button> : null}
                  </div>
                </div>
                {form.priceEnabled ? (
                  <div className="grid gap-5 p-4">
                    <div className="grid gap-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[12px] font-semibold text-[#344054]">基础价与参考素材附加费</p>
                        <p className="text-[10px] text-[#98a2b3]">单位：积分</p>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        <PriceField hint="每次生成的基础积分；档位价会覆盖它。" label="基础价" onChange={(value) => update("priceCredits", value)} unit="积分 / 次" value={form.priceCredits} />
                        <PriceField hint="客户上传的每张参考图。" label="参考图" onChange={(value) => update("priceImageInput", value)} unit="积分 / 张" value={form.priceImageInput} />
                        <PriceField hint="客户上传的每条参考视频。" label="参考视频" onChange={(value) => update("priceVideoInput", value)} unit="积分 / 条" value={form.priceVideoInput} />
                        <PriceField hint="按参考视频总秒数叠加。" label="参考视频时长" onChange={(value) => update("priceVideoInputPerSecond", value)} unit="积分 / 秒" value={form.priceVideoInputPerSecond} />
                        <PriceField hint="客户上传的每条参考音频。" label="参考音频" onChange={(value) => update("priceAudioInput", value)} unit="积分 / 条" value={form.priceAudioInput} />
                        <PriceField hint="按参考音频总秒数叠加。" label="参考音频时长" onChange={(value) => update("priceAudioInputPerSecond", value)} unit="积分 / 秒" value={form.priceAudioInputPerSecond} />
                      </div>
                      <p className="text-[10px] leading-4 text-[#98a2b3]">附加费只在客户上传对应素材时收取；全部保持 0 表示不额外收费。</p>
                    </div>
                    {form.providerType === "video" ? (
                      <div className="grid items-start gap-3 lg:grid-cols-2">
                        <PriceTierTable caption={isPerSecondVideo ? "留空 = 按基础价折算" : "留空 = 基础价"} matrix={form.priceVideoDurations} onChange={(key, rawValue) => updatePriceMatrix("priceVideoDurations", key, rawValue)} rows={priceDurationRows.map((duration) => ({ key: String(duration), label: `${duration} 秒` }))} title={isPerSecondVideo ? "时长锚点价（按秒计费）" : "时长档位价"} />
                        <PriceTierTable caption="留空 = 基础价" matrix={form.priceVideoResolutions} onChange={(key, rawValue) => updatePriceMatrix("priceVideoResolutions", key, rawValue)} rows={form.videoResolutions.map((resolution) => ({ key: resolution, label: resolution }))} title="分辨率档位价" />
                      </div>
                    ) : null}
                    {form.providerType === "image" ? (
                      <div className="grid gap-3 lg:grid-cols-2">
                        <PriceTierTable caption="留空 = 基础价" matrix={form.priceImageQualities} onChange={(key, rawValue) => updatePriceMatrix("priceImageQualities", key, rawValue)} rows={imageQualityOptions.map((quality) => ({ key: quality, label: ({ auto: "自动", low: "低", medium: "中", high: "高" } as Record<string, string>)[quality] }))} title="画质档位价" />
                        <PriceTierTable caption="留空 = 基础价" matrix={form.priceImageResolutions} onChange={(key, rawValue) => updatePriceMatrix("priceImageResolutions", key, rawValue)} rows={IMAGE_PROVIDER_RESOLUTIONS.map((resolution) => ({ key: resolution, label: resolution }))} title="分辨率档位价" />
                      </div>
                    ) : null}
                    <div className="rounded-lg border border-[#dbe7ff] bg-[#f4f8ff] px-3 py-2">
                      <p className="text-[12px] font-semibold text-[#1d3f8f]">{pricePreview.headline}</p>
                      <p className="mt-0.5 text-[11px] leading-5 text-[#4b6aa8]">{pricePreview.detail}</p>
                    </div>
                    <p className="text-[10px] leading-4 text-[#98a2b3]">{isPerSecondVideo ? "按秒计费未填写的时长按时长锚点单价折算；分辨率价命中时优先于时长价。" : "档位价互相覆盖：同时命中时长与分辨率时，分辨率价优先；未填写的档位回落到基础价。"}</p>
                  </div>
                ) : (
                  <p className="px-4 py-4 text-[12px] leading-5 text-[#98a2b3]">开启后可维护基础价、档位价与参考素材附加费；关闭不会清除已保存的价格。</p>
                )}
              </div>
            </section>

            <section className="border-t border-[#edf1f6] pt-5">
              <div className="mb-3 flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-md bg-slate-100 text-[11px] font-semibold text-slate-700">04</span><h3 className="text-[14px] font-semibold text-[#1d2939]">调度策略</h3></div>
              <ErpFormGrid className="items-start">
                <ErpField label="调用优先级" hint="P0–P99，数字越小越先执行；手动排序时同族按此顺序依次尝试。"><ErpInput max={99} min={0} onChange={(event) => update("priority", normalizeProviderPriority(event.target.value))} type="number" value={form.priority} /></ErpField>
                <ErpField label="通道状态" hint="禁用后保留配置，但不会派发给后续新任务。"><ErpSelect onChange={(event) => { const enabled = event.target.value === "enabled"; update("enabled", enabled); if (!enabled) update("makeCurrent", false); }} value={form.enabled ? "enabled" : "disabled"}><option value="enabled">{form.providerType === "audio" ? "启用配置" : "启用，加入生成队列"}</option><option value="disabled">禁用，保留配置</option></ErpSelect></ErpField>
              </ErpFormGrid>
              <div className="mt-4 grid gap-2"><ErpCheckboxRow checked={form.isDefaultVariant} label="设为该模型族的默认通道（同规格并列时优先）" onChange={(value) => update("isDefaultVariant", value)} /><ErpCheckboxRow checked={form.familyOverride} label="锁定归组（按规则重新归组时不移动本通道）" onChange={(value) => update("familyOverride", value)} /><ErpCheckboxRow checked={form.makeCurrent} label="保存后设为该类型优先供应商" onChange={(value) => setForm((current) => current ? { ...current, makeCurrent: value, enabled: value || current.enabled, priority: value ? 0 : current.priority } : current)} /></div>
            </section>
          </div>
        </div>
        <footer className="flex flex-col gap-3 border-t border-[#e8edf4] bg-[#fbfcfe] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p aria-live="polite" className="min-w-0 flex-1 text-[12px] leading-5 text-[#667085]">{message}</p>
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
            <button className="admin_btn inline-flex h-[38px] items-center gap-1.5 px-3.5 disabled:opacity-55" disabled={testing || saving} onClick={onTest} type="button"><PlugZap className="h-3.5 w-3.5" />{testing ? "测试中" : "测试连接"}</button>
            <button className="input_btn inline-flex h-[38px] items-center gap-1.5 px-4 disabled:opacity-55" disabled={saving || testing} onClick={onSave} type="button"><Save className="h-3.5 w-3.5" />{saving ? "保存中" : mode === "create" ? "创建供应商" : "保存修改"}</button>
          </div>
        </footer>
      </section>
    </div>
  );
}

type ProviderRowActions = {
  onDetail: () => void;
  onEdit: () => void;
  onProbe: () => void;
  onMakeCurrent: () => void;
  onToggleEnabled: () => void;
  onReplace?: () => void;
  onPriorityChange?: (priority: number) => void;
  onDelete: () => void;
};

type ProviderSummaryRowSort = {
  dragHandle?: {
    onDragStart: (event: ReactDragEvent<HTMLElement>) => void;
    onDragEnd: () => void;
    dragging?: boolean;
    disabled?: boolean;
  };
  dropIndicator?: "before" | "after" | null;
  onDragOver?: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDragLeave?: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDrop?: (event: ReactDragEvent<HTMLDivElement>) => void;
};

/** Compact channel summary row: decision info stays visible, technical details
 * open in a full detail drawer, and secondary actions stay one click away.
 * Used by both the all-models view and the inline family expansion. */
function ProviderSummaryRow({ provider, actions, deleteDisabled, deleting, prioritySaving = false, sortProps }: {
  provider: AiProviderRow;
  actions: ProviderRowActions;
  deleteDisabled: boolean;
  deleting: boolean;
  prioritySaving?: boolean;
  sortProps?: ProviderSummaryRowSort;
}) {
  const closeMenu = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const details = event.currentTarget.closest("details");
    if (details) details.removeAttribute("open");
  };
  const menuButtonClass = "w-full rounded-md px-2.5 py-1.5 text-left text-[12px] text-[#344054] transition hover:bg-[#f5f7fb] disabled:cursor-not-allowed disabled:opacity-45";
  const dragging = Boolean(sortProps?.dragHandle?.dragging);
  return <div
    className={`relative border-b border-[#edf1f6] transition last:border-b-0 ${dragging ? "bg-[#f2f7ff]" : "bg-white hover:bg-[#fbfcfe]"}`}
    onDragLeave={sortProps?.onDragLeave}
    onDragOver={sortProps?.onDragOver}
    onDrop={sortProps?.onDrop}
  >
    {sortProps?.dropIndicator === "before" ? <div className="pointer-events-none absolute inset-x-2 top-0 z-10 h-[2px] rounded-full bg-[#245bd3]" /> : null}
    {sortProps?.dropIndicator === "after" ? <div className="pointer-events-none absolute inset-x-2 bottom-0 z-10 h-[2px] rounded-full bg-[#245bd3]" /> : null}
    <div className="grid gap-2 px-4 py-2.5 md:grid-cols-[minmax(220px,1.5fr)_minmax(115px,.55fr)_minmax(150px,.75fr)_minmax(120px,.6fr)_auto] md:items-center">
      <div className="flex min-w-0 items-center gap-1">
        {sortProps?.dragHandle ? <span
          aria-label={`拖拽调整「${provider.label}」执行顺序`}
          className={`inline-flex h-7 w-6 shrink-0 items-center justify-center rounded-md text-[#98a2b3] transition ${sortProps.dragHandle.disabled ? "cursor-not-allowed opacity-40" : "cursor-grab hover:bg-[#eef4ff] hover:text-[#245bd3] active:cursor-grabbing"}`}
          draggable={!sortProps.dragHandle.disabled}
          onDragEnd={sortProps.dragHandle.onDragEnd}
          onDragStart={sortProps.dragHandle.onDragStart}
          role="img"
          title="拖拽调整模型执行顺序，松手自动保存"
        ><GripVertical className="h-4 w-4" aria-hidden="true" /></span> : null}
        <button aria-haspopup="dialog" className="flex min-w-0 items-center gap-1.5 text-left" onClick={actions.onDetail} type="button">
          <ChevronRight className="h-4 w-4 shrink-0 text-[#98a2b3]" aria-hidden="true" />
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-[13.5px] font-semibold text-[#18212f]">{provider.label}</span>
              {provider.variantLabel ? <span className="rounded-full border border-[#e5eaf1] bg-[#f8fafc] px-2 py-0.5 text-[10px] font-medium text-[#667085]">{provider.variantLabel}</span> : null}
              {provider.isDefaultVariant ? <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10px] font-medium text-[#245bd3]">默认</span> : null}
              {provider.providerType === "video" ? <span
                aria-label={`计费方式：${billingModeLabel(provider.billingMode)}`}
                className={`inline-flex h-[20px] items-center whitespace-nowrap rounded-full border px-2 text-[10px] font-semibold ${billingModePillClass(provider.billingMode)}`}
                title={providerBillingTitle(provider)}
              >{billingModeLabel(provider.billingMode)}</span> : null}
            </span>
            {provider.modelType && provider.modelType !== provider.label ? <span className="mt-0.5 block truncate font-mono text-[10.5px] text-[#98a2b3]">{provider.modelType}</span> : null}
          </span>
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusPill label={platformAiProviderTypeLabel(provider.providerType)} tone={provider.providerType === "video" ? "neutral" : "good"} />
        <label className="inline-flex items-center gap-0.5 font-mono text-[11px] text-[#98a2b3]" title="同族执行顺序 P0–P99，数字越小越先执行">
          P
          <input
            key={`${provider.id}-${provider.priority}`}
            aria-label={`${provider.label} 执行顺序 P0–P99`}
            className="h-[26px] w-[44px] rounded-md border border-[#dce3ee] bg-white px-1 text-center font-mono text-[11px] text-[#475467] outline-none transition focus:border-[#245bd3] disabled:opacity-50"
            defaultValue={provider.priority}
            disabled={prioritySaving || !actions.onPriorityChange}
            max={99}
            min={0}
            onBlur={(event) => {
              const value = Math.trunc(Number(event.target.value));
              if (!Number.isFinite(value) || value < 0 || value > 99) { event.target.value = String(provider.priority); return; }
              if (value !== provider.priority) actions.onPriorityChange?.(value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") { event.currentTarget.value = String(provider.priority); event.currentTarget.blur(); }
            }}
            type="number"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusPill label={provider.enabled ? "启用" : "禁用"} tone={provider.enabled ? "good" : "warn"} />
        {provider.isCurrent && provider.enabled ? <StatusPill label="优先" tone="good" /> : null}
        <StatusPill label={healthStateLabel(provider.healthState)} tone={provider.healthState === "healthy" ? "good" : provider.healthState === "down" ? "warn" : "neutral"} />
        {provider.status.configured ? null : <StatusPill label="配置缺失" tone="warn" />}
        {provider.priceEnabled && (!provider.priceReviewedAt || Date.now() - new Date(provider.priceReviewedAt).getTime() > 30 * 86400_000) ? <StatusPill label="价格待复核" tone="warn" /> : null}
      </div>
      <div className="min-w-0 text-[11.5px] leading-4 text-[#667085]">
        <div>{providerPriceText(provider)}</div>
        {provider.providerType === "video" ? <div className="mt-1 text-[10px] leading-4 text-[#8a94a6]" title={providerBillingTitle(provider)}>{providerBillingHint(provider)}</div> : null}
      </div>
      <div className="flex items-center justify-end gap-1.5">
        <button aria-haspopup="dialog" className="admin_btn inline-flex h-[30px] items-center px-2.5 text-[12px] text-[#667085]" onClick={actions.onDetail} type="button">详情</button>
        <button className="admin_btn inline-flex h-[30px] items-center px-2.5 text-[12px]" onClick={actions.onEdit} type="button">编辑配置</button>
        <details className="relative">
          <summary className="admin_btn inline-flex h-[30px] cursor-pointer list-none items-center gap-1 px-2.5 text-[12px] [&::-webkit-details-marker]:hidden">更多<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /></summary>
          <div className="absolute right-0 z-30 mt-1 grid w-[156px] gap-0.5 rounded-lg border border-[#e5eaf1] bg-white p-1.5 shadow-[0_16px_34px_-18px_rgba(15,23,42,0.45)]">
            <button className={menuButtonClass} onClick={(event) => { closeMenu(event); actions.onProbe(); }} type="button">检测</button>
            <button className={menuButtonClass} disabled={provider.isCurrent} onClick={(event) => { closeMenu(event); actions.onMakeCurrent(); }} type="button">设为优先</button>
            <button className={menuButtonClass} onClick={(event) => { closeMenu(event); actions.onToggleEnabled(); }} type="button">{provider.enabled ? "禁用" : "启用"}</button>
            {actions.onReplace ? <button className={menuButtonClass} onClick={(event) => { closeMenu(event); actions.onReplace?.(); }} type="button">接替</button> : null}
            <div className="my-1 border-t border-[#edf1f6]" />
            <button className={`${menuButtonClass} text-[#b42318]`} disabled={deleteDisabled || deleting} onClick={(event) => { closeMenu(event); actions.onDelete(); }} type="button">{deleting ? "删除中…" : "删除"}</button>
          </div>
        </details>
      </div>
    </div>
  </div>;
}

export function PlatformAiProviderPanel({ initialStatus }: { initialStatus: AiProviderPayload }) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | PlatformAiProviderType>("all");
  /** 按模型族分组是默认视图；全部通道保留为排障用的平铺表。 */
  const [viewMode, setViewMode] = useState<"families" | "all">("families");
  /** 同步不会删除通道：上游下线的通道留作停用行，默认折叠起来避免列表看起来"没同步"。 */
  const [showUpstreamRemoved, setShowUpstreamRemoved] = useState(false);
  const [groupsLoaded, setGroupsLoaded] = useState(false);
  const [expandedFamilyKeys, setExpandedFamilyKeys] = useState<Set<string>>(new Set());
  const [detailProviderId, setDetailProviderId] = useState("");
  const [draggedChannel, setDraggedChannel] = useState<{ providerId: string; groupId: string } | null>(null);
  const draggedChannelRef = useRef<{ providerId: string; groupId: string } | null>(null);
  const [dragOverChannel, setDragOverChannel] = useState<{ providerId: string; position: "before" | "after" } | null>(null);
  const [orderSavingGroupId, setOrderSavingGroupId] = useState<string | null>(null);
  const [listPage, setListPage] = useState(1);
  const [listPageSize, setListPageSize] = useState(20);
  const [urlHydrated, setUrlHydrated] = useState(false);
  const listTopRef = useRef<HTMLDivElement | null>(null);
  const [groups, setGroups] = useState<ModelGroupRow[]>([]);
  const [ungroupedProviders, setUngroupedProviders] = useState<NonNullable<ModelGroupsPayload["ungrouped"]>>([]);
  const [replaceFor, setReplaceFor] = useState<AiProviderRow | null>(null);
  const [replaceBusy, setReplaceBusy] = useState(false);
  const [channelEvents, setChannelEvents] = useState<Array<{ id: string; kind: string; modelType?: string | null; createdAt: string; detail?: unknown }>>([]);
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupMessage, setGroupMessage] = useState("");
  const [groupEditor, setGroupEditor] = useState<{ mode: "create" | "edit"; id?: string; providerType: PlatformAiProviderType; displayName: string; vendor: string; logo: string; subtitle: string; sortOrder: number; enabled: boolean; priceMode: "inherit" | "markup" | "fixed"; priceMarkupPct: number; priceCredits: string } | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode | null>(null);
  const [editorForm, setEditorForm] = useState<ProviderFormState | null>(null);
  const [message, setMessage] = useState("自动识别保留旧视频通道；新接入模型可填写模型 ID 并明确指定 API 协议。API Key 只显示掩码。");
  const [formulaBusy, setFormulaBusy] = useState(false);
  const [editorMessage, setEditorMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [keyVisible, setKeyVisible] = useState(false);
  const [revealingKey, setRevealingKey] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [prioritySavingId, setPrioritySavingId] = useState<string | null>(null);
  // 乐观动作的序号：只有最新一次动作的结果才允许落地，防止快速连点时旧响应乱序覆盖新状态。
  const providerActionSeqRef = useRef(0);
  // 编辑器打开时的表单快照：后台刷新回来的最新数据只替换“用户尚未改动”的表单，避免覆盖输入。
  const editRefreshRef = useRef<{ id: string; snapshot: string } | null>(null);

  const modelTypes = useMemo(() => Array.from(new Set(["gpt-image-2", "gpt-5.5", ...status.modelTypes])).filter(Boolean), [status.modelTypes]);
  // 上游已下线的通道只做展示层折叠，任何配置与同步语义都不受影响。
  const upstreamRemovedCount = useMemo(() => status.providers.filter((provider) => provider.syncState === "upstream_removed").length, [status.providers]);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return status.providers.filter((provider) => {
      if (!showUpstreamRemoved && provider.syncState === "upstream_removed") return false;
      if (typeFilter !== "all" && provider.providerType !== typeFilter) return false;
      if (!normalized) return true;
      return [provider.label, provider.aiUrl, provider.modelType, provider.providerType, platformAiProviderTypeLabel(provider.providerType), provider.status.apiKeyPreview, provider.status.protocol].join(" ").toLowerCase().includes(normalized);
    }).sort(compareProviderRows);
  }, [query, showUpstreamRemoved, status.providers, typeFilter]);

  // 分组只是把同一族的通道折叠起来；能力与价格仍来自每条通道，视图不改变任何配置。
  const families = useMemo(() => groupProvidersByFamily(filtered), [filtered]);
  const visibleGroups = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return groups.filter((group) => {
      if (typeFilter !== "all" && group.providerType !== typeFilter) return false;
      if (!normalized) return true;
      const channels = status.providers.filter((provider) => provider.groupId === group.id);
      return [group.displayName, group.key, group.vendor ?? "", group.subtitle ?? "", ...channels.map((channel) => `${channel.label} ${channel.modelType}`)].join(" ").toLowerCase().includes(normalized);
    }).sort((left, right) => left.sortOrder - right.sortOrder || left.displayName.localeCompare(right.displayName));
  }, [groups, query, status.providers, typeFilter]);

  // 网关主列表统一分页：默认 20 条/页；状态同步到 URL，模块往返后仍保持。
  const pagedFamilySource = groups.length ? visibleGroups : families;
  const listTotal = viewMode === "families" ? (groupsLoaded ? pagedFamilySource.length : 0) : filtered.length;
  const listPageCount = Math.max(1, Math.ceil(listTotal / Math.max(listPageSize, 1)));
  const safeListPage = Math.min(Math.max(1, listPage), listPageCount);
  const pageStart = (safeListPage - 1) * listPageSize;
  const pageEnd = pageStart + listPageSize;
  const pagedGroups = visibleGroups.slice(pageStart, pageEnd);
  const pagedFamilies = families.slice(pageStart, pageEnd);
  const pagedChannels = filtered.slice(pageStart, pageEnd);
  const channelEventPager = usePlatformListPagination(channelEvents, `${channelEvents.length}`);
  const replaceCandidates = useMemo(
    () => replaceFor
      ? status.providers.filter((provider) => provider.id !== replaceFor.id && provider.providerType === replaceFor.providerType && provider.enabled)
      : [],
    [replaceFor, status.providers]
  );
  const replacePager = usePlatformListPagination(replaceCandidates, `${replaceFor?.id ?? ""}|${replaceFor?.providerType ?? ""}`);

  async function request(endpoint: string, init: RequestInit) {
    const response = await fetch(endpoint, { ...init, credentials: "same-origin", headers: platformJsonHeaders(init.headers) });
    const result = (await response.json().catch(() => ({}))) as AiProviderPayload & { error?: string; apiKey?: string };
    if (!response.ok) {
      if (response.status === 401 && result.error === "platform_login_required") router.push("/platform/login");
      throw new Error(errorLabel(result.error));
    }
    return result;
  }

  const [strategyBusy, setStrategyBusy] = useState(false);
  // Optimistic selection: the button reflects the click immediately, the POST
  // response reconciles it, and a rejected save rolls it back.
  const normalizeRoutingStrategy = (value: unknown): "priority" | "price" | "speed" | "stability" | "smart" =>
    value === "priority" || value === "stability" ? "priority" : value === "speed" || value === "smart" ? "speed" : "price";
  const [selectedStrategy, setSelectedStrategy] = useState<"priority" | "price" | "speed" | "stability" | "smart">(() => normalizeRoutingStrategy(initialStatus.selectionStrategy));
  const [smartPolicy, setSmartPolicy] = useState(initialStatus.smartPolicy ?? { windowDays: 7, minSamples: 8, priorWeight: 8, latencyTolerancePct: 15, degradedFailRate: 0.5, downFailRate: 0.8 });
  const [smartBusy, setSmartBusy] = useState(false);
  useEffect(() => {
    if (status.selectionStrategy) setSelectedStrategy(normalizeRoutingStrategy(status.selectionStrategy));
  }, [status.selectionStrategy]);
  /**
   * Channel strategy for a family with several channels. Stored as a platform
   * setting so the switch takes effect without a redeploy.
   */
  async function saveSmartPolicy() {
    if (smartBusy) return;
    setSmartBusy(true);
    try {
      const result = await request("/api/platform/ai-providers", { method: "POST", body: JSON.stringify({ action: "set_smart_policy", policy: smartPolicy }) });
      if (result.smartPolicy) setSmartPolicy(result.smartPolicy);
      setMessage("智能策略参数已保存。");
    } catch (error) {
      setMessage(`保存失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally { setSmartBusy(false); }
  }

  async function saveSelectionStrategy(strategy: "priority" | "price" | "speed" | "stability" | "smart") {
    if (strategyBusy || selectedStrategy === strategy) return;
    const previous = selectedStrategy;
    setSelectedStrategy(strategy);
    setStrategyBusy(true);
    try {
      const result = await request("/api/platform/ai-providers", {
        method: "POST",
        body: JSON.stringify({ action: "set_selection_strategy", strategy })
      });
      if (result.providers?.length) setStatus(result);
      if (result.selectionStrategy) setSelectedStrategy(result.selectionStrategy);
      setMessage(`多渠道选择策略已切换为${strategy === "priority" ? "手动排序（P0–P99）" : strategy === "price" ? "价格优先" : strategy === "speed" ? "速度优先" : strategy === "smart" ? "智能（成功率 + 速度）" : "稳定性优先"}。`);
    } catch (error) {
      setSelectedStrategy(previous);
      setMessage(`切换失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setStrategyBusy(false);
    }
  }

  async function loadGroups() {
    try {
      const response = await fetch("/api/platform/ai-model-groups", { credentials: "same-origin" });
      if (!response.ok) return;
      const payload = (await response.json().catch(() => ({}))) as ModelGroupsPayload;
      setGroups(payload.groups ?? []);
      setUngroupedProviders(payload.ungrouped ?? []);
      const eventsResponse = await fetch("/api/platform/ai-channel-events", { credentials: "same-origin" });
      if (eventsResponse.ok) {
        const eventsPayload = (await eventsResponse.json().catch(() => ({}))) as { events?: typeof channelEvents };
        setChannelEvents(eventsPayload.events ?? []);
      }
    } catch {
      // 读取失败时保留上一次结果；分组只是展示层，不影响通道配置。
    } finally {
      setGroupsLoaded(true);
    }
  }

  // The SSR payload can lag behind the provider rows; refresh once on mount so
  // group cards show their channels and the editor opens with real values.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/platform/ai-providers", { credentials: "same-origin", headers: platformJsonHeaders() });
        if (!response.ok) return;
        const fresh = (await response.json().catch(() => null)) as AiProviderPayload | null;
        if (!cancelled && Array.isArray(fresh?.providers) && fresh!.providers.length) setStatus(fresh!);
      } catch {
        // Keep the server-rendered snapshot.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { void loadGroups(); }, []);

  // URL 状态：类型/视图/搜索/分页/已下线开关写入 gw_* 参数，刷新或模块往返后恢复。
  useEffect(() => {
    const applyUrlState = () => {
      const params = new URLSearchParams(window.location.search);
      const typeParam = params.get("gw_type") ?? "";
      const viewParam = params.get("gw_view");
      const pageParam = Number(params.get("gw_page"));
      const sizeParam = Number(params.get("gw_size"));
      setQuery(params.get("gw_q") ?? "");
      setTypeFilter((platformAiProviderTypes as readonly string[]).includes(typeParam) ? (typeParam as PlatformAiProviderType) : "all");
      setViewMode(viewParam === "all" ? "all" : "families");
      setDetailProviderId(params.get("gw_detail") ?? "");
      setShowUpstreamRemoved(params.get("gw_removed") === "1");
      setListPage(Number.isFinite(pageParam) && pageParam >= 1 ? Math.trunc(pageParam) : 1);
      setListPageSize([10, 20, 50, 100].includes(sizeParam) ? sizeParam : 20);
    };
    applyUrlState();
    setUrlHydrated(true);
    const onPopState = () => applyUrlState();
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!urlHydrated) return;
    const params = new URLSearchParams(window.location.search);
    const setOrDelete = (key: string, value: string, defaultValue: string) => {
      if (!value || value === defaultValue) params.delete(key);
      else params.set(key, value);
    };
    setOrDelete("gw_type", typeFilter === "all" ? "" : typeFilter, "");
    setOrDelete("gw_view", viewMode === "families" ? "" : viewMode, "");
    setOrDelete("gw_q", query.trim(), "");
    setOrDelete("gw_removed", showUpstreamRemoved ? "1" : "", "");
    setOrDelete("gw_page", listPage > 1 ? String(listPage) : "", "");
    setOrDelete("gw_size", listPageSize !== 20 ? String(listPageSize) : "", "");
    setOrDelete("gw_detail", detailProviderId, "");
    const queryString = params.toString();
    const next = `${window.location.pathname}${queryString ? `?${queryString}` : ""}${window.location.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) window.history.replaceState(window.history.state, "", next);
  }, [urlHydrated, query, typeFilter, viewMode, showUpstreamRemoved, listPage, listPageSize, detailProviderId]);

  useEffect(() => {
    if (!urlHydrated) return;
    if ((viewMode === "all" || groupsLoaded) && listPage > listPageCount) setListPage(listPageCount);
  }, [urlHydrated, viewMode, groupsLoaded, listPage, listPageCount]);

  async function applyStandardPrices() {
    if (!window.confirm("为所有未定价的已启用视频通道套用标准价（15 秒 = 20 积分，30 秒 = 40 积分）？")) return;
    setGroupBusy(true);
    try {
      const result = await request("/api/platform/ai-providers", { method: "POST", body: JSON.stringify({ action: "apply_standard_price" }) });
      if (result.providers?.length) setStatus(result);
      setGroupMessage(`已为 ${(result as { standardPriceUpdated?: number }).standardPriceUpdated ?? 0} 条未定价视频通道套用标准价。`);
      void loadGroups();
    } catch (error) {
      setGroupMessage(`套用标准价失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setGroupBusy(false);
    }
  }

  async function reassignGroups() {
    setGroupBusy(true);
    setGroupMessage("正在按命名规则重新归组…");
    try {
      const result = await request("/api/platform/ai-model-groups", { method: "POST", body: JSON.stringify({ action: "reassign" }) }) as ModelGroupsPayload & { createdGroups?: number; assignedChannels?: number; skippedLocked?: number };
      setGroups(result.groups ?? []);
      setUngroupedProviders(result.ungrouped ?? []);
      const fresh = await request("/api/platform/ai-providers", {});
      setStatus(fresh);
      setGroupMessage(`归组完成：新建 ${result.createdGroups ?? 0} 个模型族，归入 ${result.assignedChannels ?? 0} 条通道${result.skippedLocked ? `，跳过 ${result.skippedLocked} 条人工锁定` : ""}。`);
    } catch (error) {
      setGroupMessage(`归组失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setGroupBusy(false);
    }
  }

  function openGroupEditor(group?: ModelGroupRow) {
    setGroupEditor(group
      ? { mode: "edit", id: group.id, providerType: group.providerType, displayName: group.displayName, vendor: group.vendor ?? "", logo: group.logo ?? "generic", subtitle: group.subtitle ?? "", sortOrder: group.sortOrder, enabled: group.enabled, priceMode: group.priceMode, priceMarkupPct: group.priceMarkupPct, priceCredits: group.priceCredits === undefined ? "" : String(group.priceCredits) }
      : { mode: "create", providerType: typeFilter === "all" ? "video" : typeFilter, displayName: "", vendor: "", logo: "generic", subtitle: "", sortOrder: 100, enabled: true, priceMode: "inherit", priceMarkupPct: 0, priceCredits: "" });
  }

  async function saveGroup() {
    if (!groupEditor) return;
    if (groupEditor.displayName.trim().length < 2) { setGroupMessage("模型族展示名至少 2 个字符。"); return; }
    setGroupBusy(true);
    try {
      const result = await request("/api/platform/ai-model-groups", {
        method: "POST",
        body: JSON.stringify({
          action: "create",
          id: groupEditor.id,
          providerType: groupEditor.providerType,
          displayName: groupEditor.displayName.trim(),
          vendor: groupEditor.vendor.trim() || null,
          logo: groupEditor.logo || null,
          subtitle: groupEditor.subtitle.trim() || null,
          sortOrder: groupEditor.sortOrder,
          enabled: groupEditor.enabled,
          priceMode: groupEditor.priceMode,
          priceMarkupPct: groupEditor.priceMarkupPct,
          priceCredits: groupEditor.priceCredits.trim() === "" ? null : Number(groupEditor.priceCredits)
        })
      }) as ModelGroupsPayload;
      setGroups(result.groups ?? []);
      setUngroupedProviders(result.ungrouped ?? []);
      setGroupMessage(`模型族「${groupEditor.displayName.trim()}」已保存。`);
      setGroupEditor(null);
    } catch (error) {
      setGroupMessage(`保存失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setGroupBusy(false);
    }
  }

  async function setGroupEnabled(group: ModelGroupRow, enabled: boolean) {
    setGroupBusy(true);
    try {
      const result = await request("/api/platform/ai-model-groups", {
        method: "POST",
        body: JSON.stringify({ action: "create", id: group.id, providerType: group.providerType, key: group.key, displayName: group.displayName, enabled })
      }) as ModelGroupsPayload;
      setGroups(result.groups ?? []);
      setGroupMessage(`模型族「${group.displayName}」已${enabled ? "启用" : "停用"}。`);
    } catch (error) {
      setGroupMessage(`${enabled ? "启用" : "停用"}失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setGroupBusy(false);
    }
  }

  function closeEditor() {
    if (saving) return;
    setEditorMode(null); setEditorForm(null); setEditorMessage(""); setKeyVisible(false); setRevealingKey(false);
  }

  function startCreate(providerType: PlatformAiProviderType) {
    const priority = status.providers.filter((provider) => provider.providerType === providerType).reduce((max, provider) => Math.max(max, normalizeProviderPriority(provider.priority) + 1), 0);
    setEditorMode("create"); setEditorForm(emptyProviderForm(providerType, priority)); setEditorMessage(providerType === "audio" ? "可保存独立音频供应商配置；音频生成尚未接入。" : "新供应商默认为启用；先测试接口，再保存并加入对应能力队列。"); setKeyVisible(false);
  }

  async function edit(provider: AiProviderRow) {
    // Open on the fresh server row: the initial list payload can lag behind the
    // provider row, and saving a form built from defaults would silently drop
    // the model group and its price (the model then disappears for customers).
    setEditorMode("edit"); setEditorForm(providerForm(provider)); setEditorMessage("正在读取最新配置…"); setKeyVisible(false); setRevealingKey(false);
    try {
      const fresh = await request("/api/platform/ai-providers", {});
      const source = fresh.providers?.find((row) => row.id === provider.id);
      if (source) {
        setEditorForm(providerForm(source));
        setEditorMessage("修改协议或能力配置会影响后续新任务；正在运行的任务保持原有 provider ID。");
      } else {
        setEditorMessage("未找到该通道的最新配置，请刷新页面后再编辑。");
      }
    } catch {
      setEditorMessage("读取最新配置失败，请刷新页面后再编辑，避免覆盖模型族与价格。");
    }
  }

  function validateForm(form: ProviderFormState, action: "save" | "test") {
    if (!form.label.trim()) return "请输入供应商名称。";
    if (!form.modelType.trim()) return "请输入模型 ID。";
    if (!Number.isInteger(form.priority) || form.priority < 0 || form.priority > 99) return "执行顺序必须是 P0–P99 的整数。";
    if (!form.aiUrl.trim()) return "请输入 AI Base URL。";
    try { const parsed = new URL(form.aiUrl.trim()); if (!["https:", "http:"].includes(parsed.protocol)) throw new Error(); } catch { return "请输入有效的 http/https AI URL。"; }
    if (action === "save" && !form.apiKey.trim() && !form.id) return "请输入 API Key。";
    if (action === "test" && !form.apiKey.trim() && !form.id) return "请先填写 API Key 后再测试连接。";
    if (form.providerType === "video" && (!form.videoAspectRatios.length || !form.videoResolutions.length)) return "视频至少选择一个画幅和一个分辨率。";
    if (form.providerType === "video" && form.billingMode === "per_second") {
      if (!isValidAiProviderVideoDurationRange(form.minDuration, form.maxDuration)) return "按秒计费时长范围需为 1–120 之间的整数，且最短时长不能大于最长时长。";
    } else if (form.providerType === "video" && !form.videoDurations.length) return "按次计费视频至少选择一个固定时长档位。";
    if (form.providerType === "video" && [form.maxVideoInputs, form.maxAudioInputs].some((value) => !Number.isInteger(value) || value < 0 || value > AI_PROVIDER_REFERENCE_LIMIT_MAX)) return `参考视频/音频上限必须是 0–${AI_PROVIDER_REFERENCE_LIMIT_MAX} 的整数。`;
    return "";
  }

  async function saveProvider() {
    if (!editorForm || !editorMode) return;
    const error = validateForm(editorForm, "save");
    if (error) { setEditorMessage(error); return; }
    setSaving(true); setEditorMessage("正在保存供应商配置…");
    try {
      const perSecond = editorForm.providerType === "video" && editorForm.billingMode === "per_second";
      const videoDurations = perSecond
        ? deriveAiProviderVideoDurationAnchors(editorForm.videoDurations, editorForm.minDuration, editorForm.maxDuration)
        : [...editorForm.videoDurations].sort((left, right) => left - right);
      const result = await request("/api/platform/ai-providers", {
        method: "PUT",
        body: JSON.stringify({
          ...editorForm,
          videoDurations,
          minDuration: perSecond ? editorForm.minDuration : null,
          maxDuration: perSecond ? editorForm.maxDuration : null,
          apiKey: editorForm.apiKey.trim() || undefined,
          groupId: editorForm.groupId ?? null,
          variantLabel: editorForm.variantLabel.trim() || null,
          isDefaultVariant: editorForm.isDefaultVariant,
          familyOverride: editorForm.familyOverride
        })
      });
      setStatus(result);
      setMessage(editorForm.priceEnabled
        ? `${editorForm.label.trim()} 已保存，模型级价格已生效。`
        : `${editorForm.label.trim()} 已保存，供应商队列已更新。`);
      setEditorMode(null); setEditorForm(null); setKeyVisible(false); setEditorMessage("");
      void loadGroups();
    } catch (error) { setEditorMessage(`保存失败：${error instanceof Error ? error.message : "unknown error"}`); }
    finally { setSaving(false); }
  }

  async function testConnection() {
    if (!editorForm) return;
    const error = validateForm(editorForm, "test");
    if (error) { setEditorMessage(error); return; }
    setTesting(true); setEditorMessage("正在测试供应商连通性…");
    try {
      const result = await request("/api/platform/ai-providers", { method: "POST", body: JSON.stringify({ action: "test", id: editorForm.id, aiUrl: editorForm.aiUrl, apiKey: editorForm.apiKey.trim() || undefined, modelType: editorForm.modelType, providerType: editorForm.providerType, apiProtocol: editorForm.apiProtocol }) });
      if (result.providers?.length) setStatus(result);
      setEditorMessage(result.accepted && result.jobId ? `连通性测试已入队：${result.jobId}。请在异步任务记录中查看结果。` : result.test?.ok ? `连接成功：${result.test.method ?? "GET"} ${result.test.status ?? 200}` : `连接失败：${result.test?.message ?? "供应商未响应"}`);
    } catch (error) { setEditorMessage(`测试失败：${error instanceof Error ? error.message : "unknown error"}`); }
    finally { setTesting(false); }
  }

  async function revealApiKey() {
    if (!editorForm) return;
    if (keyVisible) { setKeyVisible(false); return; }
    if (editorForm.apiKey.trim()) { setKeyVisible(true); return; }
    if (!editorForm.id) { setEditorMessage("请先输入 API Key。"); return; }
    setRevealingKey(true); setEditorMessage("正在读取当前保存的 API Key…");
    try {
      const result = await request("/api/platform/ai-providers", { method: "POST", body: JSON.stringify({ action: "reveal", providerId: editorForm.id }) });
      if (!result.apiKey) { setEditorMessage("该供应商尚未保存 API Key。"); return; }
      setEditorForm((form) => form ? { ...form, apiKey: result.apiKey ?? "" } : form); setKeyVisible(true); setEditorMessage("已显示当前密钥；留空保存会保留原值。");
    } catch (error) { setEditorMessage(`读取失败：${error instanceof Error ? error.message : "unknown error"}`); }
    finally { setRevealingKey(false); }
  }

  // 乐观更新：点击后立即改变本地状态并恢复按钮可用，请求失败再回滚。
  // 状态切换只改一个字段且可重复提交（幂等），等待一次完整往返再解除按钮
  // 会让远程访问显得“卡住”；序号守卫保证旧响应不会覆盖更新的状态。
  async function makeCurrent(providerId: string) {
    const target = status.providers.find((provider) => provider.id === providerId); if (!target) return;
    const previous = status;
    const actionSeq = ++providerActionSeqRef.current;
    setStatus((current) => ({
      ...current,
      providers: current.providers.map((provider) => provider.providerType === target.providerType ? { ...provider, isCurrent: provider.id === providerId } : provider)
    }));
    setMessage(`${platformAiProviderTypeLabel(target.providerType)}优先供应商已切换。`);
    try { const result = await request("/api/platform/ai-providers", { method: "POST", body: JSON.stringify({ providerId }) }); if (actionSeq !== providerActionSeqRef.current) return; setStatus(result); }
    catch (error) { if (actionSeq !== providerActionSeqRef.current) return; setStatus(previous); setMessage(`切换失败：${error instanceof Error ? error.message : "unknown error"}`); }
  }

  async function setProviderEnabled(provider: AiProviderRow, enabled: boolean) {
    const previous = status;
    const actionSeq = ++providerActionSeqRef.current;
    setStatus((current) => ({
      ...current,
      providers: current.providers.map((item) => item.id === provider.id ? { ...item, enabled } : item)
    }));
    setMessage(`AI 通道「${provider.label}」已${enabled ? "启用" : "禁用"}。`);
    try { const result = await request("/api/platform/ai-providers", { method: "POST", body: JSON.stringify({ action: "enabled", providerId: provider.id, enabled }) }); if (actionSeq !== providerActionSeqRef.current) return; setStatus(result); }
    catch (error) { if (actionSeq !== providerActionSeqRef.current) return; setStatus(previous); setMessage(`${enabled ? "启用" : "禁用"}失败：${error instanceof Error ? error.message : "unknown error"}`); }
  }

  async function updateProviderPriority(provider: AiProviderRow, priority: number) {
    if (!Number.isInteger(priority) || priority < 0 || priority > 99) return;
    setPrioritySavingId(provider.id);
    try {
      const result = await request("/api/platform/ai-providers", {
        method: "POST",
        body: JSON.stringify({ action: "set_priority", providerId: provider.id, priority })
      });
      if (result.providers?.length) setStatus(result);
      setMessage(`「${provider.label}」执行顺序已设为 P${priority}。`);
    } catch (error) {
      setMessage(`设置执行顺序失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setPrioritySavingId(null);
    }
  }

  async function reorderFamilyChannels(groupId: string, draggedId: string, targetId: string, position: "before" | "after") {
    if (draggedId === targetId || orderSavingGroupId) return;
    const groupChannels = status.providers.filter((provider) => provider.groupId === groupId && (showUpstreamRemoved || provider.syncState !== "upstream_removed"));
    const ids = orderFamilyChannels(groupChannels).map((provider) => provider.id);
    if (!ids.includes(draggedId) || !ids.includes(targetId)) return;
    const nextIds = ids.filter((id) => id !== draggedId);
    const targetIndex = nextIds.indexOf(targetId);
    if (targetIndex < 0) return;
    nextIds.splice(position === "after" ? targetIndex + 1 : targetIndex, 0, draggedId);
    const previousStatus = status;
    const previousStrategy = selectedStrategy;
    const priorities = new Map(nextIds.map((id, index) => [id, index] as const));
    setStatus({
      ...status,
      providers: status.providers.map((provider) => priorities.has(provider.id)
        ? { ...provider, priority: priorities.get(provider.id) ?? provider.priority }
        : provider)
    });
    // Dragging is an explicit manual order: make it the active strategy so the
    // visual order is exactly the worker fallback order until the operator
    // switches back to price/speed priority.
    setSelectedStrategy("priority");
    setOrderSavingGroupId(groupId);
    const groupName = groups.find((group) => group.id === groupId)?.displayName ?? "模型族";
    setGroupMessage(`正在保存「${groupName}」的模型执行顺序…`);
    try {
      const result = await request("/api/platform/ai-providers", {
        method: "POST",
        body: JSON.stringify({ action: "reorder_group", groupId, providerIds: nextIds, activateManual: true })
      });
      if (result.providers?.length) setStatus(result);
      if (result.selectionStrategy) setSelectedStrategy(normalizeRoutingStrategy(result.selectionStrategy));
      setMessage(`「${groupName}」模型执行顺序已实时保存，并切换为手动排序 P0–P99。`);
      setGroupMessage(`已保存「${groupName}」顺序：拖拽后的模型按 P0–P99 依次执行。`);
    } catch (error) {
      setStatus(previousStatus);
      setSelectedStrategy(previousStrategy);
      setMessage(`保存模型顺序失败：${error instanceof Error ? error.message : "unknown error"}`);
      setGroupMessage(`「${groupName}」顺序保存失败，已恢复原顺序。`);
    } finally {
      setOrderSavingGroupId(null);
    }
  }

  async function probeProvider(provider: AiProviderRow) {
    setMessage(`正在检测通道「${provider.label}」…`);
    try {
      const result = await request("/api/platform/ai-providers", { method: "POST", body: JSON.stringify({ action: "probe", providerId: provider.id }) });
      setStatus(result);
      const probe = (result as { probe?: { ok?: boolean; message?: string } }).probe;
      setMessage(probe?.ok ? `「${provider.label}」检测通过（模型已在中转清单中）。` : `「${provider.label}」检测失败：${probe?.message ?? "unknown"}`);
      void loadGroups();
    } catch (error) {
      setMessage(`检测失败：${error instanceof Error ? error.message : "unknown error"}`);
    }
  }

  async function replaceProvider(successorId: string) {
    if (!replaceFor) return;
    setReplaceBusy(true);
    try {
      const result = await request("/api/platform/ai-providers", { method: "POST", body: JSON.stringify({ action: "replace", providerId: replaceFor.id, successorProviderId: successorId }) });
      setStatus(result);
      setMessage(`「${replaceFor.label}」已由新通道接替，旧通道已停用（价格与归组保留）。`);
      setReplaceFor(null);
      void loadGroups();
    } catch (error) {
      setMessage(`接替失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setReplaceBusy(false);
    }
  }

  async function deleteProvider(provider: AiProviderRow) {
    if (status.providers.length <= 1) { setMessage("至少需要保留一个 AI 供应商。"); return; }
    if (!window.confirm(`确定删除 AI 供应商「${provider.label}」吗？删除后站点会使用剩余通道。`)) return;
    setDeletingId(provider.id); setMessage("正在删除 AI 供应商…");
    try { const result = await request("/api/platform/ai-providers", { method: "DELETE", body: JSON.stringify({ providerId: provider.id }) }); setStatus(result); setMessage(`AI 供应商「${provider.label}」已删除。`); if (editorForm?.id === provider.id) closeEditor(); }
    catch (error) { setMessage(`删除失败：${error instanceof Error ? error.message : "unknown error"}`); }
    finally { setDeletingId(null); }
  }

  const currentProviderIds = status.currentProviderIds ?? currentProviderIdsFromProviders(status.providers);
  const currentImageProvider = status.providers.find((provider) => provider.id === currentProviderIds.image);
  const currentVideoProvider = status.providers.find((provider) => provider.id === currentProviderIds.video);
  const counts = { all: status.providers.length, image: status.providers.filter((item) => item.providerType === "image").length, video: status.providers.filter((item) => item.providerType === "video").length, text: status.providers.filter((item) => item.providerType === "text").length, audio: status.providers.filter((item) => item.providerType === "audio").length };
  const activeFilterChips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (typeFilter !== "all") activeFilterChips.push({ key: "type", label: `类型：${platformAiProviderTypeLabel(typeFilter)}`, clear: () => { setTypeFilter("all"); setListPage(1); } });
  if (query.trim()) activeFilterChips.push({ key: "query", label: `搜索：${query.trim()}`, clear: () => { setQuery(""); setListPage(1); } });
  if (showUpstreamRemoved) activeFilterChips.push({ key: "removed", label: `含上游已下线${upstreamRemovedCount ? `（${upstreamRemovedCount}）` : ""}`, clear: () => { setShowUpstreamRemoved(false); setListPage(1); } });
  const resultSummary = viewMode === "families"
    ? !groupsLoaded
      ? "正在加载模型族…"
      : groups.length
        ? `${visibleGroups.length} 个模型族 · ${filtered.length} 个匹配模型${ungroupedProviders.length ? ` · ${ungroupedProviders.length} 条未归组` : ""}`
        : `预览 ${families.length} 个模型族${families.some((family) => !family.recognized) ? "（含未识别命名）" : ""}`
    : `显示 ${filtered.length} / ${status.providers.length} 个模型`;
  const strategyDescriptions: Record<"priority" | "price" | "speed" | "stability" | "smart", string> = {
    priority: "手动排序：同模型族按 P0–P99 从小到大依次执行，P0 最先",
    price: "价格优先（默认）：同模型族按本次请求价格从低到高，最便宜的先执行",
    speed: "速度优先：同模型族按近 7 天实测 P50 耗时从快到慢，未测速的排后",
    stability: "先避开冷却中的通道，再按优先级",
    smart: "近 7 天成功率优先；样本不足时回落到优先级；再比 P50 耗时与本次请求价格"
  };
  const familyOrderStats = Object.fromEntries(status.providers.flatMap((provider) => provider.channelStats ? [[provider.id, provider.channelStats] as const] : []));
  const familyOrderPrice = new Map(status.providers.map((provider) => [provider.id, (() => {
    if (!provider.priceEnabled) return null;
    const values = [provider.priceCredits, ...Object.values(provider.priceVideoDurations ?? {}), ...Object.values(provider.priceVideoResolutions ?? {}), ...Object.values(provider.priceImageQualities ?? {}), ...Object.values(provider.priceImageResolutions ?? {})].map(Number).filter((value) => Number.isFinite(value) && value > 0);
    return values.length ? Math.min(...values) : null;
  })()]));
  const orderFamilyChannels = <T extends AiProviderRow>(channels: T[]): T[] => sortProvidersForSelection(channels, selectedStrategy === "smart" ? "speed" : selectedStrategy, {
    stats: familyOrderStats,
    creditsOf: (provider) => provider.id ? familyOrderPrice.get(provider.id) ?? null : null
  });
  const toggleFamilyExpanded = (key: string) => {
    setExpandedFamilyKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const changeListPage = (page: number) => {
    setListPage(Math.min(Math.max(1, page), listPageCount));
    requestAnimationFrame(() => listTopRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  const changeListPageSize = (size: number) => {
    setListPageSize([10, 20, 50, 100].includes(size) ? size : 20);
    setListPage(1);
  };
  const clearAllFilters = () => {
    setQuery("");
    setTypeFilter("all");
    setShowUpstreamRemoved(false);
    setListPage(1);
  };
  const rowActionsFor = (provider: AiProviderRow): ProviderRowActions => ({
    onDetail: () => setDetailProviderId(provider.id),
    onEdit: () => edit(provider),
    onProbe: () => void probeProvider(provider),
    onMakeCurrent: () => void makeCurrent(provider.id),
    onToggleEnabled: () => void setProviderEnabled(provider, !provider.enabled),
    onReplace: provider.syncState === "upstream_removed" || provider.healthState === "down" ? () => setReplaceFor(provider) : undefined,
    onPriorityChange: (priority) => void updateProviderPriority(provider, priority),
    onDelete: () => void deleteProvider(provider)
  });

  const sortPropsFor = (groupId: string, provider: AiProviderRow): ProviderSummaryRowSort => {
    const saving = orderSavingGroupId === groupId;
    return {
      dragHandle: {
        dragging: draggedChannel?.providerId === provider.id,
        disabled: saving,
        onDragStart: (event) => {
          if (saving) return;
          event.stopPropagation();
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", provider.id);
          const dragState = { providerId: provider.id, groupId };
          draggedChannelRef.current = dragState;
          setDraggedChannel(dragState);
          setDragOverChannel(null);
        },
        onDragEnd: () => {
          draggedChannelRef.current = null;
          setDraggedChannel(null);
          setDragOverChannel(null);
        }
      },
      dropIndicator: draggedChannel && draggedChannel.groupId === groupId && draggedChannel.providerId !== provider.id && dragOverChannel?.providerId === provider.id ? dragOverChannel.position : null,
      onDragOver: (event) => {
        const dragged = draggedChannelRef.current;
        if (saving || !dragged || dragged.groupId !== groupId || dragged.providerId === provider.id) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        const rect = event.currentTarget.getBoundingClientRect();
        const position = event.clientY < rect.top + rect.height / 2 ? "before" : "after";
        setDragOverChannel((current) => current?.providerId === provider.id && current.position === position ? current : { providerId: provider.id, position });
      },
      onDragLeave: (event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        setDragOverChannel((current) => current?.providerId === provider.id ? null : current);
      },
      onDrop: (event) => {
        event.preventDefault();
        const dragged = draggedChannelRef.current;
        const rect = event.currentTarget.getBoundingClientRect();
        const position = event.clientY < rect.top + rect.height / 2 ? "before" : "after";
        draggedChannelRef.current = null;
        setDraggedChannel(null);
        setDragOverChannel(null);
        if (saving || !dragged || dragged.groupId !== groupId || dragged.providerId === provider.id) return;
        void reorderFamilyChannels(groupId, dragged.providerId, provider.id, position);
      }
    };
  };
  const detailProvider = detailProviderId ? status.providers.find((provider) => provider.id === detailProviderId) ?? null : null;
  const detailGroup = detailProvider?.groupId ? groups.find((group) => group.id === detailProvider.groupId) ?? null : null;

  return (
    <div className="grid gap-4">
      <ErpToolbar>
        <div className="flex flex-wrap gap-2"><ErpToolbarField label="供应商" value={`${status.summary.enabledProviders}/${status.summary.totalProviders} 启用`} /><ErpToolbarField label="生图优先" value={currentImageProvider?.label ?? "未设置"} /><ErpToolbarField label="视频优先" value={currentVideoProvider?.label ?? "未设置"} /></div>
        <div className="flex flex-wrap gap-2">{platformAiProviderTypes.map((type) => <button className="admin_btn inline-flex h-[34px] items-center gap-1.5 px-3" key={type} onClick={() => startCreate(type)} type="button"><Plus className="h-3.5 w-3.5" />新增{platformAiProviderTypeLabel(type)}</button>)}</div>
      </ErpToolbar>

      {!status.ok ? <div className="rounded-[8px] border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-medium leading-5 text-amber-800">{status.message ?? "AI 供应商配置暂时无法从数据库读取，请检查数据库连接后刷新。"}</div> : null}

      <ErpStatGrid columns={3} items={[
        { label: "供应商", value: String(status.summary.totalProviders), detail: `生图 ${counts.image} · 视频 ${counts.video} · 文本 ${counts.text} · 音频 ${counts.audio}`, icon: Bot, tone: status.summary.totalProviders ? "good" : "warn" },
        { label: "已启用", value: String(status.summary.enabledProviders), detail: `${status.summary.runnableProviders} 个通道具备完整连接配置`, icon: ShieldCheck, tone: status.summary.runnableProviders ? "good" : "warn" },
        { label: "当前视频通道", value: currentVideoProvider?.modelType ?? "未设置", detail: currentVideoProvider ? `${protocolText(currentVideoProvider.apiProtocol ?? "auto")} · P${currentVideoProvider.priority}` : "添加并启用一个视频模型", icon: PlugZap, tone: providerRunnable(currentVideoProvider) ? "good" : "warn" }
      ]} />

      <ErpSection description="新增和编辑使用同一套配置流程。自动协议保持旧通道识别逻辑；明确选择协议后会按该适配器提交、轮询和恢复任务。" eyebrow="AI Gateway" title="模型与供应商">
        <div className="mb-4 grid gap-3 border-b border-[#edf1f6] pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1 rounded-lg border border-[#e5eaf1] bg-[#f7f9fc] p-1">{(["all", ...platformAiProviderTypes] as const).map((type) => <button aria-pressed={typeFilter === type} className={`rounded-md px-3 py-2 text-[12px] font-medium transition ${typeFilter === type ? "bg-white text-[#245bd3] shadow-sm" : "text-[#667085] hover:text-[#1d2939]"}`} key={type} onClick={() => { setTypeFilter(type); setListPage(1); }} type="button">{type === "all" ? "全部" : platformAiProviderTypeLabel(type)} <span className="ml-1 font-mono text-[10px] text-[#98a2b3]">{counts[type]}</span></button>)}</div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1 rounded-lg border border-[#e5eaf1] bg-[#f7f9fc] p-1">{([["families", "按模型族"], ["all", "全部模型"]] as const).map(([mode, label]) => <button aria-pressed={viewMode === mode} className={`rounded-md px-3 py-2 text-[12px] font-medium transition ${viewMode === mode ? "bg-white text-[#245bd3] shadow-sm" : "text-[#667085] hover:text-[#1d2939]"}`} key={mode} onClick={() => { setViewMode(mode); setListPage(1); }} type="button">{label}</button>)}</div>
              {upstreamRemovedCount > 0 || showUpstreamRemoved ? <ErpCheckboxRow checked={showUpstreamRemoved} label={`包含上游已下线 (${upstreamRemovedCount})`} onChange={(checked) => { setShowUpstreamRemoved(checked); setListPage(1); }} /> : null}
            </div>
          </div>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <label className="relative min-w-[240px] flex-1 lg:max-w-[420px]"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98a2b3]" /><input className="erp-input pl-9" onChange={(event) => { setQuery(event.target.value); setListPage(1); }} placeholder="搜索模型族、模型 ID、供应商或 URL" value={query} /></label>
              {activeFilterChips.map((chip) => <button className="inline-flex h-[28px] items-center gap-1 rounded-full border border-[#d7e3f7] bg-[#f6f9ff] px-2.5 text-[11px] font-medium text-[#245bd3] transition hover:border-[#b9cff5]" key={chip.key} onClick={chip.clear} type="button"><span>{chip.label}</span><X aria-hidden="true" className="h-3 w-3" /></button>)}
              {activeFilterChips.length ? <button className="inline-flex h-[28px] items-center px-2 text-[11px] font-medium text-[#667085] underline-offset-2 hover:text-[#18212f] hover:underline" onClick={clearAllFilters} type="button">清除全部</button> : null}
            </div>
            <p className="whitespace-nowrap text-[12px] leading-5 text-[#667085]">{resultSummary}</p>
          </div>
        </div>

        <div className="mb-3 rounded-lg border border-[#e5eaf1] bg-white px-3 py-2.5">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 text-[12px] leading-5 text-[#667085]"><span className="font-semibold text-[#18212f]">多渠道策略</span><span className="ml-2">{strategyDescriptions[selectedStrategy]}</span></div>
            <div aria-label="多渠道选择策略" className="flex shrink-0 gap-1 rounded-lg border border-[#e5eaf1] bg-[#f7f9fc] p-1" role="group">
              {([["price", "价格优先"], ["speed", "速度优先"], ["priority", "手动排序 P0–P99"] ] as const).map(([value, label]) => <button aria-pressed={selectedStrategy === value} className={`rounded-md px-2.5 py-1.5 text-[12px] font-medium transition disabled:opacity-60 ${selectedStrategy === value ? "bg-white text-[#245bd3] shadow-sm" : "text-[#667085] hover:text-[#1d2939]"}`} disabled={strategyBusy} key={value} onClick={() => void saveSelectionStrategy(value)} type="button">{label}</button>)}
            </div>
          </div>
          {selectedStrategy === "smart" ? <div className="mt-2 flex flex-wrap items-end gap-3 border-t border-[#edf1f6] pt-2 text-[12px] text-[#475467]">
            <span className="font-semibold text-[#245bd3]">智能策略参数</span>
            {([["windowDays", "统计窗口(天)", 1, 90], ["minSamples", "最小样本", 1, 500], ["priorWeight", "先验权重", 0, 500], ["latencyTolerancePct", "耗时容差(%)", 0, 100]] as const).map(([key, label, min, max]) => <label className="flex items-center gap-1.5" key={key}>{label}<input className="erp-input w-16" max={max} min={min} onChange={(event) => setSmartPolicy((current) => ({ ...current, [key]: Number(event.target.value) || 0 }))} type="number" value={smartPolicy[key]} /></label>)}
            <button className="admin_btn inline-flex h-[30px] items-center px-3 text-[12px] disabled:opacity-55" disabled={smartBusy} onClick={() => void saveSmartPolicy()} type="button">{smartBusy ? "保存中" : "保存参数"}</button>
          </div> : null}
        </div>

        <div className="scroll-mt-4" ref={listTopRef}>
        {viewMode === "families" ? <div className="grid gap-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            {!groupsLoaded ? <p className="text-[12px] leading-5 text-[#667085]">正在读取模型族配置…</p> : groups.length ? <span /> : <p className="text-[12px] leading-5 text-[#667085]">{`模型族尚未写入数据库（预览 ${families.length} 个族${families.some((family) => !family.recognized) ? "，含未识别命名" : ""}，客户仍看到全部通道）`}</p>}
            <div className="ml-auto flex flex-wrap gap-2">
              <button className="admin_btn inline-flex h-[32px] items-center px-3 text-[12px]" disabled={groupBusy} onClick={() => openGroupEditor()} type="button">新建模型族</button>
              <button className="input_btn inline-flex h-[32px] items-center px-3 text-[12px]" disabled={groupBusy} onClick={() => void reassignGroups()} type="button">{groupBusy ? "归组中…" : "按规则重新归组"}</button>
              <button className="admin_btn inline-flex h-[32px] items-center px-3 text-[12px]" disabled={groupBusy} onClick={() => void applyStandardPrices()} type="button">为未定价视频通道套用标准价</button>
            </div>
          </div>
          {groupMessage ? <p aria-live="polite" className="rounded-md bg-[#f8fafc] px-3 py-2 text-[12px] leading-5 text-[#475467]">{groupMessage}</p> : null}
          {channelEvents.length ? <details className="rounded-xl border border-[#e5eaf1] bg-white">
            <summary className="cursor-pointer px-4 py-3 text-[12px] font-semibold text-[#344054]">{`渠道变化（共 ${channelEvents.length} 条）`}</summary>
            <ul className="grid gap-1.5 border-t border-[#edf1f6] px-4 py-3">
              {channelEventPager.pageItems.map((event) => {
                const label = event.kind === "discovered" ? "新增模型" : event.kind === "removed" ? "上游下线（已停用）" : event.kind === "renamed" ? "上游改名（沿用原通道）" : event.kind;
                const when = new Date(event.createdAt).toLocaleString("zh-CN", { hour12: false });
                return <li className="flex flex-wrap items-center gap-2 text-[12px] text-[#475467]" key={event.id}>
                  <StatusPill label={label} tone={event.kind === "removed" ? "warn" : "good"} />
                  <span className="font-mono text-[11px] text-[#667085]">{event.modelType ?? "-"}</span>
                  <span className="text-[11px] text-[#98a2b3]">{when}</span>
                </li>;
              })}
            </ul>
            <div className="px-4 pb-3">
              <PlatformListPager compact onPageChange={channelEventPager.setPage} onPageSizeChange={channelEventPager.setPageSize} page={channelEventPager.page} pageCount={channelEventPager.pageCount} pageSize={channelEventPager.pageSize} total={channelEventPager.total} unit="条变化" />
            </div>
          </details> : null}
          {!groupsLoaded ? <div className="grid gap-2">
            {[0, 1, 2].map((item) => <div className="animate-pulse rounded-xl border border-[#e5eaf1] bg-white px-4 py-3" key={item}><div className="h-4 w-40 rounded bg-[#eef2f6]" /><div className="mt-2 h-3 w-72 max-w-full rounded bg-[#f1f4f8]" /></div>)}
          </div> : groups.length ? (pagedGroups.length ? pagedGroups.map((group) => {
            // 组卡片本身保留；组内的上游下线通道跟随折叠开关显示。
            const groupChannels = status.providers.filter((provider) => provider.groupId === group.id);
            const grouped = orderFamilyChannels(groupChannels);
            const channels = showUpstreamRemoved ? grouped : grouped.filter((provider) => provider.syncState !== "upstream_removed");
            const hiddenChannels = groupChannels.length - channels.length;
            const expanded = expandedFamilyKeys.has(group.id);
            const samples = channels.reduce((n, c) => n + (c.channelStats?.all?.samples ?? 0), 0);
            const ok = channels.reduce((n, c) => n + (c.channelStats?.all?.ok ?? 0), 0);
            const billingSummary = providerBillingSummary(channels);
            return <article className="overflow-hidden rounded-xl border border-[#e5eaf1] bg-white shadow-[0_10px_24px_-32px_rgba(15,23,42,0.25)] transition hover:border-[#d5dfec]" key={group.id}>
              <div className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#e6ebf2] bg-[#f8fbff] text-[#18212f]"><ModelLogo name={group.logo} size={19} /></span>
                    <h4 className="truncate text-[15px] font-semibold text-[#18212f]">{group.displayName}</h4>
                    {group.vendor ? <StatusPill label={group.vendor} tone="neutral" /> : null}
                    <StatusPill label={group.enabled ? "启用" : "停用"} tone={group.enabled ? "good" : "warn"} />
                    <span className="font-mono text-[10px] text-[#98a2b3]">{group.providerType}/{group.key}</span>
                    {group.enabled && group.enabledChannels === 0 ? <StatusPill label="客户不可见：无启用通道" tone="warn" /> : null}
                  </div>
                  <p className="mt-1 text-[11px] leading-5 text-[#8a94a6]">{`${samples ? `近7天成功率 ${Math.round((ok / samples) * 100)}%（${samples} 单）` : "暂无样本"} · ${group.enabledChannels} 个启用 / 共 ${group.channels} 个模型`}{typeof group.fromCredits === "number" ? ` · 起 ${group.fromCredits} 分${group.toCredits !== group.fromCredits ? `（最高 ${group.toCredits} 分）` : ""}` : " · 未定价"}{group.priceMode !== "inherit" ? ` · 组价策略 ${group.priceMode}` : ""}{hiddenChannels ? ` · 隐藏 ${hiddenChannels} 个已下线模型` : ""}{billingSummary ? ` · ${billingSummary}` : ""}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button aria-expanded={expanded} className="admin_btn inline-flex h-[32px] items-center gap-1 px-3 text-[12px]" onClick={() => toggleFamilyExpanded(group.id)} type="button">{expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}{expanded ? "收起模型" : `展开模型（${channels.length}）`}</button>
                  <button className="admin_btn inline-flex h-[32px] items-center px-3 text-[12px]" onClick={() => openGroupEditor(group)} type="button">编辑模型族</button>
                  <button className="admin_btn inline-flex h-[32px] items-center gap-1 px-3 text-[12px]" onClick={() => void setGroupEnabled(group, !group.enabled)} type="button">{group.enabled ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}{group.enabled ? "停用" : "启用"}</button>
                </div>
              </div>
              {expanded ? <div className="border-t border-[#edf1f6] bg-[#fbfcfe]">
                {channels.length ? <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf1f6] bg-white/70 px-4 py-2 text-[11px] text-[#7b8799]">
                    <span className="inline-flex items-center gap-1.5"><GripVertical className="h-3.5 w-3.5" aria-hidden="true" />拖拽行首手柄调整执行顺序，松手自动保存</span>
                    <span className={orderSavingGroupId === group.id ? "text-[#245bd3]" : ""}>{orderSavingGroupId === group.id ? "正在保存顺序…" : "拖拽后切换为手动排序 P0–P99；也可直接修改 P 值"}</span>
                  </div>
                  <div className="divide-y divide-[#edf1f6]">{channels.map((provider) => <ProviderSummaryRow actions={rowActionsFor(provider)} deleteDisabled={status.providers.length <= 1} deleting={deletingId === provider.id} key={provider.id} prioritySaving={prioritySavingId === provider.id} provider={provider} sortProps={channels.length > 1 ? sortPropsFor(group.id, provider) : undefined} />)}</div>
                </> : <p className="px-4 py-4 text-[12px] text-[#98a2b3]">该模型族还没有模型，点「全部模型」里编辑模型并选择所属模型族。</p>}
                {hiddenChannels > 0 && !showUpstreamRemoved ? <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#edf1f6] px-4 py-2.5 text-[11px] text-[#98a2b3]"><span>{`隐藏了 ${hiddenChannels} 个上游已下线模型`}</span><button className="font-medium text-[#245bd3] hover:underline" onClick={() => { setShowUpstreamRemoved(true); setListPage(1); }} type="button">显示已下线模型</button></div> : null}
              </div> : null}
            </article>;
          }) : <div className="rounded-[8px] border border-dashed border-[#dbe3ef] px-5 py-10 text-center text-[13px] text-[#98a2b3]">没有匹配的模型族。检查筛选条件，或新增一个模型通道。</div>) : (pagedFamilies.length ? pagedFamilies.map((family) => {
            const expanded = expandedFamilyKeys.has(family.key);
            const familyProviders = orderFamilyChannels(family.channels.map((channel) => status.providers.find((provider) => provider.id === channel.id)).filter((provider): provider is AiProviderRow => Boolean(provider)));
            const billingSummary = providerBillingSummary(familyProviders);
            return <article className="overflow-hidden rounded-xl border border-[#e5eaf1] bg-white" key={family.key}>
              <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="truncate text-[15px] font-semibold text-[#18212f]">{family.displayName}</h4>
                    {family.vendor ? <StatusPill label={family.vendor} tone="neutral" /> : null}
                    {family.recognized ? null : <StatusPill label="未识别" tone="warn" />}
                    <span className="font-mono text-[10px] text-[#98a2b3]">{family.key}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-5 text-[#8a94a6]">{`${family.enabledChannels} 个启用 / 共 ${family.totalChannels} 个模型`}{typeof family.fromCredits === "number" ? ` · 起 ${family.fromCredits} 分${family.toCredits !== family.fromCredits ? `（最高 ${family.toCredits} 分）` : ""}` : " · 未定价"}{billingSummary ? ` · ${billingSummary}` : ""}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button aria-expanded={expanded} className="admin_btn inline-flex h-[32px] items-center gap-1 px-3 text-[12px]" onClick={() => toggleFamilyExpanded(family.key)} type="button">{expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}{expanded ? "收起模型" : `展开模型（${family.channels.length}）`}</button>
                </div>
              </div>
              {expanded ? <div className="border-t border-[#edf1f6] bg-[#fbfcfe]">
                {familyProviders.length ? <div className="divide-y divide-[#edf1f6]">{familyProviders.map((provider) => <ProviderSummaryRow actions={rowActionsFor(provider)} deleteDisabled={status.providers.length <= 1} deleting={deletingId === provider.id} key={provider.id} prioritySaving={prioritySavingId === provider.id} provider={provider} />)}</div> : <div className="grid gap-1.5 px-4 py-3">{family.channels.map((channel) => <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#475467]" key={channel.id}><span className="font-mono text-[11px] text-[#667085]">{channel.modelType ?? channel.label}</span><span>{channel.variantLabel ?? "标准"}</span></div>)}</div>}
              </div> : null}
            </article>;
          }) : <div className="rounded-[8px] border border-dashed border-[#dbe3ef] px-5 py-10 text-center text-[13px] text-[#98a2b3]">没有匹配的模型族。检查筛选条件，或新增一个模型通道。</div>)}
          {groupsLoaded && listTotal > 0 ? <PlatformListPager onPageChange={changeListPage} onPageSizeChange={changeListPageSize} page={safeListPage} pageCount={listPageCount} pageSize={listPageSize} total={listTotal} unit="个模型族" /> : null}
          {ungroupedProviders.length ? <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-[12px] font-semibold text-amber-900">{`${ungroupedProviders.length} 个模型尚未归组（客户不会看到）`}</p>
            <p className="mt-1 text-[11px] leading-5 text-amber-800">点「按规则重新归组」，或在「全部模型」里编辑模型并选择所属模型族。未归组：{ungroupedProviders.map((provider) => provider.modelType || provider.label).join("、")}</p>
          </div> : null}
        </div> : <>
          <div className="overflow-hidden rounded-[18px] border border-[#e6ebf2] bg-white">
            <div className="grid gap-2 border-b border-[#edf2f7] px-4 py-2.5 text-[11px] uppercase tracking-[0.14em] text-[#98a2b3] md:grid-cols-[minmax(220px,1.5fr)_minmax(115px,.55fr)_minmax(150px,.75fr)_minmax(120px,.6fr)_auto] md:items-center">
              <span>模型</span><span>类型 / 优先级</span><span>状态</span><span>价格</span><span className="text-right">操作</span>
            </div>
            {pagedChannels.length ? pagedChannels.map((provider) => <ProviderSummaryRow actions={rowActionsFor(provider)} deleteDisabled={status.providers.length <= 1} deleting={deletingId === provider.id} key={provider.id} prioritySaving={prioritySavingId === provider.id} provider={provider} />) : <div className="px-5 py-12 text-center text-[13px] text-[#98a2b3]">没有匹配的 AI 模型。检查筛选条件，或新增一个模型。</div>}
          </div>
          {filtered.length ? <PlatformListPager onPageChange={changeListPage} onPageSizeChange={changeListPageSize} page={safeListPage} pageCount={listPageCount} pageSize={listPageSize} total={listTotal} unit="个模型" /> : null}
        </>}
        </div>
        <div aria-live="polite" className="mt-3 rounded-md bg-[#f8fafc] px-3 py-2 text-[12px] leading-5 text-[#667085]">{message}</div>
      </ErpSection>

      {detailProvider ? <ProviderDetailDrawer
        group={detailGroup}
        onClose={() => setDetailProviderId("")}
        onEdit={() => { const target = detailProvider; setDetailProviderId(""); void edit(target); }}
        provider={detailProvider}
      /> : null}

      {replaceFor ? <div className="fixed inset-0 z-[1250] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget && !replaceBusy) setReplaceFor(null); }}>
        <section aria-label="接替通道" aria-modal="true" className="w-full max-w-[560px] rounded-2xl border border-[#dbe3ef] bg-white shadow-[0_30px_80px_-40px_rgba(15,23,42,0.55)]" role="dialog">
          <header className="border-b border-[#e8edf4] px-5 py-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7f8ca0]">DreamOps · AI Gateway</p>
            <h3 className="mt-1 text-[18px] font-semibold text-[#152238]">为「{replaceFor.label}」选择接替通道</h3>
            <p className="mt-1 text-[11px] leading-5 text-[#667085]">接替通道会继承模型族、变体名与优先级；价格保持各自的设置，不会静默改价。旧通道会被停用并保留记录。</p>
          </header>
          <div className="grid gap-2 px-5 py-4">
            {replacePager.pageItems.map((provider) => <button className="flex items-center justify-between rounded-lg border border-[#e5eaf1] px-3 py-2 text-left text-[12px] hover:border-[#245bd3]" disabled={replaceBusy} key={provider.id} onClick={() => void replaceProvider(provider.id)} type="button"><span className="font-mono text-[11px] text-[#475467]">{provider.modelType}</span><span className="text-[11px] text-[#667085]">{provider.priceEnabled ? `${provider.priceCredits} 分` : "沿用主题价"} · {provider.healthState === "healthy" ? "健康" : "未验证"}</span></button>)}
            {replaceCandidates.length === 0 ? <p className="text-[12px] text-[#b42318]">该类型下没有其他启用通道，请先启用或新建一条。</p> : null}
            <PlatformListPager compact onPageChange={replacePager.setPage} onPageSizeChange={replacePager.setPageSize} page={replacePager.page} pageCount={replacePager.pageCount} pageSize={replacePager.pageSize} total={replacePager.total} unit="条可选通道" />
          </div>
          <footer className="flex justify-end border-t border-[#e8edf4] bg-[#fbfcfe] px-5 py-3">
            <button className="admin_btn inline-flex h-[34px] items-center px-3" disabled={replaceBusy} onClick={() => setReplaceFor(null)} type="button">取消</button>
          </footer>
        </section>
      </div> : null}

      {groupEditor ? <div className="fixed inset-0 z-[1250] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget && !groupBusy) setGroupEditor(null); }}>
        <section aria-label="模型族设置" aria-modal="true" className="flex max-h-[calc(100vh-2rem)] w-full max-w-[760px] flex-col overflow-hidden rounded-2xl border border-[#dbe3ef] bg-[#f5f7fb] shadow-[0_30px_80px_-40px_rgba(15,23,42,0.55)]" role="dialog">
          <header className="shrink-0 border-b border-[#e3e9f2] bg-white px-5 py-4 sm:px-6 sm:py-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#dbe7fb] bg-[#f5f9ff] text-[#245bd3] shadow-[0_8px_18px_-16px_rgba(36,91,211,0.55)]"><ModelLogo name={groupEditor.logo} size={24} /></span>
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7f8ca0]">DreamOps · AI Gateway · 模型族</p>
                  <h3 className="mt-1 text-[19px] font-semibold leading-tight text-[#152238]">{groupEditor.mode === "create" ? "新建模型族" : "编辑模型族"}</h3>
                  <p className="mt-1.5 text-[12px] leading-5 text-[#667085]">配置客户看到的模型族名称、品牌标识与组内通道展示方式；能力与价格仍按组内各通道分别生效。</p>
                </div>
              </div>
              <button aria-label="关闭" className="admin_btn inline-flex h-8 w-8 shrink-0 items-center justify-center p-0" disabled={groupBusy} onClick={() => setGroupEditor(null)} type="button"><X className="h-4 w-4" /></button>
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
            <div className="grid gap-4">
              <section className="rounded-xl border border-[#e5eaf1] bg-white p-4 shadow-[0_10px_24px_-28px_rgba(15,23,42,0.25)]">
                <div className="mb-3 flex items-start gap-2.5 border-b border-[#edf1f6] pb-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eef4ff] text-[#245bd3]"><Layers className="h-3.5 w-3.5" /></span>
                  <div><h4 className="text-[13px] font-semibold text-[#1d2939]">展示信息</h4><p className="mt-0.5 text-[11px] leading-4 text-[#8a94a6]">名称、厂商标识与副标题会出现在客户工作台的模型选择器里。</p></div>
                </div>
                <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
                  <ErpField className="content-start" hint="英文，例如 Seedance 2.0。" label="展示名"><ErpInput autoFocus onChange={(event) => setGroupEditor((current) => current ? { ...current, displayName: event.target.value } : current)} placeholder="Seedance 2.0" value={groupEditor.displayName} /></ErpField>
                  <ErpField className="content-start" hint="用于后台识别，可留空。" label="厂商"><ErpInput onChange={(event) => setGroupEditor((current) => current ? { ...current, vendor: event.target.value } : current)} placeholder="ByteDance" value={groupEditor.vendor} /></ErpField>
                  <ErpField className="content-start" hint="工作台模型选择器里显示的标记。" label="品牌图标"><ErpSelect onChange={(event) => setGroupEditor((current) => current ? { ...current, logo: event.target.value } : current)} value={groupEditor.logo}>{MODEL_LOGO_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</ErpSelect></ErpField>
                  {groupEditor.mode === "create" ? <ErpField className="content-start" hint="决定该模型族归属的能力类型。" label="能力类型"><ErpSelect onChange={(event) => setGroupEditor((current) => current ? { ...current, providerType: event.target.value as PlatformAiProviderType } : current)} value={groupEditor.providerType}>{platformAiProviderTypes.map((type) => <option key={type} value={type}>{platformAiProviderTypeLabel(type)}</option>)}</ErpSelect></ErpField> : <ErpField className="content-start" hint="已有模型族的能力类型保持不变。" label="能力类型"><div className="flex h-10 items-center rounded-[12px] border border-[#e5eaf1] bg-[#f8fafc] px-3"><StatusPill label={platformAiProviderTypeLabel(groupEditor.providerType)} tone={groupEditor.providerType === "video" ? "neutral" : "good"} /></div></ErpField>}
                  <ErpField className="content-start md:col-span-2" hint="可选，用于工作台模型选择器的第二行说明。" label="副标题"><ErpInput onChange={(event) => setGroupEditor((current) => current ? { ...current, subtitle: event.target.value } : current)} placeholder="例如：Pro-grade UGC with a consistent presenter" value={groupEditor.subtitle} /></ErpField>
                </div>
              </section>

              <section className="rounded-xl border border-[#e5eaf1] bg-white p-4 shadow-[0_10px_24px_-28px_rgba(15,23,42,0.25)]">
                <div className="mb-3 flex items-start gap-2.5 border-b border-[#edf1f6] pb-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eef4ff] text-[#245bd3]"><Clock className="h-3.5 w-3.5" /></span>
                  <div><h4 className="text-[13px] font-semibold text-[#1d2939]">排序与价格</h4><p className="mt-0.5 text-[11px] leading-4 text-[#8a94a6]">控制模型族在后台列表与客户工作台中的排序；价格默认继承组内通道。</p></div>
                </div>
                <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
                  <ErpField className="content-start" hint="数字越小越靠前。" label="排序"><ErpInput min={0} onChange={(event) => setGroupEditor((current) => current ? { ...current, sortOrder: Math.max(0, Math.trunc(Number(event.target.value) || 0)) } : current)} type="number" value={groupEditor.sortOrder} /></ErpField>
                  <ErpField className="content-start" hint="默认继承组内通道自身单价。" label="价格策略"><ErpSelect onChange={(event) => setGroupEditor((current) => current ? { ...current, priceMode: event.target.value as "inherit" | "markup" | "fixed" } : current)} value={groupEditor.priceMode}><option value="inherit">继承通道单价（推荐）</option><option value="markup" disabled>统一加价（暂未接入计价）</option><option value="fixed" disabled>固定组价（暂未接入计价）</option></ErpSelect></ErpField>
                  {groupEditor.priceMode === "markup" ? <ErpField className="content-start" hint="按组内通道价格统一上浮的百分比。" label="加价百分比"><ErpInput min={0} onChange={(event) => setGroupEditor((current) => current ? { ...current, priceMarkupPct: Math.max(0, Math.trunc(Number(event.target.value) || 0)) } : current)} type="number" value={groupEditor.priceMarkupPct} /></ErpField> : null}
                  {groupEditor.priceMode === "fixed" ? <ErpField className="content-start" hint="模型族统一收取的积分。" label="固定组价（分）"><ErpInput min={0} onChange={(event) => setGroupEditor((current) => current ? { ...current, priceCredits: event.target.value } : current)} type="number" value={groupEditor.priceCredits} /></ErpField> : null}
                </div>
                <p className="mt-3 rounded-lg border border-dashed border-[#dbe3ef] bg-[#fbfcfe] px-3 py-2 text-[11px] leading-5 text-[#7b8799]">模型族只是客户侧的分组展示；组内每个模型的协议、能力、优先级与档位价仍在展开后的模型行里维护。</p>
              </section>

              <section className="flex items-center justify-between gap-4 rounded-xl border border-[#e5eaf1] bg-white px-4 py-3.5 shadow-[0_10px_24px_-28px_rgba(15,23,42,0.25)]">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-[#1d2939]">客户可见状态</p>
                  <p className="mt-0.5 text-[11px] leading-5 text-[#7b8799]">启用后客户工作台可选择该模型族；停用后立即从客户侧隐藏，但不会删除组内通道。</p>
                </div>
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-[#e3eaf3] bg-[#fbfcfe] px-3 py-2 text-[12px] font-medium text-[#344054]">
                  <input checked={groupEditor.enabled} onChange={(event) => setGroupEditor((current) => current ? { ...current, enabled: event.target.checked } : current)} type="checkbox" />
                  <span>{groupEditor.enabled ? "已启用" : "已停用"}</span>
                </label>
              </section>

              {groupEditor.mode === "edit" && groupEditor.id ? <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f0d8d4] bg-[#fffafa] px-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-[#8a2c22]">危险操作</p>
                  <p className="mt-0.5 text-[11px] leading-5 text-[#9f5a52]">删除模型族只会解绑组内通道，不会删除模型与价格配置。</p>
                </div>
                <button className="admin_btn inline-flex h-[32px] items-center gap-1 px-3 text-[12px] text-[#b42318]" disabled={groupBusy} onClick={() => void (async () => {
                  if (!groupEditor.id) return;
                  if (!window.confirm(`删除模型族「${groupEditor.displayName}」？组内通道只会被解绑，不会被删除。`)) return;
                  setGroupBusy(true);
                  try {
                    const result = await request("/api/platform/ai-model-groups", { method: "DELETE", body: JSON.stringify({ id: groupEditor.id }) }) as ModelGroupsPayload;
                    setGroups(result.groups ?? []);
                    setUngroupedProviders(result.ungrouped ?? []);
                    setGroupMessage("模型族已删除，组内通道已解绑。");
                    setGroupEditor(null);
                  } catch (error) {
                    setGroupMessage(`删除失败：${error instanceof Error ? error.message : "unknown error"}`);
                  } finally {
                    setGroupBusy(false);
                  }
                })()} type="button"><Trash2 className="h-3.5 w-3.5" />删除模型族</button>
              </section> : null}
            </div>
          </div>
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#e3e9f2] bg-white px-5 py-3.5 sm:px-6">
            <p aria-live="polite" className="min-w-0 flex-1 text-[11px] leading-5 text-[#667085]">{groupMessage || "保存后立即生效；组内通道配置不会被覆盖。"}</p>
            <div className="flex shrink-0 gap-2">
              <button className="admin_btn inline-flex h-[36px] items-center px-4 text-[12px]" disabled={groupBusy} onClick={() => setGroupEditor(null)} type="button">取消</button>
              <button className="input_btn inline-flex h-[36px] items-center gap-1.5 px-4 text-[12px]" disabled={groupBusy} onClick={() => void saveGroup()} type="button"><Save className="h-3.5 w-3.5" />{groupBusy ? "保存中…" : "保存模型族"}</button>
            </div>
          </footer>
        </section>
      </div> : null}

      {editorMode && editorForm ? <ProviderEditor mode={editorMode} form={editorForm} setForm={setEditorForm} modelTypes={modelTypes} modelGroups={groups} saving={saving} testing={testing} keyVisible={keyVisible} revealingKey={revealingKey} message={editorMessage} onClose={closeEditor} onSave={() => void saveProvider()} onTest={() => void testConnection()} onReveal={() => void revealApiKey()} /> : null}
    </div>
  );
}
