/**
 * Capability defaults for channels created by a relay sync.
 *
 * The relay `/v1/models` payload only carries `id / object / created /
 * owned_by / supported_endpoint_types`; it never carries durations, aspect
 * ratios, resolution tiers or reference limits. Until now the sync wrote the
 * database defaults ([6,10,15] · 9:16/1:1/16:9 · 480p/720p/1080p · 1 reference),
 * which is why every fresh 1080p channel promised 6s clips it cannot render.
 *
 * This module derives a starting point from the model family (the same naming
 * rules the rest of the gateway uses) plus any tier the model id spells out
 * (`-15s`, `-1080p`, `-720p`). Rows are still created **disabled** and every
 * field stays editable in the admin; a family we do not recognise keeps the
 * schema defaults and is flagged for review.
 */

export type ProviderCapabilityType = "video" | "image" | "audio" | "text";

export type ProviderCapabilityDefaults = {
  maxImagesPerRequest: number;
  maxVideoInputs: number;
  maxAudioInputs: number;
  videoDurations: number[];
  videoAspectRatios: string[];
  videoResolutions: string[];
  videoNativeSpeech: boolean | null;
  /** Which rule produced the defaults, for the sync preview and audit trail. */
  source: string;
  /** The family is unknown: the admin must confirm the capabilities. */
  needsReview: boolean;
};

type VideoRule = {
  pattern: RegExp;
  source: string;
  durations: number[];
  resolutions: string[];
  aspects?: string[];
  images?: number;
  videos?: number;
  audios?: number;
  nativeSpeech?: boolean;
};

const ALL_ASPECTS = ["9:16", "1:1", "16:9"];

/**
 * Family rules mirror the values the team already validated per family in the
 * gateway. `maxImagesPerRequest` counts the reference photos one request may
 * carry; video/audio inputs follow the same convention as the admin form.
 */
const VIDEO_RULES: VideoRule[] = [
  // ByteDance Seedance: 6/10/15s clips, three ratios, three resolutions.
  { pattern: /(jimeng-|doubao-)?seedance|seedream-?video/, source: "seedance", durations: [6, 10, 15], resolutions: ["480p", "720p", "1080p"], images: 9, videos: 1, audios: 1, nativeSpeech: true },
  // Alibaba Wan: the 1080p line is sold as 15s/30s single clips.
  { pattern: /wan-?(1080|2|3|video)/, source: "wan", durations: [15, 30], resolutions: ["1080p"], images: 9, videos: 3, audios: 3 },
  { pattern: /^wan(?!.*image)/, source: "wan-default", durations: [6, 10, 15], resolutions: ["480p", "720p", "1080p"], images: 4, videos: 1, audios: 1 },
  // Kuaishou Kling: 5s/10s clips.
  { pattern: /kling/, source: "kling", durations: [5, 10], resolutions: ["720p", "1080p"], images: 4, videos: 1, audios: 1 },
  // Google Veo: single 8s clip.
  { pattern: /(^|-)veo[-.]?\d/, source: "veo", durations: [8], resolutions: ["720p", "1080p"], aspects: ["16:9", "9:16"], images: 3, videos: 0, audios: 0, nativeSpeech: true },
  // xAI Grok Imagine: short clips with native audio.
  { pattern: /grok-(imagine|video)/, source: "grok", durations: [6, 10], resolutions: ["720p"], images: 3, videos: 0, audios: 0, nativeSpeech: true },
  // MiniMax Hailuo.
  { pattern: /(minimax|hailuo)/, source: "minimax", durations: [6, 10], resolutions: ["720p", "1080p"], images: 2, videos: 0, audios: 0 },
  // Keling/other wrappers the relay resells as "dola".
  { pattern: /^dola/, source: "dola", durations: [6, 10, 15], resolutions: ["480p", "720p", "1080p"], images: 4, videos: 1, audios: 1 },
  { pattern: /^pixverse|^vidu/, source: "pixverse-vidu", durations: [5], resolutions: ["720p"], images: 1, videos: 0, audios: 0 }
];

const IMAGE_RULES: Array<{ pattern: RegExp; source: string; images: number }> = [
  { pattern: /gpt-image|dall-e|openai/, source: "gpt-image", images: 4 },
  { pattern: /seedream|flux|imagen|nano-?banana|qwen-image|kolors|ideogram|recraft|midjourney|^mj_/, source: "image-family", images: 4 }
];

const DURATION_SUFFIX = /-(\d{1,2})s(?:$|-)/i;
const RESOLUTION_SUFFIX = /-(480p|540p|720p|1080p|4k)(?:$|-)/i;

function baseDefaults(): ProviderCapabilityDefaults {
  // Keeps the historical schema defaults so an unknown family behaves exactly
  // like before this module existed.
  return {
    maxImagesPerRequest: 1,
    maxVideoInputs: 1,
    maxAudioInputs: 1,
    videoDurations: [6, 10, 15],
    videoAspectRatios: [...ALL_ASPECTS],
    videoResolutions: ["480p", "720p", "1080p"],
    videoNativeSpeech: null,
    source: "schema-default",
    needsReview: true
  };
}

/** Capability defaults for a channel the relay sync is about to create. */
export function defaultProviderCapabilities(input: {
  modelId: string;
  providerType: ProviderCapabilityType;
}): ProviderCapabilityDefaults {
  const id = String(input.modelId ?? "").trim().toLowerCase();
  if (!id) return baseDefaults();

  if (input.providerType === "video") {
    const rule = VIDEO_RULES.find((candidate) => candidate.pattern.test(id));
    if (!rule) return baseDefaults();
    const defaults: ProviderCapabilityDefaults = {
      maxImagesPerRequest: rule.images ?? 1,
      maxVideoInputs: rule.videos ?? 1,
      maxAudioInputs: rule.audios ?? 1,
      videoDurations: [...rule.durations],
      videoAspectRatios: [...(rule.aspects ?? ALL_ASPECTS)],
      videoResolutions: [...rule.resolutions],
      videoNativeSpeech: rule.nativeSpeech ?? null,
      source: rule.source,
      needsReview: false
    };
    // A model id that spells out its tier wins over the family default: the
    // relay sells `seedance-2.0-720p` as a 720p-only channel.
    const duration = id.match(DURATION_SUFFIX)?.[1];
    if (duration) defaults.videoDurations = [Number(duration)];
    const resolution = id.match(RESOLUTION_SUFFIX)?.[1];
    if (resolution) defaults.videoResolutions = [resolution];
    return defaults;
  }

  if (input.providerType === "image") {
    const rule = IMAGE_RULES.find((candidate) => candidate.pattern.test(id));
    if (!rule) return baseDefaults();
    return {
      ...baseDefaults(),
      maxImagesPerRequest: rule.images,
      source: rule.source,
      needsReview: false
    };
  }

  return baseDefaults();
}
