"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { customerJsonHeaders, customerFetch } from "@/lib/client-csrf";
import { WORKSPACE_LANGUAGES } from "@/lib/aidreamcapes-workspace/catalogs";
import {
  SUBTITLE_ASS_BASE_FONT_SIZE,
  SUBTITLE_ASS_BOTTOM_MARGIN,
  SUBTITLE_ASS_FLOATING_MARGIN,
  SUBTITLE_ASS_PLAY_RES_Y,
  SUBTITLE_ASS_SIZE_SCALE,
  SUBTITLE_OPS,
  subtitleOpErrorText,
  subtitleOpLabel,
  type SubtitleOpId,
  type SubtitleOpSettings
} from "@/lib/aidreamcapes-workspace/subtitle-ops";
import type { SubtitleBackdrop, SubtitleStyle, SubtitleTextColor, SubtitleTextPosition, SubtitleTextSize, WorkspaceTask } from "@/lib/aidreamcapes-workspace/types";
import { defaultOverlayLayer, type OverlayLayer, type OverlayLayerKind } from "@/lib/aidreamcapes-workspace/overlay-layers";
import { OverlayEditorPanel, OverlayPreview } from "./subtitle-overlays";
import styles from "./subtitle-workbench.module.css";

/** A burn-in job tracked by the workspace so it survives view switches. */
export interface SubtitleActiveJob {
  jobId: string;
  taskId: string;
  taskTitle: string;
  opId: SubtitleOpId;
  startedAt: number;
}

const dayFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const PAGE_SIZE = 10;
const CUSTOM_TEXT_MAX = 800;
type EditorTab = "subtitles" | OverlayLayerKind;
const EDITOR_TABS: { value: EditorTab; label: string }[] = [
  { value: "subtitles", label: "字幕" },
  { value: "brand", label: "品牌文案" },
  { value: "cta", label: "CTA 按钮" },
  { value: "logo", label: "Logo / 图标" }
];

function overlayValidationMessage(layers: OverlayLayer[], duration: number): string {
  for (const layer of layers) {
    if (layer.kind === "brand" && !layer.text.trim()) return "请填写品牌文案的主标题。";
    if (layer.kind === "cta" && !layer.text.trim()) return "请填写 CTA 按钮文字。";
    if (layer.kind === "logo" && !layer.assetId) return "请先上传 Logo / 图标。";
    if (layer.start !== undefined && layer.start >= duration) return `${layer.kind === "brand" ? "品牌文案" : layer.kind === "cta" ? "CTA 按钮" : "Logo"} 的开始时间超出了视频时长。`;
    if (layer.end !== undefined && layer.end > duration + 0.05) return `${layer.kind === "brand" ? "品牌文案" : layer.kind === "cta" ? "CTA 按钮" : "Logo"} 的结束时间超出了视频时长。`;
    if (layer.start !== undefined && layer.end !== undefined && layer.end <= layer.start) return "图层的结束时间必须晚于开始时间。";
  }
  return "";
}

function overlayRequestError(code: string): string {
  if (code === "revision_conflict" || code === "task_busy") return "视频已在其他窗口更新，请刷新页面后再试。";
  if (code.startsWith("workspace_edit_overlay")) return "图层内容或位置校验失败，请检查文字、Logo 和时间范围。";
  if (code === "workspace_reference_file_type_unsupported" || code === "workspace_overlay_file_type_unsupported") return "Logo 只支持 PNG / JPG / WebP。";
  if (code === "workspace_overlay_file_too_large") return "Logo 图片不能超过 8MB。";
  if (code === "workspace_edit_render_not_ready") return "当前视频还没有准备好编辑，请稍后再试。";
  return code || "生成新版本失败，请稍后重试。";
}

type StyleChoice = "auto" | SubtitleStyle;
type BackdropChoice = "auto" | SubtitleBackdrop;

const STYLE_CHOICES: { value: StyleChoice; label: string; sub?: string }[] = [
  { value: "auto", label: "Auto", sub: "AI picks" },
  { value: "classic", label: "Classic" },
  { value: "bold", label: "Bold" },
  { value: "minimal", label: "Minimal" }
];
const SIZE_CHOICES: { value: SubtitleTextSize; label: string; sample: number }[] = [
  { value: "small", label: "Small", sample: 10 },
  { value: "medium", label: "Medium", sample: 13 },
  { value: "large", label: "Large", sample: 17 }
];
const POSITION_CHOICES: { value: SubtitleTextPosition; label: string }[] = [
  { value: "bottom", label: "Bottom" },
  { value: "middle", label: "Middle" },
  { value: "top", label: "Top" }
];
const COLOR_CHOICES: { value: SubtitleTextColor; label: string; swatch: string }[] = [
  { value: "white", label: "White", swatch: "#ffffff" },
  { value: "yellow", label: "Yellow", swatch: "#ffe14d" },
  { value: "cyan", label: "Cyan", swatch: "#4dffff" },
  { value: "black", label: "Black", swatch: "#1a1a1a" }
];
const BACKDROP_CHOICES: { value: BackdropChoice; label: string; sub?: string }[] = [
  { value: "auto", label: "Auto", sub: "Follows style" },
  { value: "none", label: "None" },
  { value: "box", label: "Box" },
  { value: "outline", label: "Outline" }
];

/** Card cover: the reference image first, otherwise the finished video's first frame. */
function taskCover(item: WorkspaceTask): { kind: "image" | "video"; url: string } | null {
  const firstImage = Object.values(item.input.images ?? {}).flat().find(Boolean);
  if (firstImage) return { kind: "image", url: firstImage };
  if (item.video?.status === "done" && item.video.finalUrl && !item.video.stale) return { kind: "video", url: item.video.finalUrl };
  return null;
}

interface SubtitleVersion {
  renderId: string;
  url: string;
  number: number;
  hasCaptions: boolean;
  overlayLabel: string;
  isCurrent: boolean;
}

function overlayVersionLabel(render: unknown): string {
  const settings = (render as { editSettings?: { overlayLayers?: Array<{ kind?: string }> } } | undefined)?.editSettings;
  const kinds = new Set((settings?.overlayLayers ?? []).map((layer) => layer?.kind).filter((kind): kind is string => typeof kind === "string"));
  const labels = [kinds.has("brand") ? "Brand" : "", kinds.has("cta") ? "CTA" : "", kinds.has("logo") ? "Logo" : ""].filter(Boolean);
  return labels.length ? labels.join("+") : "";
}

/** Every kept render of the task, newest last; the original stays playable and nothing is overwritten. */
function taskVersions(task: WorkspaceTask): SubtitleVersion[] {
  // finalUrl is task-scoped and always serves the current version, so history
  // entries need the renderId-scoped output URL to play their own file.
  const versionUrl = (renderId: string) =>
    `/api/sites/${task.siteId}/aivideosugc/tasks/${task.taskId}/output?kind=video&renderId=${encodeURIComponent(renderId)}`;
  const versions: SubtitleVersion[] = [];
  // List summaries strip videoHistory for payload weight (store.ts
  // publicTaskSummary) — a list task degrades to its current render only; the
  // full history arrives with the by-id fetch when the drawer opens.
  const history = task.videoHistory ?? [];
  history.forEach((entry, index) => {
    if (entry.status === "done" && entry.finalUrl && entry.renderId !== task.video?.renderId) {
      versions.push({ renderId: entry.renderId, url: versionUrl(entry.renderId), number: index + 1, hasCaptions: Boolean(entry.captionLines?.length), overlayLabel: overlayVersionLabel(entry), isCurrent: false });
    }
  });
  if (task.video?.status === "done" && task.video.finalUrl) {
    versions.push({ renderId: task.video.renderId, url: task.video.finalUrl, number: versions.length + 1, hasCaptions: Boolean(task.video.captionLines?.length), overlayLabel: overlayVersionLabel(task.video), isCurrent: true });
  }
  return versions;
}

export function SubtitleWorkbench({ siteId, csrfToken, activeJob, onJobStarted, createVideoHref }: {
  siteId: string;
  csrfToken?: string;
  activeJob: SubtitleActiveJob | null;
  onJobStarted: (job: SubtitleActiveJob) => void;
  createVideoHref?: string;
}) {
  const requestRoot = `/api/sites/${encodeURIComponent(siteId)}/aivideosugc`;
  const [items, setItems] = useState<WorkspaceTask[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [subtitleFilter, setSubtitleFilter] = useState<"all" | "with" | "without">("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [versionId, setVersionId] = useState("");
  const [activeOp, setActiveOp] = useState<SubtitleOpId>("captions_polish");
  const [customText, setCustomText] = useState("");
  const [startingOp, setStartingOp] = useState<SubtitleOpId | null>(null);
  const [error, setError] = useState("");
  const [styleChoice, setStyleChoice] = useState<StyleChoice>("auto");
  const [sizeChoice, setSizeChoice] = useState<SubtitleTextSize>("medium");
  const [positionChoice, setPositionChoice] = useState<SubtitleTextPosition>("bottom");
  const [colorChoice, setColorChoice] = useState<SubtitleTextColor>("white");
  const [backdropChoice, setBackdropChoice] = useState<BackdropChoice>("auto");
  const [editorTab, setEditorTab] = useState<EditorTab>("subtitles");
  const [overlayLayers, setOverlayLayers] = useState<OverlayLayer[]>([]);
  const [savedOverlayLayers, setSavedOverlayLayers] = useState<OverlayLayer[]>([]);
  const [overlayRendering, setOverlayRendering] = useState(false);
  const [overlayMessage, setOverlayMessage] = useState("");
  const [overlayError, setOverlayError] = useState("");
  const [editDuration, setEditDuration] = useState<number | null>(null);
  const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 });
  const [previewTime, setPreviewTime] = useState(0);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const aliveRef = useRef(true);
  // Mirror of items for callbacks that must compare against the freshest list
  // without becoming render dependencies.
  const itemsRef = useRef<WorkspaceTask[]>([]);
  // Keeps the editor stable while a search hides the selected video's card.
  const selectedCacheRef = useRef<WorkspaceTask | null>(null);

  // StrictMode (dev) runs mount → cleanup → mount: reset the flag in the
  // effect body, or the second mount inherits false and the list never
  // leaves its loading state. Production single-mount is unaffected.
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);
  useEffect(() => { itemsRef.current = items; }, [items]);

  const headers = useCallback(() => ({
    ...customerJsonHeaders(siteId),
    ...(csrfToken ? { "x-csrf-token": csrfToken } : {})
  }), [siteId, csrfToken]);

  const fetchPage = useCallback(async (offset: number) => {
    if (offset === 0) setListLoading(true); else setLoadingMore(true);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset), filter: "subtitle_ready" });
      if (search) params.set("q", search);
      if (subtitleFilter !== "all") params.set("subtitle", subtitleFilter);
      const response = await customerFetch(siteId, `${requestRoot}/tasks?${params.toString()}`, { credentials: "same-origin", cache: "no-store", headers: headers() });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(String(payload.error || `http_${response.status}`));
      const tasks = (payload.tasks ?? []) as WorkspaceTask[];
      if (aliveRef.current) {
        // Known task ids keep the pager honest: if a page repeats rows the
        // server already sent (ordering races while jobs update timestamps),
        // appending nothing must end the paging, or the sentinel stays in
        // view and the list refetches forever, jittering at the bottom.
        const known = new Set(itemsRef.current.map((item) => item.taskId));
        const added = offset === 0 ? tasks.length : tasks.filter((task) => !known.has(task.taskId)).length;
        setItems((current) => offset === 0 ? tasks : [...current, ...tasks.filter((task) => !current.some((item) => item.taskId === task.taskId))]);
        setHasMore(Boolean(payload.hasMore) && added > 0);
        setListError("");
      }
    } catch (caught) {
      if (aliveRef.current) setListError(caught instanceof Error ? caught.message : "Couldn't load your videos.");
    } finally {
      if (aliveRef.current) { setListLoading(false); setLoadingMore(false); }
    }
  }, [requestRoot, headers, search, subtitleFilter]);

  // A fresh query restarts the pager from the first page.
  useEffect(() => { void fetchPage(0); }, [fetchPage]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
    }, 400);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Scroll pagination: append the next page when the sentinel comes into view.
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loadingMore || listLoading) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void fetchPage(items.length);
    }, { rootMargin: "240px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [fetchPage, hasMore, items.length, listLoading, loadingMore]);

  // A deep link can name the video to select even when it is outside the
  // first page; fetch it once and pin it to the top of the list.
  const deepLinkDoneRef = useRef(false);
  useEffect(() => {
    if (deepLinkDoneRef.current || listLoading) return;
    deepLinkDoneRef.current = true;
    const requested = new URLSearchParams(window.location.search).get("task");
    if (!requested) return;
    if (items.some((item) => item.taskId === requested)) return;
    void (async () => {
      try {
        const response = await customerFetch(siteId, `${requestRoot}/tasks/${encodeURIComponent(requested)}`, { credentials: "same-origin", cache: "no-store", headers: headers() });
        if (!response.ok) return;
        const payload = await response.json().catch(() => ({}));
        const task = payload.task as WorkspaceTask | undefined;
        if (aliveRef.current && task?.video?.status === "done" && task.video.finalUrl) {
          setItems((current) => current.some((item) => item.taskId === task.taskId) ? current : [task, ...current]);
        }
      } catch { /* deep links are best-effort */ }
    })();
  }, [items, listLoading, requestRoot, headers]);

  // Without a deep link the first finished video is selected.
  useEffect(() => {
    if (selectedId && items.some((item) => item.taskId === selectedId)) return;
    const requested = new URLSearchParams(window.location.search).get("task");
    const next = requested && items.some((item) => item.taskId === requested) ? requested : items[0]?.taskId ?? "";
    setSelectedId(next);
    setError("");
  }, [items, selectedId]);

  // The studio list is a payload-light summary that strips videoHistory, so the
  // version tabs would only ever show the current render. Load the full task
  // for the selected video once so Original and earlier subtitled versions are
  // listed (the subtitle op keeps the library video untouched and only adds a
  // version).
  const fullTaskIdsRef = useRef(new Set<string>());
  useEffect(() => {
    if (!selectedId || fullTaskIdsRef.current.has(selectedId)) return;
    fullTaskIdsRef.current.add(selectedId);
    void (async () => {
      try {
        const response = await customerFetch(siteId, `${requestRoot}/tasks/${encodeURIComponent(selectedId)}`, { credentials: "same-origin", cache: "no-store", headers: headers() });
        if (!response.ok) { fullTaskIdsRef.current.delete(selectedId); return; }
        const payload = await response.json().catch(() => ({}));
        const task = payload.task as WorkspaceTask | undefined;
        if (!aliveRef.current || !task) return;
        setItems((current) => current.map((item) => item.taskId === task.taskId ? task : item));
      } catch {
        // A retry happens on the next selection change.
        fullTaskIdsRef.current.delete(selectedId);
      }
    })();
  }, [selectedId, requestRoot, headers]);

  // Load the persisted overlay layers for the selected video. The existing
  // subtitle actions stay independent from this endpoint and state.
  useEffect(() => {
    setOverlayMessage("");
    setOverlayError("");
    if (!selectedId) {
      setOverlayLayers([]);
      setSavedOverlayLayers([]);
      setEditDuration(null);
      return;
    }
    setOverlayLayers([]);
    setSavedOverlayLayers([]);
    setEditDuration(null);
    setPreviewTime(0);
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await customerFetch(siteId, `${requestRoot}/tasks/${encodeURIComponent(selectedId)}/edit`, {
          credentials: "same-origin",
          cache: "no-store",
          headers: headers(),
          signal: controller.signal
        });
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setOverlayLayers([]);
          setSavedOverlayLayers([]);
          return;
        }
        const payload = await response.json().catch(() => ({}));
        const layers = Array.isArray(payload.settings?.overlayLayers) ? payload.settings.overlayLayers as OverlayLayer[] : [];
        if (controller.signal.aborted) return;
        setOverlayLayers(layers);
        setSavedOverlayLayers(layers);
        setEditDuration(Number.isFinite(Number(payload.duration)) ? Number(payload.duration) : null);
      } catch {
        if (!controller.signal.aborted) {
          setOverlayLayers([]);
          setSavedOverlayLayers([]);
        }
      }
    })();
    return () => controller.abort();
  }, [selectedId, requestRoot, headers]);

  // When the workspace reports the burn-in job finished, refresh that task so
  // the new version appears in the tabs without a manual reload.
  const prevJobRef = useRef<SubtitleActiveJob | null>(null);
  useEffect(() => {
    const prev = prevJobRef.current;
    prevJobRef.current = activeJob;
    if (!prev || activeJob) return;
    const finishedId = prev.taskId;
    void (async () => {
      try {
        const response = await customerFetch(siteId, `${requestRoot}/tasks/${encodeURIComponent(finishedId)}`, { credentials: "same-origin", cache: "no-store", headers: headers() });
        if (!response.ok) return;
        const payload = await response.json().catch(() => ({}));
        const task = payload.task as WorkspaceTask | undefined;
        if (aliveRef.current && task) {
          setItems((current) => current.some((item) => item.taskId === task.taskId)
            ? current.map((item) => item.taskId === task.taskId ? task : item)
            : [task, ...current]);
        }
      } catch { /* the workspace notice covers the outcome */ }
    })();
  }, [activeJob, requestRoot, headers]);

  const selected = items.find((item) => item.taskId === selectedId) ?? null;
  if (selected) selectedCacheRef.current = selected;
  const selectedTask = selected ?? selectedCacheRef.current;
  const selectedBusy = Boolean(activeJob && activeJob.taskId === selectedId);
  const activeDuration = editDuration ?? Number((selectedTask?.video as { editDuration?: number } | undefined)?.editDuration) ?? Number(selectedTask?.input.options.duration) ?? 15;
  const overlayDirty = JSON.stringify(overlayLayers) !== JSON.stringify(savedOverlayLayers);
  const overlayErrorValidation = overlayValidationMessage(overlayLayers, activeDuration);

  function updateOverlayLayer(next: OverlayLayer) {
    setOverlayLayers((current) => current.some((layer) => layer.kind === next.kind)
      ? current.map((layer) => layer.kind === next.kind ? next : layer)
      : [...current, next]);
    setOverlayError("");
    setOverlayMessage("");
  }
  function addOverlayLayer(kind: OverlayLayerKind) {
    setOverlayLayers((current) => current.some((layer) => layer.kind === kind) ? current : [...current, defaultOverlayLayer(kind)]);
    setOverlayError("");
    setOverlayMessage("");
  }
  function removeOverlayLayer(kind: OverlayLayerKind) {
    setOverlayLayers((current) => current.filter((layer) => layer.kind !== kind));
    setOverlayError("");
    setOverlayMessage("");
  }
  function moveOverlayLayer(kind: OverlayLayerKind, x: number, y: number) {
    setOverlayLayers((current) => current.map((layer) => layer.kind === kind ? { ...layer, x, y } : layer));
    setOverlayMessage("");
  }
  async function uploadOverlayLogo(file: File): Promise<string> {
    const form = new FormData();
    form.append("file", file);
    const response = await customerFetch(siteId, `${requestRoot}/overlay-assets`, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: headers(),
      body: form
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(overlayRequestError(String(payload.error || `http_${response.status}`)));
    const assetId = typeof payload.asset?.id === "string" ? payload.asset.id : "";
    if (!assetId) throw new Error("Logo 上传失败，请重试。");
    return assetId;
  }
  async function renderOverlayVersion() {
    if (!selectedTask || overlayRendering || selectedBusy || !overlayDirty) return;
    const validation = overlayValidationMessage(overlayLayers, activeDuration);
    if (validation) {
      setOverlayError(validation);
      return;
    }
    setOverlayRendering(true);
    setOverlayError("");
    setOverlayMessage("");
    try {
      const response = await customerFetch(siteId, `${requestRoot}/tasks/${encodeURIComponent(selectedTask.taskId)}/edit`, {
        method: "PATCH",
        credentials: "same-origin",
        cache: "no-store",
        headers: { ...headers(), "if-match": String(selectedTask.revision) },
        body: JSON.stringify({ revision: selectedTask.revision, edits: { overlayLayers } })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(overlayRequestError(String(payload.error || `http_${response.status}`)));
      const normalizedLayers = Array.isArray(payload.settings?.overlayLayers) ? payload.settings.overlayLayers as OverlayLayer[] : overlayLayers;
      setOverlayLayers(normalizedLayers);
      setSavedOverlayLayers(normalizedLayers);
      if (Number.isFinite(Number(payload.duration))) setEditDuration(Number(payload.duration));
      const taskResponse = await customerFetch(siteId, `${requestRoot}/tasks/${encodeURIComponent(selectedTask.taskId)}`, {
        credentials: "same-origin",
        cache: "no-store",
        headers: headers()
      });
      if (taskResponse.ok) {
        const taskPayload = await taskResponse.json().catch(() => ({}));
        const updatedTask = taskPayload.task as WorkspaceTask | undefined;
        if (updatedTask && aliveRef.current) {
          setItems((current) => current.some((item) => item.taskId === updatedTask.taskId)
            ? current.map((item) => item.taskId === updatedTask.taskId ? updatedTask : item)
            : [updatedTask, ...current]);
          if (typeof payload.renderId === "string") setVersionId(payload.renderId);
          setPreviewTime(0);
        }
      }
      setOverlayMessage("新版本已生成，旧版本和字幕版本都保留在右侧版本 Tab 中。");
    } catch (caught) {
      setOverlayError(caught instanceof Error ? caught.message : "生成新版本失败");
    } finally {
      setOverlayRendering(false);
    }
  }

  // Only deviations from the defaults are sent; the server keeps automatic dimensions to the AI plan.
  const settings: SubtitleOpSettings = useMemo(() => ({
    ...(styleChoice !== "auto" ? { style: styleChoice } : {}),
    ...(sizeChoice !== "medium" ? { size: sizeChoice } : {}),
    ...(positionChoice !== "bottom" ? { position: positionChoice } : {}),
    ...(colorChoice !== "white" ? { color: colorChoice } : {}),
    ...(backdropChoice !== "auto" ? { backdrop: backdropChoice } : {})
  }), [styleChoice, sizeChoice, positionChoice, colorChoice, backdropChoice]);

  const runOp = useCallback(async (opId: SubtitleOpId) => {
    if (!selectedTask || startingOp || selectedBusy) return;
    setStartingOp(opId); setError("");
    try {
      // The workspace tracks the returned job, so progress keeps running when
      // this page is left and the single-flight endpoint replays the same job
      // if the action is triggered again.
      const response = await customerFetch(siteId, `${requestRoot}/tasks/${encodeURIComponent(selectedTask.taskId)}/subtitle-ops`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { ...headers(), "idempotency-key": crypto.randomUUID() },
        body: JSON.stringify({
          opId,
          settings: {
            ...settings,
            // Written content only applies to the promo/copy operations;
            // caption dialogue always comes from the video's own speech.
            ...(opId !== "captions_polish" && customText.trim() ? { text: customText.trim() } : {})
          }
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(subtitleOpErrorText(payload.error || `http_${response.status}`));
      const jobId = String(payload.job?.id ?? "");
      if (!jobId) throw new Error(subtitleOpErrorText("workspace_subtitle_op_failed"));
      if (aliveRef.current) onJobStarted({ jobId, taskId: selectedTask.taskId, taskTitle: selectedTask.title, opId, startedAt: Date.now() });
    } catch (caught) {
      if (aliveRef.current) setError(caught instanceof Error ? caught.message : subtitleOpErrorText(undefined));
    } finally {
      if (aliveRef.current) setStartingOp(null);
    }
  }, [selectedTask, startingOp, selectedBusy, requestRoot, headers, onJobStarted, settings, customText]);

  const languageLabel = selectedTask
    ? WORKSPACE_LANGUAGES.find((item) => item.value === (selectedTask.storyboard?.lang ?? selectedTask.input.options.language))?.label ?? ""
    : "";
  const versions = selectedTask ? taskVersions(selectedTask) : [];
  const activeVersion = versions.find((version) => version.renderId === versionId) ?? versions[versions.length - 1] ?? null;
  const aspectRatio = selectedTask?.input.options.aspect ? selectedTask.input.options.aspect.replace(":", " / ") : "16 / 9";
  useEffect(() => {
    const node = previewStageRef.current;
    if (!node) return;
    const update = () => {
      const rect = node.getBoundingClientRect();
      setPreviewSize({ width: Math.max(0, Math.floor(rect.width)), height: Math.max(0, Math.floor(rect.height)) });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [selectedId, selectedTask?.taskId, activeVersion?.renderId]);

  const chipClass = (active: boolean) => `${styles.chip} ${active ? styles.chipActive : ""}`;
  // The preview stage is a scaled-down replica of the real video frame: the
  // same aspect ratio, and font/margins converted from libass script units
  // (PlayResY=288) with the same uniform scale, so size, position and line
  // wrapping match the burned-in result.
  const aspectValue = useMemo(() => {
    const [w, h] = (selectedTask?.input.options.aspect ?? "16:9").split(":").map(Number);
    return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? w / h : 16 / 9;
  }, [selectedTask?.input.options.aspect]);
  const previewFit = useMemo(() => {
    const maxWidth = previewSize.width;
    const maxHeight = previewSize.height;
    if (!maxWidth || !maxHeight) return { width: 0, height: 0 };
    if (maxWidth / maxHeight > aspectValue) {
      return { width: Math.round(maxHeight * aspectValue), height: maxHeight };
    }
    return { width: maxWidth, height: Math.round(maxWidth / aspectValue) };
  }, [previewSize, aspectValue]);
  const stageHeight = aspectValue < 1 ? 200 : 150;
  const stageWidth = Math.round(stageHeight * aspectValue);
  const previewStyleBase = styleChoice === "auto" ? "classic" : styleChoice;
  const previewFontSize = (Math.round(SUBTITLE_ASS_BASE_FONT_SIZE[previewStyleBase] * SUBTITLE_ASS_SIZE_SCALE[sizeChoice]) / SUBTITLE_ASS_PLAY_RES_Y) * stageHeight;
  const previewMargin = positionChoice === "middle"
    ? 0
    : ((positionChoice === "top" ? SUBTITLE_ASS_FLOATING_MARGIN : SUBTITLE_ASS_BOTTOM_MARGIN[previewStyleBase]) / SUBTITLE_ASS_PLAY_RES_Y) * stageHeight;
  const liveLineClass = [
    styles.liveLine,
    styleChoice !== "auto" ? styles[`live_${styleChoice}`] : "",
    backdropChoice !== "auto" ? styles[`liveBack_${backdropChoice}`] : "",
    colorChoice !== "white" ? styles[`liveColor_${colorChoice}`] : ""
  ].filter(Boolean).join(" ");
  const isTextOp = activeOp !== "captions_polish";
  const typedFirstLine = customText.trim().split("\n").map((line) => line.trim()).filter(Boolean)[0] ?? "";
  const sampleText = isTextOp && typedFirstLine ? typedFirstLine.slice(0, 60) : "Sample caption preview";

  return (
    <section className={styles.root} aria-label="Subtitle Studio">
      <div className={styles.list}>
        <header className={styles.listHead}>
          <h2>Your finished videos</h2>
        </header>
        <div className={styles.chipRow} role="group" aria-label="Filter by subtitle status">
          {([["all", "All videos"], ["with", "With subtitles"], ["without", "Without subtitles"]] as const).map(([value, label]) => (
            <button key={value} type="button" className={chipClass(subtitleFilter === value)} aria-pressed={subtitleFilter === value}
              onClick={() => { setSubtitleFilter(value); setError(""); }}>
              <span className={styles.chipMain}>{label}</span>
            </button>
          ))}
        </div>
        <label className={styles.searchBox}>
          <Search size={13} aria-hidden />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by prompt or title"
            aria-label="Search finished videos by prompt or title"
          />
        </label>
        <div className={styles.cards} role="list">
          {items.map((item) => {
            const cover = taskCover(item);
            return (
              <button key={item.taskId} type="button" role="listitem"
                className={`${styles.card} ${item.taskId === selectedId ? styles.cardActive : ""}`}
                onClick={() => { setSelectedId(item.taskId); setError(""); }}>
                <span className={styles.cardMedia}>
                  {cover?.kind === "image"
                    ? <img src={cover.url} alt="" loading="lazy" />
                    : cover?.kind === "video"
                      ? <video src={`${cover.url}#t=0.5`} preload="metadata" tabIndex={-1} aria-label={`Preview of ${item.title}`} />
                      : null}
                </span>
                <span className={styles.cardBody}>
                  <span className={styles.cardTitle}>{item.title}</span>
                  <span className={styles.cardMeta}>{item.input.options.duration}s · {item.input.options.aspect} · {dayFormat.format(new Date(item.createdAt))}</span>
                  {activeJob?.taskId === item.taskId && (
                    <span className={styles.cardBusy}><Loader2 className={styles.spin} size={11} aria-hidden /> {subtitleOpLabel(activeJob.opId)}…</span>
                  )}
                </span>
              </button>
            );
          })}
          {listLoading && <p className={styles.listStatus} role="status"><Loader2 className={styles.spin} size={14} aria-hidden /> Loading your videos…</p>}
          {!listLoading && listError && <p className={styles.error} role="alert">{listError}</p>}
          {!listLoading && !items.length && !listError && (
            <div className={styles.empty}>
              <p>No finished videos yet. Create a video first, then come back to add subtitles.</p>
              {createVideoHref && <a className={styles.emptyCta} href={createVideoHref}>Create a video</a>}
            </div>
          )}
          <div ref={sentinelRef} aria-hidden="true" />
          {loadingMore && <p className={styles.listStatus} role="status"><Loader2 className={styles.spin} size={13} aria-hidden /> Loading more…</p>}
          {!hasMore && items.length > PAGE_SIZE && <p className={styles.listEnd}>All videos loaded</p>}
        </div>
      </div>
      {selectedTask ? (
        <>
          <div className={styles.editor}>
            <header className={styles.paneHead}>
              <h2>{selectedTask.title}</h2>
              <p>{[languageLabel, `${selectedTask.input.options.duration}s`, selectedTask.input.options.aspect].filter(Boolean).join(" · ")}</p>
            </header>
            <div className={styles.editTabs} role="tablist" aria-label="编辑工具">
              {EDITOR_TABS.map((tab) => (
                <button key={tab.value} type="button" role="tab" aria-selected={editorTab === tab.value}
                  className={`${styles.editTab} ${editorTab === tab.value ? styles.editTabActive : ""}`}
                  onClick={() => { setEditorTab(tab.value); setOverlayError(""); }}>
                  {tab.label}
                </button>
              ))}
            </div>
            {editorTab === "subtitles" ? (
            <>
            <div className={styles.settings} role="group" aria-label="Action and caption style">
              <div className={styles.settingRow}>
                <span className={styles.settingName}>Action</span>
                <div className={styles.opPicker}>
                  {SUBTITLE_OPS.map((op) => (
                    <button key={op.id} type="button" className={`${styles.opPick} ${activeOp === op.id ? styles.opPickActive : ""}`}
                      aria-pressed={activeOp === op.id}
                      onClick={() => { setActiveOp(op.id); setError(""); }}>
                      <span className={styles.opPickLabel}>{op.label}</span>
                      <span className={styles.opPickSummary}>{op.id === "captions_polish"
                        ? "Smart captions from the actual speech"
                        : op.id === "promo_lines"
                          ? "Burn short promotional lines into a new version"
                          : "Turn product copy into on-screen text"}</span>
                    </button>
                  ))}
                </div>
              </div>
              {isTextOp && (
                <div className={styles.settingRow}>
                  <span className={styles.settingName}>Your content</span>
                  <textarea
                    className={styles.textArea}
                    value={customText}
                    onChange={(event) => setCustomText(event.target.value.slice(0, CUSTOM_TEXT_MAX))}
                    rows={5}
                    maxLength={CUSTOM_TEXT_MAX}
                    placeholder={"One line or sentence per screen, e.g.\nFresh looks for every morning\nShop the new collection today"}
                    aria-label="Content to burn into the video"
                  />
                  <p className={styles.settingNote}>{customText.length}/{CUSTOM_TEXT_MAX} · Each line or sentence becomes one timed screen across the video. Leave empty to let the AI write it. The text shows on the preview.</p>
                </div>
              )}
              <div className={styles.settingRow}>
                <span className={styles.settingName}>Style</span>
                <div className={styles.chipRow}>
                  {STYLE_CHOICES.map((choice) => (
                    <button key={choice.value} type="button" className={chipClass(styleChoice === choice.value)} aria-pressed={styleChoice === choice.value} onClick={() => setStyleChoice(choice.value)}>
                      {choice.value === "auto"
                        ? <span className={styles.chipSample}>✨</span>
                        : <span className={`${styles.chipSample} ${styles[`sample_${choice.value}`]}`}>Aa</span>}
                      <span className={styles.chipMain}>{choice.label}</span>
                      {choice.sub && <span className={styles.chipSub}>{choice.sub}</span>}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.settingRow}>
                <span className={styles.settingName}>Size</span>
                <div className={styles.chipRow}>
                  {SIZE_CHOICES.map((choice) => (
                    <button key={choice.value} type="button" className={chipClass(sizeChoice === choice.value)} aria-pressed={sizeChoice === choice.value} onClick={() => setSizeChoice(choice.value)}>
                      <span className={styles.chipSample} style={{ fontSize: choice.sample }}>Aa</span>
                      <span className={styles.chipMain}>{choice.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.settingRow}>
                <span className={styles.settingName}>Position</span>
                <div className={styles.chipRow}>
                  {POSITION_CHOICES.map((choice) => (
                    <button key={choice.value} type="button" className={chipClass(positionChoice === choice.value)} aria-pressed={positionChoice === choice.value} onClick={() => setPositionChoice(choice.value)}>
                      <span className={styles.miniFrame}><span className={`${styles.miniBar} ${styles[`mini_${choice.value}`]}`} /></span>
                      <span className={styles.chipMain}>{choice.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.settingRow}>
                <span className={styles.settingName}>Colour</span>
                <div className={styles.chipRow}>
                  {COLOR_CHOICES.map((choice) => (
                    <button key={choice.value} type="button" className={chipClass(colorChoice === choice.value)} aria-pressed={colorChoice === choice.value} onClick={() => setColorChoice(choice.value)}>
                      <span className={styles.swatch} style={{ background: choice.swatch }} />
                      <span className={styles.chipMain}>{choice.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.settingRow}>
                <span className={styles.settingName}>Backdrop</span>
                <div className={styles.chipRow}>
                  {BACKDROP_CHOICES.map((choice) => (
                    <button key={choice.value} type="button" className={chipClass(backdropChoice === choice.value)} aria-pressed={backdropChoice === choice.value} onClick={() => setBackdropChoice(choice.value)}>
                      {choice.value === "auto"
                        ? <span className={styles.chipSample}>✨</span>
                        : <span className={`${styles.backSample} ${styles[`back_${choice.value}`]}`}>Aa</span>}
                      <span className={styles.chipMain}>{choice.label}</span>
                      {choice.sub && <span className={styles.chipSub}>{choice.sub}</span>}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.liveStageWrap}>
                <div
                  className={`${styles.liveStage} ${styles[`livePos_${positionChoice}`]}`}
                  style={{
                    width: stageWidth,
                    height: stageHeight,
                    ...(positionChoice === "top" ? { paddingTop: previewMargin } : {}),
                    ...(positionChoice === "bottom" ? { paddingBottom: previewMargin } : {})
                  }}
                  aria-hidden
                >
                  <span className={liveLineClass} style={{ fontSize: previewFontSize }}>
                    {sampleText}
                  </span>
                </div>
              </div>
              <p className={styles.settingNote}>Same size and position as the burned-in video; glyph edges may differ slightly.{styleChoice === "auto" ? " Auto lets the AI pick the exact style." : ""}</p>
            </div>
            <div className={styles.actionBar}>
              <button type="button" className={styles.generateBtn} disabled={Boolean(startingOp) || selectedBusy} onClick={() => void runOp(activeOp)}>
                {startingOp === activeOp || selectedBusy
                  ? <><Loader2 className={styles.spin} size={15} aria-hidden /> Generating {subtitleOpLabel(activeOp).toLowerCase()}…</>
                  : <>{activeOp === "captions_polish" ? "Generate subtitles" : `Generate ${subtitleOpLabel(activeOp).toLowerCase()}`}</>}
              </button>
              <p className={styles.hint}>Each action creates a new version. Previous versions stay in the tabs above the player.</p>
            </div>
            </>
            ) : (
            <>
              <OverlayEditorPanel
                siteId={siteId}
                kind={editorTab}
                layer={overlayLayers.find((layer) => layer.kind === editorTab) ?? null}
                duration={activeDuration}
                disabled={selectedBusy || overlayRendering}
                onChange={updateOverlayLayer}
                onAdd={() => addOverlayLayer(editorTab)}
                onRemove={() => removeOverlayLayer(editorTab)}
                onUploadLogo={uploadOverlayLogo}
              />
              <div className={styles.overlayActionBar}>
                {overlayError ? <p className={styles.error} role="alert">{overlayError}</p> : null}
                {overlayMessage ? <p className={styles.overlaySuccess} role="status">{overlayMessage}</p> : null}
                {overlayErrorValidation && overlayDirty ? <p className={styles.validation} role="alert">{overlayErrorValidation}</p> : null}
                <div className={styles.overlayActionRow}>
                  <span className={styles.overlayDirty}>{overlayDirty ? "草稿已修改，尚未渲染到视频" : "当前图层设置已同步"}</span>
                  <button type="button" className={`${styles.generateBtn} ${styles.overlayGenerateBtn}`} disabled={!overlayDirty || overlayRendering || selectedBusy || Boolean(overlayErrorValidation)} onClick={() => void renderOverlayVersion()}>
                    {overlayRendering
                      ? <><Loader2 className={styles.spin} size={15} aria-hidden /> 正在生成新版本…</>
                      : "生成新版本"}
                  </button>
                </div>
                <p className={styles.hint}>生成后会在右侧新增一个版本，旧版本和字幕版本都会保留。</p>
              </div>
            </>
            )}
          </div>
          <div className={styles.previewPane}>
            <div className={styles.versionTabs} role="tablist" aria-label="Video versions">
              {[...versions].reverse().map((version) => (
                <button key={version.renderId} type="button" role="tab"
                  aria-selected={activeVersion?.renderId === version.renderId}
                  className={`${styles.versionTab} ${activeVersion?.renderId === version.renderId ? styles.versionTabActive : ""}`}
                  onClick={() => { setVersionId(version.renderId); setPreviewTime(0); }}>
                  V{version.number} · {version.hasCaptions ? "With subtitles" : "Original"}{version.overlayLabel ? ` · ${version.overlayLabel}` : ""}
                </button>
              ))}
            </div>
            <div ref={previewStageRef} className={styles.previewStage}>
              {activeVersion && (
                <div className={styles.previewContent} style={previewFit.width > 0 ? { width: previewFit.width, height: previewFit.height } : { width: "100%", aspectRatio }}>
                  <video className={styles.preview} src={activeVersion.url} controls preload="metadata" aria-label={`Preview of ${selectedTask.title}`}
                    onTimeUpdate={(event) => setPreviewTime(event.currentTarget.currentTime)} />
                  {overlayLayers.length > 0 && (
                    <OverlayPreview siteId={siteId} layers={overlayLayers} selectedKind={editorTab === "subtitles" ? null : editorTab}
                      width={previewFit.width} height={previewFit.height} currentTime={previewTime} duration={activeDuration} onMove={moveOverlayLayer} />
                  )}
                </div>
              )}
              {activeVersion && isTextOp && typedFirstLine && (
                <div className={`${styles.previewOverlay} ${styles[`livePos_${positionChoice}`]}`} aria-hidden>
                  <span className={liveLineClass}>{typedFirstLine.slice(0, 80)}</span>
                </div>
              )}
            </div>
            {error && <p className={styles.error} role="alert">{error}</p>}
            {selectedBusy && activeJob && (
              <p className={styles.running} role="status">
                <Loader2 className={styles.spin} size={14} aria-hidden />
                Generating {subtitleOpLabel(activeJob.opId).toLowerCase()} — this keeps running when you leave the page, and the new version appears in the tabs automatically.
              </p>
            )}
          </div>
        </>
      ) : (
        <div className={styles.placeholder}>
          <h2>Subtitle Studio</h2>
          <p>Pick a finished video on the left, then choose an action.</p>
        </div>
      )}
    </section>
  );
}
