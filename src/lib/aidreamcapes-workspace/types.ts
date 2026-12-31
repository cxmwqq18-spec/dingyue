import type { WorkspacePreset } from "./preset-contract";
export const AIVIDEOSUGC_SITE_ID = "site_aidreamcapes" as const;
/**
 * Longest brief a customer can write in one prompt field. Shared by the
 * composer, the draft editor and every server validator so a prompt that the
 * form accepts is always accepted by the pipeline.
 */
export const WORKSPACE_PROMPT_MAX_LENGTH = 10000;
export type SceneId = "presenter_showcase" | "process_demo" | "texture_closeup" | "text_to_video";
/**
 * A planned clip length in whole seconds. The tiers a channel really sells come
 * from its capability (`durations`), and a per-second channel also accepts any
 * integer inside its `[minDuration,maxDuration]` window; this type stays a
 * plain number so both shapes travel through the same input contract.
 */
export type VideoDuration = number;
/** `range` = any integer second in the channel window; `tiers` = only `durations`. */
export type WorkspaceDurationMode = "range" | "tiers";
/** Upstream billing shape. Decides channel preference, never the customer price. */
export type WorkspaceBillingMode = "per_request" | "per_second";
export type SubtitleStyle = "classic" | "bold" | "minimal";
export type SubtitleTextSize = "small" | "medium" | "large";
export type SubtitleTextPosition = "bottom" | "middle" | "top";
export type SubtitleTextColor = "white" | "yellow" | "cyan" | "black";
export type SubtitleBackdrop = "none" | "box" | "outline";
export type VideoAspect = "9:16" | "1:1" | "16:9";
export type VideoLanguage = "zh" | "en" | "es" | "pt" | "ja" | "ko" | "th" | "vi" | "id";
export type ActorGender = "female" | "male";
export type RefKind = "actor" | "product" | "texture" | "composite";
export type TaskStatus = "draft" | "storyboard_ready" | "rendering" | "completed" | "failed" | "cancelled";
export interface SceneField {
  id: string; label: string; hint: string; type: "text" | "textarea" | "select" | "tags" | "images";
  required: boolean; options?: { value: string; label: string }[]; refKind?: RefKind; min?: number; max?: number;
}
export interface SceneSchema {
  id: SceneId; name: string; summary: string; tags: string[]; needsActor: boolean;
  structureField: string; styleDefault: string; styleOptions: { value: string; label: string }[];
  sections: { id: string; label: string; fields: SceneField[] }[];
  refImagePolicy: RefKind[]; cover: RefKind; productNoun: string; version: string;
}
export interface TaskInput {
  images: Record<string, string[]>; fields: Record<string, string | string[]>;
  creativeDirection?: string;
  /**
   * The composer's direct-video mode: the customer prompt is the complete
   * generation prompt. No storyboard planner or prompt template may rewrite it,
   * and the whole selected duration is sent as one clip.
   */
  direct?: boolean;
  options: { duration: VideoDuration; aspect: VideoAspect; resolution?: string; quality?: string; style: string; language: VideoLanguage; subtitle: boolean; subtitleStyle?: SubtitleStyle };
  referenceVideos?: string[];
  referenceAudios?: string[];
  actorId?: string;
  /** Selected actor scene look; absent selects the actor's default look. */
  actorLookId?: string;
  /** AI Multi: every character in the scene, in cast order. The first entry is
   *  the speaking host and mirrors `actorId`; the rest are reference portraits. */
  castActorIds?: string[];
  /** Optional look per cast actor, aligned with `castActorIds`. */
  castActorLookIds?: string[];
  musicUrl?: string;
  modelId?: string;
  /** Module that created the task, so Library reuse returns to the same flow. */
  sourceModule?: "ad_clone";
}
export type MusicUsage = "ads" | "organic";
export interface WorkspaceMusicSelection {
  trackId: string;
  licenseId: string;
  licenseRevision: number;
  territory: string;
  usage: MusicUsage;
  attributionRequired: boolean;
  attributionText?: string;
  attachedAt: string;
}
export type ProductBriefConfidence = "high" | "medium" | "low";
export interface ConfirmedProductBriefField<T> {
  value: T; sourceUrl: string; sourceLabel: string; confidence: ProductBriefConfidence;
  userConfirmed: true;
}
export interface UnconfirmedProductBriefPrice {
  amount: string; currency?: string; sourceUrl: string; sourceLabel: string;
  confidence: ProductBriefConfidence; userConfirmed: false;
}
export interface ProductBriefSnapshot {
  sourceUrl: string; fetchedPageUrl: string;
  title: ConfirmedProductBriefField<string> | null;
  description: ConfirmedProductBriefField<string> | null;
  possiblePrice: UnconfirmedProductBriefPrice | null;
  /** Every photo imported together with this confirmation, in the order used by the composer. */
  importedAssetUrls?: string[];
  userConfirmed: true; confirmedAt: string;
}
export interface ActorVoice {
  voiceId: string; gender: ActorGender; timbre: string; label?: string;
  language: VideoLanguage; languages?: VideoLanguage[]; vocalProfile: string;
  refAudio: string; speed: number; pitch: number;
}
export interface ActorVoiceSnapshot {
  actorId: string; actorName: string; actorGender: ActorGender; voiceId: string;
  profile: Omit<ActorVoice, "voiceId">;
}
export interface ActorLook {
  lookId: string;
  label: string;
  /** Scene taxonomy used by filters and public scene pages. */
  scene: string;
  imageUrl: string;
  portraitFallbackUrl?: string;
  isDefault?: boolean;
  order: number;
  style?: string;
  description?: string;
  action?: string;
  ambient?: string;
  portraitPrompt?: string;
}
export interface ActorAsset {
  actorId: string; name: string; imageUrl: string; gender: ActorGender; ageRange: string; identityPrompt: string;
  /** Lower-resolution variant that exists on hosts where the original portrait is not published. */
  portraitFallbackUrl?: string;
  genderLabel?: string; appearance?: string; scene?: string; style?: string; description?: string;
  category?: string; talent?: string; sampleLine?: string; action?: string; ambient?: string; sourceRef?: string; portraitPrompt?: string;
  /** Customer-facing product categories this actor explains well. */
  goodAt?: string[];
  /** Short customer-facing actor introduction shown in the workspace dialog. */
  bio?: string;
  /** Built-in catalog presenter or one the customer created. */
  source?: "builtin" | "owned";
  voice: ActorVoice;
  /** Scene looks for this actor; legacy flat actors normalize to one default look. */
  scenes?: ActorLook[];
}
export interface ShotSnapshot {
  visual: string; voiceover: string; refKinds: RefKind[]; refImgs: Partial<Record<RefKind, string>>;
  firstFrame?: string; lastFrame?: string; actorId?: string; voiceSnapshot?: ActorVoiceSnapshot;
  environment: string; start: number; end: number; duration: number;
  camera: string; framing: string; lighting: string; expression: string;
}
export interface SubtitleCue { start: number; end: number; text: string }
export interface CaptionEditDraft { renderId: string; lines: SubtitleCue[]; updatedAt: string }
export interface ShotVersion extends ShotSnapshot {
  vid: string; ts: string; prompt: string; clipUrl?: string; generationJobId?: string;
  origin: "auto" | "manual" | "before_reroll" | "before_rewrite";
  status: "pending" | "run" | "done" | "fail" | "expired"; error?: string;
  speechCues?: SubtitleCue[]; speechTimingVerified?: boolean;
  modelId?: string; nativeAudioVerified?: boolean;
  inputSnapshot?: TaskInput;
}
export interface StoryboardShot extends ShotSnapshot {
  shotId: string; locked: boolean; genStatus: "pending" | "run" | "done" | "fail" | "expired";
  curVer?: string; versions: ShotVersion[]; prompt: string; error?: string;
  compositeGenerationJobId?: string; compositeStatus?: "pending" | "run" | "done" | "fail"; compositeError?: string; compositeInputHash?: string;
}
export interface Storyboard {
  scenePlan: { strategy: "single" | "multiple"; scenes: string[]; mainScene: string; reason: string };
  lang: VideoLanguage; source: "auto" | "user_edited"; shots: StoryboardShot[];
  colorGrade: string; musicGenre: string; version: string;
}
export interface RenderStep { id: "confirm" | "concat" | "subtitles" | "audio"; status: "pending" | "run" | "done" | "skipped" | "fail"; reason?: string }
export interface VideoRender {
  renderId: string; storyboardHash: string; clips: { shotId: string; vid: string; clipUrl: string }[];
  status: "pending" | "run" | "done" | "fail"; steps: RenderStep[]; finalUrl?: string; subtitleUrl?: string;
  captionLines?: SubtitleCue[]; stale: boolean; error?: string; createdAt: string; completedAt?: string;
}
export interface WorkspaceTask {
  taskId: string; siteId: typeof AIVIDEOSUGC_SITE_ID; customerId: string; sceneId: SceneId; title: string;
  status: TaskStatus; createdAt: string; updatedAt: string; revision: number; cancelledAt?: string;
  input: TaskInput; voiceSnapshot?: ActorVoiceSnapshot; productBrief?: ProductBriefSnapshot; storyboard?: Storyboard; storyboardStale: boolean;
  sourceTemplate?: WorkspacePreset;
  sourceAnalysis?: {
    jobId: string; referenceAnalysisId: string; sourceAssetId: string; analysisRevision: number;
    consentId: string; consentRevision: number; synthetic: boolean; capabilityState: "mock_only" | "ready";
    segments: { start: number; end: number; role: "hook" | "body" | "cta"; visual: string }[];
    transcript: { start: number; end: number; text: string }[]; userEdited: boolean;
  };
  musicSelection?: WorkspaceMusicSelection;
  storyboardHistory: Storyboard[];
  revisions: { at: string; shotId?: string; field: string; before: unknown; after: unknown }[];
  video?: VideoRender; videoHistory: VideoRender[]; captionEdits?: CaptionEditDraft; error?: string;
  subtitleCompletion?: { at: string; opId: string; renderId: string }[];
  operation?: { action: string; state: "pending" | "run" | "done" | "fail" | "cancelled"; error?: string };
  featureJobs?: WorkspaceFeatureJob[];
}
export type WorkspaceFeatureId = "output_4k" | "video_extension" | "actor_replacement" | "advanced_shot_tools";
export interface WorkspaceFeatureCapabilities {
  output4k: boolean;
  videoExtension: boolean;
  actorReplacement: boolean;
  advancedShotTools: boolean;
}
export type WorkspaceFeatureRequest =
  | { feature: "output_4k"; shotId: string; resolution: "4k" }
  | { feature: "video_extension"; shotId: string; extendBySeconds: number }
  | { feature: "actor_replacement"; shotId: string; replacementActorId: string; replacementActorLookId?: string }
  | { feature: "advanced_shot_tools"; shotId: string; controls: AdvancedShotControls };
export interface AdvancedShotControls {
  cameraMotion?: "static" | "pan_left" | "pan_right" | "tilt_up" | "tilt_down" | "dolly_in" | "dolly_out";
  lens?: "wide" | "normal" | "telephoto";
  motionStrength?: number;
}
export interface WorkspaceFeatureJob {
  jobId: string;
  taskId: string;
  siteId: typeof AIVIDEOSUGC_SITE_ID;
  customerId: string;
  feature: WorkspaceFeatureId;
  shotId: string;
  request: WorkspaceFeatureRequest;
  status: "queued" | "cancelled";
  createdAt: string;
  idempotencyKey?: string;
  error?: string;
}
export interface ModelCapability {
  id: string; label: string; model: string; available: boolean; reason?: string;
  /** 该通道按档出售的时长（价格锚点）；range 通道的档位价也在这里。 */
  durations: number[];
  /** range：可直选 [minDuration,maxDuration] 内任意整秒；tiers：只能用 durations。 */
  durationMode: WorkspaceDurationMode;
  minDuration: number;
  maxDuration: number;
  /** 上游计费形态，决定同一时长下优先派发哪类通道。 */
  billingMode: WorkspaceBillingMode;
  aspects: VideoAspect[]; resolutions: string[]; nativeSpeech: boolean; audioReference: boolean;
  /** 该通道每个时长档的积分价（后台 priceVideoDurations 口径，720p 基准）；未定价的档位不出现。 */
  durationCredits?: Record<string, number>;
  referenceImageMax: number; videoReferenceMax: number; audioReferenceMax: number;
  firstFrame: boolean; lastFrame: boolean; multiReference: boolean;
  features: WorkspaceFeatureCapabilities;
  /** Per-band outcome stats (smart strategy); absent when the channel has no samples. */
  channelStats?: import("@/lib/ai-channel-smart-core").ChannelSmartStats;
}
/** 客户可见的模型族：一族一项，能力取族内可用通道的并集。 */
export interface WorkspaceModelFamily {
  key: string;
  displayName: string;
  vendor?: string;
  /** Brand mark key (see components/model-logo.tsx). */
  logo?: string;
  subtitle?: string;
  available: boolean;
  reason?: string;
  durations: number[];
  /** 族内任一通道支持连续时长时，整个族按 [minDuration,maxDuration] 选择。 */
  durationMode: WorkspaceDurationMode;
  minDuration: number;
  maxDuration: number;
  aspects: VideoAspect[];
  resolutions: string[];
  nativeSpeech: boolean;
  referenceImageMax: number;
  videoReferenceMax: number;
  audioReferenceMax: number;
  /** 展示用最低价；实际扣费以通道报价为准。 */
  fromCredits?: number;
  /** 族内通道（按优先/价格排序），仅供选择器解析，不直接渲染。 */
  channels: string[];
  /** 当前生效的通道选择策略；smart 时前端按通道统计重排。 */
  selectionStrategy?: string;
  smartPolicy?: import("@/lib/ai-channel-smart-core").SmartPolicy;
}

/** 客户可见的生图模型族（AI Image 标签页的模型选择器）。 */
export interface WorkspaceImageModelFamily {
  key: string;
  displayName: string;
  vendor?: string;
  /** Brand mark key (see components/model-logo.tsx). */
  logo?: string;
  subtitle?: string;
  available: boolean;
  reason?: string;
  /** 族内通道的输出分辨率（如 1K / 2K / 4K），稳定顺序；无信息时不出现。 */
  resolutions?: string[];
  /** 族内通道的画质档位（如 low / medium / high）；无信息时不出现。 */
  qualities?: string[];
  /** 预选分辨率（上游默认或首个可售档）。 */
  defaultResolution?: string;
  /** 预选画质（上游默认或首个可售档）。 */
  defaultQuality?: string;
  /** 作曲家支持的生图比例（按通道能力过滤）。 */
  aspects: VideoAspect[];
  /** 单张图的积分价（族内最低，含通道模型价与应用价）。 */
  credits?: number;
  /** 本工作台生图流程始终需要至少一张参考图。 */
  needsReference: boolean;
  /** 单次请求可携带的参考图上限（不超过 4）。 */
  maxImages: number;
  /** 可用通道（按选择策略排序），仅供解析，不直接渲染。 */
  channels: string[];
}

export interface WorkspaceCatalog {
  scenes: SceneSchema[]; actors: ActorAsset[]; models: ModelCapability[];
  /** 生图模型族；与视频族开关无关，始终按关联表返回。 */
  imageModels?: WorkspaceImageModelFamily[];
  /** 族视图；未开启开关或没有可用族时为空。 */
  families?: WorkspaceModelFamily[];
  /** 前端是否用族选择器（服务端开关）。 */
  familyPickerEnabled?: boolean;
  defaultFamilyKey?: string;
  languages: { value: VideoLanguage; label: string }[]; aspects: VideoAspect[];
  durations: { value: VideoDuration; label: string; credits: number | null; generationAvailable: boolean; reason?: string }[];
  /** 全局连续时长窗口（任一可用通道为 range 时提供），非族视图也用它。 */
  durationRange?: { mode: WorkspaceDurationMode; minDuration: number; maxDuration: number };
  limitations: string[];
  billing?: { creditsPerShot: number; currency: "credits"; note: string };
  composition?: { available: boolean; credits: number | null; reason?: string };
  subtitles?: { available: boolean; reason?: string };
  quickStarts?: { label: string; sceneId: SceneId; aspect?: VideoAspect; duration?: VideoDuration }[];
  imageReferenceMax?: number;
}
export class WorkspaceError extends Error {
  constructor(public code: string, public status = 400, public details?: unknown) { super(code); this.name = "WorkspaceError"; }
}
