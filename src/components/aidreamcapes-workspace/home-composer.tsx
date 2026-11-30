"use client";

import { ArrowRight, BookOpen, Film, ImageIcon, Loader2, Monitor, Music, Ratio, Sparkles, Timer, Upload, Video, WandSparkles, X } from "lucide-react";
import { useCallback } from "react";
import { familyForChannel, resolveFamilyChannel } from "@/lib/aidreamcapes-workspace/families";
import { ModelLogo } from "@/components/model-logo";
import type { TaskInput, WorkspaceCatalog } from "@/lib/aidreamcapes-workspace/types";
import { WORKSPACE_PROMPT_MAX_LENGTH } from "@/lib/aidreamcapes-workspace/types";
import { WAN30_VIDEO_TYPES } from "@/lib/wan30-video-prompt-types";
import type { WorkspaceImageTool } from "./image-tool-picker";
import { WORKSPACE_ASPECTS } from "@/lib/aidreamcapes-workspace/catalogs";
import { fileKind, reorderHandlers, takePasteFiles, useFileDropZone, type FileKind } from "./file-dnd";
import { WorkspaceSelect } from "./workspace-select";
import styles from "./home-composer.module.css";

export type HomeComposerTab = "AI Video Agent" | "AI Video" | "AI Image";
type Aspect = TaskInput["options"]["aspect"];
type Duration = TaskInput["options"]["duration"];
export type HomeComposerImageInput = { prompt: string; assetUrls: string[]; aspect: Aspect; toolId: WorkspaceImageTool };
export type HomeComposerVideoSelection = { modelId?: string; aspect: Aspect; duration: Duration; resolution?: string };

export interface HomeComposerProps {
  tab: string;
  showTabs?: boolean;
  onTabChange: (tab: HomeComposerTab) => void;
  prompt: string;
  onPromptChange: (prompt: string) => void;
  catalog?: WorkspaceCatalog;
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
  onImageGenerate?: () => void;
  imageGenerateDisabled?: boolean;
  imageGenerateLabel?: string;
  onContinue: (tab: HomeComposerTab, video: HomeComposerVideoSelection) => void;
  /** 视频类型（Wan3.0 优化器的工作类型），仅在视频作曲家显示。 */
  videoTypeId?: string;
  onVideoTypeChange?: (videoTypeId: string) => void;
  /** 提示词优化 skill（管理员维护的技能文件）；多于一课时显示选择器。 */
  promptSkills?: { slug: string; title: string; summary: string; isDefault: boolean }[];
  promptSkillSlug?: string;
  onPromptSkillChange?: (slug: string) => void;
  /** 用 Wan3.0 skill 优化当前提示词；缺省时隐藏优化按钮。 */
  onOptimizePrompt?: () => void;
  promptOptimizing?: boolean;
  /** 当前模型+参数组合的积分预估文案（由父组件请求报价接口后传入）。 */
  creditsNote?: string;
  onLogin?: () => void;
  disabled?: boolean;
  canUpload?: boolean;
  loginHref?: string;
}

const tabs: { id: HomeComposerTab; label: string; icon: typeof Video }[] = [
  { id: "AI Video Agent", label: "Text to Video", icon: WandSparkles }, { id: "AI Video", label: "AI Video", icon: Video }, { id: "AI Image", label: "AI Image", icon: ImageIcon },
];
const imageStyles: { id: WorkspaceImageTool; label: string }[] = [
  { id: "custom", label: "Custom image" }, { id: "white-background", label: "White background" },
  { id: "change-background", label: "Change background" }, { id: "lifestyle-photos", label: "Lifestyle photo" },
  { id: "model-photos", label: "Model photo" },
];

/** Keep displayed settings and submitted settings inside the selected model's capabilities. */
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
  const selectedAspect = aspects.includes(aspect) ? aspect : aspects[0];
  const selectedDuration = durations.some((item) => item.value === duration) ? duration : durations[0]?.value;
  const selectedResolution = resolution && resolutions.includes(resolution) ? resolution : resolutions[0];
  return { model, family, aspects, durations, resolutions, selectedAspect, selectedDuration, selectedResolution };
}

function referenceMediaName(url: string, fallback: string): string {
  try {
    const name = decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() || "");
    return /\.[a-z0-9]{2,4}$/i.test(name) ? name : fallback;
  } catch { return fallback; }
}

function References({ urls, max, disabled, canUpload, onUpload, onRemove, onMove, kind, accept = "image/*", addLabel = "Add photo", limitLabel = "Photo limit", countNoun = "photos" }: {
  urls: string[]; max: number; disabled: boolean; canUpload: boolean;
  onUpload: (file: File) => void; onRemove: (index: number) => void; onMove?: (from: number, to: number) => void; kind: "video" | "image" | "audio";
  accept?: string; addLabel?: string; limitLabel?: string; countNoun?: string;
}) {
  const dropKind: FileKind = accept.startsWith("audio") ? "audio" : accept.startsWith("video") ? "video" : "image";
  const kindLabel = kind === "video" ? "Video" : kind === "audio" ? "Audio" : "Image";
  const { active: dropActive, dropProps } = useFileDropZone((files) => {
    for (const file of files) {
      if (urls.length >= max) break;
      if (fileKind(file) === dropKind) onUpload(file);
    }
  }, disabled || !canUpload);
  return <div className={styles.references}>
    <div className={`${styles.referenceStrip} ${dropActive ? styles.stripActive : ""}`} {...dropProps}>
      <div className={styles.referenceUploadColumn}>
        {urls.length < max ? <label className={`${styles.upload} ${!canUpload || disabled ? styles.uploadDisabled : ""}`}>
          <Upload size={19} aria-hidden="true" /><span>{addLabel}</span>
          <input type="file" accept={accept} aria-label={`Upload ${addLabel.toLowerCase()} reference`} disabled={disabled || !canUpload} onChange={(event) => {
            const file = event.target.files?.[0]; event.target.value = ""; if (file) onUpload(file);
          }} />
        </label> : <div className={`${styles.upload} ${styles.uploadFull}`} aria-hidden="true"><ImageIcon size={19} /><span>{limitLabel}</span></div>}
        <span className={styles.referenceCount} aria-label={`${kindLabel} references: ${urls.length} of ${max}`}>{`${urls.length} / ${max} ${countNoun}`}</span>
      </div>
      {urls.map((url, index) => <div key={`${url}-${index}`} className={`${styles.thumbnail} ${kind === "audio" ? styles.audioThumb : ""}`} {...(onMove && !disabled ? reorderHandlers(index, disabled, onMove) : {})}>
        {kind === "audio" ? <div className={styles.audioBody}>
          <span className={styles.audioName} title={referenceMediaName(url, `Audio ${index + 1}`)}><Music size={11} aria-hidden="true" /><span>{referenceMediaName(url, `Audio ${index + 1}`)}</span></span>
          {/* Customer assets may use private authenticated URLs. */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio controls preload="none" src={url} aria-label={`${kindLabel} reference ${index + 1}`} />
        </div> : kind === "video" ? <>
          {/* Customer assets may use private authenticated URLs. */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video src={url} preload="metadata" muted playsInline tabIndex={-1} aria-label={`${kindLabel} reference ${index + 1}`} />
        </> : <>
          {/* Customer assets may use private authenticated URLs. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`${kindLabel} reference ${index + 1}`} decoding="async" loading="lazy" />
        </>}
        <button type="button" className={styles.remove} disabled={disabled} onClick={() => onRemove(index)} aria-label={`Remove ${kind} reference ${index + 1}`}><X size={13} /></button>
      </div>)}
    </div>
  </div>;
}

export function HomeComposer({ tab, showTabs = true, onTabChange, prompt, onPromptChange, catalog, modelId, onModelChange, aspect, onAspectChange, duration, onDurationChange, resolution, onResolutionChange, videoReferenceUrls, onVideoReferenceUpload, onVideoReferenceRemove, onVideoReferenceMove, videoReferenceFiles = [], onVideoFileUpload, onVideoFileRemove, onVideoFileMove, audioReferenceFiles = [], onAudioFileUpload, onAudioFileRemove, onAudioFileMove, imageInput, onImageInputChange, onImageReferenceUpload, onImageReferenceRemove, onImageReferenceMove, onImageGenerate, imageGenerateDisabled = false, imageGenerateLabel = "Generate image", onContinue, videoTypeId, onVideoTypeChange, promptSkills = [], promptSkillSlug = "", onPromptSkillChange, onOptimizePrompt, promptOptimizing = false, creditsNote, onLogin, disabled = false, canUpload = false, loginHref }: HomeComposerProps) {
  const activeTab: HomeComposerTab = tab === "AI Video" || tab === "AI Image" ? tab : "AI Video Agent";
  const imageMode = activeTab === "AI Image";
  const videoMode = activeTab === "AI Video";
  const draftMode = activeTab === "AI Video Agent";
  const { model, family, aspects, durations, resolutions, selectedAspect, selectedDuration, selectedResolution } = homeComposerVideoOptions(catalog, modelId, aspect, duration, resolution);
  const referenceLimit = model?.referenceImageMax ?? (model?.multiReference ? 4 : 1);
  const validVideo = Boolean(model?.available && selectedAspect && selectedDuration);
  const tooManyReferences = videoMode && videoReferenceUrls.length > referenceLimit;
  const missingReference = videoMode && !videoReferenceUrls.length;
  const canContinue = !disabled && !(imageMode && onImageGenerate && imageGenerateDisabled) && (imageMode || draftMode || validVideo) && !tooManyReferences && !missingReference;
  const promptValue = imageMode ? imageInput.prompt : prompt;
  const imageAspects = WORKSPACE_ASPECTS;
  const imageStyleOptions = imageStyles.map((style) => ({ value: style.id, label: style.label }));
  const imageAspectOptions = imageAspects.map((value) => ({ value, label: value }));
  const families = catalog?.familyPickerEnabled ? catalog.families ?? [] : [];
  const familyMode = Boolean(catalog?.familyPickerEnabled);
  const modelOptions = familyMode
    ? families.map((item) => ({
        value: item.key,
        label: item.displayName,
        disabled: !item.available,
        hint: item.available
          ? [item.subtitle, item.fromCredits !== undefined ? `From ${item.fromCredits} credits` : undefined].filter(Boolean).join(" · ")
          : "Unavailable",
        icon: <ModelLogo name={item.logo} size={18} />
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
  const applySpec = (next: { aspect?: Aspect; duration?: Duration; resolution?: string }) => {
    const aspectNext = next.aspect ?? selectedAspect;
    const durationNext = next.duration ?? selectedDuration;
    const resolutionNext = next.resolution ?? selectedResolution;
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
  const aspectOptions = aspects.map((value) => ({ value, label: value }));
  const durationOptions = durations.map((item) => ({ value: String(item.value), label: item.label }));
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

  return <section className={styles.composer} aria-label="Create your next project">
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
      <div className={`${styles.promptField} ${imageMode ? styles.imagePromptField : ""} ${promptDropActive ? styles.dropActive : ""}`} {...promptDropProps}>
        <div className={styles.referenceRow}>
          {videoMode && <References kind="image" urls={videoReferenceUrls} max={referenceLimit} disabled={disabled} canUpload={canUpload} onUpload={onVideoReferenceUpload} onRemove={onVideoReferenceRemove} onMove={onVideoReferenceMove} />}
          {videoMode && (model?.videoReferenceMax ?? 0) > 0 && onVideoFileUpload && onVideoFileRemove && <References kind="video" urls={videoReferenceFiles} max={model!.videoReferenceMax} disabled={disabled} canUpload={canUpload} onUpload={onVideoFileUpload} onRemove={onVideoFileRemove} onMove={onVideoFileMove} accept="video/mp4,video/quicktime,video/webm" addLabel="Add video" limitLabel="Video limit" countNoun="videos" />}
          {videoMode && (model?.audioReferenceMax ?? 0) > 0 && onAudioFileUpload && onAudioFileRemove && <References kind="audio" urls={audioReferenceFiles} max={model!.audioReferenceMax} disabled={disabled} canUpload={canUpload} onUpload={onAudioFileUpload} onRemove={onAudioFileRemove} onMove={onAudioFileMove} accept="audio/*" addLabel="Add audio" limitLabel="Audio limit" countNoun="audio files" />}
          {imageMode && <References kind="image" urls={imageInput.assetUrls} max={catalog?.imageReferenceMax ?? 4} disabled={disabled} canUpload={canUpload} onUpload={onImageReferenceUpload} onRemove={onImageReferenceRemove} onMove={onImageReferenceMove} />}
        </div>
        <textarea value={promptValue} disabled={disabled} onChange={(event) => { if (imageMode) onImageInputChange({ ...imageInput, prompt: event.target.value.slice(0, WORKSPACE_PROMPT_MAX_LENGTH) }); else onPromptChange(event.target.value); }} onPaste={(event) => {
          const files = takePasteFiles(event);
          if (!importEnabled || !files.length) return;
          event.preventDefault();
          importComposerFiles(files);
        }} placeholder={imageMode ? "Describe the product image you want to create…" : videoMode ? "Describe your video idea…" : "Describe your product and the story you want to tell…"} aria-label={imageMode ? "Describe your image idea" : "Describe your video idea"} maxLength={WORKSPACE_PROMPT_MAX_LENGTH} />
        <span className={styles.characterCount}>{`${promptValue.length} / ${WORKSPACE_PROMPT_MAX_LENGTH}`}</span>
      </div>
      {/* 视频类型 + 优化 skill + Wan3.0 优化：单独一行，紧跟提示词输入区。 */}
      {(videoMode || draftMode) && (onVideoTypeChange || onOptimizePrompt) && <div className={styles.optimizerRow}>
        {onVideoTypeChange && <div className={styles.setting}><Film size={15} aria-hidden="true" /><span>Type</span><WorkspaceSelect
          ariaLabel="Video type"
          disabled={disabled}
          value={videoTypeId ?? "general"}
          options={WAN30_VIDEO_TYPES.map((type) => ({ value: type.id, label: type.label }))}
          onChange={(value) => onVideoTypeChange(value)}
          bare
          buttonClassName={styles.settingSelect}
        /></div>}
        {onOptimizePrompt && promptSkills.length > 1 && onPromptSkillChange && <div className={styles.setting}><BookOpen size={15} aria-hidden="true" /><span>Skill</span><WorkspaceSelect
          ariaLabel="Optimization skill"
          disabled={disabled}
          value={promptSkillSlug || promptSkills.find((skill) => skill.isDefault)?.slug || promptSkills[0].slug}
          options={promptSkills.map((skill) => ({ value: skill.slug, label: skill.title }))}
          onChange={(value) => onPromptSkillChange(value)}
          bare
          buttonClassName={styles.settingSelect}
        /></div>}
        {onOptimizePrompt && <button type="button" className={styles.controlButton} disabled={disabled || promptOptimizing || !promptValue.trim()} onClick={onOptimizePrompt} title="Optimize this prompt with the selected skill" aria-label="Optimize prompt">
          {promptOptimizing ? <Loader2 size={14} className={styles.spin} aria-hidden="true" /> : <WandSparkles size={14} aria-hidden="true" />}
          <span>{promptOptimizing ? "Optimizing…" : "Optimize"}</span>
        </button>}
      </div>}
      <div className={styles.footer}>
        <div className={styles.controls}>
        {imageMode ? <>
          <div className={styles.setting}><ImageIcon size={15} aria-hidden="true" /><span>Style</span><WorkspaceSelect
            ariaLabel="Image style"
            disabled={disabled}
            value={imageInput.toolId}
            options={imageStyleOptions}
            onChange={(value) => onImageInputChange({ ...imageInput, toolId: value as WorkspaceImageTool })}
            bare
            buttonClassName={styles.settingSelect}
          /></div>
          <div className={styles.setting}><Ratio size={15} aria-hidden="true" /><span>Ratio</span><WorkspaceSelect
            ariaLabel="Image aspect ratio"
            disabled={disabled || !imageAspects.length}
            value={imageInput.aspect}
            options={imageAspectOptions}
            onChange={(value) => onImageInputChange({ ...imageInput, aspect: value as Aspect })}
            bare
            buttonClassName={styles.settingSelect}
          /></div>
        </> : <>
          <div className={`${styles.setting} ${styles.modelSetting}`}>{familyMode && family?.logo ? <ModelLogo name={family.logo} size={18} /> : <Sparkles size={15} aria-hidden="true" />}<WorkspaceSelect
            ariaLabel="Video model"
            disabled={disabled || !catalog?.models.length}
            value={familyMode ? family?.key ?? "" : model?.id ?? ""}
            options={modelOptions}
            onChange={familyMode ? selectFamily : onModelChange}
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
          <div className={styles.setting}><Timer size={15} aria-hidden="true" /><WorkspaceSelect
            ariaLabel="Video duration"
            disabled={disabled || !durations.length}
            value={selectedDuration != null ? String(selectedDuration) : ""}
            options={durationOptions}
            onChange={(value) => applySpec({ duration: Number(value) as Duration })}
            bare
            buttonClassName={styles.settingSelect}
            placeholder="Unavailable"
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
          {tooManyReferences && <span className={styles.footerNote} role="status">{`Remove photos to fit this model's ${referenceLimit}-photo limit.`}</span>}
          {videoMode && missingReference && <span className={styles.footerNote} role="status">Add a reference photo to start.</span>}
          {videoMode && !validVideo && <span className={styles.footerNote} role="status">Choose an available model.</span>}
          {!imageMode && creditsNote && <span className={styles.footerNote} role="status">{creditsNote}</span>}
          {!canUpload && (videoMode || imageMode) && loginHref && <a className={styles.loginLink} href={loginHref} onClick={(event) => {
            if (!onLogin || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onLogin();
          }}>Log in to add photos</a>}
          <button type="button" className={`${styles.continue} ${styles.continueWithLabel}`} aria-label={imageMode ? onImageGenerate ? imageGenerateLabel : "Continue to image" : draftMode ? "Start video draft" : "Continue to video"} title={imageMode && onImageGenerate ? imageGenerateLabel : undefined} disabled={!canContinue} onClick={() => imageMode && onImageGenerate ? onImageGenerate() : onContinue(activeTab, { ...(model ? { modelId: model.id } : {}), aspect: selectedAspect ?? aspect, duration: selectedDuration ?? duration, ...(selectedResolution ? { resolution: selectedResolution } : {}) })}><span>{imageMode && onImageGenerate ? imageGenerateLabel : draftMode ? "Generate video" : "Generate"}</span><ArrowRight size={18} aria-hidden="true" /></button>
        </div>
      </div>
    </div>
  </section>;
}
