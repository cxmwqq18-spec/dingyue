/**
 * Upstream rate card used when a provider has no explicit cost.
 *
 * Values are USD per generated second (video) or per image. They are defaults
 * for drafting a price in the admin UI; they never override a cost the operator
 * entered. Update the numbers here when a vendor changes list pricing, or move
 * the table into the database once providers carry a cost field.
 */
export type ProviderRate = {
  kind: "video" | "image";
  usdPerSecond?: number;
  usdPerImage?: number;
  /** Which rate-card row matched, for the admin preview copy. */
  source: string;
};

const VIDEO_RATES: Array<[RegExp, number, string]> = [
  [/seedance|seedream/, 0.055, "seedance"],
  [/kling/, 0.065, "kling"],
  [/wan|qwen/, 0.04, "wan"],
  [/grok|xai/, 0.05, "grok"],
  [/veo|gemini/, 0.1, "veo"],
  [/minimax|hailuo/, 0.06, "minimax"]
];

const IMAGE_RATES: Array<[RegExp, number, string]> = [
  [/gpt-image|dall|openai/, 0.04, "gpt-image"],
  [/nano.?banana|imagen|google/, 0.03, "nano-banana"],
  [/seedream|seedance/, 0.035, "seedream"],
  [/flux/, 0.03, "flux"]
];

export const DEFAULT_VIDEO_USD_PER_SECOND = 0.06;
export const DEFAULT_IMAGE_USD_PER_IMAGE = 0.05;

export function resolveProviderRate(input: {
  label?: string | null;
  modelType?: string | null;
  upstreamModelId?: string | null;
  videoModelFamily?: string | null;
}): ProviderRate {
  const haystack = `${input.label ?? ""} ${input.modelType ?? ""} ${input.upstreamModelId ?? ""} ${input.videoModelFamily ?? ""}`.toLowerCase();
  const isImage = /image|dall|banana|flux|imagen/.test(haystack) && !/video/.test(haystack);
  if (isImage) {
    for (const [pattern, usdPerImage, source] of IMAGE_RATES) {
      if (pattern.test(haystack)) return { kind: "image", usdPerImage, source };
    }
    return { kind: "image", usdPerImage: DEFAULT_IMAGE_USD_PER_IMAGE, source: "default-image" };
  }
  for (const [pattern, usdPerSecond, source] of VIDEO_RATES) {
    if (pattern.test(haystack)) return { kind: "video", usdPerSecond, source };
  }
  return { kind: "video", usdPerSecond: DEFAULT_VIDEO_USD_PER_SECOND, source: "default-video" };
}
