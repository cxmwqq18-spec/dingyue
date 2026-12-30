"use client";

import { ArrowRight, BookOpen, Check, Film, History, ImageIcon, LayoutGrid, Link2, Loader2, Monitor, Music, Ratio, Sparkles, Timer, Upload, UserRound, Video, WandSparkles, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { familyForChannel, resolveFamilyChannel } from "@/lib/aidreamcapes-workspace/families";
import { isUrlImportedProductImage } from "@/lib/mention-label";
import { ModelLogo, hasModelMark } from "@/components/model-logo";
import type { ActorAsset, ActorLook, TaskInput, WorkspaceCatalog } from "@/lib/aidreamcapes-workspace/types";
import { actorLooks, resolveActorLook, resolveActorLookFallbackImage, resolveActorLookImage } from "@/lib/aidreamcapes-workspace/actor-looks";
import { WORKSPACE_PROMPT_MAX_LENGTH } from "@/lib/aidreamcapes-workspace/types";
import type { WorkspaceVideoTemplate } from "@/lib/workspace-video-templates";
import type { WorkspaceImageTool } from "./image-tool-picker";
import { IMAGE_PRESET_CHIPS, IMAGE_TOOL_INSTRUCTIONS } from "@/lib/aidreamcapes-workspace/image-tools";
import { WORKSPACE_ASPECTS } from "@/lib/aidreamcapes-workspace/catalogs";
import { durationChoiceSeconds } from "@/lib/aidreamcapes-workspace/duration-options";
import { fileKind, reorderHandlers, takePasteFiles, useFileDropZone, type FileKind } from "./file-dnd";
import { pickDefaultWorkspaceImageModel } from "@/lib/aidreamcapes-workspace/image-model-defaults";
import { normalizePromptStyleSlug, promptPeopleBadge, promptPeopleLabel } from "@/lib/prompt-style-aliases";
import { PROMPT_SKILL_GUIDES } from "@/lib/prompt-skill-guides";
import { DEFAULT_STATIC_AD_WORKFLOW_SLUG, STATIC_AD_WORKFLOWS, findStaticAdWorkflow } from "@/lib/static-ad-workflows";
import { WorkspaceSelect } from "./workspace-select";
import { PromptSkillGuideDialog } from "./prompt-skill-guide-dialog";
import { PresenterPicker } from "./presenter-picker";
import { MentionPrompt } from "./mention-prompt";
import { MediaPicker } from "./media-picker";
import { prefetchCustomerAssetPage } from "@/components/app/customer-assets-client-cache";
import { VideoTemplatePicker } from "./video-template-picker";
import type { ConfirmedProductBrief, ImportedProductAsset } from "./product-url-import";
import { EMPTY_REVIEW_BRIEF_FORM, type ReviewBriefForm } from "@/lib/prompt-review-brief";
import styles from "./home-composer.module.css";

export type HomeComposerTab = "AI Video Agent" | "AI Video" | "AI Image";
type Aspect = TaskInput["options"]["aspect"];
type Duration = TaskInput["options"]["duration"];
/** `modelId` is the chosen image model family key; absent = platform default. */
export type HomeComposerImageInput = {
  prompt: string;
  assetUrls: string[];
  aspect: Aspect;
  toolId: WorkspaceImageTool;
  modelId?: string;
  /** Output resolution published by the selected family (1K / 2K / 4K …). */
  resolution?: string;
  /** Output quality published by the selected family (low / medium / high …). */
  quality?: string;
};
export type HomeComposerVideoSelection = { modelId?: string; aspect: Aspect; duration: Duration; resolution?: string; actorId?: string; actorLookId?: string };

export interface HomeComposerProps {
  tab: string;
  showTabs?: boolean;
  onTabChange: (tab: HomeComposerTab) => void;
  prompt: string;
  onPromptChange: (prompt: string) => void;
  catalog?: WorkspaceCatalog;
  /** Built-in + customer actors. Their portrait is added as a reference photo. */
  actors?: ActorAsset[];
  modelId: string;
  onModelChange: (modelId: string) => void;
  aspect: Aspect;
  onAspectChange: (aspect: Aspect) => void;
  duration: Duration;
  onDurationChange: (duration: Duration) => void;
  resolution?: string;
  onResolutionChange?: (resolution: string) => void;
  videoReferenceUrls: string[];
  onVideoReferenceUpload: (file: File) => void;
  onVideoReferenceRemove: (index: number) => void;
  onVideoReferenceMove?: (from: number, to: number) => void;
  videoReferenceFiles?: string[];
  onVideoFileUpload?: (file: File) => void;
  onVideoFileRemove?: (index: number) => void;
  onVideoFileMove?: (from: number, to: number) => void;
  audioReferenceFiles?: string[];
  onAudioFileUpload?: (file: File) => void;
  onAudioFileRemove?: (index: number) => void;
  onAudioFileMove?: (from: number, to: number) => void;
  imageInput: HomeComposerImageInput;
  onImageInputChange: (input: HomeComposerImageInput) => void;
  onImageReferenceUpload: (file: File) => void;
  onImageReferenceRemove: (index: number) => void;
  onImageReferenceMove?: (from: number, to: number) => void;
  /** Adds existing customer asset URLs as references without re-uploading them. */
  onAddImageReferenceUrl?: (urls: string[], mode: "video" | "image") => void;
  /** Files still uploading; shown as optimistic tiles and blocks Generate until they settle. */
  pendingReferences?: PendingReference[];
  /** Site + customer ids enable the "My library" and "Presenters" picker tabs. */
  siteId?: string;
  customerId?: string;
  /** Required by the picker's "From URL" tab (product-page import). */
  csrfToken?: string;
  /** Two extra creation entries: recreate a showcase video, or apply a skill. */
  onOpenRecreate?: () => void;
  onOpenSkills?: () => void;
  recreateLabel?: string;
  onClearRecreate?: () => void;
  skillLabel?: string;
  onClearSkill?: () => void;
  onImageGenerate?: () => void;
  imageGenerateDisabled?: boolean;
  imageGenerateLabel?: string;
  onContinue: (tab: HomeComposerTab, video: HomeComposerVideoSelection) => void;
  /** 视频类型（Wan3.0 优化器的工作类型），仅在视频作曲家显示。 */
  videoTypeId?: string;
  onVideoTypeChange?: (videoTypeId: string) => void;
  /** 提示词优化 skill（管理员维护的技能文件）；基础风格用于 Video style，增强操作单独选择。 */
  promptSkills?: { slug: string; title: string; summary: string; isDefault: boolean; kind?: "style" | "operation"; people?: string; peopleHint?: string }[];
  promptSkillSlug?: string;
  onPromptSkillChange?: (slug: string) => void;
  /** 可选增强操作（多版本 / 开头变体 / 参考广告改编），叠加在当前基础风格上。 */
  promptOperationSlug?: string;
  onPromptOperationChange?: (slug: string) => void;
  /** 用 Wan3.0 skill 或静态广告工作流优化当前提示词；缺省时隐藏优化按钮。 */
  onOptimizePrompt?: (reviewBrief?: ReviewBriefForm) => void;
  /** Reopen the latest saved optimization result without starting a new model run. */
  onViewLastOptimization?: () => void;
  /** True when at least one saved optimization result exists for this composer mode. */
  hasOptimizationResult?: boolean;
  /** True when the current prompt already matches a saved optimized prompt. */
  optimizationResultMatchesPrompt?: boolean;
  /** Number of saved optimization conversations shown as a small badge. */
  optimizationHistoryCount?: number;
  /** AI Image：静态广告工作流（产品图 / 评价广告 / 研究广告 / 标题变体 / 调尺寸 / 本地化）。 */
  imageAdWorkflowSlug?: string;
  onImageAdWorkflowChange?: (slug: string) => void;
  promptOptimizing?: boolean;
  /** Kept for future use; the reference-mismatch banner is temporarily hidden. */
  referenceMismatch?: boolean;
  onReoptimize?: () => void;
  /** True when the current prompt came from an optimization that can be undone. */
  optimizedNotice?: boolean;
  onUndoPromptOptimize?: () => void;
  /** 当前模型+参数组合的积分预估文案（由父组件请求报价接口后传入）。 */
  creditsNote?: string;
  /** AI Image 标签页的积分预估文案（同样来自 /images/quote）。 */
  imageCreditsNote?: string;
  /** Presenter chosen for the AI Video tab; the presenter appears on camera. */
  presenterId?: string;
  presenter?: ActorAsset | null;
  /** Selected actor scene look; absent selects the default look. */
  presenterLookId?: string;
  /** Cast list for AI Multi: every cast actor is mentionable (unified @img1..@imgN tokens). */
  mentionActors?: ActorAsset[];
  /** Optional scene look per cast actor (keyed by actorId). */
  mentionActorLookIds?: Record<string, string>;
  onPresenterChange?: (actor: ActorAsset | null, look?: ActorLook | null) => void;
  /** AI Multi renders its own cast strip, so the composer hides this control. */
  hidePresenterButton?: boolean;
  /** Page-specific step labels (AI Multi: Cast / Product / Script / Generate). */
  stepLabels?: [string, string, string, string];
  /** Page-specific prompt placeholder (AI Multi describes the interaction). */
  placeholderOverride?: string;
  /** Opens the product-page importer (first-class Home entry). */
  onImportUrl?: () => void;
  onLogin?: () => void;
  disabled?: boolean;
  canUpload?: boolean;
  loginHref?: string;
}

// Image-to-video leads: it is the primary entry point, so it sits first and
// stays the default tab.
const tabs: { id: HomeComposerTab; label: string; icon: typeof Video }[] = [
  { id: "AI Video", label: "AI Video", icon: Video }, { id: "AI Video Agent", label: "Text to Video", icon: WandSparkles }, { id: "AI Image", label: "AI Image", icon: ImageIcon },
];

/**
 * The instruction a preset chip writes into the prompt. It is the same text the
 * server injected for `toolId`, so the customer can see and edit exactly what
 * is sent. Clicking another chip replaces the previous instruction instead of
 * stacking them.
 */
function promptWithoutImageInstruction(prompt: string): string {
  const trimmed = prompt.trim();
  for (const instruction of Object.values(IMAGE_TOOL_INSTRUCTIONS)) {
    if (trimmed.toLowerCase().startsWith(instruction.toLowerCase())) return trimmed.slice(instruction.length).trim();
  }
  return trimmed;
}

function activeImagePreset(prompt: string): WorkspaceImageTool | undefined {
  const trimmed = prompt.trim().toLowerCase();
  return IMAGE_PRESET_CHIPS.find((chip) => trimmed.startsWith(IMAGE_TOOL_INSTRUCTIONS[chip.id].toLowerCase()))?.id;
}

/** Keep displayed settings and submitted settings inside the selected model's capabilities. */

/**
 * Human name for a reference: the asset file name without the hash/uuid prefix
 * and size suffix, so the @ menu lists `product-front` instead of `img3`.
 * Falls back to the old token when the URL carries no usable name.
 */
function referenceName(url: string, fallback: string): string {
  try {
    const base = decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() || "");
    let name = base.replace(/\.[a-z0-9]{2,5}$/i, "");
    if (!name || /^(?:download|image|file|asset|media|blob)$/i.test(name) || /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(name)) return fallback;
    name = name.replace(/^[0-9a-f]{8,}[-_]/i, "");
    name = name.replace(/[-_](r\d+|\d{3,4}w)$/i, "");
    name = name.replace(/[\s_]+/g, "-").replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "");
    return name ? name.slice(0, 160) : fallback;
  } catch {
    return fallback;
  }
}

export function homeComposerVideoOptions(catalog: WorkspaceCatalog | undefined, modelId: string, aspect: Aspect, duration: Duration, resolution?: string) {
  // Default to the published pricing channel (Wan 2.6 1080p): its 15s=20cr
  // rate card matches the pricing page and it is the first-video trial
  // channel. Provider priority otherwise surfaces a 30cr/15s row first.
  // 族视图开启时，规格取族内并集；具体通道由选中规格解析。
  // 默认族优先于硬编码通道：开关打开后首屏展示的应是 defaultFamilyKey。
  const families = catalog?.familyPickerEnabled ? catalog.families ?? [] : [];
  const family = families.length ? familyForChannel(families, modelId) : undefined;
  const defaultFamily = families.find((item) => item.key === catalog?.defaultFamilyKey) ?? families.find((item) => item.available);
  const defaultFamilyChannel = defaultFamily
    ? resolveFamilyChannel(catalog?.models ?? [], defaultFamily, {}, undefined)
    : undefined;
  const model = (modelId ? catalog?.models.find((item) => item.id === modelId) : undefined)
    ?? (defaultFamilyChannel ? catalog?.models.find((item) => item.id === defaultFamilyChannel) : undefined)
    ?? catalog?.models.find((item) => item.available && item.id === "aiprov_aivideosugc_wan1080")
    ?? catalog?.models.find((item) => item.available)
    ?? catalog?.models[0];
  const aspects = family
    ? catalog!.aspects.filter((item) => family.aspects.includes(item))
    : catalog?.aspects.filter((item) => !model || model.aspects.includes(item)) ?? [];
  const durations = family
    ? catalog!.durations.filter((item) => family.durations.includes(item.value))
    : catalog?.durations.filter((item) => !model || model.durations.includes(item.value)) ?? [];
  const resolutions = family ? family.resolutions : model?.resolutions ?? [];
  // Per-second families sell any whole second inside their vendor window; tier
  // families (8s-only Veo, 5/10s Kling) only sell the lengths they declare.
  const durationMode = family?.durationMode ?? model?.durationMode ?? "tiers";
  const durationRange = durationMode === "range"
    ? {
        min: Math.max(1, Math.min(family?.minDuration ?? model?.minDuration ?? durations[0]?.value ?? 1)),
        max: Math.max(1, family?.maxDuration ?? model?.maxDuration ?? durations[durations.length - 1]?.value ?? 1)
      }
    : undefined;
  const selectedAspect = aspects.includes(aspect) ? aspect : aspects[0];
  const selectedDuration = durationRange
    ? Math.min(durationRange.max, Math.max(durationRange.min, Math.round(duration)))
    : durations.some((item) => item.value === duration) ? duration : durations[0]?.value;
  const selectedResolution = resolution && resolutions.includes(resolution) ? resolution : resolutions[0];
  return { model, family, aspects, durations, resolutions, selectedAspect, selectedDuration, selectedResolution, durationMode, durationRange };
}

function referenceMediaName(url: string, fallback: string): string {
  try {
    const name = decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() || "");
    return /\.[a-z0-9]{2,4}$/i.test(name) ? name : fallback;
  } catch { return fallback; }
}

/** A file that is still uploading: shown immediately so the tile never looks dead. */
export type PendingReference = { id: string; kind: "image" | "video" | "audio"; localUrl: string; name: string; status: "working" | "failed"; message?: string };

function References({ urls, pending = [], max, disabled, canUpload, onUpload, onRemove, onMove, kind, accept = "image/*", addLabel = "Add photo", limitLabel = "Photo limit", countNoun = "photos", cites, onOpenPicker, onPreview, extra }: {
  urls: string[]; pending?: PendingReference[]; max: number; disabled: boolean; canUpload: boolean;
  onUpload: (file: File) => void; onRemove: (index: number) => void; onMove?: (from: number, to: number) => void; kind: "video" | "image" | "audio";
  accept?: string; addLabel?: string; limitLabel?: string; countNoun?: string;
  /** 1-based reference index → how many times the prompt references it. */
  cites?: Record<number, number>;
  /** When set, the upload tile opens the shared media picker instead of the file dialog. */
  onOpenPicker?: () => void;
  /** Opens a large preview for an attached image reference. */
  onPreview?: (image: { src: string; alt: string }) => void;
  /** Extra first-class entry tiles rendered in the same strip (presenter, URL import). */
  extra?: React.ReactNode;
}) {
  const dropKind: FileKind = accept.startsWith("audio") ? "audio" : accept.startsWith("video") ? "video" : "image";
  const kindLabel = kind === "video" ? "Video" : kind === "audio" ? "Audio" : "Image";
  const occupied = urls.length + pending.length;
  const { active: dropActive, dropProps } = useFileDropZone((files) => {
    for (const file of files) {
      if (occupied >= max) break;
      if (fileKind(file) === dropKind) onUpload(file);
    }
  }, disabled || !canUpload);
  return <div className={styles.references}>
    <div className={`${styles.referenceStrip} ${dropActive ? styles.stripActive : ""}`} {...dropProps}>
      <div className={styles.referenceUploadColumn}>
        {occupied < max ? (onOpenPicker
          ? <button type="button" className={`${styles.upload} ${!canUpload || disabled ? styles.uploadDisabled : ""}`} disabled={disabled || !canUpload} onClick={onOpenPicker} aria-haspopup="dialog" aria-label={`${addLabel} — choose an upload, a library photo, or a presenter`}>
            <LayoutGrid size={19} aria-hidden="true" /><span>{addLabel}</span>
          </button>
          : <label className={`${styles.upload} ${!canUpload || disabled ? styles.uploadDisabled : ""}`}>
            <Upload size={19} aria-hidden="true" /><span>{addLabel}</span>
            <input type="file" accept={accept} data-composer-upload={kind} aria-label={`Upload ${addLabel.toLowerCase()} reference`} disabled={disabled || !canUpload} onChange={(event) => {
              const file = event.target.files?.[0]; event.target.value = ""; if (file) onUpload(file);
            }} />
          </label>) : <div className={`${styles.upload} ${styles.uploadFull}`} aria-hidden="true"><ImageIcon size={19} /><span>{limitLabel}</span></div>}
        <span className={styles.referenceCount} aria-label={`${kindLabel} references: ${occupied} of ${max}`}>{`${occupied} / ${max} ${countNoun}`}</span>
      </div>
      {extra}
      {urls.map((url, index) => <div key={`${url}-${index}`} className={`${styles.thumbnail} ${kind === "audio" ? styles.audioThumb : ""}`} {...(onMove && !disabled ? reorderHandlers(index, disabled, onMove) : {})}>
        {kind === "audio" ? <div className={styles.audioBody}>
          <span className={styles.audioName} title={referenceMediaName(url, `Audio ${index + 1}`)}><Music size={11} aria-hidden="true" /><span>{referenceMediaName(url, `Audio ${index + 1}`)}</span></span>
          {/* Customer assets may use private authenticated URLs. */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio controls preload="none" src={url} aria-label={`${kindLabel} reference ${index + 1}`} />
        </div> : kind === "video" ? <>
          {/* Customer assets may use private authenticated URLs. */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video src={url} poster={`${url}${url.includes("?") ? "&" : "?"}poster=1`} preload="metadata" muted playsInline tabIndex={-1} aria-label={`${kindLabel} reference ${index + 1}`} />
        </> : <>
          {/* Customer assets may use private authenticated URLs. */}
          {onPreview
            ? <button type="button" className={styles.referencePreview} onClick={() => onPreview({ src: url, alt: `${kindLabel} reference ${index + 1}` })} aria-label={`Preview ${kindLabel.toLowerCase()} reference ${index + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`${kindLabel} reference ${index + 1}`} decoding="async" loading="lazy" />
            </button>
            : <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`${kindLabel} reference ${index + 1}`} decoding="async" loading="lazy" />
            </>}
        </>}
        <button type="button" className={styles.remove} disabled={disabled} onClick={() => onRemove(index)} aria-label={`Remove ${kind} reference ${index + 1}`}><X size={13} /></button>
        {kind === "image" && cites?.[index + 1] ? <span className={styles.citeBadge} title={`Referenced ${cites[index + 1]} times in the prompt`}>{`×${cites[index + 1]}`}</span> : null}
      </div>)}
      {pending.map((item) => <div key={item.id} className={`${styles.thumbnail} ${styles.pendingThumb} ${item.status === "failed" ? styles.pendingFailed : ""}`} aria-live="polite">
        {kind === "audio"
          ? <span className={styles.pendingName} title={item.name}>{item.name}</span>
          : <>{/* Local object URL: shows the picked file before the upload finishes. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {kind === "image" && <img src={item.localUrl} alt="" decoding="async" />}</>}
        <span className={styles.pendingBadge}>{item.status === "failed" ? <X size={14} aria-hidden="true" /> : <Loader2 size={14} className={styles.spin} aria-hidden="true" />}</span>
        <span className={styles.pendingStatus}>{item.status === "failed" ? (item.message || "Upload failed") : "Uploading…"}</span>
      </div>)}
    </div>
  </div>;
}

/**
 * One duration dropdown for every family. A per-second family lists each
 * whole second inside its vendor window; a tier family lists only its
 * published durations. Customers pick a valid length instead of typing one.
 */
function DurationSelect({ value, min, max, tiers, disabled = false, onChange, ariaLabel }: {
  value: number;
  min: number;
  max: number;
  /** Published tiers for a tier family; undefined for a per-second family. */
  tiers?: number[];
  disabled?: boolean;
  onChange: (seconds: number) => void;
  ariaLabel: string;
}) {
  const options = durationChoiceSeconds({ min, max, tiers }).map((seconds) => ({
    value: String(seconds),
    label: `${seconds} s`
  }));
  const selected = options.some((option) => option.value === String(value)) ? String(value) : options[0]?.value ?? "";
  return <WorkspaceSelect
    ariaLabel={ariaLabel}
    disabled={disabled || !options.length}
    value={selected}
    options={options}
    onChange={(next) => onChange(Number(next))}
    bare
    buttonClassName={styles.settingSelect}
    placeholder="Unavailable"
  />;
}

export function HomeComposer({ tab, showTabs = true, onTabChange, prompt, onPromptChange, catalog, actors = [], modelId, onModelChange, aspect, onAspectChange, duration, onDurationChange, resolution, onResolutionChange, videoReferenceUrls, onVideoReferenceUpload, onVideoReferenceRemove, onVideoReferenceMove, videoReferenceFiles = [], onVideoFileUpload, onVideoFileRemove, onVideoFileMove, audioReferenceFiles = [], onAudioFileUpload, onAudioFileRemove, onAudioFileMove, imageInput, onImageInputChange, onImageReferenceUpload, onImageReferenceRemove, onImageReferenceMove, onAddImageReferenceUrl, pendingReferences = [], siteId, customerId, csrfToken, onOpenRecreate, onOpenSkills, recreateLabel, onClearRecreate, skillLabel, onClearSkill, onImageGenerate, imageGenerateDisabled = false, imageGenerateLabel = "Generate image", onContinue, videoTypeId, onVideoTypeChange, promptSkills = [], promptSkillSlug = "", onPromptSkillChange, onOptimizePrompt, onViewLastOptimization, hasOptimizationResult = false, optimizationResultMatchesPrompt = false, optimizationHistoryCount = 0, imageAdWorkflowSlug = DEFAULT_STATIC_AD_WORKFLOW_SLUG, onImageAdWorkflowChange, promptOptimizing = false, optimizedNotice = false, onUndoPromptOptimize, creditsNote, imageCreditsNote, presenterId, presenter, presenterLookId, mentionActors, mentionActorLookIds, onPresenterChange, hidePresenterButton = false, stepLabels, placeholderOverride, onImportUrl, onLogin, disabled = false, canUpload = false, loginHref }: HomeComposerProps) {
  const activeTab: HomeComposerTab = tab === "AI Video" || tab === "AI Image" ? tab : "AI Video Agent";
  const imageMode = activeTab === "AI Image";
  const videoMode = activeTab === "AI Video";
  const draftMode = activeTab === "AI Video Agent";
  const selectedImageAdWorkflow = findStaticAdWorkflow(imageAdWorkflowSlug);
  const visiblePromptStyles = promptSkills.filter((skill) => skill.kind !== "operation");
  const basePromptStyles = visiblePromptStyles.length ? visiblePromptStyles : promptSkills;
  const normalizedPromptSkillSlug = normalizePromptStyleSlug(promptSkillSlug);
  const selectedPromptStyleSlug = basePromptStyles.some((skill) => skill.slug === normalizedPromptSkillSlug)
    ? normalizedPromptSkillSlug
    : basePromptStyles.find((skill) => skill.isDefault)?.slug ?? basePromptStyles[0]?.slug ?? "";
  const styleOptionHint = (slug: string, fallback?: string) => {
    return fallback?.trim() || PROMPT_SKILL_GUIDES[slug]?.description || "";
  };
  const selectedPeopleHint = selectedPromptStyleSlug ? promptPeopleLabel(selectedPromptStyleSlug) : "";
  const { model, family, aspects, durations, resolutions, selectedAspect, selectedDuration, selectedResolution, durationMode, durationRange } = homeComposerVideoOptions(catalog, modelId, aspect, duration, resolution);
  const referenceLimit = model?.referenceImageMax ?? (model?.multiReference ? 4 : 1);
  const validVideo = Boolean(model?.available && selectedAspect && selectedDuration);
  // Tier families sell only their declared lengths, so the stepper walks that
  // list; a per-second family keeps its continuous window.
  const durationTiers = durationRange ? [] : [...new Set(durations.map((item) => item.value))].sort((left, right) => left - right);
  const durationLower = durationRange?.min ?? durationTiers[0] ?? selectedDuration ?? 1;
  const durationUpper = durationRange?.max ?? durationTiers[durationTiers.length - 1] ?? durationLower;
  const setDurationSeconds = (seconds: number) => {
    if (!Number.isFinite(seconds)) return;
    const rounded = Math.round(seconds);
    const next = durationRange
      ? Math.min(durationRange.max, Math.max(durationRange.min, rounded))
      : durationTiers.length
        ? durationTiers.reduce((best, item) => Math.abs(item - rounded) < Math.abs(best - rounded) ? item : best, durationTiers[0])
        : undefined;
    if (next == null) return;
    applySpec({ duration: next });
  };
  const tooManyReferences = videoMode && videoReferenceUrls.length > referenceLimit;
  const missingReference = videoMode && !videoReferenceUrls.length;
  const uploading = pendingReferences.some((item) => item.status === "working");
  const canContinue = !disabled && !uploading && !(imageMode && onImageGenerate && imageGenerateDisabled) && (imageMode || draftMode || validVideo) && !tooManyReferences && !missingReference;
  const promptValue = imageMode ? imageInput.prompt : prompt;
  const hasReference = imageMode ? imageInput.assetUrls.length > 0 : videoReferenceUrls.length > 0;
  const hasMention = /@(?:img|act)\d/.test(promptValue);
  // Step 3 only completes after the user actually changes an option.
  const [optionsTouched, setOptionsTouched] = useState(false);
  // One clear "what to do next" line instead of several competing hints.
  // Text-to-Video (draftMode) has no photo step: Describe → Set options → Generate.
  const currentStep = draftMode
    ? (!promptValue.trim() ? 1 : !optionsTouched ? 2 : 3)
    : (!hasReference && (imageMode || (videoMode && canUpload)) ? 1 : !hasMention ? 2 : !optionsTouched ? 3 : 4);
  // One picker covers every image source (library, presenters, local file) so
  // the composer keeps a single "Add media" tile.
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [presenterPickerOpen, setPresenterPickerOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState<{ src: string; alt: string } | null>(null);
  const presenterLook = presenter ? resolveActorLook(presenter, presenterLookId) : undefined;
  const presenterLookImage = presenter ? resolveActorLookFallbackImage(presenter, presenterLookId) : "";
  const presenterImage = presenter ? presenterLookImage || presenter.portraitFallbackUrl || presenter.imageUrl : "";
  const presenterLabel = presenter
    ? `${presenter.name}${presenterLook && presenterLook.label && !presenterLook.isDefault ? ` · ${presenterLook.label}` : ""}`
    : "Choose AI actor";
  useEffect(() => {
    if (!imagePreview) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setImagePreview(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [imagePreview]);
  const openPresenterPreview = () => {
    if (!presenter || !presenterImage) return;
    setImagePreview({ src: presenterImage, alt: `${presenter.name}${presenterLook && !presenterLook.isDefault ? ` — ${presenterLook.label}` : ""}` });
  };
  const renderPresenterPickerTile = (ariaLabel: string) => presenter ? (
    <div className={`${styles.upload} ${styles.presenterTile}`}>
      <button type="button" className={styles.presenterPreviewButton} onClick={openPresenterPreview} aria-label={`Preview ${presenter.name}`}>
        <img className={styles.presenterThumb} src={presenterImage} alt="" width={34} height={34} loading="lazy" decoding="async" />
      </button>
      <button type="button" className={styles.presenterSelectButton} disabled={disabled || !canUpload} onClick={() => setPresenterPickerOpen(true)} aria-haspopup="dialog" aria-label={ariaLabel}>
        <span>{presenterLabel}</span>
      </button>
    </div>
  ) : (
    <button type="button" className={`${styles.upload} ${!canUpload || disabled ? styles.uploadDisabled : ""}`} disabled={disabled || !canUpload} onClick={() => setPresenterPickerOpen(true)} aria-haspopup="dialog" aria-label={ariaLabel}>
      <UserRound size={19} aria-hidden="true" />
      <span>Choose AI actor</span>
    </button>
  );
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [reviewBrief, setReviewBrief] = useState<ReviewBriefForm>(EMPTY_REVIEW_BRIEF_FORM);
  const [skillGuideOpen, setSkillGuideOpen] = useState(false);
  const closeSkillGuide = useCallback(() => setSkillGuideOpen(false), []);
  // Kept so the composer can show which template produced the current prompt.
  const [appliedTemplate, setAppliedTemplate] = useState<WorkspaceVideoTemplate | null>(null);
  // @ only references images already attached to this draft; the serialized
  // prompt keeps `@imgN` so drafts, login handoff and the API stay plain text.
  // Real asset names for picked library files (URL → label). Renaming an asset
  // in Assets changes what the @ menu shows on the next pick.
  const [referenceNames, setReferenceNames] = useState<Record<string, string>>({});
  const referenceNamesKey = siteId && customerId
    ? `aidreamcapes:reference-names:${encodeURIComponent(siteId)}:${encodeURIComponent(customerId)}`
    : "";
  const [referenceNamesReady, setReferenceNamesReady] = useState(false);
  useEffect(() => {
    setReferenceNamesReady(false);
    if (!referenceNamesKey) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(referenceNamesKey) || "null") as unknown;
      if (saved && typeof saved === "object") {
        const labels = Object.fromEntries(
          Object.entries(saved as Record<string, unknown>)
            .filter(([url, label]) => url.length <= 2048 && typeof label === "string" && label.length <= 160)
        ) as Record<string, string>;
        if (Object.keys(labels).length) setReferenceNames((current) => ({ ...labels, ...current }));
      }
    } catch { /* The @ menu falls back to URL-derived names. */ }
    setReferenceNamesReady(true);
  }, [referenceNamesKey]);
  useEffect(() => {
    if (!referenceNamesReady || !referenceNamesKey) return;
    try { sessionStorage.setItem(referenceNamesKey, JSON.stringify(referenceNames)); } catch { /* Private browser modes may disable storage. */ }
  }, [referenceNames, referenceNamesKey, referenceNamesReady]);
  const mentionReferences = useMemo(() => {
    // Picked library assets keep their readable asset names, while product
    // URL-imported photos use their unified @imgN token instead of the
    // UUID-derived storage filename. Duplicates get a numeric suffix so the
    // menu stays unambiguous.
    const used = new Set<string>();
    const named = (url: string, fallback: string, useTokenLabel = false) => {
      const base = useTokenLabel ? fallback : referenceNames[url] || referenceName(url, fallback);
      let label = base;
      let suffix = 2;
      while (used.has(label)) label = `${base}-${suffix++}`;
      used.add(label);
      return label;
    };
    // Actors already have their own mention entry; their portrait (kept in the
    // reference list so the model sees it) must not show up a second time as a
    // plain image reference. Include every scene look image for multi-scene actors.
    const actorList = mentionActors?.length ? mentionActors : presenter ? [presenter] : [];
    const actorPortraitUrls = new Set(
      actorList.flatMap((actor) => [actor.imageUrl, actor.portraitFallbackUrl, ...actorLooks(actor).flatMap((look) => [look.imageUrl, look.portraitFallbackUrl])])
        .filter((url): url is string => Boolean(url))
    );
    const actorCount = imageMode ? 0 : actorList.length;
    const presenterPortraitUrl = imageMode && presenter ? resolveActorLookImage(presenter, presenterLookId) : undefined;
    const images = (imageMode ? imageInput.assetUrls : videoReferenceUrls)
      .filter((url) => imageMode || !actorPortraitUrls.has(url))
      .map((url, index) => {
        const fallback = `img${actorCount + index + 1}`;
        const label = imageMode && presenter && url === presenterPortraitUrl
          ? named(presenter.name || fallback, fallback)
          : named(url, fallback, isUrlImportedProductImage(url));
        return {
          index: index + 1,
          tokenIndex: actorCount + index + 1,
          key: `image:${url}`,
          label,
          url,
          kind: "image" as const
        };
      });
    if (!videoMode) return images;
    const videos = videoReferenceFiles.map((url, index) => ({ index: index + 1, tokenIndex: index + 1, key: `video:${url}`, label: named(url, `vid${index + 1}`), url, kind: "video" as const }));
    const audios = audioReferenceFiles.map((url, index) => ({ index: index + 1, tokenIndex: index + 1, key: `audio:${url}`, label: named(url, `aud${index + 1}`), url, kind: "audio" as const }));
    // Uploading references appear immediately so the menu is never empty while
    // the file is still in flight; they become selectable when committed.
    const pendingImages = pendingReferences.filter((item) => item.kind === "image").map((item, index) => {
      const imageIndex = images.length + index + 1;
      const tokenIndex = actorCount + imageIndex;
      return { index: imageIndex, tokenIndex, key: `image:${item.localUrl}`, label: named(item.localUrl, item.name || `img${tokenIndex}`), url: item.localUrl, kind: "image" as const, status: "uploading" as const };
    });
    const pendingVideos = pendingReferences.filter((item) => item.kind === "video").map((item, index) => ({ index: videos.length + index + 1, tokenIndex: videos.length + index + 1, key: `video:${item.localUrl}`, label: named(item.localUrl, item.name || `vid${videos.length + index + 1}`), url: item.localUrl, kind: "video" as const, status: "uploading" as const }));
    const pendingAudios = pendingReferences.filter((item) => item.kind === "audio").map((item, index) => ({ index: audios.length + index + 1, tokenIndex: audios.length + index + 1, key: `audio:${item.localUrl}`, label: named(item.localUrl, item.name || `aud${audios.length + index + 1}`), url: item.localUrl, kind: "audio" as const, status: "uploading" as const }));
    // Actor portraits and uploaded images share one unified @img1..@imgN order:
    // actors first (same order as the upstream reference list), then photos.
    const actors = actorList.map((actor, index) => {
      const requestedLookId = mentionActors?.length ? mentionActorLookIds?.[actor.actorId] : presenterLookId;
      const imageUrl = resolveActorLookFallbackImage(actor, requestedLookId);
      const fallbackUrl = resolveActorLookImage(actor, requestedLookId);
      return {
        index: index + 1,
        tokenIndex: index + 1,
        key: `actor:${actor.actorId}`,
        label: named(actor.name || `actor${index + 1}`, `actor${index + 1}`),
        url: imageUrl,
        ...(fallbackUrl && fallbackUrl !== imageUrl ? { fallbackUrl } : {}),
        kind: "actor" as const
      };
    });
    return [...actors, ...images, ...videos, ...audios, ...pendingImages, ...pendingVideos, ...pendingAudios];
  }, [imageMode, imageInput.assetUrls, videoMode, videoReferenceUrls, videoReferenceFiles, audioReferenceFiles, pendingReferences, referenceNames, presenter, presenterLookId, mentionActors, mentionActorLookIds]);
  const actorMentionCount = imageMode ? 0 : mentionActors?.length ? mentionActors.length : presenter ? 1 : 0;
  const citeCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const match of promptValue.matchAll(/@img(\d{1,3})/g)) {
      const imageIndex = Number(match[1]) - actorMentionCount;
      if (imageIndex >= 1) counts[imageIndex] = (counts[imageIndex] ?? 0) + 1;
    }
    return counts;
  }, [promptValue, actorMentionCount]);
  const handleVideoReferenceRemove = useCallback((index: number) => {
    onVideoReferenceRemove(index);
  }, [onVideoReferenceRemove]);
  const referenceCount = imageMode ? imageInput.assetUrls.length : videoReferenceUrls.length;
  const referenceMax = imageMode ? (catalog?.imageReferenceMax ?? 4) : referenceLimit;
  const pendingImageCount = pendingReferences.filter((item) => item.kind === "image").length;
  const referenceRemaining = Math.max(0, referenceMax - referenceCount - pendingImageCount);
  const addActorPhoto = useCallback(async (actor: ActorAsset, resolvedSrc?: string, lookId?: string) => {
    if (referenceMax - referenceCount <= 0) throw new Error("The reference limit is reached. Remove a photo to add another.");
    // The published portrait may be absent on hosts that only ship the
    // responsive variant, so try the original first and fall back once.
    // The rendered responsive file is usually cached, so try it first; the
    // original portrait URL can be a 404 on hosts that only ship variants.
    const candidates = [resolvedSrc, resolveActorLookFallbackImage(actor, lookId), actor.portraitFallbackUrl, actor.imageUrl].filter((url): url is string => Boolean(url));
    let blob: Blob | null = null;
    let lastStatus = 0;
    for (const url of candidates) {
      const response = await fetch(url);
      lastStatus = response.status;
      const contentType = response.headers.get("content-type") ?? "";
      if (response.ok && contentType.startsWith("image/")) { blob = await response.blob(); break; }
    }
    if (!blob) throw new Error(`Could not load ${actor.name}'s photo (${lastStatus || "unavailable"})`);
    const extension = blob.type.includes("png") ? "png" : blob.type.includes("jpeg") ? "jpg" : "webp";
    const file = new File([blob], `${actor.actorId}.${extension}`, { type: blob.type || "image/webp" });
    if (imageMode) onImageReferenceUpload(file); else onVideoReferenceUpload(file);
  }, [imageMode, onImageReferenceUpload, onVideoReferenceUpload, referenceCount, referenceMax]);
  // Warm the picker's first page while the customer is still reading the page,
  // so opening "Add media" shows thumbnails instead of a skeleton.
  useEffect(() => {
    if (!canUpload || !siteId || !customerId) return;
    const timer = window.setTimeout(() => prefetchCustomerAssetPage(siteId, customerId), 600);
    return () => window.clearTimeout(timer);
  }, [canUpload, siteId, customerId]);

  const openMediaPicker = useCallback(() => { if (!canUpload) return; setMediaPickerOpen(true); }, [canUpload]);
  const handlePickerUpload = useCallback((files: File[]) => {
    for (const file of files.slice(0, Math.max(referenceRemaining, 0))) {
      if (imageMode) onImageReferenceUpload(file); else onVideoReferenceUpload(file);
    }
  }, [imageMode, onImageReferenceUpload, onVideoReferenceUpload, referenceRemaining]);
  const handlePickerUrls = useCallback((urls: string[]) => {
    const current = imageMode ? imageInput.assetUrls : videoReferenceUrls;
    const next = urls.filter((url) => !current.includes(url)).slice(0, Math.max(referenceRemaining, 0));
    if (!next.length) return;
    if (onAddImageReferenceUrl) onAddImageReferenceUrl(next, imageMode ? "image" : "video");
    else if (imageMode) onImageInputChange({ ...imageInput, assetUrls: [...imageInput.assetUrls, ...next].slice(0, referenceMax) });
  }, [imageInput, imageMode, onAddImageReferenceUrl, onImageInputChange, referenceMax, referenceRemaining, videoReferenceUrls]);
  const applySpec = (next: { aspect?: Aspect; duration?: Duration; resolution?: string }) => {
    const aspectNext = next.aspect ?? selectedAspect;
    const durationNext = next.duration ?? selectedDuration;
    const resolutionNext = next.resolution ?? selectedResolution;
    setOptionsTouched(true);
    if (next.aspect) onAspectChange(aspectNext as Aspect);
    if (next.duration) onDurationChange(durationNext as Duration);
    if (next.resolution) onResolutionChange?.(resolutionNext);
    if (!family) return;
    const channel = resolveFamilyChannel(catalog?.models ?? [], family, {
      aspect: aspectNext,
      duration: durationNext,
      resolution: resolutionNext
    }, model?.id);
    if (channel && channel !== model?.id) onModelChange(channel);
  };
  const applyVideoTemplateNow = useCallback((template: WorkspaceVideoTemplate) => {
    onVideoTypeChange?.(template.id);
    setAppliedTemplate(template);
    setOptionsTouched(true);
    // Clamp the template's default duration to what the current model can sell
    // (e.g. an 8s-only model) instead of writing an unsupported length.
    const requested = template.duration as Duration | undefined;
    let durationToApply: Duration | undefined = requested;
    if (requested != null) {
      if (durationRange) durationToApply = Math.min(durationRange.max, Math.max(durationRange.min, requested)) as Duration;
      else if (durationTiers.length) {
        durationToApply = (durationTiers.includes(requested)
          ? requested
          : durationTiers.reduce((best, item) => Math.abs(item - requested) < Math.abs(best - requested) ? item : best, durationTiers[0])) as Duration;
      } else durationToApply = undefined;
    }
    if (template.aspect || durationToApply) applySpec({ ...(template.aspect ? { aspect: template.aspect } : {}), ...(durationToApply ? { duration: durationToApply } : {}) });
    // A template is a starting point, not an append. Replacing keeps prompts
    // short and makes the click visibly change the composer.
    const next = template.prompt.slice(0, WORKSPACE_PROMPT_MAX_LENGTH);
    if (imageMode) onImageInputChange({ ...imageInput, prompt: next });
    else onPromptChange(next);
  }, [applySpec, durationRange, durationTiers, imageInput, imageMode, onImageInputChange, onPromptChange, onVideoTypeChange]);
  /**
   * Picker "From URL" result: add the imported product photo and draft the
   * product copy into the prompt so the customer only edits what they need.
   */
  const handleProductImported = useCallback((asset: ImportedProductAsset, title?: string, brief?: ConfirmedProductBrief) => {
    const url = asset.previewUrl;
    const block = [title?.trim(), brief?.description?.value?.trim()].filter(Boolean).join("\n");
    const mergePrompt = (current: string) => (block ? (current.trim() ? `${current.trim()}\n\n${block}` : block) : current).slice(0, WORKSPACE_PROMPT_MAX_LENGTH);
    if (imageMode) {
      const max = catalog?.imageReferenceMax ?? 4;
      const urls = url && !imageInput.assetUrls.includes(url) && imageInput.assetUrls.length < max
        ? [...imageInput.assetUrls, url].slice(0, max)
        : imageInput.assetUrls;
      onImageInputChange({ ...imageInput, assetUrls: urls, prompt: mergePrompt(imageInput.prompt) });
      return;
    }
    if (url && !videoReferenceUrls.includes(url) && referenceRemaining > 0) {
      if (onAddImageReferenceUrl) onAddImageReferenceUrl([url], "video");
    }
    onPromptChange(mergePrompt(prompt));
  }, [catalog?.imageReferenceMax, imageInput, imageMode, onAddImageReferenceUrl, onImageInputChange, onPromptChange, prompt, referenceRemaining, videoReferenceUrls]);

  const handleImageReferenceRemove = useCallback((index: number) => {
    onImageReferenceRemove(index);
    onImageInputChange({ ...imageInput, assetUrls: imageInput.assetUrls.filter((_, position) => position !== index) });
  }, [imageInput, onImageInputChange, onImageReferenceRemove]);
  const requestReferenceUpload = useCallback(() => {
    if (canUpload) setMediaPickerOpen(true);
  }, [canUpload]);
  const imageAspects = WORKSPACE_ASPECTS;
  const imageAspectOptions = imageAspects.map((value) => ({ value, label: value }));
  // AI Image 模型：与视频一样，客户看到的是"族"，服务端解析到具体通道。
  const imageModels = useMemo(() => catalog?.imageModels ?? [], [catalog?.imageModels]);
  const selectedImageModel = imageModels.find((item) => item.key === imageInput.modelId);
  // Output tiers the selected family really publishes (upstream image_settings).
  const imageResolutions = useMemo(() => selectedImageModel?.resolutions ?? [], [selectedImageModel]);
  const imageQualities = useMemo(() => selectedImageModel?.qualities ?? [], [selectedImageModel]);
  const selectedImageResolution = imageResolutions.find((value) => value.toLowerCase() === String(imageInput.resolution ?? "").trim().toLowerCase());
  const selectedImageQuality = imageQualities.find((value) => value.toLowerCase() === String(imageInput.quality ?? "").trim().toLowerCase());
  const imageModelOptions = imageModels.map((item) => ({
    value: item.key,
    label: item.displayName,
    disabled: !item.available,
    hint: item.available
      ? [item.credits !== undefined ? `From ${item.credits} ${item.credits === 1 ? "credit" : "credits"}` : undefined, item.subtitle].filter(Boolean).join(" · ") || undefined
      : "Unavailable",
    icon: <ModelLogo name={item.logo ?? item.displayName} size={18} />
  }));
  // The picker, the quote and the job must name the same channel: without an
  // explicit choice the composer selects the first available family instead of
  // leaving the server to auto-pick a different one.
  useEffect(() => {
    if (!imageMode) return;
    if (!imageModels.length) return;
    if (imageInput.modelId && imageModels.some((item) => item.key === imageInput.modelId)) return;
    const fallback = pickDefaultWorkspaceImageModel(imageModels);
    if (!fallback) return;
    onImageInputChange({ ...imageInput, modelId: fallback.key });
  }, [imageInput, imageMode, imageModels, onImageInputChange]);
  // Keep the submitted tier inside what the selected family publishes: fill the
  // upstream default when the picker changes, drop a tier the new family does
  // not sell. Without this the quote would reject a stale 4K from another model.
  useEffect(() => {
    if (!imageMode || !selectedImageModel) return;
    const nextResolution = imageResolutions.length
      ? selectedImageResolution ?? selectedImageModel.defaultResolution ?? imageResolutions[0]
      : undefined;
    const nextQuality = imageQualities.length
      ? selectedImageQuality ?? selectedImageModel.defaultQuality ?? imageQualities[0]
      : undefined;
    const resolutionChanged = (imageInput.resolution ?? undefined) !== nextResolution;
    const qualityChanged = (imageInput.quality ?? undefined) !== nextQuality;
    if (!resolutionChanged && !qualityChanged) return;
    const next = { ...imageInput };
    if (nextResolution) next.resolution = nextResolution;
    else delete next.resolution;
    if (nextQuality) next.quality = nextQuality;
    else delete next.quality;
    onImageInputChange(next);
  }, [imageInput, imageMode, imageQualities, imageResolutions, onImageInputChange, selectedImageModel, selectedImageQuality, selectedImageResolution]);
  const imageModelUnavailable = Boolean(selectedImageModel && !selectedImageModel.available);
  const noImageModel = imageMode && imageModels.length === 0;
  // Quick-start chips select the purpose only. The instruction is added by the
  // server from `toolId`, so the prompt box keeps the customer's own words.
  // Drafts written by the previous behaviour still start with the instruction;
  // `activeImagePreset` is kept as a fallback so those still highlight.
  const imageActivePreset = imageInput.toolId !== "custom"
    ? imageInput.toolId
    : activeImagePreset(imageInput.prompt);
  const applyImagePreset = (id: Exclude<WorkspaceImageTool, "custom">) => {
    onImageInputChange({ ...imageInput, toolId: imageInput.toolId === id ? "custom" : id });
  };
  const families = catalog?.familyPickerEnabled ? catalog.families ?? [] : [];
  const familyMode = Boolean(catalog?.familyPickerEnabled);
  const visibleFamilies = familyMode && families.some((item) => item.available) ? families.filter((item) => item.available) : families;
  const modelOptions = familyMode
    ? visibleFamilies.map((item) => ({
        value: item.key,
        label: item.displayName,
        disabled: !item.available,
        hint: item.available
          ? [item.subtitle, item.fromCredits !== undefined ? `From ${item.fromCredits} credits` : undefined].filter(Boolean).join(" · ")
          : "Unavailable",
        icon: <ModelLogo name={item.logo ?? item.displayName} size={18} />
      }))
    : (catalog?.models ?? []).map((item) => ({
        value: item.id,
        label: item.label || item.model,
        disabled: !item.available,
        hint: item.available ? undefined : "Not connected yet"
      }));
  /** 选族 → 解析到具体通道；选规格 → 保证当前通道支持该组合。 */
  const selectFamily = (familyKey: string) => {
    const target = families.find((item) => item.key === familyKey);
    if (!target) return;
    const channel = resolveFamilyChannel(catalog?.models ?? [], target, {
      aspect: selectedAspect,
      duration: selectedDuration,
      resolution: selectedResolution
    }, model?.id);
    if (channel) onModelChange(channel);
  };
  const aspectOptions = aspects.map((value) => ({ value, label: value }));
  const videoFileMax = model?.videoReferenceMax ?? 0;
  const audioFileMax = model?.audioReferenceMax ?? 0;
  const imageRefMax = catalog?.imageReferenceMax ?? 4;
  const importEnabled = !disabled && canUpload && (videoMode || imageMode);

  /** Route dropped or pasted files to the matching reference slot (photo / video / audio). */
  const importComposerFiles = useCallback((files: File[]) => {
    if (!importEnabled) return;
    for (const file of files) {
      const kind = fileKind(file);
      if (kind === "video") {
        if (videoMode && videoFileMax > 0 && onVideoFileUpload && videoReferenceFiles.length < videoFileMax) onVideoFileUpload(file);
      } else if (kind === "audio") {
        if (videoMode && audioFileMax > 0 && onAudioFileUpload && audioReferenceFiles.length < audioFileMax) onAudioFileUpload(file);
      } else if (kind === "image") {
        if (imageMode) { if (imageInput.assetUrls.length < imageRefMax) onImageReferenceUpload(file); }
        else if (videoMode && videoReferenceUrls.length < referenceLimit) onVideoReferenceUpload(file);
      }
    }
  }, [importEnabled, imageMode, videoMode, videoFileMax, audioFileMax, imageRefMax, referenceLimit, onVideoReferenceUpload, onVideoFileUpload, onAudioFileUpload, onImageReferenceUpload, videoReferenceFiles.length, audioReferenceFiles.length, imageInput.assetUrls.length, videoReferenceUrls.length]);
  const { active: promptDropActive, dropProps: promptDropProps } = useFileDropZone(importComposerFiles, !importEnabled);
  const optimizerHistoryButton = onViewLastOptimization && hasOptimizationResult ? (
    <button
      type="button"
      className={`${styles.optimizerHistoryButton} ${optimizationResultMatchesPrompt ? styles.optimizerHistoryButtonCurrent : ""}`}
      disabled={disabled || promptOptimizing}
      onClick={onViewLastOptimization}
      title={optimizationResultMatchesPrompt ? "Open the optimized prompt for this text without running it again" : "Open your last optimized prompt without running it again"}
      aria-label={optimizationResultMatchesPrompt ? "View optimized prompt" : "View last result"}
    >
      {optimizationResultMatchesPrompt ? <Check size={14} aria-hidden="true" /> : <History size={14} aria-hidden="true" />}
      <span>{optimizationResultMatchesPrompt ? "View optimized prompt" : "View last result"}</span>
      {optimizationHistoryCount > 1 ? <span className={styles.optimizerHistoryCount}>{optimizationHistoryCount}</span> : null}
    </button>
  ) : null;

  return <>
  <section className={styles.composer} aria-label="Create your next project">
    {showTabs && <div className={styles.tabs} role="tablist" aria-label="Creation tools">
      {tabs.map(({ id, icon: Icon }, index) => <button type="button" key={id} id={`home-tab-${index}`} role="tab" aria-selected={activeTab === id} aria-controls="home-composer-panel" tabIndex={activeTab === id ? 0 : -1} className={`${styles.tab} ${activeTab === id ? styles.activeTab : ""}`} onClick={() => onTabChange(id)} onKeyDown={(event) => {
        const offset = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!offset && event.key !== "Home" && event.key !== "End") return;
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + offset + tabs.length) % tabs.length;
        onTabChange(tabs[next].id);
        event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
      }}><Icon size={17} aria-hidden="true" /><span>{tabs[index].label}</span></button>)}
    </div>}
    <div id={showTabs ? "home-composer-panel" : undefined} role={showTabs ? "tabpanel" : undefined} aria-labelledby={showTabs ? `home-tab-${tabs.findIndex((item) => item.id === activeTab)}` : undefined}>
      {draftMode ? (
        <ol className={styles.guide} aria-label="How it works">
          <li className={`${styles.guideStep} ${promptValue.trim() ? styles.guideDone : ""} ${currentStep === 1 ? styles.guideCurrent : ""}`} title="Describe the product and the story"><span>1</span><span>{stepLabels?.[0] ?? "Describe"}</span></li>
          <li className={`${styles.guideStep} ${optionsTouched && promptValue.trim() ? styles.guideDone : ""} ${currentStep === 2 ? styles.guideCurrent : ""}`} title="Pick the model, ratio, duration and resolution"><span>2</span><span>{stepLabels?.[1] ?? "Set options"}</span></li>
          <li className={`${styles.guideStep} ${currentStep === 3 ? styles.guideCurrent : ""}`} title="Review the cost, then generate"><span>3</span><span>{stepLabels?.[2] ?? "Generate"}</span></li>
        </ol>
      ) : (
        <ol className={styles.guide} aria-label="How it works">
          <li className={`${styles.guideStep} ${draftMode || hasReference ? styles.guideDone : ""} ${currentStep === 1 ? styles.guideCurrent : ""}`} title={draftMode ? "Describe the product and the story" : "Add a product photo, import one from a URL, or pick a presenter"}><span>1</span><span>{stepLabels?.[0] ?? (draftMode ? "Describe" : "Add photos")}</span></li>
          <li className={`${styles.guideStep} ${hasMention ? styles.guideDone : ""} ${currentStep === 2 ? styles.guideCurrent : ""}`} title="Type @ in the prompt to place a photo"><span>2</span><span>{stepLabels?.[1] ?? "Mention with @"}</span></li>
          <li className={`${styles.guideStep} ${optionsTouched ? styles.guideDone : ""} ${currentStep === 3 ? styles.guideCurrent : ""}`} title="Pick the model, ratio, duration and resolution"><span>3</span><span>{stepLabels?.[2] ?? "Set options"}</span></li>
          <li className={`${styles.guideStep} ${currentStep === 4 ? styles.guideCurrent : ""}`} title="Review the cost, then generate"><span>4</span><span>{stepLabels?.[3] ?? "Generate"}</span></li>
        </ol>
      )}
      <div className={`${styles.promptField} ${imageMode ? styles.imagePromptField : ""} ${promptDropActive ? styles.dropActive : ""}`} {...promptDropProps}>
        <div className={styles.referenceRow}>
          {videoMode && <References kind="image" urls={videoReferenceUrls} pending={pendingReferences.filter((item) => item.kind === "image")} max={referenceLimit} disabled={disabled} canUpload={canUpload} onUpload={onVideoReferenceUpload} onRemove={handleVideoReferenceRemove} onMove={onVideoReferenceMove} cites={citeCounts} addLabel="Add media" limitLabel="Photo limit" onOpenPicker={openMediaPicker} onPreview={setImagePreview} extra={<>
            {hidePresenterButton ? null : <div className={styles.referenceUploadColumn}>
              {renderPresenterPickerTile("Choose an AI actor")}
              <span className={styles.referenceCount}>{presenter ? "On camera + voice" : "Optional"}</span>
              {presenter && onPresenterChange && <button type="button" className={styles.referenceRemoveLink} style={{ minHeight: 0, height: "auto", padding: 0, fontSize: 11, lineHeight: 1.2 }} onClick={() => onPresenterChange(null, null)}>Remove</button>}
            </div>}
            <div className={styles.referenceUploadColumn}>
              <button type="button" className={`${styles.upload} ${!canUpload || disabled ? styles.uploadDisabled : ""}`} disabled={disabled || !canUpload} onClick={onImportUrl} aria-haspopup="dialog" aria-label="Import a product page from a URL">
                <Link2 size={19} aria-hidden="true" />
                <span>Import URL</span>
              </button>
              <span className={styles.referenceCount}>Product page</span>
            </div>
          </>} />}
          {imageMode && <References kind="image" urls={imageInput.assetUrls} pending={pendingReferences.filter((item) => item.kind === "image")} max={catalog?.imageReferenceMax ?? 4} disabled={disabled} canUpload={canUpload} onUpload={onImageReferenceUpload} onRemove={handleImageReferenceRemove} onMove={onImageReferenceMove} cites={citeCounts} addLabel="Add media" limitLabel="Photo limit" onOpenPicker={openMediaPicker} onPreview={setImagePreview} extra={<>
            <div className={styles.referenceUploadColumn}>
              {renderPresenterPickerTile("Choose an AI presenter for this image")}
              <span className={styles.referenceCount}>{presenter ? "Added as reference" : "Optional"}</span>
            </div>
          </>} />}
        </div>
        {imageMode && <div className={styles.imagePresets} role="group" aria-label="Quick-start image presets">
          {IMAGE_PRESET_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={`${styles.imagePreset} ${imageActivePreset === chip.id ? styles.imagePresetActive : ""}`}
              aria-pressed={imageActivePreset === chip.id}
              disabled={disabled}
              onClick={() => applyImagePreset(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>}
        {imageMode && imageInput.toolId !== "custom" ? <p className={styles.imagePresetHint}>{IMAGE_PRESET_CHIPS.find((chip) => chip.id === imageInput.toolId)?.hint}</p> : null}
        {optimizedNotice && onUndoPromptOptimize && <div className={styles.optimizedNotice} role="status">
          <span>✨ Prompt optimized.</span>
          <button type="button" className={styles.optimizedUndo} onClick={onUndoPromptOptimize}>↩ Undo original</button>
        </div>}
        <MentionPrompt
          value={promptValue}
          scopeKey={activeTab}
          onChange={(next) => { if (imageMode) onImageInputChange({ ...imageInput, prompt: next.slice(0, WORKSPACE_PROMPT_MAX_LENGTH) }); else onPromptChange(next.slice(0, WORKSPACE_PROMPT_MAX_LENGTH)); }}
          references={mentionReferences}
          placeholder={placeholderOverride ?? (imageMode
            ? (imageInput.toolId !== "custom"
                ? "Add your own details (optional) — e.g. “hands holding the bottle, soft daylight, 3:4”."
                : "Describe the image you want. Type @ to place a photo you added — e.g. “@img1 on a marble counter, soft daylight, 3:4”.")
            : videoMode
              ? "Describe the shot. Type @ to place a photo you added — e.g. “@img1 on a wooden table, slow push-in, warm light”."
              : "Describe the product and the story in one or two sentences — the storyboard is written from this text.")}
          ariaLabel={imageMode ? "Describe your image idea" : "Describe your video idea"}
          maxLength={WORKSPACE_PROMPT_MAX_LENGTH}
          disabled={disabled}
          tall={imageMode}
          mentionEnabled={!draftMode}
          onRequestUpload={importEnabled ? requestReferenceUpload : undefined}
          onPasteFiles={(event) => {
            const files = takePasteFiles(event);
            if (!importEnabled || !files.length) return;
            event.preventDefault();
            importComposerFiles(files);
          }}
        />
        <span className={styles.characterCount}>{`${promptValue.length} / ${WORKSPACE_PROMPT_MAX_LENGTH}`}</span>
      </div>
      {/* 视频类型 / 图片广告工作流 + 优化：单独一行，紧跟提示词输入区。 */}
      {(videoMode || draftMode || imageMode) && <div className={styles.optimizerRow}>
        {(videoMode || draftMode) && (onOpenRecreate || recreateLabel || appliedTemplate) && <div className={styles.modeRow}>
          {onOpenRecreate && <button type="button" className={styles.modeButton} disabled={disabled} onClick={onOpenRecreate}><Sparkles size={14} aria-hidden="true" /><span>Recreate a hit</span></button>}
          {recreateLabel && <span className={styles.modeChip}>Recreating: {recreateLabel}<button type="button" onClick={onClearRecreate} aria-label="Clear recreated video">×</button></span>}
          {appliedTemplate && <span className={styles.modeChip}>Template: {appliedTemplate.title}<button type="button" onClick={() => setAppliedTemplate(null)} aria-label="Clear template">×</button></span>}
        </div>}
        {imageMode ? (
          <div className={styles.optimizerPanel}>
            {onImageAdWorkflowChange && <span className={styles.optimizerStyleControl}>
              <span className={styles.optimizerSkillLabel}>Ad workflow:</span>
              <WorkspaceSelect
                ariaLabel="Image ad workflow"
                disabled={disabled}
                value={selectedImageAdWorkflow.slug}
                options={STATIC_AD_WORKFLOWS.map((workflow) => ({ value: workflow.slug, label: workflow.title }))}
                onChange={(value) => onImageAdWorkflowChange(value)}
                bare
                buttonClassName={styles.optimizerSkill}
              />
            </span>}
            {optimizerHistoryButton}
            {onOptimizePrompt && <button type="button" className={styles.optimizerRun} disabled={disabled || promptOptimizing || !promptValue.trim()} onClick={() => onOptimizePrompt?.()} title="Improve the image prompt for the selected ad type" aria-label="Prompt optimization">
              {promptOptimizing ? <Loader2 size={14} className={styles.spin} aria-hidden="true" /> : <WandSparkles size={14} aria-hidden="true" />}
              <span>{promptOptimizing ? "Optimizing…" : "Prompt optimization"}</span>
            </button>}
          </div>
        ) : <>
        {/* Reference-mismatch banner temporarily hidden: the copy confused users. */}
        {(onVideoTypeChange || onOptimizePrompt) && <>
        {onVideoTypeChange && <button type="button" className={`${styles.setting} ${styles.templateButton}`} disabled={disabled} onClick={() => setTemplatePickerOpen(true)} aria-haspopup="dialog" title="Choose a video template with a ready prompt">
          <Film size={15} aria-hidden="true" /><span>Templates</span><LayoutGrid size={13} aria-hidden="true" />
        </button>}
        {onOptimizePrompt && <div className={styles.optimizerPanel}>
          {onPromptSkillChange && basePromptStyles.length > 0 && <span className={styles.optimizerStyleControl}>
            <span className={styles.optimizerSkillLabel}>Video style:</span>
            {basePromptStyles.length > 1 ? <WorkspaceSelect
              ariaLabel="Video style"
              disabled={disabled}
              value={selectedPromptStyleSlug}
              options={basePromptStyles.map((skill) => ({
                value: skill.slug,
                label: skill.title,
                hint: styleOptionHint(skill.slug, skill.summary),
                badge: promptPeopleBadge(skill.slug),
                card: true
              }))}
              onChange={(value) => onPromptSkillChange(value)}
              bare
              buttonClassName={styles.optimizerSkill}
              menuClassName={styles.optimizerStyleMenu}
            /> : <span className={styles.optimizerSkillName}>{basePromptStyles[0].title}</span>}
          </span>}
          {basePromptStyles.length > 0 && <button type="button" className={styles.optimizerGuideButton} disabled={disabled} onClick={() => setSkillGuideOpen(true)} aria-haspopup="dialog" aria-label="Open video style guide" title="Compare video styles, best uses and example prompts">
            <BookOpen size={14} aria-hidden="true" /><span>Style guide</span>
          </button>}
          {optimizerHistoryButton}
          <button type="button" className={styles.optimizerRun} disabled={disabled || promptOptimizing || !promptValue.trim()} onClick={() => onOptimizePrompt?.(!imageMode && selectedPromptStyleSlug === "higgsfield-ugc-review-local" ? reviewBrief : undefined)} title="Improve the prompt for the selected video style" aria-label="Prompt optimization">
            {promptOptimizing ? <Loader2 size={14} className={styles.spin} aria-hidden="true" /> : <WandSparkles size={14} aria-hidden="true" />}
            <span>{promptOptimizing ? "Optimizing…" : "Prompt optimization"}</span>
          </button>
        </div>}
        {selectedPeopleHint && <p className={styles.optimizerPeopleHint} role="note"><UserRound size={12} aria-hidden="true" /><span>{selectedPeopleHint}</span></p>}
        {!imageMode && selectedPromptStyleSlug === "higgsfield-ugc-review-local" && <div className={styles.reviewBrief} aria-label="Review details (optional)">
          <div className={styles.reviewBriefHead}><strong>Review details</strong><span>Optional structured brief — prevents contradictions before the prompt is written</span></div>
          <div className={styles.reviewBriefGrid}>
            <label className={styles.reviewBriefField}>
              <span>Use / eating</span>
              <select
                value={reviewBrief.usageMode}
                disabled={disabled || promptOptimizing}
                onChange={(event) => setReviewBrief((current) => ({ ...current, usageMode: event.target.value as ReviewBriefForm["usageMode"] }))}
              >
                <option value="not-shown">Not shown</option>
                <option value="shown">Show use / eating</option>
              </select>
            </label>
            {reviewBrief.usageMode === "shown" && <>
              <label className={styles.reviewBriefField}>
                <span>Where it comes from</span>
                <select
                  value={reviewBrief.usageSource}
                  disabled={disabled || promptOptimizing}
                  onChange={(event) => setReviewBrief((current) => ({ ...current, usageSource: event.target.value as ReviewBriefForm["usageSource"] }))}
                >
                  <option value="from-bottle">Open bottle/package on camera</option>
                  <option value="pre-placed">Already out on the table</option>
                </select>
              </label>
              <label className={styles.reviewBriefField}>
                <span>Use action time</span>
                <select
                  value={reviewBrief.usagePace}
                  disabled={disabled || promptOptimizing}
                  onChange={(event) => setReviewBrief((current) => ({ ...current, usagePace: event.target.value as ReviewBriefForm["usagePace"] }))}
                >
                  <option value="natural">Natural pace</option>
                  <option value="extra-time">Give each step extra time</option>
                </select>
              </label>
              <label className={`${styles.reviewBriefField} ${styles.reviewBriefWide}`}>
                <span>How is it used? (confirmed only)</span>
                <input
                  type="text"
                  value={reviewBrief.usageDetails}
                  maxLength={300}
                  disabled={disabled || promptOptimizing}
                  onChange={(event) => setReviewBrief((current) => ({ ...current, usageDetails: event.target.value }))}
                  placeholder="e.g. open the cap, take one tablet with water"
                />
              </label>
            </>}
            <label className={styles.reviewBriefField}>
              <span>Before / after</span>
              <select
                value={reviewBrief.beforeAfterMode}
                disabled={disabled || promptOptimizing}
                onChange={(event) => setReviewBrief((current) => ({ ...current, beforeAfterMode: event.target.value as ReviewBriefForm["beforeAfterMode"] }))}
              >
                <option value="none">Not requested</option>
                <option value="split-screen">Left / right split screen</option>
                <option value="sequential">Sequential before → after</option>
              </select>
            </label>
            {reviewBrief.beforeAfterMode !== "none" && <label className={`${styles.reviewBriefField} ${styles.reviewBriefWide}`}>
              <span>What should change? (confirmed only)</span>
              <input
                type="text"
                value={reviewBrief.beforeAfterDetails}
                maxLength={300}
                disabled={disabled || promptOptimizing}
                onChange={(event) => setReviewBrief((current) => ({ ...current, beforeAfterDetails: event.target.value }))}
                placeholder="e.g. same person, loose waistband after the routine"
              />
            </label>}
            <label className={styles.reviewBriefField}>
              <span>Reference images (@img3–@img5)</span>
              <select
                value={reviewBrief.referenceDisplay}
                disabled={disabled || promptOptimizing}
                onChange={(event) => setReviewBrief((current) => ({ ...current, referenceDisplay: event.target.value as ReviewBriefForm["referenceDisplay"] }))}
              >
                <option value="facts-only">Facts only — do not show</option>
                <option value="show-exact-cards">Show original images as cards</option>
              </select>
            </label>
            <label className={styles.reviewBriefField}>
              <span>After-use claim</span>
              <select
                value={reviewBrief.claimMode}
                disabled={disabled || promptOptimizing}
                onChange={(event) => setReviewBrief((current) => ({ ...current, claimMode: event.target.value as ReviewBriefForm["claimMode"] }))}
              >
                <option value="confirmed-facts">Confirmed product facts only</option>
                <option value="personal-feeling">Personal feeling only</option>
                <option value="none">No outcome claim</option>
              </select>
            </label>
            {reviewBrief.claimMode !== "none" && <label className={`${styles.reviewBriefField} ${styles.reviewBriefWide}`}>
              <span>{reviewBrief.claimMode === "personal-feeling" ? "Personal feeling wording" : "Confirmed claim wording"}</span>
              <input
                type="text"
                value={reviewBrief.claimDetails}
                maxLength={300}
                disabled={disabled || promptOptimizing}
                onChange={(event) => setReviewBrief((current) => ({ ...current, claimDetails: event.target.value }))}
                placeholder={reviewBrief.claimMode === "personal-feeling" ? "e.g. I feel steady and less snacky — my own impression" : "e.g. only facts explicitly shown on the label or product info"}
              />
            </label>}
          </div>
          <p className={styles.reviewBriefHint}>Natural lived-in UGC is always applied. Add real before/after or reference photos with Add photos and refer to them as @img1, @img2… Only include confirmed usage, ingredients and results; never invent a sealed bottle becoming a loose tablet without a shown source.</p>
        </div>}
        </>}
        </>}
      </div>}
      <div className={styles.footer}>
        <div className={styles.controls}>
        {imageMode ? <>
          <div className={`${styles.setting} ${styles.modelSetting}`}>{selectedImageModel && hasModelMark(selectedImageModel.logo ?? selectedImageModel.displayName) ? <ModelLogo name={selectedImageModel.logo ?? selectedImageModel.displayName} size={18} /> : <Sparkles size={15} aria-hidden="true" />}<WorkspaceSelect
            ariaLabel="Image model"
            disabled={disabled || !imageModels.length}
            value={selectedImageModel?.key ?? ""}
            options={imageModelOptions}
            onChange={(value) => onImageInputChange({ ...imageInput, modelId: value })}
            bare
            buttonClassName={`${styles.settingSelect} ${styles.modelSelect}`}
            placeholder="No model connected"
          /><span className={`${styles.modelDot} ${selectedImageModel?.available ? "" : styles.unavailable}`} aria-label={selectedImageModel?.available ? "Model available" : "Model unavailable"} /></div>
          <div className={styles.setting}><Ratio size={15} aria-hidden="true" /><span>Ratio</span><WorkspaceSelect
            ariaLabel="Image aspect ratio"
            disabled={disabled || !imageAspects.length}
            value={imageInput.aspect}
            options={imageAspectOptions}
            onChange={(value) => onImageInputChange({ ...imageInput, aspect: value as Aspect })}
            bare
            buttonClassName={styles.settingSelect}
          /></div>
          {imageResolutions.length > 0 && <div className={styles.setting}><Monitor size={15} aria-hidden="true" /><span>Resolution</span><WorkspaceSelect
            ariaLabel="Image resolution"
            disabled={disabled || !imageResolutions.length}
            value={selectedImageResolution ?? imageResolutions[0]}
            options={imageResolutions.map((value) => ({ value, label: value }))}
            onChange={(value) => onImageInputChange({ ...imageInput, resolution: value })}
            bare
            buttonClassName={styles.settingSelect}
          /></div>}
          {imageQualities.length > 0 && <div className={styles.setting}><Sparkles size={15} aria-hidden="true" /><span>Quality</span><WorkspaceSelect
            ariaLabel="Image quality"
            disabled={disabled || !imageQualities.length}
            value={selectedImageQuality ?? imageQualities[0]}
            options={imageQualities.map((value) => ({ value, label: value }))}
            onChange={(value) => onImageInputChange({ ...imageInput, quality: value })}
            bare
            buttonClassName={styles.settingSelect}
          /></div>}
        </> : <>
          <div className={`${styles.setting} ${styles.modelSetting}`}>{familyMode && hasModelMark(family?.logo ?? family?.displayName) ? <ModelLogo name={family?.logo ?? family?.displayName} size={18} /> : <Sparkles size={15} aria-hidden="true" />}<WorkspaceSelect
            ariaLabel="Video model"
            disabled={disabled || !catalog?.models.length}
            value={familyMode ? family?.key ?? "" : model?.id ?? ""}
            options={modelOptions}
            onChange={(value) => { setOptionsTouched(true); (familyMode ? selectFamily : onModelChange)(value); }}
            bare
            buttonClassName={`${styles.settingSelect} ${styles.modelSelect}`}
            placeholder="No model connected"
          /><span className={`${styles.modelDot} ${model?.available ? "" : styles.unavailable}`} aria-label={model?.available ? "Model available" : "Model unavailable"} /></div>
          <div className={styles.setting}><Ratio size={15} aria-hidden="true" /><WorkspaceSelect
            ariaLabel="Video aspect ratio"
            disabled={disabled || !aspects.length}
            value={selectedAspect ?? ""}
            options={aspectOptions}
            onChange={(value) => applySpec({ aspect: value as Aspect })}
            bare
            buttonClassName={styles.settingSelect}
            placeholder="Unavailable"
          /></div>
          {/* One duration dropdown everywhere: per-second families list their
              whole seconds, tier families list their published tiers. */}
          <div className={`${styles.setting} ${styles.durationSetting}`}><Timer size={15} aria-hidden="true" /><DurationSelect
            value={selectedDuration ?? durationLower}
            min={durationLower}
            max={durationUpper}
            tiers={durationTiers.length ? durationTiers : undefined}
            disabled={disabled || !model?.available || (!durationRange && !durationTiers.length)}
            onChange={(seconds) => setDurationSeconds(seconds)}
            ariaLabel="Video duration in seconds"
          /></div>
          {onResolutionChange && resolutions.length > 0 && <div className={styles.setting}><Monitor size={15} aria-hidden="true" /><WorkspaceSelect
            ariaLabel="Video resolution"
            disabled={disabled || !resolutions.length}
            value={selectedResolution ?? ""}
            options={resolutions.map((value: string) => ({ value, label: value }))}
            onChange={(value) => applySpec({ resolution: value })}
            bare
            buttonClassName={styles.settingSelect}
            placeholder="Unavailable"
          /></div>}
        </>}
        </div>
        <div className={styles.footerActions}>
          <span className={styles.footerNote} role="status">{tooManyReferences
            ? `Remove photos to fit this model's ${referenceLimit}-photo limit.`
            : videoMode && missingReference && canUpload
              ? "Step 1 · Add a photo to start."
              : videoMode && !validVideo
                ? "Choose an available model for these settings."
                : imageMode && noImageModel
                  ? "Image generation isn't available right now."
                  : imageMode && imageModelUnavailable
                    ? "This model can't generate images right now. Choose another one."
                    : !hasMention && hasReference
                      ? "Step 2 · Type @ in the prompt to place your photo (optional)."
                      : (draftMode ? currentStep === 3 : currentStep === 4)
                        ? `Step ${draftMode ? 3 : 4} · Review the cost, then generate.`
                        : ""}</span>
          {!imageMode && creditsNote && <span className={styles.footerNote} role="status">{creditsNote}</span>}
          {imageMode && imageCreditsNote && <span className={styles.footerNote} role="status">{imageCreditsNote}</span>}
          {!canUpload && (videoMode || imageMode) && loginHref && <a className={styles.loginLink} href={loginHref} onClick={(event) => {
            if (!onLogin || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onLogin();
          }}>Log in to add photos and generate</a>}
          <button type="button" className={`${styles.continue} ${styles.continueWithLabel}`} aria-label={imageMode ? onImageGenerate ? imageGenerateLabel : "Generate" : "Generate"} title={imageMode && onImageGenerate ? imageGenerateLabel : undefined} disabled={!canContinue} onClick={() => { const continuationLookId = presenter && presenterLook && !presenterLook.isDefault ? presenterLook.lookId : undefined; return imageMode && onImageGenerate ? onImageGenerate() : onContinue(activeTab, { ...(model ? { modelId: model.id } : {}), aspect: selectedAspect ?? aspect, duration: selectedDuration ?? duration, ...(selectedResolution ? { resolution: selectedResolution } : {}), ...(presenterId ? { actorId: presenterId } : {}), ...(continuationLookId ? { actorLookId: continuationLookId } : {}) }); }}><span>{imageMode && onImageGenerate ? imageGenerateLabel : draftMode ? "Generate video" : "Generate"}</span><ArrowRight size={18} aria-hidden="true" /></button>
        </div>
      </div>
    </div>

      <MediaPicker
        open={mediaPickerOpen}
        mode={imageMode ? "image" : "video"}
        remaining={referenceRemaining}
        siteId={siteId}
        customerId={customerId}
        csrfToken={csrfToken}
        loginHref={loginHref}
        busy={disabled}
        videoUrls={videoReferenceFiles}
        audioUrls={audioReferenceFiles}
        videoMax={model?.videoReferenceMax ?? 0}
        audioMax={model?.audioReferenceMax ?? 0}
        onVideoUpload={(file) => onVideoFileUpload?.(file)}
        onAudioUpload={(file) => onAudioFileUpload?.(file)}
        onVideoRemove={(index) => onVideoFileRemove?.(index)}
        onAudioRemove={(index) => onAudioFileRemove?.(index)}
        onClose={() => setMediaPickerOpen(false)}
        onUploadFiles={handlePickerUpload}
        onPickUrls={handlePickerUrls}
        onPickLabels={(labels) => setReferenceNames((current) => ({ ...current, ...labels }))}
      />
      <PresenterPicker
        open={presenterPickerOpen}
        actors={actors}
        selectedId={presenterId}
        selectedLookId={presenterLookId}
        onClose={() => setPresenterPickerOpen(false)}
        onSelect={(actor, look) => {
          onPresenterChange?.(actor, look ?? null);
          // Image generation has no voice track: the presenter contributes the
          // selected scene portrait as a reference photo, so add/remove it with the selection.
          if (imageMode) {
            const previousPortrait = presenter ? resolveActorLookImage(presenter, presenterLookId) : undefined;
            const nextPortrait = actor ? resolveActorLookImage(actor, look?.lookId) : undefined;
            const nextUrls = imageInput.assetUrls.filter((url) => url !== previousPortrait && url !== nextPortrait);
            onImageInputChange({ ...imageInput, assetUrls: nextPortrait ? [nextPortrait, ...nextUrls] : nextUrls });
          }
          setPresenterPickerOpen(false);
        }}
      />
      <VideoTemplatePicker
        open={templatePickerOpen}
        siteId={siteId}
        currentPrompt={promptValue}
        onClose={() => setTemplatePickerOpen(false)}
        onSelect={(template) => { applyVideoTemplateNow(template); setTemplatePickerOpen(false); }}
      />
      {skillGuideOpen && basePromptStyles.length > 0 && (
        <PromptSkillGuideDialog
          skills={basePromptStyles}
          initialSlug={selectedPromptStyleSlug}
          onClose={closeSkillGuide}
        />
      )}
    </section>
    {imagePreview && <div className={styles.imagePreviewOverlay} role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setImagePreview(null); }}>
      <div className={styles.imagePreviewDialog} role="dialog" aria-modal="true" aria-label={imagePreview.alt || "Image preview"}>
        <button type="button" className={styles.imagePreviewClose} onClick={() => setImagePreview(null)} aria-label="Close image preview" autoFocus><X size={20} /></button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.imagePreviewImage} src={imagePreview.src} alt={imagePreview.alt} />
        {imagePreview.alt ? <p className={styles.imagePreviewCaption}>{imagePreview.alt}</p> : null}
      </div>
    </div>}
  </>;
  }
