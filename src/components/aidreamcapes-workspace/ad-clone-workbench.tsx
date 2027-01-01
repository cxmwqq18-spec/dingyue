"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, LayoutGrid, Link2, Loader2, Monitor, Ratio, Sparkles, Timer, UserRound, X } from "lucide-react";
import { customerFetch, customerJsonHeaders, csrfHeader } from "@/lib/client-csrf";
import { resolveFamilyChannel } from "@/lib/aidreamcapes-workspace/families";
import { resolveActorLookImage } from "@/lib/aidreamcapes-workspace/actor-looks";
import { prepareCustomerImageUploadFile } from "@/lib/client-image-upload";
import { ModelLogo, hasModelMark } from "@/components/model-logo";
import { deriveTaskStatus, taskStatusInFlight } from "@/lib/aidreamcapes-workspace/task-status";
import { videoProviderFailureMessageFromError } from "@/lib/video-provider-policy";
import { adCloneAssetIdFromUrl, adCloneSnapshotFromTask, isAdCloneTask, type AdClonePrefill } from "@/lib/aidreamcapes-workspace/ad-clone-task";
import type {
  ActorAsset,
  ActorLook,
  SceneId,
  TaskInput,
  VideoAspect,
  WorkspaceCatalog,
  WorkspaceModelFamily,
  WorkspaceTask
} from "@/lib/aidreamcapes-workspace/types";
import { MediaPicker } from "./media-picker";
import { MentionPrompt, type MentionReference } from "./mention-prompt";
import { PresenterPicker } from "./presenter-picker";
import { ProductUrlImport } from "./product-url-import";
import { WorkspaceSelect, type WorkspaceSelectOption } from "./workspace-select";
import styles from "./ad-clone-workbench.module.css";

export type AdCloneWorkbenchProps = {
  siteId: string;
  customerId?: string;
  csrfToken?: string;
  loginHref: string;
  onOpenTask?: (taskId: string) => void;
  /** Navigate to the existing Subtitle Studio for burned-in captions/copy. */
  onOpenSubtitles?: (taskId?: string) => void;
  /** Kept for compatibility with existing workspace callers; remix uses its own prompt. */
  onRemakeStructure?: (structurePrompt: string) => void;
  /** Prefill from a Library task so reuse stays in Ad Clone. */
  prefill?: AdClonePrefill | null;
  onPrefillConsumed?: () => void;
};

const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_IMAGE_BYTES = 32 * 1024 * 1024;
const MAX_REFERENCE_SECONDS = 30;
const MAX_IMAGES = 12;
const MAX_SEGMENTS = 8;
const VIDEO_TYPES = /^(video\/mp4|video\/quicktime|video\/webm)$/i;
const IMAGE_TYPES = /^(image\/jpeg|image\/png|image\/webp)$/i;

const QUICK_EDITS: { label: string; snippet: string }[] = [
  { label: "Swap the product", snippet: "Replace the product shown in the reference video from 0-5s with the product in @img1. Keep the same camera movement, timing, lighting and background." },
  { label: "Swap the presenter", snippet: "Replace the presenter throughout the video with the person in @img1. Preserve the original performance, timing, lip movement and camera work." },
  { label: "Change on-screen text", snippet: "Replace every on-screen text and caption with \"YOUR TEXT HERE\". Match the original placement, timing, font weight and motion." },
  { label: "Change the language", snippet: "Keep the visuals identical to the reference video and change all spoken audio and on-screen text to English." },
  { label: "Change the background", snippet: "Replace the background with a bright modern studio while keeping the subject, motion, timing and camera framing unchanged." },
  { label: "Change the ending", snippet: "From 10s to the end, replace the closing shot with @img1 shown in a clean close-up with a short call to action." }
];

const QUOTE_STALE_ERROR = "quote_stale";

function friendlyError(code: string | undefined, status = 0): string {
  const raw = (code ?? "").trim();
  if (status === 401 || status === 403) return "Your session has expired. Sign in again and retry.";
  if (status === 429) return "Too many requests. Wait a moment and try again.";
  const providerMessage = videoProviderFailureMessageFromError(raw);
  if (providerMessage) return providerMessage;
  const map: Record<string, string> = {
    workspace_video_reference_unsupported: "This model can't accept a reference video. Choose another model or a shorter clip.",
    workspace_reference_not_owned: "One of the uploaded files is no longer available. Upload it again.",
    workspace_price_quote_changed: "The estimated cost changed. Review the new estimate and try again.",
    workspace_reference_file_too_large: "That file is too large. Videos can be up to 100 MB and images up to 32 MB.",
    asset_file_too_large: "That image is larger than 32 MB. Choose a smaller image.",
    asset_file_must_be_image: "That file isn't an image. Use JPG, PNG or WebP.",
    workspace_reference_file_type_unsupported: "That file type isn't supported. Use MP4, MOV or WebM for video, or JPG, PNG or WebP for images.",
    workspace_reference_video_too_long: "This video is longer than 30 seconds. Trim it to 30 seconds or less and upload again.",
    workspace_video_reference_too_long: "This reference video is longer than the selected model accepts. Trim it or choose another model.",
    workspace_reference_video_invalid: "We couldn't read this video. Export it as MP4 (H.264) and upload again.",
    workspace_ffprobe_unavailable: "Video checking is temporarily unavailable. Try again shortly.",
    workspace_images_invalid: "One of the uploaded images couldn't be used. Remove it and upload again.",
    workspace_required_field_missing: "Describe what should change in the video before generating.",
    workspace_creative_direction_required: "Describe what should change in the video before generating.",
    workspace_duration_unsupported: "This model doesn't support that duration. Pick another duration.",
    workspace_resolution_unsupported: "This model doesn't support that resolution.",
    workspace_aspect_unsupported: "This model doesn't support that aspect ratio.",
    workspace_video_provider_unavailable: "No video model is available right now. Try again shortly.",
    workspace_clip_media_invalid: "The generated video file was invalid or incomplete. Please try again or choose another model.",
    workspace_shot_duration_unsupported: "This model doesn't support that duration. Pick another duration.",
    not_enough_credits: "Not enough credits for this generation. Top up your balance and try again.",
    insufficient_credits: "Not enough credits for this generation. Top up your balance and try again.",
    revision_conflict: "This task changed in another tab. Check progress again.",
    task_busy: "This task is still working. Check progress again in a moment.",
    clone_ad_reference_source_invalid: "This reference video can't be recorded for rights confirmation. Re-upload it and try again.",
    clone_schema_required: "Rights confirmation is temporarily unavailable. Try again shortly.",
    clone_database_unavailable: "Rights confirmation is temporarily unavailable. Try again shortly.",
    clone_consent_required: "Confirm you have the right to use this reference video before generating.",
    clone_rights_confirmation_required: "Confirm you have the right to use this reference video before generating."
  };
  if (raw === QUOTE_STALE_ERROR) return "The price changed while you were editing. Review the updated estimate and try again.";
  if (raw === "workspace_render_failed") return "The final assembly didn't finish. Your generated clip is saved — open the task in your Library to retry the render.";
  if (raw === "workspace_ffprobe_unavailable") return map.workspace_ffprobe_unavailable;
  if (map[raw]) return map[raw];
  if (raw.startsWith("workspace_shot_failed")) {
    const reason = raw.replace(/^workspace_shot_failed:?\s*/, "").replace(/^workspace_shot_failed\s*/, "").trim();
    return reason ? `The video generation failed: ${reason}` : "The video generation failed. Try again in a moment.";
  }
  if (!raw) return "Something went wrong. Check your connection and try again.";
  // Human-readable codes from the provider pipeline already contain spaces.
  if (/\s/.test(raw)) return raw;
  const spaced = raw.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) + "." : "Something went wrong. Try again.";
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });
}

function buildFallbackFamilies(catalog: WorkspaceCatalog): WorkspaceModelFamily[] {
  return catalog.models
    .filter((model) => model.available && model.videoReferenceMax > 0 && model.audioReferenceMax > 0)
    .map((model) => ({
      key: model.id,
      displayName: model.label,
      available: model.available,
      durations: model.durations,
      durationMode: model.durationMode,
      minDuration: model.minDuration,
      maxDuration: model.maxDuration,
      aspects: model.aspects,
      resolutions: model.resolutions,
      nativeSpeech: model.nativeSpeech,
      referenceImageMax: model.referenceImageMax,
      videoReferenceMax: model.videoReferenceMax,
      audioReferenceMax: model.audioReferenceMax,
      channels: [model.id]
    }));
}

function availableFamilies(catalog: WorkspaceCatalog | null): WorkspaceModelFamily[] {
  if (!catalog) return [];
  // Ad Clone sends a reference video whose audio must be accepted upstream;
  // only offer models with audio-reference support, never silent-only models.
  const fromCatalog = (catalog.families ?? []).filter((family) => family.available && family.videoReferenceMax > 0 && family.audioReferenceMax > 0);
  return fromCatalog.length ? fromCatalog : buildFallbackFamilies(catalog);
}

function aspectFromSize(width: number, height: number): VideoAspect {
  if (width > height * 1.08) return "16:9";
  if (height > width * 1.08) return "9:16";
  return "1:1";
}

function fitDuration(family: WorkspaceModelFamily | undefined, seconds: number): number {
  const target = Math.min(MAX_REFERENCE_SECONDS, Math.max(1, Math.round(seconds || 5)));
  if (!family) return target;
  if (family.durationMode === "tiers" && family.durations.length) {
    const tiers = [...family.durations].filter((value) => value <= MAX_REFERENCE_SECONDS).sort((a, b) => a - b);
    const pool = tiers.length ? tiers : [...family.durations].sort((a, b) => a - b);
    return pool.reduce((best, value) => (Math.abs(value - target) < Math.abs(best - target) ? value : best), pool[0]);
  }
  const low = Math.max(1, family.minDuration || 1);
  const high = Math.min(MAX_REFERENCE_SECONDS, family.maxDuration || MAX_REFERENCE_SECONDS);
  return Math.min(high, Math.max(low, target));
}

function durationOptions(family: WorkspaceModelFamily | undefined): number[] {
  if (!family) return [5, 10, 15, 30];
  if (family.durationMode === "tiers" && family.durations.length) {
    const tiers = [...family.durations].filter((value) => value <= MAX_REFERENCE_SECONDS).sort((a, b) => a - b);
    return tiers.length ? tiers : [...family.durations].sort((a, b) => a - b);
  }
  const low = Math.max(1, family.minDuration || 1);
  const high = Math.min(MAX_REFERENCE_SECONDS, family.maxDuration || MAX_REFERENCE_SECONDS);
  return Array.from({ length: Math.max(1, high - low + 1) }, (_, index) => low + index);
}

function formatSeconds(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "");
}
function recentVideoPosterUrl(src: string): string {
  return `${src}${src.includes("?") ? "&" : "?"}poster=1`;
}

function composePrompt(base: string, segments: RemixSegment[]): string {
  const parts: string[] = [];
  const trimmed = base.trim();
  if (trimmed) parts.push(trimmed);
  for (const segment of segments) {
    const instruction = segment.instruction.trim();
    if (!instruction) continue;
    const start = Number(segment.start);
    const end = Number(segment.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    parts.push(`From ${formatSeconds(start)}s to ${formatSeconds(end)}s: ${instruction}`);
  }
  return parts.join("\n").slice(0, 10000);
}

function segmentProblem(segments: RemixSegment[], videoDuration: number): string {
  const maxSeconds = videoDuration > 0 ? Math.min(MAX_REFERENCE_SECONDS, videoDuration) : MAX_REFERENCE_SECONDS;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const instruction = segment.instruction.trim();
    const hasTimes = segment.start.trim() !== "" || segment.end.trim() !== "";
    if (!instruction && !hasTimes) continue;
    const start = Number(segment.start);
    const end = Number(segment.end);
    if (!instruction) return `Timed change ${index + 1} needs a short description.`;
    if (segment.start.trim() === "" || segment.end.trim() === "" || !Number.isFinite(start) || !Number.isFinite(end)) {
      return `Timed change ${index + 1} needs a start and end second.`;
    }
    if (start < 0 || end <= start) return `Timed change ${index + 1} needs a start earlier than its end.`;
    if (end > maxSeconds + 0.5) {
      return `Timed change ${index + 1} ends after the reference video (${formatSeconds(maxSeconds)}s max).`;
    }
  }
  return "";
}

type UploadedVideo = { url: string; assetId: string; name: string; duration: number; width: number; height: number; mimeType: string };
type ReferenceImage = { url: string; label?: string; kind: "upload" | "actor" | "library" | "product-url" };
type RemixSegment = { id: string; start: string; end: string; instruction: string };
type RemixQuote = { available: boolean; credits?: number; reason?: string };
type RunResult = { taskId: string; title: string; videoUrl: string };
type RemixSnapshot = {
  prompt: string;
  segments: { start: string; end: string; instruction: string }[];
  video: UploadedVideo;
  images: ReferenceImage[];
  familyKey: string;
  duration: number;
  aspect: VideoAspect;
  resolution: string;
};
type RemixHistoryEntry = RemixSnapshot & { taskId: string; title: string; videoUrl: string; createdAt: string };

function historyStorageKey(siteId: string, customerId: string) {
  return `aidreamcapes-video-remix-history:${siteId}:${customerId}`;
}

function loadHistory(siteId: string, customerId: string): RemixHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(historyStorageKey(siteId, customerId));
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is RemixHistoryEntry =>
      Boolean(entry) && typeof entry.taskId === "string" && typeof entry.title === "string" &&
      typeof entry.videoUrl === "string" && typeof entry.createdAt === "string" && entry.video && typeof entry.video.url === "string"
    ).slice(0, 12);
  } catch {
    return [];
  }
}

export function AdCloneWorkbench({ siteId, customerId, csrfToken, loginHref, onOpenTask, onOpenSubtitles, prefill, onPrefillConsumed }: AdCloneWorkbenchProps) {
  const id = useId();
  const mounted = useRef(true);
  const runSerial = useRef(0);
  const initializedVideo = useRef("");
  const quoteSerial = useRef(0);
  const pendingSnapshot = useRef<RemixSnapshot | null>(null);
  const pickedLabelsRef = useRef<Record<string, string>>({});
  const prefillAppliedRef = useRef("");
  const outputErrorRef = useRef<HTMLDivElement | null>(null);
  const resultRef = useRef<HTMLElement | null>(null);

  const [catalog, setCatalog] = useState<WorkspaceCatalog | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [video, setVideo] = useState<UploadedVideo | null>(null);
  const [videoError, setVideoError] = useState("");
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [images, setImages] = useState<ReferenceImage[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [presenterPickerOpen, setPresenterPickerOpen] = useState(false);
  const [productImportOpen, setProductImportOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState<{ src: string; alt: string } | null>(null);
  const [prompt, setPrompt] = useState("");
  const [segments, setSegments] = useState<RemixSegment[]>([]);
  const [familyKey, setFamilyKey] = useState("");
  const [duration, setDuration] = useState(0);
  const [aspect, setAspect] = useState<VideoAspect>("9:16");
  const [resolution, setResolution] = useState("720p");
  const [quote, setQuote] = useState<RemixQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<RunResult | null>(null);
  const [latestTaskId, setLatestTaskId] = useState("");
  const [history, setHistory] = useState<RemixHistoryEntry[]>([]);
  const [recentTasks, setRecentTasks] = useState<WorkspaceTask[]>([]);
  const [pendingFamilyChannel, setPendingFamilyChannel] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      runSerial.current += 1;
      quoteSerial.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!customerId || typeof window === "undefined") return;
    setHistory(loadHistory(siteId, customerId));
  }, [siteId, customerId]);

  useEffect(() => {
    if (!imagePreview) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setImagePreview(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [imagePreview]);

  const persistHistory = useCallback((entries: RemixHistoryEntry[]) => {
    setHistory(entries);
    if (!customerId || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(historyStorageKey(siteId, customerId), JSON.stringify(entries.slice(0, 12)));
    } catch {
      // Storage may be unavailable in private browsing; the in-memory list still works.
    }
  }, [siteId, customerId]);

  const api = useCallback(async function api<T>(
    path: string,
    init?: { method?: string; body?: FormData | Record<string, unknown>; headers?: Record<string, string> }
  ): Promise<T> {
    const multipart = init?.body instanceof FormData;
    const response = await customerFetch(siteId, `/api/sites/${encodeURIComponent(siteId)}/aivideosugc${path}`, {
      method: init?.method ?? "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        ...(multipart ? csrfHeader(`customer_csrf_${siteId}`) : customerJsonHeaders(siteId)),
        ...(csrfToken ? { "x-csrf-token": csrfToken } : {}),
        ...(init?.headers ?? {})
      },
      body: init?.body === undefined ? undefined : multipart ? (init.body as FormData) : JSON.stringify(init.body)
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown> & { ok?: boolean; error?: string; message?: string };
    if (!response.ok || data.ok === false) {
      throw new Error(friendlyError(String(data.error ?? data.message ?? ""), response.status));
    }
    return data as T;
  }, [siteId, csrfToken]);

  useEffect(() => {
    if (!customerId) return;
    let alive = true;
    void (async () => {
      try {
        const response = await api<{ catalog: WorkspaceCatalog }>("/catalog");
        if (!alive) return;
        setCatalog(response.catalog);
        setCatalogError("");
      } catch (cause) {
        if (!alive) return;
        setCatalogError(cause instanceof Error ? cause.message : friendlyError(""));
      }
    })();
    return () => { alive = false; };
  }, [api, customerId]);

  const families = useMemo(() => availableFamilies(catalog), [catalog]);
  const selectedFamily = useMemo(
    () => families.find((family) => family.key === familyKey) ?? families[0],
    [families, familyKey]
  );
  const actors = catalog?.actors ?? [];

  const refreshRecentTasks = useCallback(async () => {
    if (!customerId) return;
    try {
      const response = await api<{ tasks: WorkspaceTask[] }>("/tasks?limit=50");
      if (!mounted.current) return;
      setRecentTasks((response.tasks ?? []).filter(isAdCloneTask).slice(0, 3));
    } catch {
      // Keep the browser history fallback when the Library endpoint is unavailable.
    }
  }, [api, customerId]);

  useEffect(() => {
    void refreshRecentTasks();
  }, [refreshRecentTasks]);

  const recentHasActive = recentTasks.some((task) => {
    const view = deriveTaskStatus(task);
    return taskStatusInFlight(view) || (task.status === "draft" && task.taskId === latestTaskId);
  });
  useEffect(() => {
    if (!busy && !recentHasActive) return;
    const timer = window.setInterval(() => { void refreshRecentTasks(); }, 4000);
    return () => window.clearInterval(timer);
  }, [busy, recentHasActive, refreshRecentTasks]);

  useEffect(() => {
    if (!pendingFamilyChannel || !families.length) return;
    const match = families.find((family) => family.channels.includes(pendingFamilyChannel));
    if (match) setFamilyKey(match.key);
    setPendingFamilyChannel("");
  }, [pendingFamilyChannel, families]);

  // Prefill from a Library task so "Try new openings" / "Make variations"
  // returns to the Ad Clone workbench instead of the Home composer.
  useEffect(() => {
    if (!prefill || prefillAppliedRef.current === prefill.nonce) return;
    prefillAppliedRef.current = prefill.nonce;
    runSerial.current += 1;
    quoteSerial.current += 1;
    initializedVideo.current = prefill.videoUrl;
    pendingSnapshot.current = null;
    setVideo({
      url: prefill.videoUrl,
      assetId: adCloneAssetIdFromUrl(prefill.videoUrl),
      name: prefill.videoName || "Reference video",
      mimeType: "video/mp4",
      duration: 0,
      width: 0,
      height: 0
    });
    setImages(prefill.images.slice(0, MAX_IMAGES).map((url, index) => ({ url, label: `Image ${index + 1}`, kind: "library" as const })));
    setPrompt(prefill.prompt.slice(0, 10000));
    setSegments([]);
    setResult(null);
    setError("");
    setVideoError("");
    setQuote(null);
    setLatestTaskId("");
    setBusy(false);
    setUploadingVideo(false);
    setUploadingImage(false);
    if (typeof prefill.duration === "number" && prefill.duration > 0) setDuration(prefill.duration);
    else setDuration(0);
    if (prefill.aspect) setAspect(prefill.aspect);
    if (prefill.resolution) setResolution(prefill.resolution);
    if (prefill.modelChannelId) setPendingFamilyChannel(prefill.modelChannelId);
    setStatus(prefill.notice || "Loaded from Library. Edit the prompt or settings and generate again.");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    onPrefillConsumed?.();
  }, [prefill, onPrefillConsumed]);

  // Pick a default family once the catalog arrives (prefer the server default).
  useEffect(() => {
    if (!families.length) return;
    if (pendingFamilyChannel && families.some((family) => family.channels.includes(pendingFamilyChannel))) return;
    if (familyKey && families.some((family) => family.key === familyKey)) return;
    const preferred = catalog?.defaultFamilyKey ? families.find((family) => family.key === catalog.defaultFamilyKey) : undefined;
    setFamilyKey((preferred ?? families[0]).key);
  }, [catalog, families, familyKey, pendingFamilyChannel]);

  // Initialize duration / aspect / resolution from the reference video once.
  useEffect(() => {
    if (!video || !selectedFamily || !Number.isFinite(video.duration) || video.duration <= 0) return;
    if (initializedVideo.current === video.url) return;
    initializedVideo.current = video.url;
    const detected = video.width && video.height ? aspectFromSize(video.width, video.height) : "9:16";
    setAspect(selectedFamily.aspects.includes(detected) ? detected : selectedFamily.aspects[0] ?? "9:16");
    setDuration(fitDuration(selectedFamily, video.duration));
    setResolution(selectedFamily.resolutions.includes("720p") ? "720p" : selectedFamily.resolutions[0] ?? "720p");
  }, [video, selectedFamily]);

  // Keep settings valid when the customer switches model family.
  useEffect(() => {
    if (!selectedFamily) return;
    if (!selectedFamily.aspects.includes(aspect) && selectedFamily.aspects.length) {
      const detected = video && video.width ? aspectFromSize(video.width, video.height) : "9:16";
      setAspect(selectedFamily.aspects.includes(detected) ? detected : selectedFamily.aspects[0]);
    }
    if (selectedFamily.resolutions.length && !selectedFamily.resolutions.includes(resolution)) {
      setResolution(selectedFamily.resolutions.includes("720p") ? "720p" : selectedFamily.resolutions[0]);
    }
    if (duration) {
      const options = durationOptions(selectedFamily);
      if (!options.includes(duration)) setDuration(fitDuration(selectedFamily, duration));
    }
  }, [selectedFamily, aspect, resolution, duration, video]);

  const channelId = useMemo(() => {
    if (!catalog || !selectedFamily || !duration) return "";
    return resolveFamilyChannel(catalog.models, selectedFamily, { duration, aspect, resolution }) ?? "";
  }, [catalog, selectedFamily, duration, aspect, resolution]);

  const imageLimit = Math.max(0, Math.min(MAX_IMAGES, selectedFamily?.referenceImageMax ?? 9));
  const referenceLimit = Math.min(MAX_REFERENCE_SECONDS, selectedFamily?.maxDuration || MAX_REFERENCE_SECONDS);
  const videoDuration = video && Number.isFinite(video.duration) ? video.duration : 0;
  const videoTooLong = Boolean(video && videoDuration > referenceLimit + 0.5);
  const videoLengthMessage = videoTooLong
    ? `This clip is ${videoDuration.toFixed(1)}s — ${selectedFamily?.displayName ?? "this model"} accepts reference videos up to ${referenceLimit}s. Trim the clip or choose another model.`
    : "";
  const segmentError = segmentProblem(segments, videoDuration);
  const tooManyImages = images.length > imageLimit;
  const effectivePrompt = composePrompt(prompt, segments);
  const hasChanges = Boolean(effectivePrompt.trim());
  const mentionReferences = useMemo<MentionReference[]>(() => [
    ...(video ? [{
      index: 1,
      tokenIndex: 1,
      key: `video:${video.url}`,
      label: video.name || "Reference video",
      url: video.url,
      kind: "video" as const
    }] : []),
    ...images.map((image, index) => ({
      index: index + 1,
      tokenIndex: index + 1,
      key: `image:${image.url}`,
      label: image.label || `Image ${index + 1}`,
      url: image.url,
      kind: "image" as const
    }))
  ], [video, images]);

  // Debounced price estimate for the current settings.
  useEffect(() => {
    if (!customerId || !video?.url || videoTooLong || videoError || !hasChanges || segmentError || tooManyImages || !channelId || !duration) {
      quoteSerial.current += 1;
      setQuote(null);
      setQuoting(false);
      return;
    }
    const serial = ++quoteSerial.current;
    setQuoting(true);
    const handle = window.setTimeout(() => {
      void (async () => {
        try {
          const response = await api<{ quote: RemixQuote }>("/generation-quote", {
            method: "POST",
            body: {
              direct: true,
              modelId: channelId,
              duration,
              aspect,
              resolution,
              imageInputCount: images.length,
              videoInputCount: 1,
              audioInputCount: 0
            }
          });
          if (serial !== quoteSerial.current || !mounted.current) return;
          setQuote(response.quote);
        } catch (cause) {
          if (serial !== quoteSerial.current || !mounted.current) return;
          const message = cause instanceof Error ? cause.message : friendlyError("");
          setQuote({ available: false, reason: message });
        } finally {
          if (serial === quoteSerial.current && mounted.current) setQuoting(false);
        }
      })();
    }, 350);
    return () => window.clearTimeout(handle);
  }, [api, customerId, video?.url, videoTooLong, videoError, hasChanges, segmentError, tooManyImages, effectivePrompt, channelId, duration, aspect, resolution, images.length]);

  async function uploadVideo(file: File) {
    setError("");
    if (!VIDEO_TYPES.test(file.type) && !/\.(mp4|mov|webm)$/i.test(file.name)) {
      setError("That file isn't a supported video. Use MP4, MOV or WebM.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setError("That video is larger than 100 MB. Compress or trim it and upload again.");
      return;
    }
    setUploadingVideo(true);
    setVideoError("");
    setResult(null);
    setStatus("Uploading and checking your reference video…");
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await api<{ asset: { id: string; url: string; mimeType?: string; durationSeconds?: number; width?: number; height?: number } }>(
        "/reference-upload",
        { method: "POST", body: form }
      );
      if (!mounted.current) return;
      initializedVideo.current = "";
      const probedDuration = Number(response.asset.durationSeconds);
      const probedWidth = Number(response.asset.width);
      const probedHeight = Number(response.asset.height);
      setVideo({
        url: response.asset.url,
        assetId: response.asset.id,
        name: file.name,
        mimeType: response.asset.mimeType || file.type || "video/mp4",
        duration: Number.isFinite(probedDuration) && probedDuration > 0 ? probedDuration : 0,
        width: Number.isFinite(probedWidth) && probedWidth > 0 ? probedWidth : 0,
        height: Number.isFinite(probedHeight) && probedHeight > 0 ? probedHeight : 0
      });
      setStatus("");
    } catch (cause) {
      if (!mounted.current) return;
      setError(cause instanceof Error ? cause.message : friendlyError(""));
      setStatus("");
    } finally {
      if (mounted.current) setUploadingVideo(false);
    }
  }

  function applyVideoMeta(url: string, element: HTMLVideoElement) {
    if (!video || video.url !== url) return;
    const seconds = element.duration;
    const width = element.videoWidth;
    const height = element.videoHeight;
    if (!Number.isFinite(seconds) || seconds <= 0) {
      if (!(video.duration > 0)) setVideoError("We couldn't read this video's length. Export it as an MP4 (H.264) and upload again.");
      return;
    }
    if (video.duration !== seconds || (width > 0 && video.width !== width) || (height > 0 && video.height !== height)) {
      setVideo({
        ...video,
        duration: seconds,
        width: width > 0 ? width : video.width,
        height: height > 0 ? height : video.height
      });
    }
    setVideoError("");
    setStatus((current) => (current.startsWith("Reading") ? "" : current));
  }

  function appendReferenceImages(entries: ReferenceImage[]) {
    if (!entries.length) return;
    setImages((current) => {
      const next = [...current];
      for (const entry of entries) {
        if (next.length >= imageLimit) break;
        if (!entry.url || next.some((image) => image.url === entry.url)) continue;
        next.push(entry);
      }
      return next;
    });
  }

  async function uploadImages(files: File[]) {
    if (!files.length) return;
    if (!customerId) {
      setError("Please log in to upload images.");
      return;
    }
    setError("");
    setUploadingImage(true);
    try {
      const remaining = Math.max(0, imageLimit - images.length);
      const batch = files.slice(0, remaining);
      if (!batch.length) {
        setError(`This model accepts up to ${imageLimit} reference images.`);
        return;
      }
      for (const file of batch) {
        if (!IMAGE_TYPES.test(file.type) && !/\.(jpg|jpeg|png|webp)$/i.test(file.name)) {
          setError("That image type isn't supported. Use JPG, PNG or WebP.");
          break;
        }
        if (file.size > MAX_IMAGE_BYTES) {
          setError("That image is larger than 32 MB. Choose a smaller image.");
          break;
        }
        const prepared = await prepareCustomerImageUploadFile(file);
        const form = new FormData();
        form.append("file", prepared.file);
        form.append("label", file.name.replace(/\.[^.]+$/, "").trim() || "Reference");
        form.append("role", "input");
        // Use the customer asset endpoint (same as Home's Add media) so the
        // stored preview URL is recognized as owned when the remix is submitted.
        const response = await customerFetch(siteId, `/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customerId)}/assets`, {
          method: "POST",
          credentials: "same-origin",
          headers: { ...csrfHeader(`customer_csrf_${siteId}`), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}) },
          body: form
        });
        const result = await response.json().catch(() => ({})) as { asset?: { id?: string; previewUrl?: string; label?: string }; error?: string; message?: string };
        if (!response.ok || !result.asset?.previewUrl) throw new Error(friendlyError(String(result.error ?? result.message ?? ""), response.status));
        if (!mounted.current) return;
        const label = result.asset.label || file.name.replace(/\.[^.]+$/, "").trim() || undefined;
        const previewUrl = result.asset.previewUrl;
        setImages((current) => current.length >= imageLimit || current.some((image) => image.url === previewUrl)
          ? current
          : [...current, { url: previewUrl, ...(label ? { label } : {}), kind: "upload" }]);
      }
    } catch (cause) {
      if (!mounted.current) return;
      setError(cause instanceof Error ? cause.message : friendlyError(""));
    } finally {
      if (mounted.current) setUploadingImage(false);
    }
  }

  function addPresenter(actor: ActorAsset, look?: ActorLook) {
    const url = resolveActorLookImage(actor, look?.lookId);
    if (images.some((image) => image.url === url)) {
      setError("That presenter is already in your reference images.");
      return;
    }
    if (images.length >= imageLimit) {
      setError(`This model accepts up to ${imageLimit} reference images.`);
      return;
    }
    setError("");
    appendReferenceImages([{ url, kind: "actor", label: actor.name }]);
  }

  function addImportedProductAssets(assets: Array<{ previewUrl: string; label?: string }>) {
    const entries: ReferenceImage[] = assets
      .filter((asset) => typeof asset.previewUrl === "string" && asset.previewUrl.length > 0)
      .map((asset) => ({
        url: asset.previewUrl,
        ...(asset.label ? { label: asset.label } : {}),
        kind: "product-url"
      }));
    if (images.length + entries.length > imageLimit) {
      setError(`This model accepts up to ${imageLimit} reference images; only the first ${Math.max(0, imageLimit - images.length)} imported photo(s) were added.`);
    }
    appendReferenceImages(entries);
    setProductImportOpen(false);
  }

  function insertSnippet(snippet: string) {
    setPrompt((current) => {
      const trimmed = current.trimEnd();
      const next = trimmed ? `${trimmed} ${snippet}` : snippet;
      return next.slice(0, 10000);
    });
  }

  function buildSnapshot(): RemixSnapshot | null {
    if (!video) return null;
    return {
      prompt,
      segments: segments.map((segment) => ({ start: segment.start, end: segment.end, instruction: segment.instruction })),
      video: { ...video },
      images: images.map((image) => ({ ...image })),
      familyKey: selectedFamily?.key ?? familyKey,
      duration,
      aspect,
      resolution
    };
  }

  async function getTask(taskId: string): Promise<WorkspaceTask> {
    const response = await api<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}`);
    return response.task;
  }

  async function waitForTask(
    taskId: string,
    serial: number,
    ready: (task: WorkspaceTask) => boolean,
    timeoutMs: number
  ): Promise<WorkspaceTask> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      if (serial !== runSerial.current) throw new Error("run_superseded");
      const task = await getTask(taskId);
      if (ready(task)) return task;
      if (task.status === "failed") throw new Error(task.error || "workspace_shot_failed");
      if (task.error && task.status !== "completed") throw new Error(task.error);
      if (Date.now() > deadline) throw new Error("Generation is taking longer than expected. Check progress again.");
      await sleep(3000);
    }
  }

  async function postActionFollowingServer(
    taskId: string,
    body: Record<string, unknown>,
    alreadyMoving: (task: WorkspaceTask) => boolean
  ): Promise<void> {
    try {
      await api(`/tasks/${encodeURIComponent(taskId)}/actions`, { method: "POST", body });
    } catch (cause) {
      const task = await getTask(taskId).catch(() => null);
      if (task && alreadyMoving(task)) return;
      throw cause;
    }
  }

  async function runRemix(taskId: string, title: string, snapshot?: RemixSnapshot) {
    const serial = ++runSerial.current;
    setBusy(true);
    setError("");
    setResult(null);
    setLatestTaskId(taskId);
    try {
      let current = await getTask(taskId);
      if (!current.storyboard?.shots.length) {
        setStatus("Preparing your video…");
        await postActionFollowingServer(
          taskId,
          { revision: current.revision, action: "storyboard" },
          (task) => Boolean(task.storyboard?.shots.length) || task.operation?.state === "run" || task.operation?.state === "pending"
        );
        current = await waitForTask(
          taskId,
          serial,
          (task) => Boolean(task.storyboard?.shots.length) || task.operation?.state === "fail",
          240000
        );
        if (current.operation?.state === "fail") throw new Error(current.operation.error || "workspace_shot_failed");
        if (!current.storyboard?.shots.length) throw new Error("The video plan didn't start. Try again.");
      }
      for (const shot of current.storyboard!.shots) {
        if (shot.genStatus === "done") continue;
        setStatus("Generating your video…");
        const latest = await getTask(taskId);
        const liveShot = latest.storyboard?.shots.find((item) => item.shotId === shot.shotId);
        if (liveShot?.genStatus === "done") continue;
        if (liveShot?.genStatus !== "run") {
          const { quote: shotQuote } = await api<{ quote: { available: boolean; reason?: string; quoteToken?: string } }>(
            `/tasks/${encodeURIComponent(taskId)}/quote?action=generate_shot&shotId=${encodeURIComponent(shot.shotId)}`
          );
          if (!shotQuote.available) throw new Error(shotQuote.reason || "workspace_video_provider_unavailable");
          await postActionFollowingServer(
            taskId,
            { revision: latest.revision, action: "generate_shot", shotId: shot.shotId, quoteToken: shotQuote.quoteToken },
            (task) =>
              Boolean(task.operation && ["pending", "run"].includes(task.operation.state)) ||
              Boolean(task.storyboard?.shots.some((item) => item.shotId === shot.shotId && item.genStatus === "run"))
          );
        }
        current = await waitForTask(
          taskId,
          serial,
          (task) => {
            const item = task.storyboard?.shots.find((entry) => entry.shotId === shot.shotId);
            return item?.genStatus === "done" || item?.genStatus === "fail" || task.operation?.state === "fail";
          },
          2_700_000
        );
        const settledShot = current.storyboard?.shots.find((item) => item.shotId === shot.shotId);
        if (settledShot?.genStatus === "fail" || current.operation?.state === "fail") {
          throw new Error(current.operation?.error || settledShot?.error || "workspace_shot_failed");
        }
      }
      const fresh = await getTask(taskId);
      setStatus("Finishing your video…");
      await postActionFollowingServer(
        taskId,
        { revision: fresh.revision, action: "render" },
        (task) => task.status === "rendering" || Boolean(task.video && (task.video.status === "run" || task.video.finalUrl))
      );
      const finalTask = await waitForTask(
        taskId,
        serial,
        (task) => Boolean(task.video?.finalUrl) || task.video?.status === "fail",
        600000
      );
      if (finalTask.video?.status === "fail") throw new Error(finalTask.video.error || "workspace_render_failed");
      if (!finalTask.video?.finalUrl) throw new Error("workspace_render_failed");
      if (!mounted.current || serial !== runSerial.current) return;
      const finalTitle = finalTask.title || title;
      const finalVideoUrl = finalTask.video.finalUrl;
      setResult({ taskId, title: finalTitle, videoUrl: finalVideoUrl });
      setStatus(`Your video “${finalTitle}” is ready.`);
      setRecentTasks((current) => [finalTask, ...current.filter((task) => task.taskId !== finalTask.taskId)].slice(0, 3));
      void refreshRecentTasks();
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
      const snapshotForHistory = snapshot ?? pendingSnapshot.current;
      if (snapshotForHistory) {
        const entry: RemixHistoryEntry = {
          taskId,
          title: finalTitle,
          videoUrl: finalVideoUrl,
          createdAt: new Date().toISOString(),
          ...snapshotForHistory
        };
        persistHistory([entry, ...history.filter((item) => item.taskId !== taskId)].slice(0, 12));
      }
      setBusy(false);
    } catch (cause) {
      if (!mounted.current || serial !== runSerial.current) return;
      if (cause instanceof Error && cause.message === "run_superseded") return;
      // A transient polling hiccup must not claim a running generation failed:
      // re-read the task and recover a finished clip if it already exists.
      let latest: WorkspaceTask | null = null;
      try { latest = await getTask(taskId); } catch { latest = null; }
      if (latest?.video?.finalUrl) {
        const latestTitle = latest.title || title;
        setResult({ taskId, title: latestTitle, videoUrl: latest.video.finalUrl });
        setStatus(`Your video “${latestTitle}” is ready.`);
        setError("");
      } else {
        setError(cause instanceof Error ? friendlyError(cause.message) : friendlyError(""));
        setStatus("Generation stopped before the video finished. Check progress or start a new remix.");
        window.requestAnimationFrame(() => outputErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
      }
      if (latest) setRecentTasks((current) => [latest, ...current.filter((task) => task.taskId !== latest.taskId)].slice(0, 3));
      void refreshRecentTasks();
      setBusy(false);
    }
  }

  async function generate() {
    if (!customerId || !video?.url || videoTooLong || videoError || !hasChanges || !channelId || !duration || busy) return;
    if (images.length > imageLimit) {
      setError(`This model accepts up to ${imageLimit} reference image${imageLimit === 1 ? "" : "s"}. Remove extras before generating.`);
      return;
    }
    if (segmentError) {
      setError(segmentError);
      return;
    }
    if (!quote?.available) {
      setError(quote?.reason ? friendlyError(quote.reason) : "Review the estimate before generating.");
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    setStatus("Starting your video…");
    const snapshot = buildSnapshot();
    pendingSnapshot.current = snapshot;
    try {
      // Record the existing rights consent ledger automatically; no manual checkbox gate.
      if (video.assetId) {
        await api<{ consent: { id: string } }>("/clones/consents", {
          method: "POST",
          body: {
            workflow: "ad_reference",
            scope: "ad_reference",
            rightsConfirmed: true,
            sourceAssetId: video.assetId
          }
        });
      }
      const withImages = images.length > 0;
      const sceneId: SceneId = withImages ? "process_demo" : "text_to_video";
      const scene = catalog?.scenes.find((item) => item.id === sceneId);
      const input: TaskInput = {
        images: withImages ? { productImages: images.map((image) => image.url).slice(0, imageLimit) } : {},
        fields: withImages ? { steps: effectivePrompt } : { description: effectivePrompt },
        options: { duration, aspect, resolution, style: scene?.styleDefault ?? "natural", language: "en", subtitle: false },
        direct: true,
        creativeDirection: effectivePrompt,
        referenceVideos: [video.url],
        sourceModule: "ad_clone",
        ...(channelId ? { modelId: channelId } : {})
      };
      const titleSource = prompt.trim() || segments.find((segment) => segment.instruction.trim())?.instruction.trim() || effectivePrompt;
      const title = titleSource.slice(0, 80).trim() || "Video remix";
      const response = await api<{ task: WorkspaceTask }>("/tasks", {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: { sceneId, input, title }
      });
      if (!mounted.current) return;
      setRecentTasks((current) => [response.task, ...current.filter((task) => task.taskId !== response.task.taskId)].slice(0, 3));
      void refreshRecentTasks();
      void runRemix(response.task.taskId, response.task.title, snapshot ?? undefined);
    } catch (cause) {
      if (!mounted.current) return;
      setError(cause instanceof Error ? friendlyError(cause.message) : friendlyError(""));
      setStatus("");
      setBusy(false);
      window.requestAnimationFrame(() => outputErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    }
  }

  function restoreSnapshot(snapshot: RemixSnapshot, title: string, channelId?: string) {
    runSerial.current += 1;
    quoteSerial.current += 1;
    initializedVideo.current = snapshot.video.url;
    pendingSnapshot.current = {
      prompt: snapshot.prompt,
      segments: snapshot.segments,
      video: { ...snapshot.video },
      images: snapshot.images,
      familyKey: snapshot.familyKey,
      duration: snapshot.duration,
      aspect: snapshot.aspect,
      resolution: snapshot.resolution
    };
    setVideo({ ...snapshot.video });
    setVideoError("");
    setImages(snapshot.images.map((image) => ({ ...image })));
    setPrompt(snapshot.prompt);
    setSegments(snapshot.segments.map((segment, index) => ({ ...segment, id: `history-${Date.now()}-${index}` })));
    if (snapshot.familyKey && families.some((family) => family.key === snapshot.familyKey)) setFamilyKey(snapshot.familyKey);
    if (channelId) setPendingFamilyChannel(channelId);
    if (snapshot.duration) setDuration(snapshot.duration);
    setAspect(snapshot.aspect);
    setResolution(snapshot.resolution);
    setResult(null);
    setError("");
    setQuote(null);
    setLatestTaskId("");
    setStatus(`Loaded “${title}”. Edit the description or settings and generate again.`);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function restoreHistory(entry: RemixHistoryEntry) {
    restoreSnapshot({
      prompt: entry.prompt,
      segments: entry.segments,
      video: { ...entry.video },
      images: entry.images,
      familyKey: entry.familyKey,
      duration: entry.duration,
      aspect: entry.aspect,
      resolution: entry.resolution
    }, entry.title);
  }

  function restoreRecentTask(task: WorkspaceTask) {
    const snapshot = adCloneSnapshotFromTask(task);
    if (!snapshot) {
      setError("This creation has no saved reference video to reuse.");
      return;
    }
    restoreSnapshot({
      prompt: snapshot.prompt,
      segments: [],
      video: {
        url: snapshot.videoUrl,
        assetId: adCloneAssetIdFromUrl(snapshot.videoUrl),
        name: snapshot.videoName || "Reference video",
        mimeType: "video/mp4",
        duration: 0,
        width: 0,
        height: 0
      },
      images: snapshot.images.map((url) => ({ url, kind: "library" as const })),
      familyKey: "",
      duration: snapshot.duration || 0,
      aspect: snapshot.aspect || "9:16",
      resolution: snapshot.resolution || "720p"
    }, task.title, snapshot.modelChannelId);
  }

  function remixAgain() {
    setResult(null);
    setError("");
    setLatestTaskId("");
    setStatus("Edit the description or settings, then generate again.");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetAll() {
    runSerial.current += 1;
    quoteSerial.current += 1;
    initializedVideo.current = "";
    pendingSnapshot.current = null;
    setVideo(null);
    setVideoError("");
    setImages([]);
    setPrompt("");
    setSegments([]);
    setDuration(0);
    setQuote(null);
    setResult(null);
    setError("");
    setStatus("");
    setLatestTaskId("");
    setBusy(false);
    setUploadingVideo(false);
    setUploadingImage(false);
  }

  if (siteId !== "site_aidreamcapes") return null;

  if (!customerId) {
    return (
      <section className={styles.workbench} aria-labelledby={`${id}-heading`}>
        <header className={styles.heading}>
          <div>
            <span className={styles.eyebrow}>CREATIVE WORKSPACE / VIDEO REMIX</span>
            <h1 id={`${id}-heading`}>Reference video in.<br />New video out.</h1>
            <p>Upload a reference video, describe what should change, and generate a fresh video with the same pacing.</p>
          </div>
        </header>
        <div className={styles.guest}>
          <h2>Your references stay in your workspace</h2>
          <p>Sign in to upload a reference video, describe the changes and generate your remix.</p>
          <a href={loginHref}><span>Sign in to continue</span></a>
        </div>
      </section>
    );
  }

  const durationChoices = durationOptions(selectedFamily);
  const aspectChoices: VideoAspect[] = selectedFamily?.aspects.length ? selectedFamily.aspects : ["9:16", "16:9", "1:1"];
  const resolutionChoices = selectedFamily?.resolutions.length ? selectedFamily.resolutions : ["720p"];
  const canGenerate = Boolean(
    video?.url && !videoError && !videoTooLong && hasChanges && !segmentError && !tooManyImages &&
    quote?.available && channelId && duration && !busy && !uploadingVideo && !uploadingImage
  );
  const busyLabel = busy ? (status || "Working…") : status;
  const modelOptions: WorkspaceSelectOption[] = families.map((family) => ({
    value: family.key,
    label: family.displayName,
    icon: hasModelMark(family.logo ?? family.displayName)
      ? <ModelLogo name={family.logo ?? family.displayName} size={18} />
      : <Sparkles size={15} aria-hidden="true" />,
    disabled: !family.available
  }));
  const aspectOptions: WorkspaceSelectOption[] = aspectChoices.map((value) => ({ value, label: value }));
  const durationSelectOptions: WorkspaceSelectOption[] = durationChoices.map((value) => ({ value: String(value), label: `${value}s` }));
  const outputStep = busy
    ? (status || "Generating…")
    : videoTooLong
      ? videoLengthMessage
      : !video?.url
        ? "Step 1 · Add a reference video."
        : !hasChanges
          ? "Step 2 · Describe what should change."
          : segmentError
            ? segmentError
            : tooManyImages
              ? `Remove extra reference images (${imageLimit} max for this model).`
              : quoting
                ? "Checking the estimated cost…"
                : quote?.available
                  ? "Step 3 · Review the cost, then generate."
                  : quote
                    ? friendlyError(quote.reason)
                    : "Add a reference video and describe what should change.";
  const outputCost = !busy && quote?.available && quote.credits !== undefined
    ? `Estimated ${quote.credits} credits for a ${duration}s clip.`
    : "";

  type RecentDisplayItem = {
    taskId: string;
    title: string;
    createdAt: string;
    status: "running" | "completed" | "failed" | "draft";
    statusLabel: string;
    error?: string;
    videoUrl?: string;
    prompt?: string;
    referenceVideoUrl?: string;
    imageUrls?: string[];
    onReuse?: () => void;
  };
  const serverRecent: RecentDisplayItem[] = recentTasks.slice(0, 3).map((task) => {
    const view = deriveTaskStatus(task);
    const completed = Boolean(task.video?.finalUrl);
    const failed = !completed && view.status === "failed";
    const active = !completed && !failed && (taskStatusInFlight(view) || (busy && task.taskId === latestTaskId));
    const status: RecentDisplayItem["status"] = completed ? "completed" : failed ? "failed" : active ? "running" : "draft";
    const input = task.input;
    const prompt = [
      typeof input?.creativeDirection === "string" ? input.creativeDirection : "",
      typeof input?.fields?.steps === "string" ? input.fields.steps : "",
      typeof input?.fields?.description === "string" ? input.fields.description : ""
    ].find((value) => value.trim())?.trim() ?? "";
    const referenceVideoUrl = (input?.referenceVideos ?? []).find((url) => typeof url === "string" && Boolean(url));
    const imageUrls = Object.values(input?.images ?? {}).flat().filter((url): url is string => typeof url === "string" && Boolean(url));
    return {
      taskId: task.taskId,
      title: task.title || "Video remix",
      createdAt: task.updatedAt || task.createdAt,
      status,
      statusLabel: completed ? "Completed" : failed ? "Failed" : active ? "Generating…" : "Preparing…",
      error: failed ? friendlyError(view.failureCode || task.error || "workspace_shot_failed") : undefined,
      videoUrl: completed ? task.video?.finalUrl : undefined,
      prompt,
      referenceVideoUrl,
      imageUrls: imageUrls.slice(0, 5),
      onReuse: () => restoreRecentTask(task)
    };
  });
  const historyRecent: RecentDisplayItem[] = history.slice(0, 3).map((entry) => ({
    taskId: entry.taskId,
    title: entry.title,
    createdAt: entry.createdAt,
    status: "completed",
    statusLabel: "Completed",
    videoUrl: entry.videoUrl,
    prompt: entry.prompt,
    referenceVideoUrl: entry.video?.url,
    imageUrls: entry.images.map((image) => image.url).filter(Boolean).slice(0, 5),
    onReuse: () => restoreHistory(entry)
  }));
  const recentDisplay = serverRecent.length ? serverRecent : historyRecent;

  return (
    <section className={styles.workbench} aria-labelledby={`${id}-heading`}>
      <header className={styles.heading}>
        <div>
          <span className={styles.eyebrow}>CREATIVE WORKSPACE / VIDEO REMIX</span>
          <h1 id={`${id}-heading`}>Reference video in.<br />New video out.</h1>
          <p>Upload a reference video and describe what should change — swap the product or presenter, change the text, language or scene — and generate a fresh video that follows the original pacing and camera work.</p>
        </div>
        <span className={styles.badge}>Video remix</span>
      </header>

      <div className={styles.status} role="status" aria-live="polite">
        <span>{busyLabel || (catalogError ? catalogError : videoError ? videoError : videoLengthMessage ? videoLengthMessage : "Upload a reference video to begin.")}</span>
      </div>

      {error ? (
        <div className={styles.error} role="alert">
          <span>{error}</span>
          {latestTaskId && !busy ? <button type="button" onClick={() => onOpenTask?.(latestTaskId)}><span>Open in Library</span></button> : null}
          {latestTaskId && !busy ? <button type="button" onClick={() => void runRemix(latestTaskId, "Video remix", pendingSnapshot.current ?? undefined)}><span>Check progress</span></button> : null}
        </div>
      ) : null}

      {result ? (
        <section ref={resultRef} className={styles.card} aria-label="Your remix">
          <div className={styles.sectionTitle}>
            <span className={styles.number}>✓</span>
            <h2>Your remix</h2>
          </div>
          <video className={styles.preview} src={result.videoUrl} controls playsInline preload="metadata" />
          <div className={styles.actions}>
            {onOpenTask ? <button type="button" className={styles.primary} onClick={() => onOpenTask(result.taskId)}><span>Open in Library</span></button> : null}
            <button type="button" disabled={busy} onClick={remixAgain}><span>Remix again</span></button>
            {onOpenSubtitles ? <button type="button" disabled={busy} onClick={() => onOpenSubtitles(result.taskId)}><span>Add subtitles & captions</span></button> : null}
            <button type="button" disabled={busy} onClick={resetAll}><span>Start another remix</span></button>
          </div>
          <p className={styles.note}>
            Every version stays in your Library. Use Remix again to tweak this prompt and settings, or open Subtitle Studio to burn in captions or promotional copy.
          </p>
        </section>
      ) : null}

      <div className={styles.layout}>
        <div className={styles.main}>
          <section className={styles.card}>
            <div className={styles.sectionTitle}>
              <span className={styles.number}>01</span>
              <h2>Reference video</h2>
            </div>
            {!video ? (
              <label className={styles.upload}>
                <span>{uploadingVideo ? "Uploading and checking…" : "Upload a reference video"}</span>
                <small>MP4, MOV or WebM · up to 100 MB · {MAX_REFERENCE_SECONDS} seconds max (some models accept shorter clips)</small>
                <input
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                  disabled={uploadingVideo || busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void uploadVideo(file);
                  }}
                />
              </label>
            ) : (
              <>
                <div className={styles.referenceVideoCard}>
                  <video
                    className={styles.referenceVideo}
                    src={video.url}
                    controls
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(event) => applyVideoMeta(video.url, event.currentTarget)}
                    onDurationChange={(event) => applyVideoMeta(video.url, event.currentTarget)}
                  />
                </div>
                <div className={styles.actions}>
                  <span className={styles.note}>
                    {video.name}
                    {videoDuration > 0
                      ? ` · ${videoDuration.toFixed(1)}s${video.width && video.height ? ` · ${aspectFromSize(video.width, video.height)}` : ""}`
                      : ""}
                  </span>
                  <button type="button" disabled={busy || uploadingVideo} onClick={() => { initializedVideo.current = ""; setVideo(null); setVideoError(""); setResult(null); setStatus(""); }}>
                    <span>Replace video</span>
                  </button>
                </div>
              </>
            )}
            <p className={styles.note}>
              In your prompt, the reference video is <strong>@vid1</strong> and your uploaded images are <strong>@img1</strong>, <strong>@img2</strong>… in the order shown.
              {videoError ? ` ${videoError}` : ""}
              {videoLengthMessage ? ` ${videoLengthMessage}` : ""}
            </p>
          </section>

          <section className={styles.card}>
            <div className={styles.sectionTitle}>
              <span className={styles.number}>02</span>
              <h2>What should change?</h2>
            </div>
            <div className={styles.actions} role="group" aria-label="Quick edits">
              {QUICK_EDITS.map((edit) => (
                <button key={edit.label} type="button" disabled={busy} onClick={() => insertSnippet(edit.snippet)}>
                  <span>{edit.label}</span>
                </button>
              ))}
            </div>
            <div className={styles.field}>
              <span>Describe the changes</span>
              <div className={styles.promptBox}>
                <MentionPrompt
                  value={prompt}
                  scopeKey={`ad-clone:${customerId ?? "guest"}`}
                  onChange={(next) => setPrompt(next.slice(0, 10000))}
                  references={mentionReferences}
                  placeholder="Example: Replace the product shown from 0-5s with the product in @img1. Keep the same camera movement and timing. Change all on-screen text to “Summer Sale”."
                  ariaLabel="Describe the changes"
                  maxLength={10000}
                  disabled={busy}
                />
              </div>
            </div>
            <p className={styles.note}>
              Be specific about what to replace and when. Everything you don’t mention is preserved from the reference video.
            </p>

            <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <strong style={{ fontSize: 12, fontWeight: 650 }}>Timed changes <small style={{ fontWeight: 400, color: "var(--muted, #727782)" }}>optional</small></strong>
                <button
                  type="button"
                  disabled={busy || segments.length >= MAX_SEGMENTS}
                  onClick={() => setSegments((current) => [
                    ...current,
                    { id: `seg-${Date.now()}-${current.length}`, start: current.length === 0 ? "0" : "", end: "", instruction: "" }
                  ])}
                >
                  <span>+ Add timed change</span>
                </button>
              </div>
              {segments.map((segment, index) => (
                <div key={segment.id} style={{ display: "grid", gridTemplateColumns: "68px 68px minmax(0,1fr) auto", gap: 8, alignItems: "start" }}>
                  <label className={styles.field} style={{ margin: 0 }}>
                    <span>Start (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={MAX_REFERENCE_SECONDS}
                      step="0.5"
                      inputMode="decimal"
                      aria-label={`Timed change ${index + 1} start second`}
                      value={segment.start}
                      disabled={busy}
                      onChange={(event) => setSegments((current) => current.map((item) => item.id === segment.id ? { ...item, start: event.target.value } : item))}
                    />
                  </label>
                  <label className={styles.field} style={{ margin: 0 }}>
                    <span>End (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={MAX_REFERENCE_SECONDS}
                      step="0.5"
                      inputMode="decimal"
                      aria-label={`Timed change ${index + 1} end second`}
                      value={segment.end}
                      disabled={busy}
                      onChange={(event) => setSegments((current) => current.map((item) => item.id === segment.id ? { ...item, end: event.target.value } : item))}
                    />
                  </label>
                  <label className={styles.field} style={{ margin: 0 }}>
                    <span>What changes in this range</span>
                    <input
                      type="text"
                      aria-label={`Timed change ${index + 1} description`}
                      value={segment.instruction}
                      disabled={busy}
                      placeholder="e.g. Show @img1 in a close-up with on-screen text “Summer Sale”"
                      onChange={(event) => setSegments((current) => current.map((item) => item.id === segment.id ? { ...item, instruction: event.target.value } : item))}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove timed change ${index + 1}`}
                    disabled={busy}
                    onClick={() => setSegments((current) => current.filter((item) => item.id !== segment.id))}
                    style={{ marginTop: 22 }}
                  >
                    <span>×</span>
                  </button>
                </div>
              ))}
              {segmentError ? <p role="alert" style={{ color: "#9a2b34", fontSize: 12, lineHeight: 1.5, margin: 0 }}>{segmentError}</p> : null}
              {segments.length ? (
                <p className={styles.note} style={{ margin: 0 }}>
                  Timed changes are appended to your prompt in order as “From Xs to Ys: …”.
                </p>
              ) : null}
            </div>

            <div className={styles.sectionTitle} style={{ marginTop: 22, marginBottom: 12 }}>
              <span className={styles.number}>+</span>
              <h2>Product or presenter images <small style={{ fontWeight: 400, color: "var(--muted, #727782)" }}>optional</small></h2>
            </div>
            <div className={styles.referenceRow}>
              <div className={styles.referenceUploadColumn}>
                <button
                  type="button"
                  className={styles.uploadTile}
                  disabled={busy || uploadingImage || imageLimit === 0 || images.length >= imageLimit}
                  onClick={() => setMediaPickerOpen(true)}
                  aria-label="Add media"
                >
                  <LayoutGrid size={19} aria-hidden="true" />
                  <span>Add media</span>
                </button>
                <span className={styles.referenceCount}>{uploadingImage ? "Uploading…" : imageLimit > 0 ? `${images.length}/${imageLimit} photos` : "Unavailable"}</span>
              </div>
              <div className={styles.referenceUploadColumn}>
                <button
                  type="button"
                  className={styles.uploadTile}
                  disabled={busy || uploadingImage || imageLimit === 0 || images.length >= imageLimit || !actors.length}
                  onClick={() => setPresenterPickerOpen(true)}
                  aria-label="Choose AI actor"
                >
                  <UserRound size={19} aria-hidden="true" />
                  <span>Choose AI actor</span>
                </button>
                <span className={styles.referenceCount}>{actors.length ? "Optional" : "No presenters"}</span>
              </div>
              <div className={styles.referenceUploadColumn}>
                <button
                  type="button"
                  className={styles.uploadTile}
                  disabled={busy || uploadingImage || imageLimit === 0 || images.length >= imageLimit}
                  onClick={() => setProductImportOpen(true)}
                  aria-label="Import URL"
                >
                  <Link2 size={19} aria-hidden="true" />
                  <span>Import URL</span>
                </button>
                <span className={styles.referenceCount}>Product page</span>
              </div>
              {images.map((image, index) => (
                <figure key={`${image.url}-${index}`} className={styles.referenceThumb}>
                  <button
                    type="button"
                    className={styles.thumbImageButton}
                    onClick={() => setImagePreview({ src: image.url, alt: image.label ? `${image.label} reference @img${index + 1}` : `Reference @img${index + 1}` })}
                    aria-label={`Preview image ${index + 1}`}
                  >
                    <img src={image.url} alt={image.label ? `${image.label} reference @img${index + 1}` : `Reference @img${index + 1}`} />
                  </button>
                  <figcaption className={styles.thumbCaption} title={image.label ? `@img${index + 1} · ${image.label}` : `@img${index + 1}`}>
                    <span>@img{index + 1}{image.label ? ` · ${image.label}` : ""}</span>
                  </figcaption>
                  <button
                    type="button"
                    className={styles.removeThumb}
                    aria-label={`Remove image ${index + 1}`}
                    disabled={busy || uploadingImage}
                    onClick={() => setImages((current) => current.filter((_, position) => position !== index))}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </figure>
              ))}
            </div>
            <p className={styles.note} style={{ marginTop: 0 }}>
              Upload, pick from your library, choose an AI actor or import a product page. Reference images as <strong>@img1</strong>, <strong>@img2</strong>… in the order shown; type <strong>@</strong> in the description to insert them.
              {tooManyImages ? ` Remove ${images.length - imageLimit} image${images.length - imageLimit === 1 ? "" : "s"} — this model accepts up to ${imageLimit}.` : imageLimit > 0 && images.length >= imageLimit ? ` You’ve added the maximum of ${imageLimit} reference images for this model.` : ""}
              {!imageLimit && !images.length ? " This model doesn’t accept reference images." : ""}
            </p>
          </section>

          <section className={styles.card}>
            <div className={styles.sectionTitle}>
              <span className={styles.number}>03</span>
              <h2>Output settings</h2>
            </div>
            {catalogError && !families.length ? (
              <p className={styles.note}>{catalogError}</p>
            ) : !families.length ? (
              <p className={styles.note}>No video model that supports reference videos and audio references is available right now. Try again shortly.</p>
            ) : (
              <>
                <div className={styles.outputFooter}>
                  <div className={styles.outputControls} role="group" aria-label="Output settings">
                    <div className={`${styles.outputPill} ${styles.modelPill}`}>
                      {selectedFamily && hasModelMark(selectedFamily.logo ?? selectedFamily.displayName) ? <ModelLogo name={selectedFamily.logo ?? selectedFamily.displayName} size={18} /> : <Sparkles size={15} aria-hidden="true" />}
                      <WorkspaceSelect
                        ariaLabel="Video model"
                        disabled={busy}
                        value={selectedFamily?.key ?? ""}
                        options={modelOptions}
                        onChange={setFamilyKey}
                        bare
                        buttonClassName={`${styles.outputSelect} ${styles.modelSelect}`}
                        placeholder="No model connected"
                      />
                      <span className={`${styles.modelDot} ${selectedFamily?.available ? "" : styles.modelDotUnavailable}`} aria-label={selectedFamily?.available ? "Model available" : "Model unavailable"} />
                    </div>
                    <div className={styles.outputPill}>
                      <Ratio size={15} aria-hidden="true" />
                      <WorkspaceSelect
                        ariaLabel="Video aspect ratio"
                        disabled={busy || !aspectChoices.length}
                        value={aspect}
                        options={aspectOptions}
                        onChange={(value) => setAspect(value as VideoAspect)}
                        bare
                        buttonClassName={styles.outputSelect}
                      />
                    </div>
                    <div className={styles.outputPill}>
                      <Timer size={15} aria-hidden="true" />
                      <WorkspaceSelect
                        ariaLabel="Video duration in seconds"
                        disabled={busy || !durationChoices.length}
                        value={duration ? String(duration) : ""}
                        options={durationSelectOptions}
                        onChange={(value) => setDuration(Number(value))}
                        bare
                        buttonClassName={styles.outputSelect}
                        placeholder="Duration"
                      />
                    </div>
                    <div className={styles.outputPill}>
                      <Monitor size={15} aria-hidden="true" />
                      <WorkspaceSelect
                        ariaLabel="Video resolution"
                        disabled={busy || !resolutionChoices.length}
                        value={resolution}
                        options={resolutionChoices.map((value) => ({ value, label: value }))}
                        onChange={setResolution}
                        bare
                        buttonClassName={styles.outputSelect}
                      />
                    </div>
                  </div>
                  <div className={styles.outputActions}>
                    <span className={styles.outputNote} role="status">
                      <span>{outputStep}</span>
                      {outputCost ? <span>{outputCost}</span> : null}
                    </span>
                    <button type="button" className={styles.generateButton} disabled={!canGenerate} onClick={() => void generate()}>
                      {busy ? <Loader2 size={17} className={styles.spin} aria-hidden="true" /> : null}
                      <span>{busy ? "Working…" : quoting ? "Checking price…" : "Generate"}</span>
                      {!busy ? <ArrowRight size={17} aria-hidden="true" /> : null}
                    </button>
                  </div>
                </div>
                {error && !busy ? (
                  <div ref={outputErrorRef} className={styles.outputError} role="alert">
                    <span>{error}</span>
                    <div className={styles.actions}>
                      {latestTaskId && onOpenTask ? <button type="button" onClick={() => onOpenTask(latestTaskId)}><span>Open in Library</span></button> : null}
                      {latestTaskId ? <button type="button" onClick={() => void runRemix(latestTaskId, "Video remix", pendingSnapshot.current ?? undefined)}><span>Check progress</span></button> : null}
                      {video?.url && quote?.available && !busy ? <button type="button" onClick={() => { setError(""); void generate(); }}><span>Try again</span></button> : null}
                    </div>
                  </div>
                ) : null}
                <div className={styles.secondaryActions}>
                  {busy ? <button type="button" onClick={() => { runSerial.current += 1; setBusy(false); setStatus("Tracking stopped in this tab — the video keeps rendering in your Library."); }}><span>Stop tracking</span></button> : null}
                  {video || prompt || segments.length || images.length || result ? <button type="button" disabled={busy} onClick={resetAll}><span>Start over</span></button> : null}
                </div>
              </>
            )}
          </section>
        </div>

        <aside className={styles.library} aria-label="Summary">
          <div className={styles.summaryCard}>
            <div className={styles.libraryHeading}>
              <h2>Summary</h2>
            </div>
            <p className={styles.privacy}>
              {video ? `Reference: ${video.name}${videoDuration > 0 ? ` (${videoDuration.toFixed(1)}s)` : ""}` : "Reference video: not uploaded yet."}
              <br />
              {selectedFamily ? `Model: ${selectedFamily.displayName}` : "Model: —"}
              <br />
              {images.length ? `${images.length} reference image${images.length === 1 ? "" : "s"}` : "No reference images"}
              <br />
              {duration ? `Output: ${duration}s · ${aspect} · ${resolution}` : ""}
            </p>
            <p className={styles.privacy}>
              Only upload videos you own or have permission to use. Your reference video and images stay private to your workspace and are sent only to the video model for this generation.
            </p>
          </div>
          <div className={styles.recentSection}>
            <div className={`${styles.libraryHeading} ${styles.recentHeading}`}>
              <h2>Recent remixes</h2>
              <span className={styles.recentCount}>{recentDisplay.length}/3</span>
            </div>
            {recentDisplay.length ? (
              <div className={styles.recentList}>
                {recentDisplay.map((item) => (
                  <div key={item.taskId} className={`${styles.recentCard} ${item.status === "failed" ? styles.recentCardFailed : item.status === "completed" ? styles.recentCardDone : ""}`}>
                    <div className={styles.recentTop}>
                      <strong className={styles.recentTitle}>{item.title}</strong>
                      <span className={`${styles.recentStatus} ${item.status === "failed" ? styles.recentStatusFailed : item.status === "completed" ? styles.recentStatusDone : styles.recentStatusRunning}`}>{item.statusLabel}</span>
                    </div>
                    {item.status !== "completed" && item.referenceVideoUrl ? (
                      <div className={styles.recentPosterWrap}>
                        <img className={styles.recentPoster} src={recentVideoPosterUrl(item.referenceVideoUrl)} alt="" loading="lazy" />
                        <span className={styles.recentPosterTag}>Reference video</span>
                      </div>
                    ) : null}
                    {item.videoUrl && item.status === "completed" ? (
                      <div className={styles.recentVideoWrap}>
                        <video className={styles.recentVideo} src={item.videoUrl} controls playsInline preload="metadata" />
                      </div>
                    ) : null}
                    {(item.referenceVideoUrl || (item.imageUrls?.length ?? 0) > 0) ? (
                      <div className={styles.recentRefsWrap}>
                        <div className={styles.recentTags}>
                          {item.referenceVideoUrl ? <span className={styles.recentTag}>1 video</span> : null}
                          {item.imageUrls?.length ? <span className={styles.recentTag}>{item.imageUrls.length} image{item.imageUrls.length === 1 ? "" : "s"}</span> : null}
                        </div>
                        <div className={styles.recentRefs}>
                          {item.referenceVideoUrl ? (
                            <span className={`${styles.recentRefThumb} ${styles.recentRefVideo}`} title="Reference video">
                              <img src={recentVideoPosterUrl(item.referenceVideoUrl)} alt="Reference video" loading="lazy" />
                              <span className={styles.recentRefBadge}>Video</span>
                            </span>
                          ) : null}
                          {(item.imageUrls ?? []).map((src, index) => (
                            <span key={`${src}-${index}`} className={styles.recentRefThumb} title={`Reference image ${index + 1}`}>
                              <img src={src} alt={`Reference image ${index + 1}`} loading="lazy" />
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {item.prompt ? (
                      <div className={styles.recentPromptBlock}>
                        <span className={styles.recentPromptLabel}>Prompt</span>
                        <p className={styles.recentPrompt}>{item.prompt}</p>
                      </div>
                    ) : null}
                    {item.error ? <p className={styles.recentError} role="status">{item.error}</p> : null}
                    <small className={styles.recentTime}>{new Date(item.createdAt).toLocaleString()}</small>
                    <div className={styles.actions} style={{ gap: 6 }}>
                      {onOpenTask ? <button type="button" disabled={busy} onClick={() => onOpenTask(item.taskId)}><span>Open in Library</span></button> : null}
                      {item.onReuse ? <button type="button" disabled={busy} onClick={item.onReuse}><span>Reuse</span></button> : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className={styles.privacy} style={{ marginTop: 10 }}>Your latest 3 creations will appear here.</p>
            )}
          </div>
        </aside>
      </div>

      <MediaPicker
        open={mediaPickerOpen}
        mode="image"
        remaining={Math.max(0, imageLimit - images.length)}
        siteId={siteId}
        customerId={customerId}
        csrfToken={csrfToken}
        loginHref={loginHref}
        busy={busy || uploadingImage}
        onClose={() => setMediaPickerOpen(false)}
        onUploadFiles={(files) => { void uploadImages(files); }}
        onPickLabels={(labels) => { pickedLabelsRef.current = { ...pickedLabelsRef.current, ...labels }; }}
        onPickUrls={(urls) => {
          appendReferenceImages(urls.map((url) => ({
            url,
            ...(pickedLabelsRef.current[url] ? { label: pickedLabelsRef.current[url] } : {}),
            kind: "library" as const
          })));
        }}
      />
      <PresenterPicker
        open={presenterPickerOpen}
        actors={actors}
        onClose={() => setPresenterPickerOpen(false)}
        onSelect={(actor, look) => {
          addPresenter(actor, look);
          setPresenterPickerOpen(false);
        }}
      />
      {productImportOpen ? (
        <div className={styles.modalOverlay} onClick={(event) => { if (event.target === event.currentTarget) setProductImportOpen(false); }}>
          <div className={styles.urlModal} role="dialog" aria-modal="true" aria-label="Import URL">
            <button type="button" className={styles.modalClose} onClick={() => setProductImportOpen(false)} aria-label="Close import dialog"><X size={20} aria-hidden="true" /></button>
            <ProductUrlImport
              siteId={siteId}
              customerId={customerId}
              csrfToken={csrfToken}
              loginHref={loginHref}
              onImported={(asset) => addImportedProductAssets([asset])}
              onImportedMany={(assets) => addImportedProductAssets(assets)}
            />
          </div>
        </div>
      ) : null}
      {imagePreview ? (
        <div className={styles.imagePreviewOverlay} onClick={(event) => { if (event.target === event.currentTarget) setImagePreview(null); }}>
          <figure className={styles.imagePreviewCard}>
            <img src={imagePreview.src} alt={imagePreview.alt} />
            <figcaption>{imagePreview.alt}</figcaption>
            <button type="button" className={styles.imagePreviewClose} onClick={() => setImagePreview(null)} aria-label="Close image preview"><X size={20} aria-hidden="true" /></button>
          </figure>
        </div>
      ) : null}
    </section>
  );
}
