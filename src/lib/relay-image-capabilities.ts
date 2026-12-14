/**
 * 中转平台 `/api/pricing` 的 `image_settings` → 平台图像通道能力字段的纯函数映射。
 *
 * 生图模型的输出档位（分辨率 / 画质 / 画幅 / 参考图上限）由上游逐行发布在
 * `image_settings` 里。同步之前平台只有一对固定默认值（1K / low），客户选不到
 * 2K/4K，报价也无法按档位计价。本模块只做解析与比较，不读写数据库、不依赖
 * Next/Prisma，便于脚本单独跑断言。
 *
 * 规则（与运营约定一致）：
 *
 * - 分辨率：上游 `resolution_options`（例如 1K/2K/4K、2k/4k）归一成展示大小写
 *   （字母大写：`1K`）；比较一律忽略大小写。`size_options` 里的像素串不当作
 *   分辨率，忽略。
 * - 画质：`quality_options` 归一成小写（low / medium / high / xhigh / max，
 *   MJ 的 0.25/0.5/1/2，flux 的 pro/max）。
 * - 画幅：`aspect_ratios` 归一成 `宽:高`；平台只卖 1:1 / 9:16 / 16:9，但通道
 *   仍保存上游全量画幅，报价与审计据此判断通道能力。
 * - 参考图上限：`max_images`（缺失时保留通道现值，不清零）。
 *
 * 上游缺失某一维度时保留通道现有值，绝不写回通用默认值；价格字段永远不在
 * 本模块的范围内。
 */

export type RelayImageCapabilities = {
  /** 展示用分辨率（1K / 2K / 4K …），上游顺序。 */
  resolutions: string[];
  /** 小写画质（low / medium / high …），上游顺序。 */
  qualities: string[];
  /** `宽:高` 画幅，上游顺序。 */
  aspectRatios: string[];
  /** null = 上游未发布，保留通道现值。 */
  maxImagesPerRequest: number | null;
  /** 上游声明的默认档位（仅用于展示与预选，不写死）。 */
  defaultResolution?: string;
  defaultQuality?: string;
  defaultAspectRatio?: string;
};

export type RelayImageCapabilityParse = {
  capabilities: RelayImageCapabilities;
  /** 上游发布但平台暂时不售卖的画幅（3:2、21:9…）。 */
  unsoldAspects: string[];
  notes: string[];
};

/** 作曲家实际可售的画幅；上游其它比例只保存在通道上。 */
export const RELAY_IMAGE_SELLABLE_ASPECTS = ["1:1", "9:16", "16:9"] as const;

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

function toInteger(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? Math.trunc(parsed) : undefined;
  }
  return undefined;
}

/** 展示大小写：`1k` → `1K`；不是纯 <数字><字母> 的串保持原样。 */
export function normalizeImageResolutionLabel(value: string): string {
  const compact = value.trim().replace(/\s+/g, "");
  return compact ? compact.toUpperCase() : "";
}

/** 比较口径：小写、去空格。 */
export function imageResolutionKey(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, "").toLowerCase();
}

export function imageQualityKey(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

/** 画幅归一：`3x2` / `3 / 2` → `3:2`。 */
export function normalizeImageAspect(value: string): string | undefined {
  const match = value.replace(/\s+/g, "").match(/^(\d+(?:\.\d+)?)\s*[:x/]\s*(\d+(?:\.\d+)?)$/i);
  if (!match) return undefined;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!(width > 0) || !(height > 0)) return undefined;
  return `${match[1]}:${match[2]}`;
}

function uniqueBy(values: string[], keyOf: (value: string) => string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = keyOf(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

/** 上游是否提供了可解析的 `image_settings`（缺失时同步必须保留现值）。 */
export function hasRelayImageSettings(value: unknown): boolean {
  return asRecord(value) !== null;
}

/**
 * 解析一行上游 `image_settings`。
 *
 * 返回 null 表示这一行没有可用能力元数据：同步必须保留通道现有值。
 */
/**
 * 运营下架的高价画质档（2026-12-15，owner 选 A）。
 *
 * GPT Image 2.6 的 xhigh / max 两档上游是固定价 $2.5 / $5.4（2K/4K 为
 * $3.7 / $7.7），是普通画质的 25–77 倍。售价必须跟着涨到 28–86 积分，客户
 * 很容易误点。下架这两档，普通画质仍是 1 积分；需要高清大图时用
 * Seedream 4K（$0.6）或 Nano Banana 8K（$0.2）。
 */
export const RELAY_UNSOLD_IMAGE_QUALITY_RULES: Array<[RegExp, string[]]> = [
  [/^gpt-image/i, ["xhigh", "max"]]
];

export function parseRelayImageSettings(input: { imageSettings: unknown; modelId?: string }): RelayImageCapabilityParse | null {
  const record = asRecord(input.imageSettings);
  if (!record) return null;

  const notes: string[] = [];

  // 只认 resolution_options；size_options 是像素/尺寸串（aspect_field=size），
  // 不是分辨率档位，不能当作 1K/2K 卖。
  const resolutionSource = pick(record, "resolution_options", "resolutionOptions");
  const rawResolutions = toStringList(resolutionSource);
  // 少数行（gemini-nano-banana-3）把分辨率发布在 size_options 里，且
  // aspect_field=aspect_ratio。只把形如 `1K/2K/4K/8K` 的项当作分辨率，
  // 像素尺寸（1024x1024）与画幅串一律忽略。
  if (!rawResolutions.length) {
    for (const candidate of toStringList(pick(record, "size_options", "sizeOptions"))) {
      if (/^\d+(?:\.\d+)?k$/i.test(candidate.trim())) rawResolutions.push(candidate);
    }
  }
  const resolutions = uniqueBy(
    rawResolutions.map(normalizeImageResolutionLabel).filter(Boolean),
    imageResolutionKey
  );
  const parsedQualities = uniqueBy(
    toStringList(pick(record, "quality_options", "qualityOptions")).map((value) => value.trim().toLowerCase()).filter(Boolean),
    imageQualityKey
  );
  const unsoldQualities = new Set<string>();
  const modelKey = String(input.modelId ?? "").trim();
  for (const [pattern, blocked] of RELAY_UNSOLD_IMAGE_QUALITY_RULES) {
    if (pattern.test(modelKey)) for (const quality of blocked) unsoldQualities.add(quality);
  }
  const qualities = unsoldQualities.size
    ? parsedQualities.filter((quality) => !unsoldQualities.has(imageQualityKey(quality)))
    : parsedQualities;
  if (qualities.length !== parsedQualities.length) {
    notes.push(`暂不上架画质：${parsedQualities.filter((quality) => unsoldQualities.has(imageQualityKey(quality))).join(", ")}`);
  }

  const rawAspects = toStringList(pick(record, "aspect_ratios", "aspectRatios", "aspect_ratio_options"));
  const aspectRatios: string[] = [];
  const unsoldAspects: string[] = [];
  for (const raw of rawAspects) {
    const normalized = normalizeImageAspect(raw);
    if (!normalized) continue;
    if (aspectRatios.includes(normalized)) continue;
    aspectRatios.push(normalized);
    if (!(RELAY_IMAGE_SELLABLE_ASPECTS as readonly string[]).includes(normalized)) unsoldAspects.push(normalized);
  }
  if (unsoldAspects.length) notes.push(`暂不上架画幅：${unsoldAspects.join(", ")}`);

  const rawMax = pick(record, "max_images", "maxImages");
  const parsedMax = toInteger(rawMax);
  const maxImagesPerRequest = parsedMax !== undefined && parsedMax > 0 ? parsedMax : null;

  const defaultResolutionRaw = pick(record, "default_resolution", "defaultResolution");
  const defaultQualityRaw = pick(record, "default_quality", "defaultQuality");
  const defaultAspectRaw = pick(record, "default_aspect_ratio", "defaultAspectRatio");
  const defaultResolution = typeof defaultResolutionRaw === "string" ? normalizeImageResolutionLabel(defaultResolutionRaw) || undefined : undefined;
  const defaultQuality = typeof defaultQualityRaw === "string" ? defaultQualityRaw.trim().toLowerCase() || undefined : undefined;
  const defaultAspectRatio = typeof defaultAspectRaw === "string" ? normalizeImageAspect(defaultAspectRaw) : undefined;

  const publishesNothing = !resolutions.length && !qualities.length && !aspectRatios.length
    && maxImagesPerRequest === null && rawMax === undefined;
  if (publishesNothing) return null;

  return {
    capabilities: { resolutions, qualities, aspectRatios, maxImagesPerRequest, defaultResolution, defaultQuality, defaultAspectRatio },
    unsoldAspects,
    notes
  };
}

/** 通道当前与生图档位相关的字段。 */
export type RelayImageCapabilitySource = {
  imageResolutions: readonly string[];
  imageQualities: readonly string[];
  imageAspectRatios: readonly string[];
  maxImagesPerRequest: number;
};

export type RelayImageCapabilityTarget = RelayImageCapabilities & {
  /** 会真正变化的字段名（预览与幂等判断都以此为准）。 */
  changed: string[];
  unsoldAspects: string[];
  notes: string[];
};

/** 平台比较口径：大小写无关、顺序无关、去重。 */
export function sameCaseInsensitiveList(left: readonly string[] | null | undefined, right: readonly string[] | null | undefined): boolean {
  const normalize = (values: readonly string[] | null | undefined) =>
    [...new Set((values ?? []).map((value) => String(value ?? "").trim().toLowerCase()).filter(Boolean))].sort();
  const a = normalize(left);
  const b = normalize(right);
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/**
 * 把上游解析结果合并到通道现有能力上。
 *
 * 只覆盖上游真正发布过的维度：某一维度缺失时保留通道现有值。价格、启用状态、
 * 优先级、优先标记、分组都不在本函数的范围内。
 */
export function planRelayImageCapabilityUpdate(input: {
  parse: RelayImageCapabilityParse;
  current: RelayImageCapabilitySource;
}): RelayImageCapabilityTarget {
  const { parse, current } = input;
  const notes = [...parse.notes];
  const hasResolutions = parse.capabilities.resolutions.length > 0;
  const hasQualities = parse.capabilities.qualities.length > 0;
  const hasAspects = parse.capabilities.aspectRatios.length > 0;
  if (!hasResolutions) notes.push("上游未发布分辨率：保留现有分辨率");
  if (!hasQualities) notes.push("上游未发布画质：保留现有画质");
  if (!hasAspects) notes.push("上游未发布画幅：保留现有画幅");

  const target: RelayImageCapabilityTarget = {
    resolutions: hasResolutions ? [...parse.capabilities.resolutions] : [...current.imageResolutions],
    qualities: hasQualities ? [...parse.capabilities.qualities] : [...current.imageQualities],
    aspectRatios: hasAspects ? [...parse.capabilities.aspectRatios] : [...current.imageAspectRatios],
    maxImagesPerRequest: parse.capabilities.maxImagesPerRequest ?? current.maxImagesPerRequest,
    ...(parse.capabilities.defaultResolution ? { defaultResolution: parse.capabilities.defaultResolution } : {}),
    ...(parse.capabilities.defaultQuality ? { defaultQuality: parse.capabilities.defaultQuality } : {}),
    ...(parse.capabilities.defaultAspectRatio ? { defaultAspectRatio: parse.capabilities.defaultAspectRatio } : {}),
    changed: [],
    unsoldAspects: [...parse.unsoldAspects],
    notes
  };

  if (hasResolutions && !sameCaseInsensitiveList(target.resolutions, current.imageResolutions)) target.changed.push("resolutions");
  if (hasQualities && !sameCaseInsensitiveList(target.qualities, current.imageQualities)) target.changed.push("qualities");
  if (hasAspects && !sameCaseInsensitiveList(target.aspectRatios, current.imageAspectRatios)) target.changed.push("aspectRatios");
  if (target.maxImagesPerRequest !== current.maxImagesPerRequest) target.changed.push("maxImagesPerRequest");

  return target;
}
