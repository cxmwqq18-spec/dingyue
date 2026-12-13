import type { PlatformAiProvider } from "@/lib/types";
import { WORKSPACE_ASPECTS, WORKSPACE_DURATIONS, WORKSPACE_LANGUAGES, sceneSchema } from "./catalogs";
import { type ModelCapability, WorkspaceError, type SceneId, type TaskInput, type VideoAspect, type VideoDuration, type VideoLanguage, type WorkspaceBillingMode, type WorkspaceDurationMode } from "./types";

export type ProviderVideoCapabilitySource = Pick<PlatformAiProvider,
  "id" | "label" | "modelType" | "maxImagesPerRequest" | "maxVideoInputs" | "maxAudioInputs" | "videoDurations" | "videoAspectRatios" | "videoResolutions" | "videoNativeSpeech" | "minDuration" | "maxDuration" | "billingMode">;

const LEGACY_VIDEO_DURATIONS = [15, 30] as const;
/** Widest window the shared duration plumbing accepts (admin store cap). */
export const MAX_WORKSPACE_DURATION_SECONDS = 120;

/**
 * Normalize the duration shape of one channel.
 *
 * `range` needs both bounds ordered; anything else is `tiers`, which keeps the
 * pre-existing "only the configured videoDurations" behaviour. The tier list is
 * always retained because those tiers are also the price anchors.
 */
export function resolveDurationShape(source: { minDuration?: number | null; maxDuration?: number | null; durations: readonly number[] }):
  { durationMode: WorkspaceDurationMode; minDuration: number; maxDuration: number; durations: number[] } {
  const tiers = [...new Set(source.durations.filter((value) => Number.isSafeInteger(value) && value > 0))].sort((left, right) => left - right);
  const min = Number(source.minDuration);
  const max = Number(source.maxDuration);
  if (Number.isSafeInteger(min) && Number.isSafeInteger(max) && min > 0 && max >= min) {
    // A window narrower than the tiers it would have to serve is a config
    // mistake: widen it to cover every priced tier instead of hiding them.
    const lower = Math.max(1, Math.min(min, tiers[0] ?? min));
    const upper = Math.min(MAX_WORKSPACE_DURATION_SECONDS, Math.max(max, tiers.at(-1) ?? max));
    return { durationMode: "range", minDuration: lower, maxDuration: Math.max(lower, upper), durations: tiers };
  }
  return { durationMode: "tiers", minDuration: tiers[0] ?? 1, maxDuration: tiers.at(-1) ?? 1, durations: tiers };
}

/** True when the channel can render exactly this planned length. */
export function modelSupportsDurationSeconds(model: Pick<ModelCapability, "durationMode" | "minDuration" | "maxDuration" | "durations">, seconds: number): boolean {
  if (!Number.isSafeInteger(seconds) || seconds <= 0) return false;
  if (model.durationMode === "range") return seconds >= model.minDuration && seconds <= model.maxDuration;
  return model.durations.includes(seconds);
}

/**
 * Convert the existing provider row fields into workspace capabilities.
 * Missing legacy fields retain the pre-capability defaults; explicit empty
 * arrays and false values mean that the provider supports none of that item.
 */
export function toWorkspaceModelCapability(provider: ProviderVideoCapabilitySource, availabilityReason?: string): ModelCapability {
  const model = provider.modelType.toLowerCase();
  const legacyNativeSpeech = model.includes("grok-imagine-video") || model.includes("grok-imagine-1.5") || model.includes("seedance-2") || /veo[-.]?3/.test(model);
  const configuredDurations = provider.videoDurations == null ? LEGACY_VIDEO_DURATIONS : provider.videoDurations;
  const configuredAspects = provider.videoAspectRatios == null ? WORKSPACE_ASPECTS : provider.videoAspectRatios;
  const shape = resolveDurationShape({ durations: configuredDurations, minDuration: provider.minDuration, maxDuration: provider.maxDuration });
  const aspects = WORKSPACE_ASPECTS.filter((aspect) => configuredAspects.includes(aspect));
  // Length tiers follow the channel configuration (平台后台 videoDurations). A
  // per-second channel additionally accepts any integer inside its window, so a
  // 7s request is a real sale instead of being rounded up to a 15s clip (and
  // its price). A tier-only channel must never advertise arbitrary seconds.
  const durations = shape.durations;
  // 清晰度档位来自平台后台维护的 videoResolutions；未配置的旧通道回落到 720p 单档。
  const configuredResolutions = provider.videoResolutions == null ? ["720p"] : provider.videoResolutions;
  const resolutions = [...new Set(configuredResolutions.filter((value) => /^\d{3,4}p$/i.test(value)).map((value) => value.toLowerCase()))];
  // 平台后台用 maxAudioInputs 维护"是否接受参考音频"；0 表示不接受。
  const audioReferenceMax = Math.max(0, Math.min(8, provider.maxAudioInputs ?? 0));
  const billingMode: WorkspaceBillingMode = provider.billingMode === "per_second" ? "per_second" : "per_request";
  return {
    id: provider.id,
    label: provider.label,
    model: provider.modelType,
    available: !availabilityReason,
    reason: availabilityReason,
    // A range channel with no shared tier keeps its window but still exposes
    // the raw tiers it prices (e.g. 5/10) for display purposes.
    durations: shape.durationMode === "range" && !durations.length ? shape.durations : durations,
    durationMode: shape.durationMode,
    minDuration: shape.minDuration,
    maxDuration: shape.maxDuration,
    billingMode,
    aspects: [...aspects],
    resolutions: resolutions.length ? resolutions : ["720p"],
    // 参考素材上限直接来自平台后台维护值；0 表示该通道不接受这类参考。
    referenceImageMax: Math.max(0, Math.min(12, provider.maxImagesPerRequest ?? 4)),
    videoReferenceMax: Math.max(0, Math.min(8, provider.maxVideoInputs ?? 0)),
    audioReferenceMax,
    nativeSpeech: provider.videoNativeSpeech ?? legacyNativeSpeech,
    audioReference: audioReferenceMax > 0,
    firstFrame: false,
    lastFrame: false,
    multiReference: provider.maxImagesPerRequest >= 2,
    // The current provider configuration contains no explicit fields for these
    // planned features. Do not infer them from model names or unrelated limits.
    features: { output4k: false, videoExtension: false, actorReplacement: false, advancedShotTools: false },
  };
}

export function modelSupportsWorkspaceDuration(model: ModelCapability, duration: VideoDuration, shotDuration?: number): boolean {
  // A selected length must be one the channel actually renders: a range channel
  // accepts any integer inside its window, a tier channel only its tiers.
  // Rounding 6s up to a 15s-only channel created drafts that could be saved but
  // never quoted (the backend config never promised a 6s clip).
  if (shotDuration == null) return modelSupportsDurationSeconds(model, duration);
  // Per-shot checks keep the "channel clip is at least this long" semantics.
  if (!Number.isFinite(shotDuration) || shotDuration <= 0) return false;
  if (model.durationMode === "range") return shotDuration <= model.maxDuration;
  return model.durations.some((supported) => supported >= shotDuration);
}

/**
 * The length actually dispatched for a planned shot.
 *
 * Direct mode sends the chosen length as one clip, so it is kept verbatim (a
 * range channel then renders exactly what the customer picked). Legacy
 * storyboard mode keeps its previous "next declared tier" behaviour and only
 * falls back to the nearest whole second inside the window when no tier fits.
 */
export function resolveProviderDuration(model: Pick<ModelCapability, "durationMode" | "minDuration" | "maxDuration" | "durations">, plannedSeconds: number, direct: boolean): number | undefined {
  const planned = Math.ceil(Number(plannedSeconds));
  if (!Number.isSafeInteger(planned) || planned <= 0) return undefined;
  if (model.durationMode === "range" && direct) {
    if (planned < model.minDuration || planned > model.maxDuration) return undefined;
    return planned;
  }
  const tier = model.durations.find((duration) => duration >= planned);
  if (tier !== undefined) return tier;
  if (model.durationMode === "range" && planned <= model.maxDuration) return Math.max(model.minDuration, planned);
  return undefined;
}

/**
 * Lengths the shared duration normalizer must pass through for one job.
 *
 * The shared table only knows 6/10/15/30; a resolved channel length (5s Kling,
 * 8s Veo, 7s Seedance, 30s Wan) has to survive normalization verbatim or the
 * quote and the charge would price different clips. Quote, submit and job
 * creation all pass this same list.
 */
export function workspaceAllowedDurationSeconds(plannedSeconds: number): number[] | undefined {
  const planned = Math.ceil(Number(plannedSeconds));
  if (!Number.isSafeInteger(planned) || planned <= 0 || planned > MAX_WORKSPACE_DURATION_SECONDS) return undefined;
  return [planned];
}

/**
 * Duration options across a set of channels: the tier list plus, when any
 * channel is range-based, the continuous window the picker should offer.
 */
export function workspaceDurationOptions(models: ModelCapability[]): {
  tiers: number[];
  range?: { mode: WorkspaceDurationMode; minDuration: number; maxDuration: number };
} {
  // Every tier some channel really sells — not the shared 6/10/15/30 list: an
  // 8s-only Veo or a 5s/10s Kling line must advertise its own tiers.
  const tiers = [...new Set(models.flatMap((model) => model.durations))]
    .filter((tier) => Number.isSafeInteger(tier) && tier > 0 && tier <= MAX_WORKSPACE_DURATION_SECONDS)
    .sort((left, right) => left - right);
  const ranged = models.filter((model) => model.durationMode === "range");
  if (!ranged.length) return { tiers };
  return {
    tiers,
    range: {
      mode: "range",
      minDuration: Math.max(1, Math.min(...ranged.map((model) => model.minDuration), ...tiers)),
      maxDuration: Math.min(MAX_WORKSPACE_DURATION_SECONDS, Math.max(...ranged.map((model) => model.maxDuration), ...tiers)),
    }
  };
}

/**
 * Catalog-level options represent at least one runnable provider. When no
 * provider is runnable yet, retain the workspace defaults so customers can
 * prepare drafts while generation remains unavailable.
 */
export function workspaceOutputOptions(models: ModelCapability[]): { aspects: VideoAspect[]; durations: VideoDuration[]; durationRange?: { mode: WorkspaceDurationMode; minDuration: number; maxDuration: number } } {
  const runnable = models.filter((model) => model.available);
  if (!runnable.length) return { aspects: [...WORKSPACE_ASPECTS], durations: [...WORKSPACE_DURATIONS] };
  const { tiers, range } = workspaceDurationOptions(runnable);
  return {
    aspects: WORKSPACE_ASPECTS.filter((aspect) => runnable.some((model) => model.aspects.includes(aspect))),
    durations: tiers,
    ...(range ? { durationRange: range } : {}),
  };
}

/** Return a stable error when no selected/runnable model supports the input. */
export function workspaceCapabilityError(args: {
  sceneId: SceneId;
  input: TaskInput;
  models: ModelCapability[];
  shotDuration?: number;
  requireAvailable?: boolean;
}): string | undefined {
  let candidates: ModelCapability[];
  if (args.input.modelId) {
    const selected = args.models.find((model) => model.id === args.input.modelId);
    if (!selected || !selected.available) return "workspace_video_provider_unavailable";
    candidates = [selected];
  } else {
    candidates = args.models.filter((model) => model.available);
    // Drafts remain valid when no runnable provider is configured. Generation
    // and quotes still fail closed when they require an actual provider.
    if (!candidates.length) return args.requireAvailable ? "workspace_video_provider_unavailable" : undefined;
  }

  if (sceneSchema(args.sceneId).needsActor) {
    // Presenter scenes submit the actor portrait with product photos plus the
    // voice reference audio, so the model must accept both image and audio
    // input — a native-speech model without audio reference support is not
    // usable here.
    candidates = candidates.filter((model) => model.nativeSpeech && model.audioReference && model.referenceImageMax > 0);
    if (!candidates.length) return "workspace_native_speech_unsupported";
  }
  candidates = candidates.filter((model) => model.aspects.includes(args.input.options.aspect));
  if (!candidates.length) return "workspace_video_aspect_unsupported";
  candidates = candidates.filter((model) => modelSupportsWorkspaceDuration(model, args.input.options.duration, args.input.direct ? undefined : args.shotDuration));
  if (!candidates.length) return "workspace_shot_duration_unsupported";
  return undefined;
}

export function assertWorkspaceCapabilitySupport(args: Parameters<typeof workspaceCapabilityError>[0]): void {
  const error = workspaceCapabilityError(args);
  if (error) throw new WorkspaceError(error, error === "workspace_video_provider_unavailable" ? 503 : 422);
}

export function isKnownWorkspaceLanguage(value: unknown): value is VideoLanguage {
  return WORKSPACE_LANGUAGES.some((language) => language.value === value);
}
