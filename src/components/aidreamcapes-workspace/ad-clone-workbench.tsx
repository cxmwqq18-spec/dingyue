"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { customerFetch, customerJsonHeaders, csrfHeader } from "@/lib/client-csrf";
import { resolveFamilyChannel } from "@/lib/aidreamcapes-workspace/families";
import type {
  SceneId,
  TaskInput,
  VideoAspect,
  WorkspaceCatalog,
  WorkspaceModelFamily,
  WorkspaceTask
} from "@/lib/aidreamcapes-workspace/types";
import styles from "./ad-clone-workbench.module.css";

export type AdCloneWorkbenchProps = {
  siteId: string;
  customerId?: string;
  csrfToken?: string;
  loginHref: string;
  onOpenTask?: (taskId: string) => void;
  /** Kept for compatibility with existing workspace callers; remix uses its own prompt. */
  onRemakeStructure?: (structurePrompt: string) => void;
};

const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_REFERENCE_SECONDS = 30;
const MAX_IMAGES = 4;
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
  const map: Record<string, string> = {
    workspace_video_reference_unsupported: "This model can't accept a reference video. Choose another model or a shorter clip.",
    workspace_reference_not_owned: "One of the uploaded files is no longer available. Upload it again.",
    workspace_price_quote_changed: "The estimated cost changed. Review the new estimate and try again.",
    workspace_reference_file_too_large: "That file is too large. Videos can be up to 100 MB and images up to 10 MB.",
    workspace_reference_file_type_unsupported: "That file type isn't supported. Use MP4, MOV or WebM for video, or JPG, PNG or WebP for images.",
    workspace_images_invalid: "One of the uploaded images couldn't be used. Remove it and upload again.",
    workspace_required_field_missing: "Describe what should change in the video before generating.",
    workspace_creative_direction_required: "Describe what should change in the video before generating.",
    workspace_duration_unsupported: "This model doesn't support that duration. Pick another duration.",
    workspace_resolution_unsupported: "This model doesn't support that resolution.",
    workspace_aspect_unsupported: "This model doesn't support that aspect ratio.",
    workspace_video_provider_unavailable: "No video model is available right now. Try again shortly.",
    workspace_shot_duration_unsupported: "This model doesn't support that duration. Pick another duration.",
    not_enough_credits: "Not enough credits for this generation. Top up your balance and try again.",
    insufficient_credits: "Not enough credits for this generation. Top up your balance and try again.",
    revision_conflict: "This task changed in another tab. Check progress again.",
    task_busy: "This task is still working. Check progress again in a moment."
  };
  if (raw === QUOTE_STALE_ERROR) return "The price changed while you were editing. Review the updated estimate and try again.";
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
    .filter((model) => model.available && model.videoReferenceMax > 0)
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
  const fromCatalog = (catalog.families ?? []).filter((family) => family.available && family.videoReferenceMax > 0);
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

type UploadedVideo = { url: string; name: string; duration: number; width: number; height: number };
type RemixQuote = { available: boolean; credits?: number; reason?: string };
type RunResult = { taskId: string; title: string; videoUrl: string };

export function AdCloneWorkbench({ siteId, customerId, csrfToken, loginHref, onOpenTask }: AdCloneWorkbenchProps) {
  const id = useId();
  const mounted = useRef(true);
  const runSerial = useRef(0);
  const initializedVideo = useRef("");
  const quoteSerial = useRef(0);

  const [catalog, setCatalog] = useState<WorkspaceCatalog | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [video, setVideo] = useState<UploadedVideo | null>(null);
  const [videoError, setVideoError] = useState("");
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [prompt, setPrompt] = useState("");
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
  const [quoteTick, setQuoteTick] = useState(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      runSerial.current += 1;
      quoteSerial.current += 1;
    };
  }, []);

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

  // Pick a default family once the catalog arrives (prefer the server default).
  useEffect(() => {
    if (!families.length) return;
    if (familyKey && families.some((family) => family.key === familyKey)) return;
    const preferred = catalog?.defaultFamilyKey ? families.find((family) => family.key === catalog.defaultFamilyKey) : undefined;
    setFamilyKey((preferred ?? families[0]).key);
  }, [catalog?.defaultFamilyKey, families, familyKey]);

  // Initialize duration / aspect / resolution from the reference video once.
  useEffect(() => {
    if (!video || !selectedFamily || !Number.isFinite(video.duration) || video.duration <= 0) return;
    if (initializedVideo.current === video.url) return;
    initializedVideo.current = video.url;
    const detected = aspectFromSize(video.width, video.height);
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

  const videoTooLong = Boolean(video && Number.isFinite(video.duration) && video.duration > MAX_REFERENCE_SECONDS + 0.5);
  const promptText = prompt.trim();
  const imageLimit = Math.min(MAX_IMAGES, selectedFamily?.referenceImageMax ?? MAX_IMAGES);

  // Debounced price estimate for the current settings.
  useEffect(() => {
    if (!customerId || !video?.url || videoTooLong || !promptText || !channelId || !duration) {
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
              imageInputCount: imageUrls.length,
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
  }, [api, customerId, video?.url, videoTooLong, promptText, channelId, duration, aspect, resolution, imageUrls.length, quoteTick]);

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
    setStatus("Uploading your reference video…");
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await api<{ asset: { url: string } }>("/reference-upload", { method: "POST", body: form });
      if (!mounted.current) return;
      initializedVideo.current = "";
      setVideo({ url: response.asset.url, name: file.name, duration: 0, width: 0, height: 0 });
      setStatus("Reading the reference video…");
    } catch (cause) {
      if (!mounted.current) return;
      setError(cause instanceof Error ? cause.message : friendlyError(""));
      setStatus("");
    } finally {
      if (mounted.current) setUploadingVideo(false);
    }
  }

  function applyVideoMeta(url: string, element: HTMLVideoElement) {
    const seconds = element.duration;
    if (!Number.isFinite(seconds) || seconds <= 0) {
      setVideo((current) => {
        if (!current || current.url !== url || current.duration > 0) return current;
        setVideoError("We couldn't read this video's length. Export it as an MP4 (H.264) and upload again.");
        return current;
      });
      return;
    }
    setVideo((current) => {
      if (!current || current.url !== url) return current;
      if (current.duration === seconds && current.width === element.videoWidth && current.height === element.videoHeight) return current;
      return { ...current, duration: seconds, width: element.videoWidth, height: element.videoHeight };
    });
    if (seconds > MAX_REFERENCE_SECONDS + 0.5) {
      setVideoError(`This clip is ${Math.round(seconds)}s. Reference videos must be ${MAX_REFERENCE_SECONDS} seconds or shorter — trim it and upload again.`);
    } else {
      setVideoError("");
    }
    setStatus((current) => (current.startsWith("Reading") ? "" : current));
  }

  async function uploadImages(files: File[]) {
    if (!files.length) return;
    setError("");
    setUploadingImage(true);
    try {
      const remaining = Math.max(0, imageLimit - imageUrls.length);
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
          setError("That image is larger than 10 MB. Choose a smaller image.");
          break;
        }
        const form = new FormData();
        form.append("file", file);
        const response = await api<{ asset: { url: string } }>("/reference-upload", { method: "POST", body: form });
        if (!mounted.current) return;
        setImageUrls((current) => (current.length >= imageLimit ? current : [...current, response.asset.url]));
      }
    } catch (cause) {
      if (!mounted.current) return;
      setError(cause instanceof Error ? cause.message : friendlyError(""));
    } finally {
      if (mounted.current) setUploadingImage(false);
    }
  }

  function insertSnippet(snippet: string) {
    setPrompt((current) => {
      const trimmed = current.trimEnd();
      const next = trimmed ? `${trimmed} ${snippet}` : snippet;
      return next.slice(0, 10000);
    });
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

  async function runRemix(taskId: string, title: string) {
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
      setResult({ taskId, title: finalTask.title || title, videoUrl: finalTask.video.finalUrl });
      setStatus(`Your video “${finalTask.title || title}” is ready.`);
      setBusy(false);
    } catch (cause) {
      if (!mounted.current || serial !== runSerial.current) return;
      if (cause instanceof Error && cause.message === "run_superseded") return;
      // A transient polling hiccup must not claim a running generation failed:
      // re-read the task and recover a finished clip if it already exists.
      let latest: WorkspaceTask | null = null;
      try { latest = await getTask(taskId); } catch { latest = null; }
      if (latest?.video?.finalUrl) {
        setResult({ taskId, title: latest.title || title, videoUrl: latest.video.finalUrl });
        setStatus(`Your video “${latest.title || title}” is ready.`);
        setError("");
      } else {
        setError(cause instanceof Error ? friendlyError(cause.message) : friendlyError(""));
        setStatus("Generation stopped before the video finished. Check progress or start a new remix.");
      }
      setBusy(false);
    }
  }

  async function generate() {
    if (!customerId || !video?.url || videoTooLong || !promptText || !channelId || !duration || busy) return;
    if (!quote?.available) {
      setError(quote?.reason ? friendlyError(quote.reason) : "Review the estimate before generating.");
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    setStatus("Starting your video…");
    try {
      const withImages = imageUrls.length > 0;
      const sceneId: SceneId = withImages ? "process_demo" : "text_to_video";
      const scene = catalog?.scenes.find((item) => item.id === sceneId);
      const input: TaskInput = {
        images: withImages ? { productImages: imageUrls.slice(0, 8) } : {},
        fields: withImages ? { steps: promptText } : { description: promptText },
        options: { duration, aspect, resolution, style: scene?.styleDefault ?? "natural", language: "en", subtitle: false },
        direct: true,
        creativeDirection: promptText,
        referenceVideos: [video.url],
        ...(channelId ? { modelId: channelId } : {})
      };
      const title = promptText.slice(0, 80).trim() || "Video remix";
      const response = await api<{ task: WorkspaceTask }>("/tasks", {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: { sceneId, input, title }
      });
      if (!mounted.current) return;
      void runRemix(response.task.taskId, response.task.title);
    } catch (cause) {
      if (!mounted.current) return;
      setError(cause instanceof Error ? friendlyError(cause.message) : friendlyError(""));
      setStatus("");
      setBusy(false);
    }
  }

  function resetAll() {
    runSerial.current += 1;
    quoteSerial.current += 1;
    initializedVideo.current = "";
    setVideo(null);
    setVideoError("");
    setImageUrls([]);
    setPrompt("");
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
    video?.url && !videoError && !videoTooLong && promptText && quote?.available && channelId && duration &&
    !busy && !uploadingVideo && !uploadingImage
  );
  const busyLabel = busy ? (status || "Working…") : status;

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
        <span>{busyLabel || (catalogError ? catalogError : videoError ? videoError : "Upload a reference video to begin.")}</span>
      </div>

      {error ? (
        <div className={styles.error} role="alert">
          <span>{error}</span>
          {latestTaskId && !busy ? <button type="button" onClick={() => onOpenTask?.(latestTaskId)}><span>Open in Library</span></button> : null}
          {latestTaskId && !busy ? <button type="button" onClick={() => void runRemix(latestTaskId, "Video remix")}><span>Check progress</span></button> : null}
        </div>
      ) : null}

      {result ? (
        <section className={styles.card} aria-label="Your remix">
          <div className={styles.sectionTitle}>
            <span className={styles.number}>✓</span>
            <h2>Your remix</h2>
          </div>
          <video className={styles.preview} src={result.videoUrl} controls playsInline preload="metadata" />
          <div className={styles.actions}>
            {onOpenTask ? <button type="button" className={styles.primary} onClick={() => onOpenTask(result.taskId)}><span>Open in Library</span></button> : null}
            <button type="button" disabled={busy} onClick={resetAll}><span>Start another remix</span></button>
          </div>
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
                <span>{uploadingVideo ? "Uploading…" : "Upload a reference video"}</span>
                <small>MP4, MOV or WebM · up to 100 MB · {MAX_REFERENCE_SECONDS} seconds max</small>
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
                <video
                  className={styles.preview}
                  src={video.url}
                  controls
                  playsInline
                  preload="metadata"
                  onLoadedMetadata={(event) => applyVideoMeta(video.url, event.currentTarget)}
                  onDurationChange={(event) => applyVideoMeta(video.url, event.currentTarget)}
                />
                <div className={styles.actions}>
                  <span className={styles.note}>
                    {video.name}
                    {Number.isFinite(video.duration) && video.duration > 0
                      ? ` · ${video.duration.toFixed(1)}s · ${aspectFromSize(video.width, video.height)}`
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
            <label className={styles.field}>
              <span>Describe the changes</span>
              <textarea
                value={prompt}
                disabled={busy}
                maxLength={10000}
                rows={7}
                placeholder="Example: Replace the product shown from 0-5s with the product in @img1. Keep the same camera movement and timing. Change all on-screen text to “Summer Sale”."
                onChange={(event) => setPrompt(event.target.value)}
              />
            </label>
            <p className={styles.note}>
              Be specific about what to replace and when (for example “0-5s”, “from 10s to the end”). Everything you don’t mention is preserved from the reference video.
            </p>

            <div className={styles.sectionTitle} style={{ marginTop: 22 }}>
              <span className={styles.number}>+</span>
              <h2>Product or presenter images <small style={{ fontWeight: 400, color: "var(--muted, #727782)" }}>optional</small></h2>
            </div>
            {imageUrls.length ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
                {imageUrls.map((url, index) => (
                  <figure key={`${url}-${index}`} style={{ position: "relative", margin: 0, width: 96 }}>
                    <img src={url} alt={`Reference @img${index + 1}`} style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line, #e3e6ec)", display: "block" }} />
                    <figcaption style={{ fontSize: 11, color: "var(--muted, #727782)", marginTop: 4 }}>@img{index + 1}</figcaption>
                    <button
                      type="button"
                      aria-label={`Remove image ${index + 1}`}
                      disabled={busy || uploadingImage}
                      onClick={() => setImageUrls((current) => current.filter((_, position) => position !== index))}
                      style={{ position: "absolute", top: 4, right: 4, minHeight: 24, padding: "2px 7px", fontSize: 11 }}
                    >
                      <span>×</span>
                    </button>
                  </figure>
                ))}
              </div>
            ) : null}
            {imageUrls.length < imageLimit ? (
              <label className={styles.upload} style={{ minHeight: 84 }}>
                <span>{uploadingImage ? "Uploading…" : "Add product or presenter images"}</span>
                <small>JPG, PNG or WebP · up to {imageLimit} images · you can reference them as @img1, @img2…</small>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  multiple
                  disabled={busy || uploadingImage}
                  onChange={(event) => {
                    const files = Array.from(event.target.files ?? []);
                    event.target.value = "";
                    if (files.length) void uploadImages(files);
                  }}
                />
              </label>
            ) : (
              <p className={styles.note}>You’ve added the maximum of {imageLimit} reference images for this model.</p>
            )}
          </section>

          <section className={styles.card}>
            <div className={styles.sectionTitle}>
              <span className={styles.number}>03</span>
              <h2>Output settings</h2>
            </div>
            {catalogError && !families.length ? (
              <p className={styles.note}>{catalogError}</p>
            ) : !families.length ? (
              <p className={styles.note}>No video model that accepts reference videos is available right now. Try again shortly.</p>
            ) : (
              <>
                <label className={styles.field}>
                  <span>Model</span>
                  <select value={selectedFamily?.key ?? ""} disabled={busy} onChange={(event) => setFamilyKey(event.target.value)}>
                    {families.map((family) => (
                      <option key={family.key} value={family.key}>{family.displayName}</option>
                    ))}
                  </select>
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
                  <label className={styles.field}>
                    <span>Duration</span>
                    <select value={duration} disabled={busy} onChange={(event) => setDuration(Number(event.target.value))}>
                      {durationChoices.map((value) => (
                        <option key={value} value={value}>{value}s</option>
                      ))}
                    </select>
                  </label>
                  <label className={styles.field}>
                    <span>Aspect</span>
                    <select value={aspect} disabled={busy} onChange={(event) => setAspect(event.target.value as VideoAspect)}>
                      {aspectChoices.map((value) => (
                        <option key={value} value={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                  <label className={styles.field}>
                    <span>Resolution</span>
                    <select value={resolution} disabled={busy} onChange={(event) => setResolution(event.target.value)}>
                      {resolutionChoices.map((value) => (
                        <option key={value} value={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className={styles.note}>
                  {quoting
                    ? "Checking the estimated cost…"
                    : quote?.available
                      ? `Estimated cost: ${quote.credits ?? 0} credits for a ${duration}s clip.`
                      : quote
                        ? friendlyError(quote.reason)
                        : "Add a reference video and describe what should change to see the estimated cost."}
                </p>
                <div className={styles.actions}>
                  <button type="button" className={styles.primary} disabled={!canGenerate} onClick={() => void generate()}>
                    <span>{busy ? (status || "Working…") : quoting ? "Checking price…" : `Generate remix${quote?.available && quote.credits !== undefined ? ` · ${quote.credits} credits` : ""}`}</span>
                  </button>
                  {busy ? <button type="button" onClick={() => { runSerial.current += 1; setBusy(false); setStatus("Tracking stopped in this tab — the video keeps rendering in your Library."); }}><span>Stop tracking</span></button> : null}
                  {video || prompt || imageUrls.length || result ? <button type="button" disabled={busy} onClick={resetAll}><span>Start over</span></button> : null}
                </div>
              </>
            )}
          </section>
        </div>

        <aside className={styles.library} aria-label="Summary">
          <div className={styles.libraryHeading}>
            <h2>Summary</h2>
          </div>
          <p className={styles.privacy}>
            {video ? `Reference: ${video.name}${video.duration > 0 ? ` (${Math.round(video.duration)}s)` : ""}` : "Reference video: not uploaded yet."}
            <br />
            {selectedFamily ? `Model: ${selectedFamily.displayName}` : "Model: —"}
            <br />
            {imageUrls.length ? `${imageUrls.length} reference image${imageUrls.length === 1 ? "" : "s"}` : "No reference images"}
            <br />
            {duration ? `Output: ${duration}s · ${aspect} · ${resolution}` : ""}
          </p>
          <p className={styles.privacy}>
            Only upload videos you own or have permission to use. Your reference video and images stay private to your workspace and are sent only to the video model for this generation.
          </p>
        </aside>
      </div>
    </section>
  );
}
