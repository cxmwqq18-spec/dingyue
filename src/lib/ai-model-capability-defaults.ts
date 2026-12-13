/**
 * Capability defaults for channels created by a relay sync.
 *
 * The relay `/v1/models` payload only carries `id / object / created /
 * owned_by / supported_endpoint_types`; it never carries durations, aspect
 * ratios, resolution tiers or reference limits. The old sync therefore wrote
 * the database defaults ([6,10,15] · 9:16/1:1/16:9 · 480p/720p/1080p · 1
 * reference) onto every fresh channel, which is why a 720p-only or 8s-only
 * model promised clips it can never render.
 *
 * This module is the single maintained capability table for the gateway. It
 * derives a starting point from the model family (the same naming rules the
 * rest of the gateway uses) plus any tier the model id spells out (`-15s`,
 * `-1080p`, `-720p`). Exact model ids are matched before family patterns, and
 * a tier in the id always wins over the family default.
 *
 * Durations have two shapes:
 *
 * - `tiers`  the channel only sells the discrete `videoDurations` values. This
 *            is what a per-request channel always uses (you buy one fixed
 *            length) and what a per-second channel uses when the vendor itself
 *            only renders fixed lengths.
 * - `range`  a per-second channel whose vendor renders any integer second
 *            between `minDuration` and `maxDuration`. `videoDurations` stays
 *            populated because each tier is also a price anchor.
 *
 * Rows are still created **disabled** and every field stays editable in the
 * admin. A family we cannot establish is written with a deliberately
 * conservative subset (6s · 720p · one reference, no video/audio reference, no
 * native speech) and flagged `needsReview: true`, never with the old blanket
 * 6/10/15 · 480/720/1080 promise.
 */

export type ProviderCapabilityType = "video" | "image" | "audio" | "text";

/** `range` = any integer second inside [minDuration,maxDuration]; `tiers` = only `videoDurations`. */
export type ProviderDurationMode = "range" | "tiers";

/** Upstream billing shape. Decides channel preference, never the price. */
export type ProviderBillingMode = "per_request" | "per_second";

export type ProviderCapabilityDefaults = {
  maxImagesPerRequest: number;
  maxVideoInputs: number;
  maxAudioInputs: number;
  videoDurations: number[];
  videoAspectRatios: string[];
  videoResolutions: string[];
  videoNativeSpeech: boolean | null;
  /** Continuous length window; null when the channel sells discrete tiers only. */
  minDuration: number | null;
  maxDuration: number | null;
  durationMode: ProviderDurationMode;
  billingMode: ProviderBillingMode;
  /** Which rule produced the defaults, for the sync preview and audit trail. */
  source: string;
  /** The family is unknown/unverified: the admin must confirm the capabilities. */
  needsReview: boolean;
};

type CapabilityRule = {
  /** Exact model ids pin this rule before the regex rules are tried. */
  ids?: string[];
  /** Family pattern; first match wins. */
  pattern?: RegExp;
  source: string;
  /** Omitted for image rules (an image model produces no video tiers). */
  durations?: number[];
  /** Continuous window for a per-second family, in whole seconds. */
  range?: [number, number];
  billingMode?: ProviderBillingMode;
  resolutions?: string[];
  aspects?: string[];
  images?: number;
  videos?: number;
  audios?: number;
  nativeSpeech?: boolean;
  needsReview?: boolean;
};

const ALL_ASPECTS = ["9:16", "1:1", "16:9"];
/** Landscape/portrait only: the safe subset for a model we cannot verify. */
const LANDSCAPE_PORTRAIT = ["16:9", "9:16"];

/**
 * Video capability rules. Values mirror the vendor documentation for each
 * family. `durations` is the discrete tier list (also the price anchors of a
 * per-second family); `range` is only used where the vendor renders arbitrary
 * integer seconds and bills per second.
 *
 * `maxImagesPerRequest` counts reference photos one request may carry;
 * video/audio inputs follow the same convention as the admin form.
 */
const VIDEO_RULES: CapabilityRule[] = [
  // --- exact ids -----------------------------------------------------------
  // Dedicated 1080p line the team validated as a 15s/30s single clip. The
  // upstream bills this line per request, so it only ever sells those tiers.
  { ids: ["wan-1080p"], source: "wan-1080p", durations: [15, 30], billingMode: "per_request", resolutions: ["1080p"], images: 9, videos: 3, audios: 3, nativeSpeech: false },
  // Upstream tags this chat model with `openai-video`; it is not a video model
  // and must never inherit a real video capability set.
  { ids: ["gpt-3.5-turbo"], source: "relay-misclassified-text", durations: [6], billingMode: "per_request", resolutions: ["720p"], aspects: LANDSCAPE_PORTRAIT, images: 1, videos: 0, audios: 0, nativeSpeech: false, needsReview: true },
  // Fixed-length reseller SKUs: the model id itself is the product ("buy one
  // 15s clip for a flat price"), so they are per request and tier-only even
  // though the underlying vendor family bills per second.
  { ids: ["seedance2.0-15s"], source: "seedance-fixed-15s", durations: [15], billingMode: "per_request", resolutions: ["480p", "720p", "1080p"], aspects: ALL_ASPECTS, images: 9, videos: 3, audios: 3, nativeSpeech: true },
  { ids: ["dola-seedance2.5-15s"], source: "seedance-fixed-15s", durations: [15], billingMode: "per_request", resolutions: ["480p", "720p", "1080p"], aspects: ALL_ASPECTS, images: 9, videos: 3, audios: 3, nativeSpeech: true },
  // MiniMax H3 (Hailuo 3): 4–15s, 768p/2K, native stereo audio, omni references.
  { ids: ["minimax-h3"], source: "minimax-h3", durations: [6, 10, 15], range: [4, 15], billingMode: "per_second", resolutions: ["720p", "1080p"], aspects: LANDSCAPE_PORTRAIT, images: 4, videos: 3, audios: 3, nativeSpeech: true },
  // Kling 4.0: 3–30s with native audio always on; 4.0 Omni adds references.
  // The relay line sells 5s/10s per request, so the channel keeps those tiers.
  { ids: ["kling-v4", "kling-omni-4.0"], source: "kling-4.0", durations: [5, 10], billingMode: "per_request", resolutions: ["720p", "1080p"], aspects: ALL_ASPECTS, images: 4, videos: 1, audios: 0, nativeSpeech: true },
  // Omni/reference wrapper: multi-reference allowed, audio reference unverified.
  { ids: ["kling-v3-omni-cankao"], source: "kling-omni-reference", durations: [5, 10], billingMode: "per_request", resolutions: ["720p", "1080p"], aspects: ALL_ASPECTS, images: 4, videos: 1, audios: 0, nativeSpeech: false, needsReview: true },
  // Vidu Q3/Q4: 3–16s, 540p–1080p, native audio; Q3 takes 7 refs, Q4 up to 15
  // images plus 3 voice references.
  { ids: ["viduq3"], source: "vidu-q3", durations: [6, 10, 15], range: [3, 16], billingMode: "per_second", resolutions: ["720p", "1080p"], aspects: ALL_ASPECTS, images: 7, videos: 0, audios: 3, nativeSpeech: true },
  { ids: ["viduq4"], source: "vidu-q4", durations: [6, 10, 15], range: [3, 16], billingMode: "per_second", resolutions: ["720p", "1080p"], aspects: ALL_ASPECTS, images: 15, videos: 0, audios: 3, nativeSpeech: true },

  // --- families ------------------------------------------------------------
  // ByteDance Seedance 2.5: 4–30s (billed per generated second), three ratios,
  // three resolutions, native speech, 9 image + 3 video + 3 audio references.
  { pattern: /seedance[-_.]?2[-_.]?5/, source: "seedance-2.5", durations: [6, 10, 15], range: [4, 30], billingMode: "per_second", resolutions: ["480p", "720p", "1080p"], aspects: ALL_ASPECTS, images: 9, videos: 3, audios: 3, nativeSpeech: true },
  // ByteDance Seedance 2.0 (incl. fast/official/promo/bukalian/jimeng wrappers):
  // 4–15s, same reference envelope.
  { pattern: /seedance[-_.]?2[-_.]?0/, source: "seedance-2.0", durations: [6, 10, 15], range: [4, 15], billingMode: "per_second", resolutions: ["480p", "720p", "1080p"], aspects: ALL_ASPECTS, images: 9, videos: 3, audios: 3, nativeSpeech: true },
  // Unplaced Seedance line: per second, but we do not claim a continuous window.
  { pattern: /seedance/, source: "seedance", durations: [6, 10, 15], billingMode: "per_second", resolutions: ["480p", "720p", "1080p"], aspects: ALL_ASPECTS, images: 4, videos: 3, audios: 3, nativeSpeech: true },
  // Alibaba Wan 3.0 / Wan 3 Prime: 2–30s native 1080p with in-pass audio and
  // up to 10 references, billed per generated second.
  { pattern: /^wan[-_.]?3/, source: "wan-3.0", durations: [6, 10, 15, 30], range: [2, 30], billingMode: "per_second", resolutions: ["1080p"], aspects: ALL_ASPECTS, images: 10, videos: 3, audios: 3, nativeSpeech: true },
  // Any other Wan video line: fixed 5s/10s clips, up to 1080p.
  { pattern: /^wan/, source: "wan", durations: [5, 10], billingMode: "per_second", resolutions: ["480p", "720p", "1080p"], aspects: ALL_ASPECTS, images: 4, videos: 1, audios: 0, nativeSpeech: false },
  // Kuaishou Kling 3.0: 5s/10s clips, 720p/1080p, up to four reference photos.
  // Native audio exists but the relay adapter does not request it, so it stays
  // off here (Kling 4.0, where audio is always on, has an exact rule above).
  { pattern: /kling/, source: "kling", durations: [5, 10], billingMode: "per_request", resolutions: ["720p", "1080p"], aspects: ALL_ASPECTS, images: 4, videos: 1, audios: 0, nativeSpeech: false },
  // Google Veo: one 8s clip, 16:9/9:16, native speech, one flat request price.
  // Not a multi-reference model and not a continuous-length model.
  { pattern: /^veo/, source: "veo", durations: [8], billingMode: "per_request", resolutions: ["720p", "1080p"], aspects: LANDSCAPE_PORTRAIT, images: 3, videos: 0, audios: 0, nativeSpeech: true },
  // MiniMax Hailuo 2.3: 6s/10s, 720p/1080p, two ratios (H3 has an exact rule).
  { pattern: /(minimax|hailuo)/, source: "minimax-hailuo", durations: [6, 10], billingMode: "per_second", resolutions: ["720p", "1080p"], aspects: LANDSCAPE_PORTRAIT, images: 2, videos: 0, audios: 0, nativeSpeech: false },
  // xAI Grok Imagine: short fixed clips with native audio, 720p.
  { pattern: /grok-(imagine|video)/, source: "grok", durations: [6, 10], billingMode: "per_second", resolutions: ["720p"], aspects: LANDSCAPE_PORTRAIT, images: 3, videos: 0, audios: 0, nativeSpeech: true },
  // Any other Vidu line.
  { pattern: /^vidu/, source: "vidu", durations: [6, 10, 15], billingMode: "per_second", resolutions: ["720p", "1080p"], aspects: ALL_ASPECTS, images: 7, videos: 0, audios: 3, nativeSpeech: true },
  // PixVerse V6/C1: any length from 1 to 15s, 720p/1080p. The relay adapter
  // does not request the optional audio track, so native speech stays off.
  { pattern: /^pixverse/, source: "pixverse", durations: [6, 10, 15], range: [1, 15], billingMode: "per_second", resolutions: ["720p", "1080p"], aspects: ALL_ASPECTS, images: 3, videos: 0, audios: 0, nativeSpeech: false },
  // Sand.ai MAGI-2: 4–30s native 1080p with sound, omni references.
  { pattern: /^magi/, source: "magi-2", durations: [6, 10, 15, 30], range: [4, 30], billingMode: "per_second", resolutions: ["1080p"], aspects: ALL_ASPECTS, images: 4, videos: 3, audios: 3, nativeSpeech: true },
  // Meta Muse Video: 720p only, native sound; resellers disagree on the tier
  // list, so only the universally supported 10s tier is claimed, per request.
  { pattern: /^muse/, source: "muse-video", durations: [10], billingMode: "per_request", resolutions: ["720p"], aspects: LANDSCAPE_PORTRAIT, images: 4, videos: 0, audios: 0, nativeSpeech: true, needsReview: true },
  // Google Gemini Omni Flash 1.2: 3–15s, 720p/1080p, native audio.
  { pattern: /^omni-flash/, source: "omni-flash", durations: [6, 10, 15], range: [3, 15], billingMode: "per_second", resolutions: ["720p", "1080p"], aspects: LANDSCAPE_PORTRAIT, images: 3, videos: 1, audios: 0, nativeSpeech: true },
  // Alibaba HappyHorse 1.1: 3–15s, 480p/720p/1080p, native audio.
  { pattern: /^happyhorse/, source: "happyhorse", durations: [6, 10, 15], range: [3, 15], billingMode: "per_second", resolutions: ["720p", "1080p"], aspects: ALL_ASPECTS, images: 4, videos: 1, audios: 0, nativeSpeech: true },
  // Dola resells Seedance 2.5 wrappers.
  { pattern: /^dola/, source: "dola", durations: [6, 10, 15], range: [4, 30], billingMode: "per_second", resolutions: ["480p", "720p", "1080p"], aspects: ALL_ASPECTS, images: 9, videos: 3, audios: 3, nativeSpeech: true }
];

/**
 * Image capability rules. Image models have no video tiers at all: the apply
 * script writes empty video arrays so an image row can never advertise a clip
 * length. `images` is the number of reference photos one edit may carry.
 */
const IMAGE_RULES: CapabilityRule[] = [
  { ids: ["aliyun-image-superres"], source: "image-upscale", images: 1 },
  { ids: ["face-repaint"], source: "image-edit", images: 1 },
  // The relay classifies this id as image-generation; treat it as an image
  // model but flag the contradiction with its `video` name.
  { ids: ["flux-3-video"], source: "image-unverified", images: 4, needsReview: true },
  // OpenAI image models accept a large multi-image edit request.
  { pattern: /gpt-image|dall-e|openai/, source: "gpt-image", images: 10 },
  { pattern: /seedream/, source: "seedream", images: 4 },
  { pattern: /flux/, source: "flux", images: 4 },
  { pattern: /nano-?banana|gemini/, source: "gemini-image", images: 4 },
  { pattern: /qwen-image/, source: "qwen-image", images: 3 },
  { pattern: /kling-image/, source: "kling-image", images: 1 },
  { pattern: /grok-imagine-image/, source: "grok-image", images: 1 },
  { pattern: /minimax.*image/, source: "minimax-image", images: 1 },
  { pattern: /^wan.*image/, source: "wan-image", images: 4 },
  { pattern: /^muse-image/, source: "muse-image", images: 1 },
  { pattern: /^mj_|midjourney/, source: "midjourney", images: 4 },
  { pattern: /imagen|kolors|ideogram|recraft/, source: "image-family", images: 4 }
];

const DURATION_SUFFIX = /-(\d{1,2})s(?:$|-)/i;
const RESOLUTION_SUFFIX = /-(480p|540p|720p|1080p|4k)(?:$|-)/i;

/**
 * Conservative defaults for a model we cannot place. Deliberately narrower
 * than the schema defaults: a wrong promise (a 1080p tier the model cannot
 * render) is worse than a narrow one the admin can widen.
 */
function conservativeDefaults(): ProviderCapabilityDefaults {
  return {
    maxImagesPerRequest: 1,
    maxVideoInputs: 0,
    maxAudioInputs: 0,
    videoDurations: [6],
    videoAspectRatios: [...LANDSCAPE_PORTRAIT],
    videoResolutions: ["720p"],
    videoNativeSpeech: false,
    minDuration: null,
    maxDuration: null,
    durationMode: "tiers",
    billingMode: "per_request",
    source: "conservative-default",
    needsReview: true
  };
}

/** Image rows carry no video tiers; only the reference-photo limit applies. */
function imageDefaults(rule: CapabilityRule): ProviderCapabilityDefaults {
  return {
    maxImagesPerRequest: rule.images ?? 1,
    maxVideoInputs: 0,
    maxAudioInputs: 0,
    videoDurations: [],
    videoAspectRatios: [],
    videoResolutions: [],
    videoNativeSpeech: false,
    minDuration: null,
    maxDuration: null,
    durationMode: "tiers",
    billingMode: "per_request",
    source: rule.source,
    needsReview: rule.needsReview === true
  };
}

function findRule(rules: CapabilityRule[], id: string): CapabilityRule | undefined {
  for (const rule of rules) {
    if (rule.ids?.includes(id)) return rule;
  }
  return rules.find((rule) => rule.pattern?.test(id));
}

/** Chat/vision ids the relay tags with a video endpoint but that never render a clip. */
export function isRelayMisclassifiedVideoModel(modelId: string): boolean {
  const id = String(modelId ?? "").trim().toLowerCase();
  if (!id) return false;
  return findRule(VIDEO_RULES, id)?.source === "relay-misclassified-text";
}

/** Capability defaults for a channel the relay sync is about to create. */
export function defaultProviderCapabilities(input: {
  modelId: string;
  providerType: ProviderCapabilityType;
}): ProviderCapabilityDefaults {
  const id = String(input.modelId ?? "").trim().toLowerCase();
  if (!id) return conservativeDefaults();

  if (input.providerType === "image") {
    const rule = findRule(IMAGE_RULES, id);
    return rule ? imageDefaults(rule) : { ...conservativeDefaults(), videoDurations: [], videoAspectRatios: [], videoResolutions: [] };
  }

  if (input.providerType !== "video") return conservativeDefaults();

  const rule = findRule(VIDEO_RULES, id);
  if (!rule) return conservativeDefaults();

  const billingMode: ProviderBillingMode = rule.billingMode ?? "per_request";
  // A per-request channel sells one fixed length, so it never declares a
  // continuous window even when its vendor family does.
  const range = billingMode === "per_second" ? rule.range : undefined;
  const defaults: ProviderCapabilityDefaults = {
    maxImagesPerRequest: rule.images ?? 1,
    maxVideoInputs: rule.videos ?? 0,
    maxAudioInputs: rule.audios ?? 0,
    videoDurations: [...(rule.durations ?? [6])],
    videoAspectRatios: [...(rule.aspects ?? ALL_ASPECTS)],
    videoResolutions: [...(rule.resolutions ?? ["720p"])],
    videoNativeSpeech: rule.nativeSpeech ?? false,
    minDuration: range ? Math.min(range[0], range[1]) : null,
    maxDuration: range ? Math.max(range[0], range[1]) : null,
    durationMode: range ? "range" : "tiers",
    billingMode,
    source: rule.source,
    needsReview: rule.needsReview === true
  };
  // A model id that spells out its tier wins over the family default: the
  // relay sells `seedance-2.0-720p` as a 720p-only channel and `seedance2.0-15s`
  // as a 15s-only channel. A pinned tier is a fixed product, so it also drops
  // the continuous window.
  const duration = id.match(DURATION_SUFFIX)?.[1];
  if (duration) {
    defaults.videoDurations = [Number(duration)];
    defaults.minDuration = null;
    defaults.maxDuration = null;
    defaults.durationMode = "tiers";
  }
  const resolution = id.match(RESOLUTION_SUFFIX)?.[1];
  if (resolution) defaults.videoResolutions = [resolution];
  return defaults;
}
