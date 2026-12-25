/**
 * 中转平台（relay）模型目录同步的分类规则。
 *
 * 中转平台只返回模型 ID（OpenAI 兼容的 /v1/models 列表），不返回能力元数据。
 * 这里用可解释的规则把模型 ID 映射到平台的能力类型与协议默认值，
 * 未识别的模型一律落到 "text"，并且在同步结果里标记为需要人工确认。
 */

import { modelFamilyFor } from "./ai-model-family";

export type RelayModelCapability = "image" | "video" | "audio" | "text";

export type RelayModelClassification = {
  modelId: string;
  capability: RelayModelCapability;
  protocol: "openai-compatible" | "openai-videos" | "lk888-media" | "huitu-openapi" | "tokengo-media";
  modelFamily: "auto" | "grok" | "gemini";
  needsReview: boolean;
  reason: string;
};

/** 视频模型：与 runtime 的 isVideoProviderModel 保持同一套命名族。 */
const videoModelPatterns: Array<[RegExp, string]> = [
  [/grok-imagine/, "grok-imagine 视频族"],
  [/grok-video/, "grok-video 视频族"],
  [/^veo[-.]?\d/, "Veo 视频族"],
  [/^sora-/, "Sora 视频族"],
  [/^seedance-/, "Seedance 视频族"],
  [/^jimeng-seedance-/, "Seedance 视频族（即梦）"],
  [/^seedance\d/, "Seedance 视频族（版本号粘连）"],
  [/^doubao-seedance-/, "Seedance 视频族"],
  [/^kling-/, "Kling 视频族"],
  [/^vidu/, "Vidu 视频族"],
  [/^pixverse-/, "PixVerse 视频族"],
  [/^dola/, "Dola 视频族"],
  [/^wan.*-video$/, "Wan 视频族"],
  [/^wan-?\d/, "Wan 视频族"],
  [/^minimax-hailuo-/, "海螺视频族"],
  [/^happyhorse-/, "HappyHorse 视频族"],
  [/wanneng-video/, "WanNeng 视频族"]
];

/** 图片模型：覆盖 OpenAI 兼容图片接口常见的中转模型名。 */
const imageModelPatterns: Array<[RegExp, string]> = [
  [/^gpt-image-/, "gpt-image 图片族"],
  [/^dall-e-/, "DALL·E 图片族"],
  [/flux/, "Flux 图片族"],
  [/^imagen/, "Imagen 图片族"],
  [/nano-banana/, "Nano Banana 图片族"],
  [/^seedream/, "Seedream 图片族"],
  [/^qwen-image/, "Qwen Image 图片族"],
  [/^kolors/, "Kolors 图片族"],
  [/^ideogram/, "Ideogram 图片族"],
  [/^recraft/, "Recraft 图片族"],
  [/^midjourney/, "Midjourney 图片族"],
  [/^mj_/, "Midjourney 图片族"]
];

/** 音频模型：区分 TTS、ASR 与通用音频。 */
const audioModelPatterns: Array<[RegExp, string]> = [
  [/^whisper-/, "Whisper 语音识别"],
  [/^tts-/, "OpenAI TTS"],
  [/^gpt-4o-mini-tts/, "TTS"],
  [/elevenlabs/, "ElevenLabs 语音"],
  [/^cosyvoice/, "CosyVoice 语音"],
  [/^fish-speech/, "Fish Speech 语音"],
  [/^index-tts/, "IndexTTS 语音"],
  [/^mureka/, "Mureka 音乐"],
  [/^suno/, "Suno 音乐"]
];

function matches(patterns: Array<[RegExp, string]>, modelId: string): string | undefined {
  for (const [pattern, reason] of patterns) {
    if (pattern.test(modelId)) return reason;
  }
  return undefined;
}

export type RelayModelEntry = { id: string; endpointTypes: string[] };

export function classifyRelayModel(modelId: string, endpointTypes: readonly string[] = []): RelayModelClassification {
  const normalized = modelId.trim().toLowerCase();
  if (!normalized) {
    return { modelId, capability: "text", protocol: "openai-compatible", modelFamily: "auto", needsReview: true, reason: "模型 ID 为空" };
  }

  // 中转平台会把个别对话模型挂到 openai-video 接口名下（例如 gpt-3.5-turbo），
  // 名字层面它就是聊天模型。接口声明不能把对话模型变成客户的视频通道，
  // 所以在读取 endpoint types 之前先按模型名拦截；TTS/图像/多模态变体除外。
  const looksLikeChatModel = /^(gpt-3\.5|gpt-4(?:o|-|$)|claude-|deepseek-|glm-|qwen-max|qwen-plus|kimi-|moonshot-|ernie-)/.test(normalized)
    && !/tts|audio|transcri|image|vision|realtime/.test(normalized);
  if (looksLikeChatModel) {
    return { modelId, capability: "text", protocol: "openai-compatible", modelFamily: "auto", needsReview: true, reason: "对话模型（即使上游声明了视频接口）" };
  }

  // The relay publishes what protocol each model speaks. It is the only
  // capability signal in /v1/models, so trust it before the name rules: an
  // `image-generation` model is an image model even when its name is unknown.
  const types = endpointTypes.map((type) => type.trim().toLowerCase()).filter(Boolean);
  const declaresImage = types.some((type) => type === "image-generation" || type === "image");
  const declaresAudio = types.some((type) => /audio|speech|transcription|tts|music/.test(type));
  // New API advertises video models as "openai-video"; treating only the bare
  // "video" token as video left real video models classified as text.
  const declaresVideo = types.some((type) => type === "video-generation" || type === "video" || type === "openai-video");
  if (declaresImage) {
    return { modelId, capability: "image", protocol: "openai-compatible", modelFamily: "auto", needsReview: false, reason: "上游声明 image-generation" };
  }
  if (declaresAudio) {
    return { modelId, capability: "audio", protocol: "openai-compatible", modelFamily: "auto", needsReview: false, reason: "上游声明音频接口" };
  }
  if (declaresVideo) {
    return { modelId, capability: "video", protocol: "openai-videos", modelFamily: /veo[-.]?\d|gemini/.test(normalized) ? "gemini" : "grok", needsReview: false, reason: "上游声明视频接口" };
  }

  const video = matches(videoModelPatterns, normalized);
  if (video) {
    return {
      modelId,
      capability: "video",
      protocol: "openai-videos",
      modelFamily: /veo[-.]?\d|gemini/.test(normalized) ? "gemini" : "grok",
      needsReview: false,
      reason: video
    };
  }

  const image = matches(imageModelPatterns, normalized);
  if (image) {
    return { modelId, capability: "image", protocol: "openai-compatible", modelFamily: "auto", needsReview: false, reason: image };
  }

  const audio = matches(audioModelPatterns, normalized);
  if (audio) {
    return { modelId, capability: "audio", protocol: "openai-compatible", modelFamily: "auto", needsReview: true, reason: audio };
  }

  return {
    modelId,
    capability: "text",
    protocol: "openai-compatible",
    modelFamily: "auto",
    needsReview: true,
    reason: "按对话模型处理，建议人工确认"
  };
}

export function classifyRelayModels(entries: Array<string | RelayModelEntry>): RelayModelClassification[] {
  return entries.map((entry) => typeof entry === "string"
    ? classifyRelayModel(entry)
    : classifyRelayModel(entry.id, entry.endpointTypes));
}

/**
 * 隐藏模型：中转平台的 /v1/models 会把内部变体也列出来（评测用的短视频、
 * 工作流别名、内部 1080p 通道等），这些模型不应该出现在平台的公开模型目录里。
 * 规则只匹配明确的变体后缀/前缀，避免误伤正式模型；命中时同步会跳过并计入
 * “跳过”计数，预览差异里逐条列出原因。
 */
// 2026-12-01：owner 决定把 15s / workflow / dola / wan-1080p 作为同一模型族的
// 变体并入平台（客户只看族名），因此它们不再被同步跳过。这里只保留真正不该
// 出现在平台目录里的内部变体。
const hiddenModelPatterns: Array<[RegExp, string]> = [
  [/-special$/, "专用隐藏变体"]
];

/** Returns the hidden reason when the model should not be synced. */
export function hiddenRelayModelReason(modelId: string): string | undefined {
  const normalized = modelId.trim().toLowerCase();
  if (!normalized) return undefined;
  return matches(hiddenModelPatterns, normalized);
}

export function splitRelayModelsByVisibility(models: RelayModelClassification[]): {
  visible: RelayModelClassification[];
  hidden: Array<RelayModelClassification & { hiddenReason: string }>;
} {
  const visible: RelayModelClassification[] = [];
  const hidden: Array<RelayModelClassification & { hiddenReason: string }> = [];
  for (const model of models) {
    const reason = hiddenRelayModelReason(model.modelId);
    if (reason) hidden.push({ ...model, hiddenReason: reason });
    else visible.push(model);
  }
  return { visible, hidden };
}

/**
 * yinglingapi 当前只限制视频同步范围到这 7 个公开模型族（以及同族的能力后缀变体）：
 * Seedance 2.0 / 2.5 / 2.6、Wan 3.0、HappyWan、Kling 4.0 / 4.5。
 * 图片模型和文本模型保持原有行为；隐藏变体仍由上面的 hidden 规则跳过。
 */
function isYinglingSyncVideoFamily(modelId: string): boolean {
  const normalized = modelId
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/^keling(?=$|[-_.])/, "kling");
  if (!normalized) return false;

  const familyKey = modelFamilyFor({ modelType: normalized }).key.toLowerCase();
  if (/^seedance-2\.0(?:$|-)/.test(familyKey)) return true;
  if (/^seedance-2\.5(?:$|-)/.test(familyKey)) return true;
  if (/^seedance-2\.6(?:$|-)/.test(familyKey)) return true;
  if (/^wan-3(?:\.0)?(?:$|-)/.test(familyKey)) return true;
  if (/^happywan(?:$|-)/.test(familyKey)) return true;

  // Kling 4.0 / 4.5：kling-v4、kling-omni-4.0、kling-4.5-preview、kling-v4-5-preview。
  const klingVersion = /^kling(?:[-_.]?omni)?[-_.]?v?4(?:[.\-](\d+))?(?=$|[-_.])/.exec(normalized);
  return Boolean(klingVersion && (klingVersion[1] === undefined || klingVersion[1] === "0" || klingVersion[1] === "5"));
}

/**
 * 生成新的同步候选集：非 yingling 中转保持原有行为；yingling 中转只限制视频模型族，
 * 图片模型和文本模型保持原来的同步/保留行为，并单独报告被范围过滤掉的视频模型数量。
 */
export function splitRelayModelsForSync(
  models: RelayModelClassification[],
  options: { yinglingFamilyScope?: boolean } = {}
): {
  restricted: boolean;
  visible: RelayModelClassification[];
  hidden: Array<RelayModelClassification & { hiddenReason: string }>;
  outOfScope: number;
} {
  const { visible: publicVisible, hidden: hiddenSpecials } = splitRelayModelsByVisibility(models);
  const isGeneration = (model: RelayModelClassification) => model.capability === "image" || model.capability === "video";
  const generationVisible = publicVisible.filter(isGeneration);

  if (!options.yinglingFamilyScope) {
    return { restricted: false, visible: generationVisible, hidden: hiddenSpecials, outOfScope: 0 };
  }

  const hiddenGeneration = hiddenSpecials.filter(isGeneration);
  const visible = generationVisible.filter((model) => model.capability !== "video" || isYinglingSyncVideoFamily(model.modelId));
  const hidden = hiddenGeneration.filter((model) => model.capability !== "video" || isYinglingSyncVideoFamily(model.modelId));
  const outOfScope = generationVisible.length + hiddenGeneration.length - visible.length - hidden.length;
  return { restricted: true, visible, hidden, outOfScope };
}

/**
 * /v1/models entries with the `supported_endpoint_types` the relay published.
 * Older relays omit the field; those entries keep an empty list and fall back to
 * the naming rules.
 */
export function extractRelayModelEntries(payload: unknown): RelayModelEntry[] {
  const data = (payload as { data?: unknown })?.data;
  const items = Array.isArray(data) ? data : Array.isArray(payload) ? payload : [];
  const byId = new Map<string, Set<string>>();
  for (const item of items) {
    const record = typeof item === "string" ? undefined : item as { id?: unknown; model?: unknown; name?: unknown; supported_endpoint_types?: unknown; supportedEndpointTypes?: unknown };
    const id = (typeof item === "string" ? item : record?.id ?? record?.model ?? record?.name) as unknown;
    if (typeof id !== "string" || !id.trim()) continue;
    const rawTypes = record?.supported_endpoint_types ?? record?.supportedEndpointTypes;
    const types = Array.isArray(rawTypes) ? rawTypes.filter((type): type is string => typeof type === "string") : [];
    const bucket = byId.get(id.trim()) ?? new Set<string>();
    for (const type of types) bucket.add(type);
    byId.set(id.trim(), bucket);
  }
  return [...byId.entries()].map(([id, types]) => ({ id, endpointTypes: [...types] }));
}

/** 从 OpenAI 兼容的 /v1/models 响应中提取模型 ID。 */
export function extractRelayModelIds(payload: unknown): string[] {
  const data = (payload as { data?: unknown })?.data;
  const items = Array.isArray(data) ? data : Array.isArray(payload) ? payload : [];
  const ids = items
    .map((item) => {
      if (typeof item === "string") return item;
      const id = (item as { id?: unknown; model?: unknown; name?: unknown })?.id
        ?? (item as { model?: unknown })?.model
        ?? (item as { name?: unknown })?.name;
      return typeof id === "string" ? id : "";
    })
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  return Array.from(new Set(ids));
}
