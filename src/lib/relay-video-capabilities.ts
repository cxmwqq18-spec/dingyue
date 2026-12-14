/**
 * 中转平台 `/api/pricing` 的 `video_settings` → 平台通道能力字段的纯函数映射。
 *
 * `/v1/models` 只发布模型 ID，能力元数据（时长 / 清晰度 / 画幅 / 参考素材上限）
 * 由上游计费接口逐行发布在 `video_settings` 里。之前的同步用本地能力表按模型名
 * 猜默认值，于是 720p-only 或 8s-only 的模型会被承诺成 6/10/15 + 1080p。
 *
 * 本模块只做映射，不读写数据库、不依赖 Next/Prisma，便于单独跑断言脚本。
 * 规则（与运营约定一致）：
 *
 * - 画幅：只保留 9:16 / 16:9 / 1:1，其余丢弃并记录。
 * - 清晰度：只保留可售白名单（360p–1080p）内的档位；2k/4k 先不上架，记录被过滤项。
 * - 参考素材：max_image_refs / max_video_refs / max_audio_refs，缺失记 0。
 * - 时长：
 *   * 上游给出稠密列表（覆盖 min..max 每个整数，或至少 8 个值）且通道按秒计费 →
 *     写入连续窗口 minDuration/maxDuration，并把价格锚点
 *     （5/6/8/10/15/30，外加 min/max）写成可售档位，让价目卡能解析出价格。
 *   * 其它情况（离散列表、或按次计费）→ 不写窗口（min/max 为 null，按次通道永不
 *     获得免费时长窗口），可售档位取上游列表（限制在 3..30 秒并去重）。
 *
 * `videoNativeSpeech` 不在本模块产出：上游 schema 没有该字段，保持现有能力表取值，
 * 不允许凭空发明。
 */

import type { RelayBillingMode } from "@/lib/relay-billing-mode";

export type RelayDurationMode = "range" | "tiers";

/** 平台真正在售的清晰度档位。2k/4k 等更高档位要等运营定价后才可售。 */
export const RELAY_SELLABLE_RESOLUTIONS = ["360p", "480p", "540p", "720p", "768p", "1080p"] as const;

/** 平台支持售卖的画幅；上游的其它比例（4:3、21:9、adaptive…）一律丢弃。 */
export const RELAY_SELLABLE_ASPECT_RATIOS = ["9:16", "16:9", "1:1"] as const;

/**
 * 运营已确认不上架的清晰度（2026-12-14）：上游按秒成本远高于平台售价，
 * 同步时不能把它们重新打开。
 *   minimax-hailuo-2-3 1080p ≈ 7.8 分/秒（10s 成本 78，售价 13）
 *   flux-3-video       1080p ≈ 4.9 分/秒
 * 上游以后调价或平台调价后，从这里移除即可重新上架。
 */
export const RELAY_UNSOLD_RESOLUTIONS: Record<string, string[]> = {
  "minimax-hailuo-2-3": ["1080p"],
  "flux-3-video": ["1080p"]
};

/** 价目卡用来解析单价的时长锚点，以及工作台允许售卖的最短/最长秒数。 */
export const RELAY_PRICE_ANCHOR_DURATIONS = [5, 6, 8, 10, 15, 30] as const;
export const RELAY_MIN_SELLABLE_DURATION = 3;
export const RELAY_MAX_SELLABLE_DURATION = 30;

/** 上游一行 `video_settings` 解析后的目标能力。 */
export type RelayVideoCapabilities = {
  /** 后台 `videoDurations`：按档售卖时的档位，或按秒计费时的价格锚点。 */
  durations: number[];
  /** 连续时长窗口；null 表示只卖 `durations` 里的离散档位。 */
  minDuration: number | null;
  maxDuration: number | null;
  durationMode: RelayDurationMode;
  aspectRatios: string[];
  resolutions: string[];
  /** null = 上游未发布该字段，同步时保留通道现有值（不回退成 0）。 */
  maxImagesPerRequest: number | null;
  maxVideoInputs: number | null;
  maxAudioInputs: number | null;
};

export type RelayVideoCapabilityParse = {
  capabilities: RelayVideoCapabilities;
  /** 上游发布但平台暂不售卖的清晰度（例如 2k/4k）。 */
  filteredResolutions: string[];
  /** 上游发布但平台不支持的画幅。 */
  droppedAspects: string[];
  /** 上游时长超出 3..30 秒、被夹紧后的原值。 */
  clampedDurations: number[];
  /** 逐行说明，供预览与审计展示。 */
  notes: string[];
  upstreamDurationOptions: number[];
  denseDurations: boolean;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function pick(record: Record<string, unknown> | null, ...keys: string[]): unknown {
  if (!record) return undefined;
  for (const key of keys) {
    if (key in record && record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
}

function toInteger(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? Math.trunc(parsed) : undefined;
  }
  return undefined;
}

function toStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === "string" ? item.trim() : typeof item === "number" ? String(item) : ""))
      .filter((item) => item.length > 0);
  }
  if (typeof value === "string" && value.trim()) {
    return value.split(",").map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

function normalizeAspect(value: string): string | undefined {
  const match = value.replace(/\s+/g, "").match(/^(\d+)\s*[:x/]\s*(\d+)$/i);
  if (!match) return undefined;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!width || !height) return undefined;
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) < 0.001) return "16:9";
  if (Math.abs(ratio - 9 / 16) < 0.001) return "9:16";
  if (Math.abs(ratio - 1) < 0.001) return "1:1";
  return undefined;
}

function normalizeResolution(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

/** 上游是否提供了可解析的 `video_settings`（缺失时同步必须保留现有能力值）。 */
export function hasRelayVideoSettings(value: unknown): boolean {
  return asRecord(value) !== null;
}

/**
 * `dense` = 从 min 到 max **逐秒连续**，才算“上游支持任意整数秒”。
 *
 * 只看“值够多”会把稀疏列表误判成区间：`[1..10, 20, 30, 40, 50, 60]`
 * （muse-video）会被当成 1–60 秒自由窗口，客户选 45s 就按 1.33/秒卖出，
 * 而上游 45s 的成本是 1.8/秒，直接亏损。稀疏列表必须按离散档位处理。
 */
export function isDenseDurationList(values: readonly number[]): boolean {
  const unique = [...new Set(values)].sort((left, right) => left - right);
  if (unique.length < 2) return false;
  return unique[unique.length - 1] - unique[0] + 1 === unique.length;
}

function priceAnchorsForWindow(min: number, max: number): number[] {
  const anchors = RELAY_PRICE_ANCHOR_DURATIONS.filter((value) => value >= min && value <= max);
  return [...new Set([...anchors, min, max])].sort((left, right) => left - right);
}

function clampSellableDurations(values: readonly number[], clampedOut: number[]): number[] {
  const result = new Set<number>();
  for (const value of values) {
    if (!Number.isSafeInteger(value) || value <= 0) continue;
    if (value < RELAY_MIN_SELLABLE_DURATION) {
      clampedOut.push(value);
      result.add(RELAY_MIN_SELLABLE_DURATION);
      continue;
    }
    if (value > RELAY_MAX_SELLABLE_DURATION) {
      clampedOut.push(value);
      result.add(RELAY_MAX_SELLABLE_DURATION);
      continue;
    }
    result.add(value);
  }
  return [...result].sort((left, right) => left - right);
}

/**
 * 解析一行上游 `video_settings`。
 *
 * 返回 null 表示这一行没有可用能力元数据（旧行、或字段全部无法解析）：
 * 同步必须保留通道现有能力值，不得回落到通用默认值。
 */
export function parseRelayVideoSettings(input: {
  videoSettings: unknown;
  billingMode: RelayBillingMode;
  /** 用于套用 RELAY_UNSOLD_RESOLUTIONS 的模型 ID（可选）。 */
  modelId?: string;
}): RelayVideoCapabilityParse | null {
  const record = asRecord(input.videoSettings);
  if (!record) return null;

  const notes: string[] = [];

  const rawDurations = toStringList(pick(record, "duration_options", "durationOptions", "durations"))
    .map((value) => toInteger(value))
    .filter((value): value is number => value !== undefined && value > 0);
  const durationOptions = [...new Set(rawDurations)].sort((left, right) => left - right);

  const rawAspects = toStringList(pick(record, "aspect_ratio_options", "aspectRatioOptions", "aspects", "aspect_ratios"));
  const aspectRatios: string[] = [];
  const droppedAspects: string[] = [];
  for (const raw of rawAspects) {
    const normalized = normalizeAspect(raw);
    if (normalized && !aspectRatios.includes(normalized)) aspectRatios.push(normalized);
    else if (!normalized) droppedAspects.push(raw);
  }
  if (droppedAspects.length) notes.push(`丢弃不支持的画幅：${droppedAspects.join(", ")}`);

  const rawResolutions = toStringList(pick(record, "resolution_options", "resolutionOptions", "resolutions"));
  const resolutions: string[] = [];
  const filteredResolutions: string[] = [];
  for (const raw of rawResolutions) {
    const normalized = normalizeResolution(raw);
    if (!normalized) continue;
    if ((RELAY_SELLABLE_RESOLUTIONS as readonly string[]).includes(normalized)) {
      if (!resolutions.includes(normalized)) resolutions.push(normalized);
    } else if (!filteredResolutions.includes(normalized)) {
      filteredResolutions.push(normalized);
    }
  }
  if (filteredResolutions.length) notes.push(`暂不上架清晰度：${filteredResolutions.join(", ")}`);

  // 运营止损名单：即使上游发布，也不重新上架这些清晰度。
  const unsoldKey = String(input.modelId ?? "").trim().toLowerCase().replace(/[._]/g, "-");
  const unsold = RELAY_UNSOLD_RESOLUTIONS[unsoldKey] ?? [];
  if (unsold.length) {
    for (let index = resolutions.length - 1; index >= 0; index -= 1) {
      if (unsold.includes(resolutions[index])) {
        filteredResolutions.push(resolutions[index]);
        resolutions.splice(index, 1);
      }
    }
  }

  // 缺失返回 null：上游很多老模型只发布时长/清晰度，不发布参考素材上限，
  // 这时必须保留通道现有值，不能把参考图能力清零。
  const numberOrNull = (value: unknown) => {
    if (value === undefined || value === null || value === "") return null;
    const parsed = toInteger(value);
    return parsed !== undefined && parsed >= 0 ? parsed : null;
  };
  const rawImageRefs = pick(record, "max_image_refs", "maxImageRefs", "max_images");
  const rawVideoRefs = pick(record, "max_video_refs", "maxVideoRefs", "max_videos");
  const rawAudioRefs = pick(record, "max_audio_refs", "maxAudioRefs", "max_audios");
  const maxImagesPerRequest = numberOrNull(rawImageRefs);
  const maxVideoInputs = numberOrNull(rawVideoRefs);
  const maxAudioInputs = numberOrNull(rawAudioRefs);
  // 一个连档位和参考上限都没有的空对象等同于“上游没发布能力元数据”：
  // 退回 null，让同步保留通道现有能力，而不是把参考上限清成 0。
  const publishesRefs = maxImagesPerRequest !== null || maxVideoInputs !== null || maxAudioInputs !== null;
  const publishesNothing = !durationOptions.length && !aspectRatios.length && !resolutions.length && !publishesRefs
    && rawImageRefs === undefined && rawVideoRefs === undefined && rawAudioRefs === undefined;
  if (publishesNothing) return null;

  const clampedDurations: number[] = [];
  let durations: number[];
  let minDuration: number | null = null;
  let maxDuration: number | null = null;
  let durationMode: RelayDurationMode = "tiers";
  const denseDurations = isDenseDurationList(durationOptions);

  if (!durationOptions.length) {
    // 上游没有发布时长：不写窗口，也不猜档位（调用方会保留现有 videoDurations）。
    durations = [];
    notes.push("上游未发布时长档位");
  } else if (denseDurations && input.billingMode === "per_second") {
    // 上游支持任意秒：窗口取上游范围，并夹紧到工作台允许售卖的 3..30 秒。
    minDuration = Math.max(RELAY_MIN_SELLABLE_DURATION, durationOptions[0]);
    maxDuration = Math.min(RELAY_MAX_SELLABLE_DURATION, durationOptions[durationOptions.length - 1]);
    if (minDuration !== durationOptions[0] || maxDuration !== durationOptions[durationOptions.length - 1]) {
      notes.push(`时长窗口夹紧到 ${minDuration}-${maxDuration}s（上游 ${durationOptions[0]}-${durationOptions[durationOptions.length - 1]}s）`);
    }
    durationMode = "range";
    durations = priceAnchorsForWindow(minDuration, maxDuration);
    notes.push(`按秒计费且上游支持任意秒：窗口 ${minDuration}-${maxDuration}s，价格锚点 ${durations.join("/")}`);
  } else {
    durations = clampSellableDurations(durationOptions, clampedDurations);
    if (clampedDurations.length) notes.push(`时长夹紧到 3..30 秒：${clampedDurations.join(", ")}`);
    notes.push(
      denseDurations
        ? "按次计费：不写连续时长窗口，只卖离散档位"
        : `离散时长：${durations.join("/") || "无"}`
    );
  }

  return {
    capabilities: {
      durations,
      minDuration,
      maxDuration,
      durationMode,
      aspectRatios,
      resolutions,
      maxImagesPerRequest,
      maxVideoInputs,
      maxAudioInputs
    },
    filteredResolutions,
    droppedAspects,
    clampedDurations,
    notes,
    upstreamDurationOptions: durationOptions,
    denseDurations
  };
}

/** 通道当前的能力字段（与 `PlatformAiProvider` 同名字段一一对应）。 */
export type RelayCapabilitySource = {
  videoDurations: readonly number[];
  minDuration: number | null;
  maxDuration: number | null;
  videoAspectRatios: readonly string[];
  videoResolutions: readonly string[];
  maxImagesPerRequest: number;
  maxVideoInputs: number;
  maxAudioInputs: number;
};

export type RelayCapabilityTarget = {
  videoDurations: number[];
  minDuration: number | null;
  maxDuration: number | null;
  videoAspectRatios: string[];
  videoResolutions: string[];
  maxImagesPerRequest: number;
  maxVideoInputs: number;
  maxAudioInputs: number;
  /** 会真正变化的字段名（预览与幂等判断都以此为准）。 */
  changed: string[];
  /** 上游发布但未上架的清晰度档位。 */
  filteredResolutions: string[];
  /** 本次映射的逐条说明。 */
  notes: string[];
};

/**
 * 把上游解析结果合并到通道现有能力上。
 *
 * 只覆盖上游真正发布过的维度：某一维度上游缺失（旧行、或只有 `max_*_refs`）时，
 * 保留通道现有值，绝不因为没有数据就写回通用默认值。价格、启用状态、优先级、
 * 优先标记、分组都不在本函数的范围内。
 */
export function planRelayVideoCapabilityUpdate(input: {
  parse: RelayVideoCapabilityParse;
  current: RelayCapabilitySource;
}): RelayCapabilityTarget {
  const { parse, current } = input;
  const notes = [...parse.notes];
  const hasDurations = parse.upstreamDurationOptions.length > 0;
  const hasAspects = parse.capabilities.aspectRatios.length > 0;
  const hasResolutions = parse.capabilities.resolutions.length > 0;

  if (!hasAspects) notes.push("上游未发布画幅：保留现有画幅");
  if (!hasResolutions) notes.push("上游没有可上架的清晰度档位：保留现有清晰度");

  const target: RelayCapabilityTarget = {
    videoDurations: hasDurations ? [...parse.capabilities.durations] : [...current.videoDurations].sort((a, b) => a - b),
    minDuration: hasDurations ? parse.capabilities.minDuration : current.minDuration ?? null,
    maxDuration: hasDurations ? parse.capabilities.maxDuration : current.maxDuration ?? null,
    videoAspectRatios: hasAspects ? [...parse.capabilities.aspectRatios] : [...current.videoAspectRatios],
    videoResolutions: hasResolutions ? [...parse.capabilities.resolutions] : [...current.videoResolutions],
    maxImagesPerRequest: parse.capabilities.maxImagesPerRequest ?? current.maxImagesPerRequest,
    maxVideoInputs: parse.capabilities.maxVideoInputs ?? current.maxVideoInputs,
    maxAudioInputs: parse.capabilities.maxAudioInputs ?? current.maxAudioInputs,
    changed: [],
    filteredResolutions: [...parse.filteredResolutions],
    notes
  };

  if (hasDurations && (!sameNumberList(target.videoDurations, current.videoDurations)
    || target.minDuration !== (current.minDuration ?? null)
    || target.maxDuration !== (current.maxDuration ?? null))) {
    target.changed.push("durations");
  }
  if (hasAspects && !sameStringList(target.videoAspectRatios, current.videoAspectRatios)) target.changed.push("aspectRatios");
  if (hasResolutions && !sameStringList(target.videoResolutions, current.videoResolutions)) target.changed.push("resolutions");
  if (target.maxImagesPerRequest !== current.maxImagesPerRequest) target.changed.push("maxImagesPerRequest");
  if (target.maxVideoInputs !== current.maxVideoInputs) target.changed.push("maxVideoInputs");
  if (target.maxAudioInputs !== current.maxAudioInputs) target.changed.push("maxAudioInputs");

  return target;
}

/** 平台侧的比较口径：数组顺序无关，空数组与 null 视为“未设置”。 */
export function sameNumberList(left: readonly number[] | null | undefined, right: readonly number[] | null | undefined): boolean {
  const normalize = (values: readonly number[] | null | undefined) => [...new Set((values ?? []).filter((value) => Number.isSafeInteger(value)))].sort((a, b) => a - b);
  const a = normalize(left);
  const b = normalize(right);
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

export function sameStringList(left: readonly string[] | null | undefined, right: readonly string[] | null | undefined): boolean {
  const normalize = (values: readonly string[] | null | undefined) => [...new Set((values ?? []).map((value) => value.trim()).filter(Boolean))].sort();
  const a = normalize(left);
  const b = normalize(right);
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
