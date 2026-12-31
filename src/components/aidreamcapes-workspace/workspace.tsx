"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Captions, Check, CheckCircle2, ChevronLeft, ChevronRight, Clapperboard, Copy, Download, FileVideo, Gift, Headphones, Home, ImageIcon, Images, Layers3, Library, Lightbulb, Loader2, LockKeyhole, Menu, MessageSquare, Moon, PanelLeftClose, PhoneCall, Play, Plus, RotateCcw, Search, Sparkles, Sun, Trash2, UnlockKeyhole, Upload, UserRound, Video, WandSparkles, X, UserPlus } from "lucide-react";
import type { ActorAsset, ActorLook, ModelCapability, RefKind, SceneField, SceneSchema, StoryboardShot, TaskInput, WorkspaceCatalog, WorkspaceModelFamily, WorkspaceTask as BaseWorkspaceTask } from "@/lib/aidreamcapes-workspace/types";
import { actorDefaultLook, actorLooks, actorSearchText, resolveActorLook, resolveActorLookFallbackImage, resolveActorLookImage } from "@/lib/aidreamcapes-workspace/actor-looks";
import { WORKSPACE_PROMPT_MAX_LENGTH } from "@/lib/aidreamcapes-workspace/types";
import { familyForChannel, resolveFamilyChannel } from "@/lib/aidreamcapes-workspace/families";
import { durationChoiceSeconds } from "@/lib/aidreamcapes-workspace/duration-options";
import { creditLabel } from "@/lib/format-credits";
import { WORKSPACE_THEME_STORAGE_KEY } from "@/lib/aidreamcapes-workspace/login";
import { customerJsonHeaders, csrfHeader, customerFetch } from "@/lib/client-csrf";
import type { PublicCustomer } from "@/lib/types";
import { accountHashFor, accountSectionFromHash, type AccountSection } from "@/components/storefront/account-sections";
import { invalidateCustomerAssets } from "@/components/app/customer-assets-client-cache";
import { CustomerAccountMenu } from "@/components/storefront/customer-account-menu";
import { prepareCustomerImageUploadFile } from "@/lib/client-image-upload";
import { MediaFallback } from "@/components/aidreamcapes-workspace/media-fallback";
import styles from "./workspace.module.css";
import starterStyles from "./starter-offer.module.css";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
import { confirmedBriefFromSnapshot, type ConfirmedProductBrief, type ImportedProductAsset, type ProductBriefSnapshotLike } from "./product-url-import";
import { importedProductPromptText, mergeImportedProductPrompt } from "@/lib/aidreamcapes-workspace/product-import-prompt";
import type { WorkspaceImageTool } from "./image-tool-picker";
import { BatchDraftDialog, type BatchDraftItem } from "./batch-draft-dialog";
import { startWorkspacePolling } from "./polling";
import { HomeComposer, homeComposerVideoOptions, type HomeComposerImageInput, type HomeComposerTab, type HomeComposerVideoSelection, type PendingReference } from "./home-composer";
import { AssetsLibrary } from "./assets-library";
import { PresentersLibrary } from "./presenters-library";
import { PresenterPicker } from "./presenter-picker";
import { ActorSceneDialog } from "./actor-scene-dialog";
import { FileDropZone, fileKind, moveItem, reorderHandlers, takePasteFiles } from "./file-dnd";
import { aidreamcapesCreateIntentFromSearchParams } from "@/lib/aidreamcapes-create-intent";
import { workspaceHandoffFromSearchParams, type WorkspaceHandoff } from "@/lib/aidreamcapes-workspace/handoff";
import { type WorkspacePreset, type WorkspaceTemplateGallery, type WorkspaceTemplateOption } from "@/lib/aidreamcapes-workspace/preset-contract";
import { staticCreateSearchFromPath, staticViewHref } from "@/lib/aidreamcapes-workspace/static-routes";
import { WorkspaceEntryBehavior } from "./entry-behavior";
import { LibraryTaskCard, type LibraryCardMedia } from "./library-task-card";
import { LibraryImageCard, type LibraryImageAsset } from "./library-image-card";
import { LibraryReferenceReel, type LibraryReelItem } from "./library-reference-reel";
import { WorkspaceSelect } from "./workspace-select";
import { PROMPT_SKILL_GUIDES } from "@/lib/prompt-skill-guides";
import { entryCookieName, readWorkspaceEntry } from "@/lib/aidreamcapes-workspace/entry-transfer";
import { clearAgentChatImport, readAgentChatImport } from "@/lib/aidreamcapes-workspace/agent-chat-import";
import { deriveTaskStatus, taskStatusInFlight, type DerivedTaskStatus } from "@/lib/aidreamcapes-workspace/task-status";
import { videoProviderFailureMessageFromError } from "@/lib/video-provider-policy";
import { adCloneSnapshotFromTask, isAdCloneTask, type AdClonePrefill } from "@/lib/aidreamcapes-workspace/ad-clone-task";
const EmbeddedInspirations = dynamic(() => import("./inspirations-embedded").then(module => module.EmbeddedInspirations), { loading: () => <p role="status">Loading inspirations…</p> });
const WorkspaceHelpDialog = dynamic(() => import("./help-dialog").then(module => module.WorkspaceHelpDialog));
const WorkspaceAccountPanel = dynamic(() => import("./workspace-account").then(module => module.WorkspaceAccountPanel), { ssr: false, loading: () => <p role="status">Loading account…</p> });
const ProductUrlImport = dynamic(() => import("./product-url-import").then(module => module.ProductUrlImport), { loading: () => <p role="status">Loading product import…</p> });
const MusicTrackPicker = dynamic(() => import("./music-track-picker").then(module => module.MusicTrackPicker), { loading: () => <p role="status">Loading music…</p> });

const TwinWorkbench = dynamic(() => import("./twin-workbench").then((module) => module.TwinWorkbench), { loading: () => <p role="status">Loading personal profiles…</p> });
const AdCloneWorkbench = dynamic(() => import("./ad-clone-workbench").then((module) => module.AdCloneWorkbench), { loading: () => <p role="status">Loading video remix…</p> });
const AnalyticsWorkbench = dynamic(() => import("./analytics-workbench").then((module) => module.AnalyticsWorkbench), { loading: () => <p role="status">Loading performance reports…</p> });
const AgentChatWorkbench = dynamic(() => import("./agent-chat-workbench").then((module) => module.AgentChatWorkbench), { loading: () => <p role="status">Loading AI assistant…</p> });
const SubtitleWorkbench = dynamic(() => import("./subtitle-workbench").then((module) => module.SubtitleWorkbench), { loading: () => <p role="status">Loading subtitle studio…</p> });
type SubtitleActiveJob = import("./subtitle-workbench").SubtitleActiveJob;
const SUBTITLE_JOB_STORAGE_KEY = "aidreamcapes-subtitle-job";
const TeamBrandWorkbench = dynamic(() => import("./team-brand-workbench").then((module) => module.TeamBrandWorkbench), { loading: () => <p role="status">Loading teams and brands…</p> });
const DeveloperWorkbench = dynamic(() => import("./developer-workbench").then((module) => module.DeveloperWorkbench), { loading: () => <p role="status">Loading developer settings…</p> });
const VideoPostEditor = dynamic(() => import("./video-post-editor").then((module) => module.VideoPostEditor), { loading: () => <p role="status">Loading video editor…</p> });
const MusicCatalogPicker = dynamic(() => import("./music-catalog-picker").then((module) => module.MusicCatalogPicker), { loading: () => <p role="status">Loading licensed music…</p> });

import { isPromptStyleOperation, normalizePromptStyleSlug } from "@/lib/prompt-style-aliases";
import { buildReviewBriefPayload, type ReviewBriefForm } from "@/lib/prompt-review-brief";
import { resolveActivePromptOperationSlug, resolveActivePromptStyleSlug, resolvePromptStyleForTaskVariation } from "@/lib/prompt-optimization-choice";
import { DEFAULT_STATIC_AD_WORKFLOW_SLUG, findStaticAdWorkflow } from "@/lib/static-ad-workflows";
import { parsePromptVersions, type PromptVersionOption } from "@/lib/prompt-version-parser";
import type { PromptOptimizationSuggestion, PromptOptimizationVariant } from "@/lib/prompt-optimization-variants";
import { ensurePromptOptimizationSuggestions, isPromptOptimizationSuggestionAllowed } from "@/lib/prompt-optimization-suggestions";
import { splitLegacyCombinedOptimizerPrompt } from "@/lib/prompt-optimizer-history-cleanup";
import { findOptimizerPromptMatch, normalizeOptimizerPromptForMatch, parseOptimizerHistoryContext, type OptimizerHistoryContext } from "@/lib/prompt-optimizer-history";
import { normalizeWan30VideoTypeId } from "@/lib/wan30-video-prompt-types";
import { WORKSPACE_MODULES, WORKSPACE_FEATURED, WORKSPACE_ALL_TOOL_VIEWS, WORKSPACE_NAV_GROUPS, isWorkspaceView, workspaceViewHref, type WorkspaceView } from "@/lib/aidreamcapes-workspace/navigation";
import { WORKSPACE_ASPECTS } from "@/lib/aidreamcapes-workspace/catalogs";
import { modelSupportsDurationSeconds } from "@/lib/aidreamcapes-workspace/capabilities";
import { subtitleOpErrorText, subtitleOpLabel } from "@/lib/aidreamcapes-workspace/subtitle-ops";
import { WorkspaceTools, ProductVideoPage, UrlToVideoPage, BatchDraftPage, workspaceModuleIcons, type ProductImportRecord, type ProductInlineRun } from "./module-pages";
import { useImageDraft } from "./use-image-draft";
export type { WorkspaceView } from "@/lib/aidreamcapes-workspace/navigation";

type View = WorkspaceView;
type WorkspaceTask = BaseWorkspaceTask & { operation?: { action: string; state: "pending" | "run" | "done" | "fail" | "cancelled"; error?: string } };

type OptimizerJobStatus = "queued" | "running" | "succeeded" | "failed";
type OptimizerJobView = {
  status: OptimizerJobStatus;
  result?: { optimizedPrompt: string; variants?: PromptOptimizationVariant[]; suggestions?: PromptOptimizationSuggestion[] };
  error?: { message?: string } | null;
  phase?: string;
  heartbeatAt?: string;
  startedAt?: string;
  finishedAt?: string;
  updatedAt?: string;
};
type OptimizerBatch = {
  round: number;
  variants: PromptVersionOption[];
  suggestions?: PromptOptimizationSuggestion[];
  feedback?: string;
  basedOn?: string;
  sourcePrompt?: string;
  /** Locked style/workflow/parameters/references for matching the composer prompt. */
  context?: OptimizerHistoryContext;
  createdAt: number;
};
type OptimizerConversation = {
  id: string;
  sourcePrompt: string;
  batches: OptimizerBatch[];
  createdAt: number;
  updatedAt: number;
};
type OptimizerHistoryStore = { version: 2; video: OptimizerConversation[]; image: OptimizerConversation[] };
const OPTIMIZER_HISTORY_STORAGE_PREFIX = "aidreamcapes:prompt-optimizer-history:";
const OPTIMIZER_HISTORY_STORAGE_VERSION = 2 as const;
const OPTIMIZER_HISTORY_MAX_CONVERSATIONS = 5;
const OPTIMIZER_HISTORY_MAX_BATCHES = 10;
const OPTIMIZER_SINGLE_OUTPUT_COUNT = 1;

function optimizerHistoryStorageKey(siteId: string, customerId?: string): string {
  return customerId ? `${OPTIMIZER_HISTORY_STORAGE_PREFIX}${siteId}:${customerId}` : "";
}

function emptyOptimizerHistory(): OptimizerHistoryStore {
  return { version: OPTIMIZER_HISTORY_STORAGE_VERSION, video: [], image: [] };
}

function optimizerVersionLabel(index: number): string {
  return `Version ${index + 1}`;
}

function sanitizeStoredOptimizerSuggestions(value: unknown): PromptOptimizationSuggestion[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const cjk = /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/;
  const suggestions: PromptOptimizationSuggestion[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (suggestions.length >= 3) break;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    const label = typeof record.label === "string" ? record.label.replace(/\s+/g, " ").trim() : "";
    const feedback = typeof record.feedback === "string" ? record.feedback.replace(/[ \t]+/g, " ").trim() : "";
    if (!label || !feedback || label.length > 40 || feedback.length > 240) continue;
    if (cjk.test(label) || cjk.test(feedback) || !/[A-Za-z]/.test(label) || !/[A-Za-z]/.test(feedback)) continue;
    if (!isPromptOptimizationSuggestionAllowed(label, feedback)) continue;
    const key = `${label.toLowerCase()}::${feedback.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push({ label, feedback });
  }
  return suggestions.length ? suggestions : undefined;
}

function normalizeOptimizerHistoryBatches(batches: OptimizerBatch[]): OptimizerBatch[] {
  const expanded = batches.flatMap((batch) => {
    const variant = batch.variants[0];
    if (!variant?.prompt?.trim()) return [];
    const fragments = splitLegacyCombinedOptimizerPrompt(variant.prompt);
    const baseTitle = variant.title?.trim();
    return fragments.map((fragment, fragmentIndex) => {
      const splitTitle = fragments.length > 1
        ? (baseTitle ? `${baseTitle} · v${fragmentIndex + 1}` : `Version ${fragmentIndex + 1}`)
        : baseTitle;
      return {
        ...batch,
        round: 0,
        variants: [{
          ...variant,
          prompt: fragment,
          raw: fragment,
          ...(splitTitle ? { title: splitTitle } : { title: undefined }),
          label: splitTitle || variant.label || optimizerVersionLabel(0)
        }],
        ...(fragments.length > 1 && fragmentIndex < fragments.length - 1 ? { suggestions: undefined } : {})
      } satisfies OptimizerBatch;
    });
  });
  return expanded.slice(-OPTIMIZER_HISTORY_MAX_BATCHES).map((batch, batchIndex) => {
    const variant = batch.variants[0];
    const versionNumber = batchIndex + 1;
    const versionLabel = optimizerVersionLabel(batchIndex);
    const suggestions = sanitizeStoredOptimizerSuggestions(batch.suggestions);
    return {
      ...batch,
      ...(suggestions ? { suggestions } : {}),
      round: versionNumber,
      variants: [{
        ...variant,
        id: `optimized-${versionNumber}`,
        label: versionLabel
      }]
    };
  });
}

function optimizerConversationTitle(sourcePrompt: string): string {
  const normalized = sourcePrompt.replace(/\s+/g, " ").trim();
  if (!normalized) return "Untitled prompt";
  return normalized.length > 72 ? `${normalized.slice(0, 69)}...` : normalized;
}

function newOptimizerConversationId(): string {
  return `conv-${crypto.randomUUID()}`;
}

function normalizeOptimizerConversation(conversation: OptimizerConversation): OptimizerConversation | null {
  const batches = normalizeOptimizerHistoryBatches(conversation.batches);
  if (!batches.length) return null;
  const now = Date.now();
  const fallbackSource = batches.find((batch) => batch.sourcePrompt)?.sourcePrompt ?? batches[batches.length - 1]?.sourcePrompt ?? "";
  const createdAt = Number.isFinite(conversation.createdAt) ? Math.trunc(conversation.createdAt) : batches[0]?.createdAt ?? now;
  const updatedAt = Number.isFinite(conversation.updatedAt) ? Math.trunc(conversation.updatedAt) : batches[batches.length - 1]?.createdAt ?? createdAt;
  return {
    id: conversation.id.trim() || newOptimizerConversationId(),
    sourcePrompt: conversation.sourcePrompt.trim().slice(0, 10000) || fallbackSource.slice(0, 10000),
    batches,
    createdAt,
    updatedAt
  };
}

function normalizeOptimizerHistoryConversations(conversations: OptimizerConversation[]): OptimizerConversation[] {
  const seen = new Set<string>();
  return conversations.flatMap((conversation) => {
    const normalized = normalizeOptimizerConversation(conversation);
    if (!normalized || seen.has(normalized.id)) return [];
    seen.add(normalized.id);
    return [normalized];
  }).sort((left, right) => right.updatedAt - left.updatedAt).slice(0, OPTIMIZER_HISTORY_MAX_CONVERSATIONS);
}

function parseStoredOptimizerBatch(value: unknown, index: number): OptimizerBatch | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const rawVariant = Array.isArray(record.variants) ? record.variants[0] : undefined;
  if (!rawVariant || typeof rawVariant !== "object" || Array.isArray(rawVariant)) return null;
  const variant = rawVariant as Record<string, unknown>;
  if (typeof variant.prompt !== "string" || !variant.prompt.trim()) return null;
  const fields = Array.isArray(variant.fields) ? variant.fields.slice(0, 20).flatMap((field) => {
    if (!field || typeof field !== "object" || Array.isArray(field)) return [];
    const item = field as Record<string, unknown>;
    return typeof item.label === "string" && typeof item.value === "string"
      ? [{ label: item.label.slice(0, 120), value: item.value.slice(0, 4000) }]
      : [];
  }) : [];
  const versionNumber = index + 1;
  const title = typeof variant.title === "string" && variant.title.trim() ? variant.title.trim().slice(0, 160) : "";
  const versionLabel = optimizerVersionLabel(index);
  const suggestions = sanitizeStoredOptimizerSuggestions(record.suggestions);
  const context = parseOptimizerHistoryContext(record.context);
  return {
    round: versionNumber,
    variants: [{
      id: `optimized-${versionNumber}`,
      label: versionLabel,
      ...(title ? { title } : {}),
      summary: typeof variant.summary === "string" ? variant.summary.slice(0, 500) : "",
      prompt: variant.prompt.slice(0, 60000),
      fields,
      raw: typeof variant.raw === "string" ? variant.raw.slice(0, 60000) : variant.prompt.slice(0, 60000)
    }],
    ...(suggestions ? { suggestions } : {}),
    ...(context ? { context } : {}),
    ...(typeof record.feedback === "string" && record.feedback.trim() ? { feedback: record.feedback.trim().slice(0, 1500) } : {}),
    ...(typeof record.basedOn === "string" && record.basedOn.trim() ? { basedOn: record.basedOn.trim().slice(0, 200) } : {}),
    ...(typeof record.sourcePrompt === "string" && record.sourcePrompt.trim() ? { sourcePrompt: record.sourcePrompt.slice(0, 10000) } : {}),
    createdAt: typeof record.createdAt === "number" && Number.isFinite(record.createdAt) ? Math.trunc(record.createdAt) : Date.now()
  };
}

function parseStoredOptimizerConversation(value: unknown, index: number): OptimizerConversation | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const rawBatches = Array.isArray(record.batches) ? record.batches.slice(-OPTIMIZER_HISTORY_MAX_BATCHES) : [];
  const batches = normalizeOptimizerHistoryBatches(
    rawBatches
      .map((entry, batchIndex) => parseStoredOptimizerBatch(entry, batchIndex))
      .filter((entry): entry is OptimizerBatch => Boolean(entry))
  );
  if (!batches.length) return null;
  const now = Date.now();
  const createdAt = typeof record.createdAt === "number" && Number.isFinite(record.createdAt) ? Math.trunc(record.createdAt) : batches[0]?.createdAt ?? now;
  const updatedAt = typeof record.updatedAt === "number" && Number.isFinite(record.updatedAt) ? Math.trunc(record.updatedAt) : batches[batches.length - 1]?.createdAt ?? createdAt;
  return normalizeOptimizerConversation({
    id: typeof record.id === "string" && record.id.trim() ? record.id.trim().slice(0, 120) : `conv-legacy-${index + 1}`,
    sourcePrompt: typeof record.sourcePrompt === "string" ? record.sourcePrompt : (batches.find((batch) => batch.sourcePrompt)?.sourcePrompt ?? ""),
    batches,
    createdAt,
    updatedAt
  });
}

function readOptimizerHistory(key: string): OptimizerHistoryStore {
  if (!key || typeof window === "undefined") return emptyOptimizerHistory();
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "null") as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return emptyOptimizerHistory();
    const record = parsed as Record<string, unknown>;
    const isConversationStore = Number(record.version) === OPTIMIZER_HISTORY_STORAGE_VERSION;
    const readMedium = (medium: "video" | "image", value: unknown): OptimizerConversation[] => {
      if (!Array.isArray(value)) return [];
      if (isConversationStore) {
        const conversations = value
          .slice(0, OPTIMIZER_HISTORY_MAX_CONVERSATIONS)
          .map((entry, index) => parseStoredOptimizerConversation(entry, index))
          .filter((entry): entry is OptimizerConversation => Boolean(entry));
        return normalizeOptimizerHistoryConversations(conversations);
      }
      // Migrate the previous flat batch list into one history conversation.
      const batches = normalizeOptimizerHistoryBatches(
        value
          .slice(-OPTIMIZER_HISTORY_MAX_BATCHES)
          .map((entry, index) => parseStoredOptimizerBatch(entry, index))
          .filter((entry): entry is OptimizerBatch => Boolean(entry))
      );
      if (!batches.length) return [];
      const latest = batches[batches.length - 1];
      const createdAt = batches[0]?.createdAt ?? Date.now();
      return [{
        id: `conv-legacy-${medium}`,
        sourcePrompt: (batches.find((batch) => batch.sourcePrompt)?.sourcePrompt ?? latest?.sourcePrompt ?? "").slice(0, 10000),
        batches,
        createdAt,
        updatedAt: latest?.createdAt ?? createdAt
      }];
    };
    const store: OptimizerHistoryStore = {
      version: OPTIMIZER_HISTORY_STORAGE_VERSION,
      video: readMedium("video", record.video),
      image: readMedium("image", record.image)
    };
    try {
      const normalized = JSON.stringify(store);
      if (normalized !== JSON.stringify(parsed)) window.localStorage.setItem(key, normalized);
    } catch { /* browser storage may be unavailable */ }
    return store;
  } catch {
    return emptyOptimizerHistory();
  }
}
type OptimizerRunOptions = {
  feedback?: string;
  previousPrompt?: string;
  outputCount?: number;
  basedOn?: string;
  reviewBrief?: ReviewBriefForm;
};
type OptimizerLastRequest = {
  followUp: boolean;
  feedback?: string;
  previousPrompt?: string;
  outputCount: number;
  basedOn?: string;
  reviewBrief?: ReviewBriefForm;
};
type PromptOptimizerState = {
  status: "submitting" | "polling" | "succeeded" | "failed";
  sourcePrompt: string;
  optimizedPrompt?: string;
  variants?: PromptVersionOption[];
  variantCutPoint?: string;
  batches?: OptimizerBatch[];
  activeBatchIndex?: number;
  conversationId?: string;
  viewingPreviousBrief?: boolean;
  lastRequest?: OptimizerLastRequest;
  reviewBrief?: ReviewBriefForm;
  error?: string;
  errorCode?: string;
  refs?: string[];
  medium?: "video" | "image";
  context?: OptimizerHistoryContext;
  skillTitle?: string;
  jobId?: string;
  jobStatus?: OptimizerJobStatus;
  phase?: string;
  startedAt?: number;
  heartbeatAt?: string;
  updatedAt?: string;
  connectionIssue?: boolean;
};
type OptimizerResultMatch = {
  batch: OptimizerBatch;
  batchIndex: number;
  variantIndex: number;
  source: "state" | "history";
  state?: PromptOptimizerState;
  conversation?: OptimizerConversation;
};

function optimizerVariantsFromResult(result: { optimizedPrompt?: string; variants?: PromptOptimizationVariant[] }): { variants: PromptVersionOption[]; cutPoint?: string } {
  const structured = Array.isArray(result.variants) ? result.variants : [];
  if (structured.length) {
    return {
      variants: structured.map((variant, index) => ({
        id: `optimized-${index + 1}`,
        label: optimizerVersionLabel(index),
        title: variant.title,
        summary: variant.summary,
        prompt: variant.optimizedPrompt,
        fields: [],
        raw: variant.optimizedPrompt
      }))
    };
  }
  const prompt = result.optimizedPrompt ?? "";
  const parsed = parsePromptVersions(prompt);
  if (parsed?.versions.length) {
    return { variants: parsed.versions, ...(parsed.originalCutPoint ? { cutPoint: parsed.originalCutPoint } : {}) };
  }
  return prompt
    ? { variants: [{ id: "optimized-1", label: "Optimized prompt", title: "Optimized prompt", summary: "Optimized from your original prompt.", prompt, fields: [], raw: prompt }] }
    : { variants: [] };
}

function activeOptimizerBatch(state: PromptOptimizerState | null): { batch?: OptimizerBatch; index: number } {
  const batches = state?.batches ?? [];
  if (!batches.length) return { index: 0 };
  const index = Math.min(Math.max(state?.activeBatchIndex ?? batches.length - 1, 0), batches.length - 1);
  return { batch: batches[index], index };
}

const OPTIMIZER_POLL_INTERVAL_MS = 3000;
const OPTIMIZER_POLL_ATTEMPTS = 100;
const OPTIMIZER_MAX_POLL_RETRIES = 12;
const OPTIMIZER_POST_ATTEMPTS = 4;
const OPTIMIZER_SLOW_HINT_SECONDS = 120;

function isTransientOptimizerNetworkError(error: unknown): boolean {
  const detail = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? "");
  // A deploy briefly restarts the server; polling should keep retrying instead
  // of surfacing the request wrapper's generic non-JSON 502/503 message.
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed|connection reset|econnreset|etimedout|couldn't complete this request|service unavailable|bad gateway|gateway timeout/i.test(detail);
}

function formatOptimizerElapsed(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function optimizerStageLabel(state: Pick<PromptOptimizerState, "status" | "phase" | "jobStatus" | "connectionIssue">): string {
  if (state.status === "submitting") return "Starting…";
  if (state.connectionIssue) return "Connection interrupted — retrying…";
  if (state.phase === "queued" || state.jobStatus === "queued") return "Waiting to start…";
  if (state.phase === "starting") return "Starting prompt optimization…";
  if (state.phase === "checking_result") return "Checking your prompt…";
  if (state.phase === "repairing") return "Polishing your prompt…";
  if (state.phase === "finalizing") return "Almost ready…";
  if (state.phase === "calling_model" || state.jobStatus === "running") return "Writing your prompt…";
  return "Optimizing your prompt…";
}

function optimizerErrorMessage(code?: string): string {
  const raw = (code ?? "").trim();
  if (!raw) return "Prompt optimization failed. Your prompt wasn't changed. Please try again.";
  if (raw === "async_job_cancelled") return "Prompt optimization was cancelled. Your prompt wasn't changed.";
  if (raw === "async_job_stalled" || raw === "async_job_timeout") return "Prompt optimization stopped responding before it finished. Your prompt wasn't changed. Please try again.";
  if (raw === "prompt_optimization_timeout") return "Prompt optimization timed out. Your prompt wasn't changed. Please try again.";
  if (raw === "text_provider_empty_response") return "The AI didn't return a result. Your prompt wasn't changed. Please try again.";
  if (raw === "text_provider_not_configured") return "Prompt optimization isn't available right now. Your prompt wasn't changed. Please try again later.";
  if (
    raw === "wan30_prompt_optimization_semantic_review"
    || raw === "wan30_prompt_optimization_skill_contract"
    || raw === "wan30_prompt_optimization_critic_invalid"
  ) {
    return "The generated prompt didn't pass the quality check. Your prompt wasn't changed. Please try again.";
  }
  if (/^text_provider_http_\d+$/.test(raw)) {
    const status = Number(raw.slice("text_provider_http_".length));
    return status === 429
      ? "The AI service is rate-limited right now. Your prompt wasn't changed. Please try again shortly."
      : "The AI service is temporarily unavailable. Your prompt wasn't changed. Please try again.";
  }
  if (raw === "TimeoutError" || raw === "AbortError" || /text_provider.*timeout|timed?\s*out/i.test(raw)) {
    return "The AI model took too long to respond. Your prompt wasn't changed. Please try again.";
  }
  if (isTransientOptimizerNetworkError(new Error(raw))) {
    return "We couldn't start prompt optimization — no changes were made. Check your connection, then click Retry to send the same request again.";
  }
  if (/^[a-z0-9]+(?:_[a-z0-9]+)+$/i.test(raw)) {
    const mapped = humanError(raw);
    if (mapped && mapped !== raw) return mapped;
  }
  return raw;
}
async function writeTextToClipboard(value: string): Promise<boolean> {
  const text = value;
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* Fall back for restricted clipboard permissions or insecure contexts. */ }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    return copied;
  } catch {
    return false;
  }
}

/** Library page size: one screen of cards plus a pager. */
const LIBRARY_PAGE_SIZE = 12;
/**
 * The numbered pager keeps a stable width: first/last plus a two-page window
 * around the current page, with gaps where the sequence jumps.
 */
function libraryPageWindow(current: number, pages: number): (number | "gap")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1);
  const keep = new Set<number>([1, pages, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((page) => keep.add(page));
  if (current >= pages - 2) [pages - 3, pages - 2, pages - 1].forEach((page) => keep.add(page));
  const sorted = [...keep].filter((page) => page >= 1 && page <= pages).sort((a, b) => a - b);
  const entries: (number | "gap")[] = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) entries.push("gap");
    entries.push(page);
  });
  return entries;
}
type ComposerProduct = ImportedProductAsset & { confirmedBrief?: ConfirmedProductBrief };
type ComposerPreset = { title?: string; aspect?: TaskInput["options"]["aspect"]; duration?: TaskInput["options"]["duration"]; resolution?: string; modelId?: string; actorId?: string; actorLookId?: string; referenceUrls?: string[]; referenceVideos?: string[]; referenceAudios?: string[] };
type Step = "input" | "storyboard" | "render" | "delivery";
type Action = "storyboard" | "reroll" | "rewrite" | "generate_shot" | "restore_version" | "render" | "resume" | "compose_shot";
type ActionQuote = { available: boolean; credits: number | null; currency: "credits"; quoteToken?: string; expiresAt?: string; revision?: number; reason?: string };
/** 生成确认载荷里的商品资料：确认简报去掉 candidateImages 后的形状（服务端会再规范化）。 */
type PendingProductBrief = Omit<ConfirmedProductBrief, "candidateImages">;
type ImageResult = { jobs: { id: string; status: string; creditsReserved: number; createdAt?: string; error?: string }[]; assets: { id: string; jobId?: string; label: string; previewUrl: string; downloadUrl?: string; createdAt?: string }[] };
const ACTIVE_IMAGE_JOB_STATUSES = ["queued", "running", "pending", "processing"];
const FAILED_IMAGE_JOB_STATUSES = ["failed", "refunded", "cancelled", "canceled"];
function isActiveImageJob(status: string): boolean { return ACTIVE_IMAGE_JOB_STATUSES.includes(status); }
function isFailedImageJob(status: string): boolean { return FAILED_IMAGE_JOB_STATUSES.includes(status); }
function imageJobFailureText(error?: string): string {
  const code = error?.trim();
  if (!code) return "The image could not be generated. Please try again.";
  const friendly = humanError(code);
  if (friendly && friendly !== code && !/[a-z]+_[a-z]+/.test(friendly) && !friendly.startsWith("This request couldn't be completed")) return friendly;
  return "The image could not be generated. Please try again.";
}
/** Newest first, capped to the gallery preview size (9). */
function recentImageAssets<T extends { createdAt?: string }>(assets: readonly T[]): T[] {
  return [...assets].sort((left, right) => String(right.createdAt ?? "").localeCompare(String(left.createdAt ?? ""))).slice(0, 9);
}
/** $1 first-video offer state resolved server-side (never from client hints). */
type StarterFreeCredits =
  | { state: "not_applied" }
  | { state: "pending"; appliedAt: string }
  | { state: "approved"; grantedCredits: number }
  | { state: "rejected" };
type StarterOfferState = { state: "eligible" | "purchased" | "consumed" | "ineligible"; priceId: string | null; freeCredits?: StarterFreeCredits };

type GuestDraftHandoff = {
  version: 1;
  savedAt: number;
  view: "agent" | "batch";
  tab?: HomeComposerTab;
  prompt: string;
  title: string;
  sceneId: string;
  batchSceneId: string;
  quickStartSceneId: string;
  aspect: string;
  duration: number;
  modelId: string;
};

function guestDraftHandoffKey(siteId: string): string {
  return `aidreamcapes:guest-video-draft:${encodeURIComponent(siteId)}`;
}
export interface AidreamcapesWorkspaceProps {
  siteId: string;
  siteSlug?: string;
  basePath: string;
  customer?: { id: string; name: string; email: string; balance?: number } | null;
  /** Full private customer shape for the in-workspace account center. */
  accountCustomer?: PublicCustomer | null;
  csrfToken?: string;
  initialCatalog?: WorkspaceCatalog;
  initialView?: WorkspaceView;
  initialAccountSection?: AccountSection;
  initialTaskId?: string;
  initialSceneId?: SceneSchema["id"];
  initialProductUrl?: string;
  loginPath?: string;
  accountPath?: string;
  logoutPath?: string;
  supportPath?: string;
  presenterStudioEnabled?: boolean;
  initialImageTool?: WorkspaceImageTool;
  initialActorId?: string;
  initialActorLookId?: string;
  initialPreset?: WorkspacePreset;
  initialHandoff?: WorkspaceHandoff;
  initialTemplateGallery?: WorkspaceTemplateGallery;
  initialInspirations?: import("@/lib/aidreamcapes-inspirations-types").InspirationPage;
  /** Raw tool id from the workspace route (e.g. "image-to-video"); drives the video view H1. */
  initialVideoTool?: string;
}

const derivedStatusLabels: Record<DerivedTaskStatus, string> = { cancelled: "Cancelled", completed: "Completed", rendering: "Rendering", generating: "Generating", planning: "Planning", failed: "Needs attention", ready: "Ready to render", draft: "Draft" };

function taskStatusLabel(task: WorkspaceTask): string {
  const view = deriveTaskStatus(task);
  if (view.status === "rendering" && task.input.direct) return "Finishing";
  if (view.status === "ready" && !task.input.direct) return "Storyboard ready";
  return derivedStatusLabels[view.status];
}
const refLabels: Record<RefKind, string> = { actor: "Avatar", product: "Product", texture: "Detail", composite: "Avatar + product" };
const steps: { id: Step; label: string }[] = [{ id: "input", label: "Details" }, { id: "storyboard", label: "Storyboard" }, { id: "render", label: "Render" }, { id: "delivery", label: "Delivery" }];
const renderLabels = { confirm: "Confirm selected clips", concat: "Assemble your video", subtitles: "Add captions", audio: "Finish audio" };

function defaultInput(scene: SceneSchema): TaskInput {
  return { images: {}, fields: {}, options: { duration: 15, aspect: "9:16", style: scene.styleDefault, language: "en", subtitle: false, subtitleStyle: "classic" } };
}
function downloadText(filename: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function ShowcasePreview({ cover, video }: { cover: string; video?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hovered, setHovered] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const canPlay = Boolean(video) && !videoFailed;
  return <span
    className={styles.showcaseMedia}
    onMouseEnter={() => {
      if (!canPlay) return;
      setHovered(true);
      const element = videoRef.current;
      if (element) { element.currentTime = 0; void element.play().catch(() => setVideoFailed(true)); }
    }}
    onMouseLeave={() => {
      setHovered(false);
      videoRef.current?.pause();
    }}
  >
    {imageFailed ? <MediaFallback kind="image" label="Preview unavailable" /> : <img loading="lazy" decoding="async" src={cover} alt="" onError={() => setImageFailed(true)} />}
    {canPlay && <video ref={videoRef} className={`${styles.showcaseVideo} ${hovered ? styles.showcaseVideoOn : ""}`} src={video} muted loop playsInline preload="none" aria-hidden="true" onError={() => setVideoFailed(true)} />}
  </span>;
}

function ActorPortrait({ actor, lookId }: { actor: ActorAsset; lookId?: string }) {
  const look = resolveActorLook(actor, lookId);
  const sources = useMemo(() => [look?.portraitFallbackUrl, look?.imageUrl, actor.portraitFallbackUrl, actor.imageUrl].filter((url, index, list): url is string => Boolean(url) && list.indexOf(url) === index), [actor.imageUrl, actor.portraitFallbackUrl, look?.imageUrl, look?.portraitFallbackUrl]);
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  if (failed || !sources.length) return <MediaFallback kind="image" label={`${actor.name} preview unavailable`} className={styles.actorPortraitFallback} />;
  return <img loading="lazy" decoding="async" src={sources[index] ?? sources[0]} alt={actor.name} onError={() => { if (index + 1 < sources.length) setIndex(index + 1); else setFailed(true); }} />;
}

function DetailReferenceImage({ url, label }: { url: string; label: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <MediaFallback kind="image" label={label} />;
  return <img decoding="async" src={url} alt={label} onError={() => setFailed(true)} />;
}

function mediaFileName(url: string, fallback: string): string {
  try {
    const name = decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() || "");
    return /\.[a-z0-9]{2,4}$/i.test(name) ? name : fallback;
  } catch { return fallback; }
}
function imageEntries(task: WorkspaceTask, scene?: SceneSchema): { kind: RefKind; url: string; label: string }[] {
  return (scene?.sections.flatMap((section) => section.fields) ?? []).flatMap((field) => field.type === "images" && field.refKind ? (task.input.images[field.id] ?? []).map((url) => ({ kind: field.refKind!, url, label: field.label })) : []);
}
/** Small JPEG first frame served by the render/asset routes. */
function videoPosterUrl(src: string): string {
  return `${src}${src.includes("?") ? "&" : "?"}poster=1`;
}
/**
 * In-app playback uses the cached 720p web copy; download links keep the
 * untouched original render (`finalUrl`).
 */
function webPlaybackUrl(src: string | undefined): string | undefined {
  if (!src) return src;
  if (!/\/api\/(?:local-assets\/|sites\/[^/]+\/aivideosugc\/tasks\/[^/]+\/output|sites\/[^/]+\/customers\/[^/]+\/assets\/[^/]+\/download)/.test(src)) return src;
  return `${src}${src.includes("?") ? "&" : "?"}web=1`;
}
/**
 * Pin playback to the render it belongs to. The output URL alone is stable
 * across re-renders, so an immutable browser cache would otherwise replay the
 * previous cut after the customer renders again.
 */
function renderScopedVideoUrl(src: string | undefined, renderId: string | undefined): string | undefined {
  if (!src || !renderId || !/\/output\?kind=video(?:&|$)/.test(src)) return src;
  return `${src}${src.includes("?") ? "&" : "?"}renderId=${encodeURIComponent(renderId)}`;
}
/**
 * Every frame a library card can show: the finished video first, then one
 * entry per reference image, in the order the task stored them.
 */
function taskMedia(task: WorkspaceTask, scene?: SceneSchema): LibraryCardMedia[] {
  const refs = imageEntries(task, scene);
  const fallback = refs.length ? [] : Object.entries(task.input.images).flatMap(([key, urls]) => urls.map((url) => ({ kind: "product" as RefKind, url, label: key })));
  const seen = new Set<string>();
  const media: LibraryCardMedia[] = [];
  if (task.video?.finalUrl && !task.video.stale) {
    // A fresh final render already contains every finished clip, so keep only
    // the finished video instead of repeating each shot clip as a second entry.
    media.push({ kind: "video", url: renderScopedVideoUrl(task.video.finalUrl, task.video.renderId) ?? task.video.finalUrl, label: "Video" });
    seen.add(task.video.finalUrl);
  } else {
    // Clips the provider already finished are the customer's video assets even
    // before the final film is rendered, so the library has to show them.
    for (const shot of task.storyboard?.shots ?? []) {
      const version = shot.versions?.find((item) => item.vid === shot.curVer) ?? shot.versions?.at(-1);
      if (!version?.clipUrl || version.status !== "done" || seen.has(version.clipUrl)) continue;
      seen.add(version.clipUrl);
      media.push({ kind: "video", url: version.clipUrl, label: task.input.direct ? "Video" : `Shot ${media.filter((item) => item.kind === "video").length + 1}` });
    }
    if (task.video?.finalUrl) {
      // A stale final render predates the current clips, so both stay viewable.
      media.push({ kind: "video", url: renderScopedVideoUrl(task.video.finalUrl, task.video.renderId) ?? task.video.finalUrl, label: "Video" });
      seen.add(task.video.finalUrl);
    }
  }
  // Keep the uploaded reference video in the record whether the shot succeeded
  // or failed; otherwise a failed remix card looks like an image-only task.
  for (const referenceVideo of task.input.referenceVideos ?? []) {
    if (!referenceVideo || seen.has(referenceVideo)) continue;
    seen.add(referenceVideo);
    media.push({ kind: "video", url: referenceVideo, label: "Reference video" });
  }
  for (const ref of [...refs, ...fallback]) {
    if (!ref.url || seen.has(ref.url)) continue;
    seen.add(ref.url);
    media.push({ kind: "image", url: ref.url, label: refLabels[ref.kind] ?? ref.label });
  }
  return media;
}
/**
 * Card copy comes from the customer's own brief, so it can carry block
 * headings from a long brief. Keep the first readable sentence and drop the
 * structural labels.
 */
function cardDescription(value: string): string {
  const text = value.replace(/【[^】]*】/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const firstSentence = text.match(/^.{40,}?[.!?](?=\s|$)/)?.[0] ?? text;
  const trimmed = firstSentence.trim();
  return trimmed.length > 170 ? `${trimmed.slice(0, 167).trimEnd()}…` : trimmed;
}
/** Creation date+time in the visitor's clock. The server may format it in a
 * different timezone, so the rendered dd carries suppressHydrationWarning and
 * the browser settles it after hydration. */
function shortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(date);
}
function taskProductBriefSnapshot(brief: ConfirmedProductBrief): NonNullable<WorkspaceTask["productBrief"]> {
  const field = <T,>(value: { value: T; sourceUrl: string; sourceLabel: string; confidence: "high" | "medium" | "low" } | null) => value ? {
    value: value.value, sourceUrl: value.sourceUrl, sourceLabel: value.sourceLabel, confidence: value.confidence, userConfirmed: true as const,
  } : null;
  return {
    sourceUrl: brief.sourceUrl, fetchedPageUrl: brief.fetchedPageUrl,
    title: field(brief.title), description: field(brief.description),
    possiblePrice: brief.possiblePrice ? {
      amount: brief.possiblePrice.value.amount, ...(brief.possiblePrice.value.currency ? { currency: brief.possiblePrice.value.currency } : {}),
      sourceUrl: brief.possiblePrice.sourceUrl, sourceLabel: brief.possiblePrice.sourceLabel,
      confidence: brief.possiblePrice.confidence, userConfirmed: false,
    } : null,
    userConfirmed: true, confirmedAt: new Date(brief.customerConfirmedAt).toISOString(),
  };
}

type CuratedVideo = { id: string; title: string; creator: string; cover: string; video?: string; durationSeconds?: number; aspect: string; tags: string[]; prompt: string; frames?: string[] };

const BRAND_ICON_1X = "/assets/sites/site_aidreamcapes/brand/aivideosugc-icon-64.png?v=20261011ugc";
const BRAND_ICON_2X = "/assets/sites/site_aidreamcapes/brand/aivideosugc-icon-512.png?v=20261011ugc";

/**
 * Sidebar brand mark. Requests the 512px asset on retina screens and falls back
 * to the 64px icon when an older deployment only ships the small file, so the
 * logo stays sharp without turning into a broken image.
 */
function WorkspaceBrandLogo() {
  return <img
    alt=""
    className={styles.brandLogo}
    decoding="async"
    height={36}
    onError={(event) => {
      const img = event.currentTarget;
      if (img.dataset.fallbackApplied === "1") return;
      img.dataset.fallbackApplied = "1";
      img.removeAttribute("srcset");
      img.src = BRAND_ICON_1X;
    }}
    src={BRAND_ICON_1X}
    srcSet={`${BRAND_ICON_1X} 1x, ${BRAND_ICON_2X} 2x`}
    width={36}
  />;
}

export function AidreamcapesWorkspace({ siteId, siteSlug = "aivideosugc", basePath, customer, accountCustomer, csrfToken, initialCatalog, initialView = "home", initialAccountSection, initialTaskId, initialSceneId, initialProductUrl, loginPath, accountPath, logoutPath, supportPath, presenterStudioEnabled = false, initialImageTool = "custom", initialActorId, initialActorLookId, initialPreset, initialHandoff, initialTemplateGallery, initialInspirations, initialVideoTool }: AidreamcapesWorkspaceProps) {
  const api = `/api/sites/${encodeURIComponent(siteId)}/aivideosugc`;
  const loginHref = loginPath ?? `${basePath}/login?next=${encodeURIComponent(`${basePath}/app`)}`;
  const accountHref = accountPath ?? `${basePath}/account`;
  const workspaceAccountHref = `${basePath}/app/create/account`;
  // Guests who open the account view should return there after signing in,
  // not to the generic workspace entry.
  const loginForAccount = (() => {
    try {
      const target = new URL(loginHref, "https://workspace.invalid");
      target.searchParams.set("next", workspaceAccountHref);
      return `${target.pathname}${target.search}${target.hash}`;
    } catch {
      return loginHref;
    }
  })();
  const loginForCloneView = (targetView: "twin" | "clone") => {
    const target = new URL(loginHref, "https://workspace.invalid");
    target.searchParams.set("next", `${basePath}/app/create?view=${targetView}`);
    return `${target.pathname}${target.search}${target.hash}`;
  };
  const [entryProductUrl, setEntryProductUrl] = useState(initialProductUrl);
  const [catalog, setCatalog] = useState<WorkspaceCatalog | undefined>(initialCatalog);
  const [view, setView] = useState<View>(initialView);
  const [accountSection, setAccountSection] = useState<AccountSection>(initialAccountSection ?? "overview");
  const [task, setTask] = useState<WorkspaceTask | null>(null);
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);
  const [curatedVideos, setCuratedVideos] = useState<CuratedVideo[]>([]);
  const [curatedTag, setCuratedTag] = useState("all");
  const [activeCuratedTitle, setActiveCuratedTitle] = useState("");
  const [curatedSearch, setCuratedSearch] = useState("");
  const [skillSearch, setSkillSearch] = useState("");
  const [skillDetailSlug, setSkillDetailSlug] = useState<string | null>(null);
  // Subtitle burn-in jobs are tracked here so polling and the progress pill
  // survive view switches; a refresh resumes from sessionStorage for 30 minutes.
  const [subtitleJob, setSubtitleJob] = useState<SubtitleActiveJob | null>(null);
  const [subtitleNotice, setSubtitleNotice] = useState("");
  const [adClonePrefill, setAdClonePrefill] = useState<AdClonePrefill | null>(null);
  const [subtitleElapsed, setSubtitleElapsed] = useState(0);
  // Library list paging: one page at a time keeps the DOM and the media budget
  // bounded (a scroll-through used to mount every page at once). The page is
  // mirrored in ?page= so back/forward and shared links land on the same page.
  const [libraryPage, setLibraryPage] = useState(() => {
    if (typeof window === "undefined") return 1;
    const raw = Number(new URLSearchParams(window.location.search).get("page"));
    return Number.isFinite(raw) && raw > 1 ? Math.trunc(raw) : 1;
  });
  const [libraryTotal, setLibraryTotal] = useState<number | null>(null);
  const [libraryPageLoading, setLibraryPageLoading] = useState(false);
  const [libraryTab, setLibraryTab] = useState<"videos" | "images">("videos");
  const [libraryImages, setLibraryImages] = useState<LibraryImageAsset[]>([]);
  const [libraryImagesLoading, setLibraryImagesLoading] = useState(false);
  const [libraryImagesError, setLibraryImagesError] = useState("");
  const [libraryImagesReload, setLibraryImagesReload] = useState(0);
  const [libraryImageSearch, setLibraryImageSearch] = useState("");
  const [libraryImageSort, setLibraryImageSort] = useState<"newest" | "oldest">("newest");
  const [libraryImageSelection, setLibraryImageSelection] = useState(false);
  const [libraryImageSelected, setLibraryImageSelected] = useState<ReadonlySet<string>>(new Set());
  const [libraryImageDeleting, setLibraryImageDeleting] = useState(false);
  const [imageDetailAsset, setImageDetailAsset] = useState<LibraryImageAsset | null>(null);
  const [librarySearch, setLibrarySearch] = useState("");
  const [librarySearchDebounced, setLibrarySearchDebounced] = useState("");
  const [librarySort, setLibrarySort] = useState<"newest" | "oldest">("newest");
  // Bulk selection in the Library. Selection is page-scoped: changing the page,
  // the filter or the search query clears it so a hidden card can never be
  // deleted by a bulk action the customer cannot see.
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const libraryPageRef = useRef(libraryPage);
  const libraryFetchSerial = useRef(0);
  // Visited pages stay in memory so going back is instant. Only the task-list
  // JSON is cached/prefetched — never media files, which stay lazy per card.
  const libraryPageCache = useRef(new Map<number, { tasks: WorkspaceTask[]; total: number; at: number }>());
  // One in-flight request per page + query so an effect re-run and a neighbour
  // prefetch cannot ask the API for the exact same task page twice.
  const libraryPageRequests = useRef(new Map<string, Promise<{ tasks: WorkspaceTask[]; total?: number }>>());
  const [step, setStep] = useState<Step>("input");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!initialCatalog || Boolean(customer && initialTaskId));
  const [message, setMessage] = useState("");
  const [batchNotice, setBatchNotice] = useState("");
  const [saveStatus, setSaveStatus] = useState("All changes saved");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  // The workspace opens in the dark theme; a stored "light" choice wins.
  const [dark, setDark] = useState(true);
  // Persist the theme per browser (anonymous visitors included). The read runs
  // in a layout effect so the stored choice applies before the first paint
  // after hydration; writing happens on every change. The isomorphic variant
  // keeps SSR quiet — during server render the read is a no-op anyway.
  useIsomorphicLayoutEffect(() => {
    try { const stored = window.localStorage.getItem(WORKSPACE_THEME_STORAGE_KEY); if (stored) setDark(stored === "dark"); } catch { /* storage may be unavailable */ }
  }, []);
  useEffect(() => {
    try { window.localStorage.setItem(WORKSPACE_THEME_STORAGE_KEY, dark ? "dark" : "light"); } catch { /* storage may be unavailable */ }
  }, [dark]);
  const [modal, setModal] = useState<"guide" | "support" | "actors" | "product" | "templates" | "promptOptimizer" | "recreate" | "skills" | null>(null);
  const [templateCategoryFilter, setTemplateCategoryFilter] = useState(initialHandoff?.category && initialTemplateGallery?.categories.some((item) => item.id === initialHandoff.category) ? initialHandoff.category : "all");
  const [templateSearch, setTemplateSearch] = useState("");
  const closeModal = useCallback(() => { setModal(null); setCreatingActor(false); setCreatingClone(false); setSkillDetailSlug(null); }, []);
  // Composer prompt entries all funnel through here so no code path — typing,
  // templates, suggestions, restored handoffs — can exceed the limit even when
  // the DOM maxLength is bypassed programmatically.
  // Wan3.0 提示词优化：视频工作台类型选择 + 优化任务状态（提交/轮询/结果）。
  const [composerVideoType, setComposerVideoType] = useState<string>("general_product");
  // 提示词优化 skill（管理员维护的技能文件）；空串 = 站点默认。
  const [promptSkills, setPromptSkills] = useState<{ slug: string; title: string; summary: string; isDefault: boolean; kind?: "style" | "operation"; people?: string; peopleHint?: string }[]>([]);
  const [composerSkillSlug, setComposerSkillSlug] = useState<string>("");
  const [composerOperationSlug, setComposerOperationSlug] = useState<string>("");
  const [composerRequestedOutputCount, setComposerRequestedOutputCount] = useState<number>(0);
  const handlePromptOperationChange = useCallback((slug: string) => {
    setComposerOperationSlug(normalizePromptStyleSlug(slug) || "");
    setComposerRequestedOutputCount(0);
  }, []);
  // AI Image 静态广告工作流（产品图 / 评价广告 / 研究广告 / 标题变体 / 调尺寸 / 本地化）。
  const [imageAdWorkflowSlug, setImageAdWorkflowSlug] = useState<string>(DEFAULT_STATIC_AD_WORKFLOW_SLUG);
  const [copiedOptimizedPrompt, setCopiedOptimizedPrompt] = useState(false);
  const [copiedHistoryPromptId, setCopiedHistoryPromptId] = useState<string | null>(null);
  // Snapshot of the references a run optimized against: if the photos are added,
  // removed or reordered after the result is adopted, ask for a re-optimize.
  const [optimizedRefsSnapshot, setOptimizedRefsSnapshot] = useState<string[] | null>(null);
  const [promptOptimizer, setPromptOptimizer] = useState<PromptOptimizerState | null>(null);
  const optimizerRunSerial = useRef(0);
  const [optimizerClock, setOptimizerClock] = useState(() => Date.now());
  const [optimizerVariantIndex, setOptimizerVariantIndex] = useState(0);
  const [optimizerFeedback, setOptimizerFeedback] = useState("");
  const optimizerHistoryRef = useRef<OptimizerHistoryStore>(emptyOptimizerHistory());
  const optimizerHistoryKeyRef = useRef("");
  const [optimizerHistoryStore, setOptimizerHistoryStore] = useState<OptimizerHistoryStore>(() => emptyOptimizerHistory());
  // Prompt text before an adopted optimization, so the composer can offer "Undo original".
  const [promptBeforeOptimize, setPromptBeforeOptimize] = useState<string | null>(null);
  const promptOptimizing = Boolean(promptOptimizer && (promptOptimizer.status === "submitting" || promptOptimizer.status === "polling"));
  // Warm the AI Twin chunk after the workspace settles so opening the module
  // does not wait for a cold dynamic-import round trip.
  useEffect(() => {
    const timer = window.setTimeout(() => { void import("./twin-workbench"); }, 1200);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!promptOptimizing) return;
    setOptimizerClock(Date.now());
    const timer = window.setInterval(() => setOptimizerClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [promptOptimizing]);
  const [selectedSceneId, setSelectedSceneId] = useState(initialSceneId ?? "");
  const [quickStartSceneId, setQuickStartSceneId] = useState<SceneSchema["id"] | "">(initialCatalog?.scenes.find((scene) => scene.id === initialSceneId)?.id ?? "");
  const [draftReferenceUrls, setDraftReferenceUrls] = useState<string[]>([]);
  const [composerTab, setComposerTab] = useState<HomeComposerTab>(initialPreset?.kind === "video" ? "AI Video" : "AI Video");
  // Each module + composer tab keeps its own prompt: AI Video, Text to Video,
  // AI Image, AI Multi … never overwrite each other's text.
  const [promptByTab, setPromptByTab] = useState<Record<string, string>>(() => ({
    [`${initialView}:AI Video`]: initialPreset?.kind === "video" ? initialPreset.prompt : initialHandoff?.prompt ?? ""
  }));
  const promptKey = `${view}:${composerTab}`;
  const prompt = promptByTab[promptKey] ?? "";
  const promptKeyRef = useRef(promptKey);
  promptKeyRef.current = promptKey;
  const writePromptAt = useCallback((key: string, value: string) => {
    setPromptByTab((current) => current[key] === value ? current : { ...current, [key]: value });
  }, []);
  const setPrompt = useCallback((next: React.SetStateAction<string>) => {
    const key = promptKeyRef.current;
    setPromptByTab((current) => {
      const prev = current[key] ?? "";
      const resolved = typeof next === "function" ? (next as (value: string) => string)(prev) : next;
      if (resolved === prev && Object.prototype.hasOwnProperty.call(current, key)) return current;
      return { ...current, [key]: resolved };
    });
  }, []);
  const handleComposerPrompt = useCallback((value: string) => writePromptAt(promptKey, value.slice(0, WORKSPACE_PROMPT_MAX_LENGTH)), [promptKey, writePromptAt]);
  const [multiCastIds, setMultiCastIds] = useState<string[]>([]);
  const [multiCastLookIds, setMultiCastLookIds] = useState<Record<string, string>>({});
  const [multiCastPickerOpen, setMultiCastPickerOpen] = useState(false);
  const [composerDuration, setComposerDuration] = useState<TaskInput["options"]["duration"]>(initialPreset?.duration ?? initialHandoff?.duration ?? 15);
  const [composerAspect, setComposerAspect] = useState<TaskInput["options"]["aspect"]>(initialPreset?.aspect ?? initialHandoff?.aspect ?? "9:16");
  const [composerModel, setComposerModel] = useState("");
  const [composerResolution, setComposerResolution] = useState("");
  const [composerQuote, setComposerQuote] = useState<{ available: boolean; credits?: number } | null>(null);
  const [pendingGenerate, setPendingGenerate] = useState<{ scene: SceneSchema; input: TaskInput; title: string; productBrief?: PendingProductBrief; source?: { sourcePage: string; presetId: string; sourceUpdatedAt: string }; surface: "composer" | "agent" | "product"; quote?: ActionQuote } | null>(null);
  const customerId = customer?.id;
  useEffect(() => {
    const key = siteId ? optimizerHistoryStorageKey(siteId, customerId) : "";
    optimizerHistoryKeyRef.current = key;
    const loaded = readOptimizerHistory(key);
    optimizerHistoryRef.current = loaded;
    setOptimizerHistoryStore(loaded);
  }, [siteId, customerId]);
  // Escape closes the showcase/skill pickers like every other modal.
  useEffect(() => {
    if (modal !== "recreate" && modal !== "skills") return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setModal(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal]);

  // Escape closes the generation confirm dialog like the other modals.
  useEffect(() => {
    if (!pendingGenerate) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setPendingGenerate(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingGenerate]);
  const [pendingAvatarSubmit, setPendingAvatarSubmit] = useState<{ quote: { available: boolean; credits?: number; reason?: string } } | null>(null);
  const [messageAction, setMessageAction] = useState(false);
  // 生成流程的阶段播报用中性样式；默认 error 保持既有错误横幅外观不变。
  const [messageKind, setMessageKind] = useState<"info" | "error">("error");
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const detailTask = detailTaskId ? tasks.find((item) => item.taskId === detailTaskId) : undefined;
  const homeRecentVideosRef = useRef<HTMLElement | null>(null);
  const pendingHomeResultsScrollRef = useRef<string | null>(null);
  // The home composer creates one direct clip. Its quote already covers the
  // selected duration, so do not multiply a 30s quote by two 15s units.
  const composerCreditsNote = composerQuote?.available && composerQuote.credits != null ? `Est. ${creditLabel(composerQuote.credits)}` : undefined;
  // Actor detail entries land on Home with the actor (and chosen scene) already
  // attached to the composer, exactly as if the customer picked them here.
  const [composerActorId, setComposerActorId] = useState(initialActorId ?? "");
  const [composerActorLookId, setComposerActorLookId] = useState(initialActorLookId ?? "");
  const [composerProducts, setComposerProducts] = useState<ComposerProduct[]>([]);
  const [confirmedProductBriefs, setConfirmedProductBriefs] = useState<ConfirmedProductBrief[]>([]);
  // Product Links: persisted import history plus the inline generation run
  // started from this page (the page never hands off to another module).
  const [productImports, setProductImports] = useState<ProductImportRecord[]>([]);
  const [productImportsLoading, setProductImportsLoading] = useState(false);
  const [inlineRun, setInlineRun] = useState<ProductInlineRun | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchSceneId, setBatchSceneId] = useState(initialSceneId ?? "");
  const [composerTitle, setComposerTitle] = useState(initialPreset?.title ?? "");
  const [presets, setPresets] = useState<{ photo?: WorkspacePreset; video?: WorkspacePreset }>(() => (initialPreset ? { [initialPreset.kind]: initialPreset } : {}));
  // Photo and video templates live in separate modules. Each module keeps its
  // own template so a video template never appears in the image workspace.
  const templateModuleKind: "photo" | "video" = view === "images" ? "photo" : view === "home" && composerTab === "AI Image" ? "photo" : "video";
  const activePreset = presets[templateModuleKind];
  const [libraryFilter, setLibraryFilter] = useState<string>(initialHandoff?.filter ?? "all");
  const [actorSearch, setActorSearch] = useState("");
  const [actorGenderFilter, setActorGenderFilter] = useState<"all" | "female" | "male">("all");
  const [avatarSelectionId, setAvatarSelectionId] = useState(initialActorId ?? "");
  const [avatarSelectionLookId, setAvatarSelectionLookId] = useState(initialActorLookId ?? "");
  const [actorSceneDialog, setActorSceneDialog] = useState<{ actorId: string; lookId?: string } | null>(null);
  const [avatarScript, setAvatarScript] = useState("");
  const [avatarProductImages, setAvatarProductImages] = useState<string[]>([]);
  const [avatarModelId, setAvatarModelId] = useState("");
  const [avatarAspect, setAvatarAspect] = useState<TaskInput["options"]["aspect"]>("9:16");
  const [avatarDuration, setAvatarDuration] = useState<TaskInput["options"]["duration"]>(15);
  const [avatarResolution, setAvatarResolution] = useState("");
  const [avatarLanguage, setAvatarLanguage] = useState<TaskInput["options"]["language"]>("en");
  const [creatingActor, setCreatingActor] = useState(false);
  const [creatingClone, setCreatingClone] = useState(false);
  const [actorDraft, setActorDraft] = useState({ name: "", gender: "female" as "female" | "male", ageRange: "25-30", imageUrl: "", languages: ["en"] as TaskInput["options"]["language"][] });
  const [quotes, setQuotes] = useState<Record<string, ActionQuote>>({});
  const [imageInput, setImageInput] = useState<HomeComposerImageInput>({ prompt: initialPreset?.kind === "photo" ? initialPreset.prompt : initialView === "images" ? initialHandoff?.prompt ?? "" : "", assetUrls: initialPreset?.kind === "photo" ? (initialPreset.referenceImageUrls ?? []).slice(0, 4) : [], aspect: initialPreset?.kind === "photo" ? initialPreset.aspect : initialView === "images" ? initialHandoff?.aspect ?? "1:1" : "1:1", toolId: initialPreset?.kind === "photo" ? initialPreset.imageTool : initialImageTool });
  useImageDraft(siteId, customer?.id, imageInput, setImageInput, initialPreset?.kind === "photo" || (initialView === "images" && Boolean(initialHandoff?.prompt)), view === "images" ? "images" : "home");
  const [imageQuote, setImageQuote] = useState<ActionQuote | null>(null);
  // AI Image: the composer footer shows the quoted price of the chosen model.
  const composerImageCreditsNote = imageQuote?.available && imageQuote.credits != null
    ? `Estimated cost: ${creditLabel(imageQuote.credits)}`
    : imageQuote?.reason
      ? humanError(imageQuote.reason)
      : undefined;
  const [imageResults, setImageResults] = useState<ImageResult>({ jobs: [], assets: [] });
  const [imageGenerationError, setImageGenerationError] = useState<string | null>(null);
  const [balance, setBalance] = useState(customer?.balance);
  const [starterOffer, setStarterOffer] = useState<StarterOfferState | null>(null);
  const [starterOfferClaiming, setStarterOfferClaiming] = useState(false);
  const [tagDrafts, setTagDrafts] = useState<Record<string, string>>({});
  const [videoReferenceUrls, setVideoReferenceUrls] = useState<string[]>(initialPreset?.kind === "video" ? (initialPreset.referenceImageUrls ?? []).slice(0, 4) : []);
  const [videoReferenceFiles, setVideoReferenceFiles] = useState<string[]>(initialPreset?.kind === "video" ? (initialPreset.referenceVideoUrls ?? []).slice(0, 4) : []);
  const [audioReferenceFiles, setAudioReferenceFiles] = useState<string[]>([]);
  // Optimistic upload tiles for the composer: the picked file is shown at once
  // and replaced by the stored URL when the upload settles.
  const [pendingReferences, setPendingReferences] = useState<PendingReference[]>([]);
  const pendingObjectUrls = useRef(new Map<string, string>());
  // Object URLs are browser-scoped: revoke whatever is left when the workspace unmounts.
  useEffect(() => () => {
    pendingObjectUrls.current.forEach((url) => URL.revokeObjectURL(url));
    pendingObjectUrls.current.clear();
  }, []);
  // Keep the home composer's video draft (prompt, attached references, actor
  // choice and selected tab) in this browser tab. The image composer has its
  // own useImageDraft; together they preserve @ mentions and the references
  // those tokens point at when the customer changes pages and comes back.
  const homeDraftKey = `aidreamcapes:home-draft:${encodeURIComponent(siteId)}:${encodeURIComponent(customerId ?? "guest")}`;
  const [homeDraftReady, setHomeDraftReady] = useState(false);
  const hasExplicitHomeEntry = Boolean(initialPreset) || Boolean(initialHandoff && Object.entries(initialHandoff).some(([key, value]) => key !== "view" && value !== undefined && value !== false && value !== ""));
  useEffect(() => {
    setHomeDraftReady(false);
    try {
      const params = new URLSearchParams(window.location.search);
      const resumingGuestDraft = customerId !== undefined && params.get("resumeDraft") === "1";
      const explicitEntry = hasExplicitHomeEntry || resumingGuestDraft
        || ["source", "preset", "prompt", "tool", "tool_id"].some((name) => params.has(name));
      const raw = explicitEntry ? null : sessionStorage.getItem(homeDraftKey);
      if (raw) {
        const saved = JSON.parse(raw) as { version?: unknown; savedAt?: unknown; draft?: unknown };
        const age = Date.now() - Number(saved.savedAt);
        const freshEnough = Boolean(customerId) || (Number.isFinite(saved.savedAt) && age >= 0 && age < 30 * 60 * 1000);
        const draft = saved.version === 1 && freshEnough && saved.draft && typeof saved.draft === "object"
          ? saved.draft as Record<string, unknown> : null;
        if (draft) {
          const validArray = (value: unknown, max: number) => Array.isArray(value) && value.length <= max &&
            value.every((item) => typeof item === "string" && item.length <= 2048);
          const prompts = draft.promptByTab && typeof draft.promptByTab === "object"
            ? Object.fromEntries(Object.entries(draft.promptByTab as Record<string, unknown>)
                .filter(([key, entry]) => key.startsWith("home:") && typeof entry === "string" && entry.length <= WORKSPACE_PROMPT_MAX_LENGTH)) as Record<string, string>
            : {};
          if (typeof draft.composerTab === "string" && ["AI Video", "AI Video Agent", "AI Image"].includes(draft.composerTab)) {
            setComposerTab(draft.composerTab as HomeComposerTab);
          }
          if (typeof draft.composerVideoType === "string" && draft.composerVideoType.length <= 128) {
            const restoredVideoType = normalizeWan30VideoTypeId(draft.composerVideoType);
            if (restoredVideoType) setComposerVideoType(restoredVideoType);
          }
          if (typeof draft.composerSkillSlug === "string" && draft.composerSkillSlug.length <= 100) {
            setComposerSkillSlug(normalizePromptStyleSlug(draft.composerSkillSlug));
          }
          const restoredOperationRaw = typeof draft.composerOperationSlug === "string" && draft.composerOperationSlug.length <= 100
            ? normalizePromptStyleSlug(draft.composerOperationSlug) : "";
          const restoredOperation = isPromptStyleOperation(restoredOperationRaw) ? restoredOperationRaw : "";
          setComposerOperationSlug(restoredOperation);
          const restoredRequestedCount = Number(draft.composerRequestedOutputCount);
          if (restoredOperation && Number.isSafeInteger(restoredRequestedCount) && restoredRequestedCount > 1 && restoredRequestedCount <= 5) {
            setComposerRequestedOutputCount(restoredRequestedCount);
          } else {
            setComposerRequestedOutputCount(0);
          }
          if (Object.keys(prompts).length) setPromptByTab((current) => ({ ...current, ...prompts }));
          if (validArray(draft.videoReferenceUrls, 12)) setVideoReferenceUrls(draft.videoReferenceUrls as string[]);
          if (validArray(draft.videoReferenceFiles, 4)) setVideoReferenceFiles(draft.videoReferenceFiles as string[]);
          if (validArray(draft.audioReferenceFiles, 4)) setAudioReferenceFiles(draft.audioReferenceFiles as string[]);
          // A Home entry that already names an actor keeps that actor; a saved
          // draft must not replace the presenter the customer just chose.
          if (!initialActorId) {
            if (typeof draft.composerActorId === "string" && draft.composerActorId.length <= 128) setComposerActorId(draft.composerActorId);
            if (typeof draft.composerActorLookId === "string" && draft.composerActorLookId.length <= 128) setComposerActorLookId(draft.composerActorLookId);
          }
        }
      }
    } catch { /* The composer stays usable when browser storage is unavailable. */ }
    setHomeDraftReady(true);
  }, [homeDraftKey, customerId, hasExplicitHomeEntry, initialActorId]);
  useEffect(() => {
    if (!homeDraftReady || view !== "home") return;
    try {
      const homePrompts = Object.fromEntries(
        Object.entries(promptByTab)
          .filter(([key]) => key.startsWith("home:"))
          .map(([key, value]) => [key, value.slice(0, WORKSPACE_PROMPT_MAX_LENGTH)])
      );
      sessionStorage.setItem(homeDraftKey, JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        draft: {
          composerTab,
          composerVideoType,
          composerSkillSlug,
          composerOperationSlug,
          composerRequestedOutputCount,
          promptByTab: homePrompts,
          videoReferenceUrls: videoReferenceUrls.slice(0, 12),
          videoReferenceFiles: videoReferenceFiles.slice(0, 4),
          audioReferenceFiles: audioReferenceFiles.slice(0, 4),
          composerActorId,
          composerActorLookId
        }
      }));
    } catch { /* Private browser modes may disable storage. */ }
  }, [homeDraftReady, homeDraftKey, view, composerTab, composerVideoType, composerSkillSlug, composerOperationSlug, composerRequestedOutputCount, promptByTab, videoReferenceUrls, videoReferenceFiles, audioReferenceFiles, composerActorId, composerActorLookId]);
  useEffect(() => {
    if (!customerId) { setComposerQuote(null); return; }
    if (composerTab === "AI Image") { setComposerQuote(null); return; }
    let cancelled = false;
    const timer = setTimeout(() => {
      // Quote the exact model/specs the composer displays. The UI falls back to
      // the first available resolution (for example 480p) when no explicit
      // resolution is stored yet; sending `undefined` here made the server quote
      // 720p while the generated task used 480p.
      const quotedOptions = homeComposerVideoOptions(catalog, composerModel, composerAspect, composerDuration, composerResolution);
      const quotedModelId = quotedOptions.model?.id || composerModel || undefined;
      const quotedDuration = quotedOptions.selectedDuration ?? composerDuration;
      const quotedAspect = quotedOptions.selectedAspect ?? composerAspect;
      const quotedResolution = quotedOptions.selectedResolution;
      request<{ quote: { available: boolean; credits?: number } }>("/generation-quote", {
        method: "POST",
        body: JSON.stringify({ direct: true, modelId: quotedModelId, duration: quotedDuration, aspect: quotedAspect, resolution: quotedResolution || undefined, imageInputCount: composerTab === "AI Video" ? videoReferenceUrls.length : composerProducts.length, videoInputCount: composerTab === "AI Video" ? videoReferenceFiles.length : 0, audioInputCount: composerTab === "AI Video" ? audioReferenceFiles.length : 0 })
      }).then((result) => { if (!cancelled) setComposerQuote(result.quote); }).catch(() => { if (!cancelled) setComposerQuote(null); });
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [customerId, composerTab, composerModel, composerDuration, composerAspect, composerResolution, videoReferenceUrls.length, videoReferenceFiles.length, audioReferenceFiles.length, composerProducts.length, catalog]);
  const [presetSceneId, setPresetSceneId] = useState(initialPreset?.sceneId);
  const currentRef = useRef<WorkspaceTask | null>(null);
  const savedRef = useRef<WorkspaceTask | null>(null);
  const pendingProductBrief = useRef<{ taskId: string; payload: ConfirmedProductBrief } | null>(null);
  const editSerial = useRef(0);
  const dirty = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const privateModalRef = useRef<HTMLElement>(null);
  const promptOptimizerDismissRef = useRef<() => void>(() => {});
  const navigationSerial = useRef(0);
  const visibleView = useRef(view);
  visibleView.current = view;
  const scene = catalog?.scenes.find((item) => item.id === task?.sceneId);
  const selectedScene = catalog?.scenes.find((item) => item.id === selectedSceneId);
  // Product Links page embeds the creation form for this scene; customers never
  // leave the module to finish a video.
  const productCreateScene = catalog?.scenes.find((item) => item.id === "process_demo") ?? catalog?.scenes[0];
  const actor = catalog?.actors.find((item) => item.actorId === task?.input.actorId);
  const actorLook = actor ? resolveActorLook(actor, task?.input.actorLookId) : undefined;
  const avatarSelection = catalog?.actors.find((item) => item.actorId === avatarSelectionId);
  const avatarSelectionLook = avatarSelection ? resolveActorLook(avatarSelection, avatarSelectionLookId) : undefined;
  const actorSceneDialogActor = actorSceneDialog ? catalog?.actors.find((item) => item.actorId === actorSceneDialog.actorId) : undefined;
  const avatarModels = catalog?.models.filter((item) => item.available && item.nativeSpeech && item.audioReference && item.referenceImageMax > 0) ?? [];
  const avatarImageFieldMax = catalog?.scenes.find((item) => item.id === "presenter_showcase")?.sections.flatMap((section) => section.fields).find((field) => field.id === "productImages")?.max ?? 4;
  const avatarUserImageMax = Math.max(0, avatarImageFieldMax - 1);
  const avatarFamilies = catalog?.familyPickerEnabled && (catalog.families?.length ?? 0)
    ? catalog.families!.map((family) => refineAvatarModelFamily(family, avatarModels)).filter((family): family is WorkspaceModelFamily => Boolean(family))
    : [];
  const avatarFamilyPickerActive = avatarFamilies.length > 0;
  const avatarSelectedFamily = avatarFamilyPickerActive
    ? avatarFamilies.find((family) => family.channels.includes(avatarModelId)) ?? avatarFamilies[0]
    : undefined;
  const fallbackAvatarModel = avatarModels.find((item) => item.id === avatarModelId) ?? avatarModels[0];
  const avatarCapabilitySource = avatarSelectedFamily ?? fallbackAvatarModel;
  const avatarModelUnavailable = Boolean(catalog?.models.some((item) => item.available) && !avatarModels.length);
  const avatarAspects = avatarCapabilitySource?.aspects ?? [...WORKSPACE_ASPECTS];
  const avatarDurationRange = avatarCapabilitySource?.durationMode === "range"
    ? { min: avatarCapabilitySource.minDuration, max: avatarCapabilitySource.maxDuration }
    : undefined;
  const avatarDurations = avatarCapabilitySource
    ? (catalog?.durations.filter((item) => modelSupportsDurationSeconds(avatarCapabilitySource, item.value)).map((item) => item.value) ?? [])
    : catalog?.durations.map((item) => item.value) ?? [6, 10, 15, 30];
  const avatarDurationAvailable = Boolean(avatarDurationRange) || avatarDurations.length > 0;
  const avatarLanguageOptions = catalog?.languages.filter((language) => (avatarSelection?.voice.languages ?? [avatarSelection?.voice.language]).includes(language.value)) ?? [];
  const selectedAvatarAspect = avatarAspects.includes(avatarAspect) ? avatarAspect : avatarAspects[0] ?? "9:16";
  const selectedAvatarDuration = avatarDurationRange
    ? Math.min(avatarDurationRange.max, Math.max(avatarDurationRange.min, avatarDuration))
    : avatarDurations.includes(avatarDuration) ? avatarDuration : avatarDurations[0] ?? 15;
  const avatarResolutions = avatarCapabilitySource?.resolutions ?? [];
  const selectedAvatarResolution = avatarResolutions.includes(avatarResolution) ? avatarResolution : avatarResolutions[0] ?? "";
  const resolvedAvatarModelId = avatarFamilyPickerActive
    ? resolveFamilyChannel(avatarModels, avatarSelectedFamily, { aspect: selectedAvatarAspect, duration: selectedAvatarDuration, resolution: selectedAvatarResolution }, avatarModelId)
    : fallbackAvatarModel?.id;
  const avatarModel = avatarModels.find((item) => item.id === resolvedAvatarModelId) ?? fallbackAvatarModel;
  const avatarModelOptions = avatarFamilyPickerActive
    ? avatarFamilies.flatMap((family) => {
        const resolvedId = resolveFamilyChannel(avatarModels, family, { aspect: selectedAvatarAspect, duration: selectedAvatarDuration, resolution: selectedAvatarResolution }, avatarModelId);
        if (!resolvedId) return [];
        return [{ value: resolvedId, label: family.displayName, ...(family.subtitle ? { hint: family.subtitle } : {}) }];
      })
    : (() => {
        const genericLabels = avatarModels.map((item) => displayModel(item.model));
        const labelCounts = genericLabels.reduce((counts, label) => counts.set(label, (counts.get(label) ?? 0) + 1), new Map<string, number>());
        return avatarModels.map((model, index) => ({
          value: model.id,
          label: (labelCounts.get(genericLabels[index]) ?? 0) > 1 ? model.label : genericLabels[index]
        }));
      })();
  const selectedAvatarModelLabel = avatarModelOptions.find((option) => option.value === avatarModel?.id)?.label
    ?? (avatarModel ? avatarModel.label || displayModel(avatarModel.model) : "");
  const selectedAvatarLanguage = avatarLanguageOptions.some((item) => item.value === avatarLanguage) ? avatarLanguage : avatarLanguageOptions[0]?.value ?? avatarSelection?.voice.language ?? "en";
  const operationActive = task?.operation?.state === "pending" || task?.operation?.state === "run";
  const clipsProcessing = task?.storyboard?.shots.some((shot) => shot.genStatus === "run" || shot.compositeStatus === "run");
  const directTask = Boolean(task?.input.direct);
  const directFinalUrl = directTask ? task?.video?.finalUrl : undefined;
  const directShotFailure = directTask ? task?.storyboard?.shots.find((shot) => shot.genStatus === "fail") : undefined;
  const directFailure = directTask && !directFinalUrl && !operationActive
    ? task?.operation?.state === "fail"
      ? task.operation.error ?? task.error
      : task?.status === "failed"
        ? task.error ?? directShotFailure?.error
        : task?.video?.status === "fail"
          ? task.video.error ?? directShotFailure?.error
          : directShotFailure?.error
    : undefined;
  const directStalled = directTask && !directFinalUrl && !operationActive && !clipsProcessing && !directFailure;
  const editingDisabled = busy || Boolean(operationActive) || Boolean(clipsProcessing);
  const working = busy || Boolean(operationActive) || loading;

  const request = useCallback(async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    const response = await customerFetch(siteId, `${api}${path}`, { ...init, credentials: "same-origin", cache: "no-store", headers: { ...customerJsonHeaders(siteId), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}), ...init.headers } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 409 && result.error === "revision_conflict") throw new Error("This task changed in another window. Reload it from Library before continuing.");
      if (response.status === 401) throw new Error("Please log in to save and generate your video.");
      throw new Error(result.message || humanError(result.error) || "We couldn't complete this request. Please try again.");
    }
    return result as T;
  }, [api, csrfToken, siteId]);

  const fetchProductImports = useCallback(async () => {
    if (!customerId) return;
    setProductImportsLoading(true);
    try {
      // product-imports is customer-scoped, not part of the workspace API.
      const response = await customerFetch(siteId, `/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customerId)}/product-imports?limit=20`, { credentials: "same-origin", cache: "no-store", headers: customerJsonHeaders(siteId) });
      if (response.ok) {
        const parsed = await response.json().catch(() => null) as { ok?: boolean; imports?: ProductImportRecord[] } | null;
        if (parsed?.ok && Array.isArray(parsed.imports)) setProductImports(parsed.imports);
      }
    } finally { setProductImportsLoading(false); }
  }, [customerId, siteId]);

  useEffect(() => {
    if (customerId && view === "product") void fetchProductImports();
  }, [customerId, view, fetchProductImports]);

  // Featured videos are read-only showcase data; a failure leaves the section hidden.
  useEffect(() => {
    if (!customer) { setCuratedVideos([]); return; }
    let cancelled = false;
    fetch(`${api}/curated-videos?limit=20`, { credentials: "same-origin" })
      .then((response) => response.ok ? response.json() : null)
      .then((payload: { videos?: CuratedVideo[] } | null) => { if (!cancelled && Array.isArray(payload?.videos)) setCuratedVideos(payload!.videos!); })
      .catch(() => { /* section stays hidden */ });
    return () => { cancelled = true; };
  }, [api, customer]);

  function continueToLoginWithDraft() {
    let saved = false;
    try {
      const handoff: GuestDraftHandoff = {
        version: 1,
        savedAt: Date.now(),
        view: view === "batch" ? "batch" : "agent",
        tab: view === "images" ? "AI Image" : view === "video" ? "AI Video" : view === "agent" ? "AI Video Agent" : composerTab,
        prompt: prompt.slice(0, WORKSPACE_PROMPT_MAX_LENGTH),
        title: composerTitle.slice(0, 160),
        sceneId: selectedSceneId,
        batchSceneId,
        quickStartSceneId,
        aspect: composerAspect,
        duration: composerDuration,
        modelId: composerModel.slice(0, 2048),
      };
      window.sessionStorage.setItem(guestDraftHandoffKey(siteId), JSON.stringify(handoff));
      saved = true;
    } catch {
      // Keep login usable when browser storage is unavailable.
    }
    window.location.assign(currentLoginHref(saved));
  }

  function currentLoginHref(resumeDraft = false): string {
    const target = new URL(loginHref, window.location.origin);
    const returnTo = new URL(`${window.location.pathname}${window.location.search}`, window.location.origin);
    if (resumeDraft) returnTo.searchParams.set("resumeDraft", "1");
    target.searchParams.set("next", `${returnTo.pathname}${returnTo.search}${returnTo.hash}`);
    return `${target.pathname}${target.search}${target.hash}`;
  }

  const acceptTask = useCallback((next: WorkspaceTask, display = true) => {
    currentRef.current = next; savedRef.current = next; dirty.current = false;
    if (display) setTask(next);
    setSaveStatus("All changes saved");
    setTasks((items) => [next, ...items.filter((item) => item.taskId !== next.taskId)]);
  }, []);

  const onSubtitleJobStarted = useCallback((job: SubtitleActiveJob) => {
    setSubtitleJob(job);
    setSubtitleNotice("");
    try { window.sessionStorage.setItem(SUBTITLE_JOB_STORAGE_KEY, JSON.stringify(job)); } catch { /* storage may be unavailable */ }
  }, []);

  // Merge a refreshed task into the library list without disturbing the agent view.
  const mergeTask = useCallback((next: WorkspaceTask) => {
    setTasks((items) => {
      if (items.some((item) => item.taskId === next.taskId)) return items.map((item) => (item.taskId === next.taskId ? next : item));
      return [next, ...items];
    });
    if (currentRef.current?.taskId === next.taskId) acceptTask(next, visibleView.current === "agent");
  }, [acceptTask]);

  // Refresh a list page without replacing a locally newer task revision with a
  // slower response, and keep locally created tasks that are not on page one.
  const mergeTaskList = useCallback((incoming: WorkspaceTask[]) => {
    setTasks((current) => {
      const currentById = new Map(current.map((item) => [item.taskId, item]));
      const seen = new Set<string>();
      const next = incoming.map((item) => {
        seen.add(item.taskId);
        const local = currentById.get(item.taskId);
        return local && local.revision > item.revision ? local : item;
      });
      return [...next, ...current.filter((item) => !seen.has(item.taskId))];
    });
  }, []);

  // Resume a burn-in started earlier in this tab (page refresh keeps the pill running).
  useEffect(() => {
    if (!customerId) return;
    try {
      const raw = window.sessionStorage.getItem(SUBTITLE_JOB_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SubtitleActiveJob;
      if (parsed?.jobId && parsed?.taskId && Date.now() - parsed.startedAt < 30 * 60 * 1000) setSubtitleJob(parsed);
      else window.sessionStorage.removeItem(SUBTITLE_JOB_STORAGE_KEY);
    } catch { /* ignore malformed storage */ }
  }, [customerId]);

  // Poll the burn-in job wherever the customer is in the workspace; completion
  // refreshes the library entry automatically.
  useEffect(() => {
    if (!subtitleJob || !customerId) return;
    let cancelled = false;
    let polling = false;
    const poll = async () => {
      if (cancelled || polling) return;
      polling = true;
      try {
        const result = await request<{ job: { id: string; status: string; result: { linesCount?: number } | null; error: unknown } }>(`/subtitle-ops/${encodeURIComponent(subtitleJob.jobId)}`);
        if (cancelled) return;
        if (result.job.status === "succeeded") {
          const finished = subtitleJob;
          setSubtitleJob(null);
          try { window.sessionStorage.removeItem(SUBTITLE_JOB_STORAGE_KEY); } catch { /* ignore */ }
          const updated = await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(finished.taskId)}`);
          if (cancelled) return;
          mergeTask(updated.task);
          setSubtitleNotice(`“${finished.taskTitle}” now has a new version with ${result.job.result?.linesCount ?? "fresh"} subtitles. The original version is still there.`);
        } else if (result.job.status === "failed") {
          setSubtitleJob(null);
          try { window.sessionStorage.removeItem(SUBTITLE_JOB_STORAGE_KEY); } catch { /* ignore */ }
          setSubtitleNotice(subtitleOpErrorText(result.job.error));
        }
      } catch {
        // Transient network failures keep polling until the job reports a terminal state.
      } finally {
        polling = false;
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 2500);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [subtitleJob, customerId, request, mergeTask]);

  useEffect(() => {
    if (!subtitleJob) { setSubtitleElapsed(0); return; }
    const tick = () => setSubtitleElapsed(Math.round((Date.now() - subtitleJob.startedAt) / 1000));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [subtitleJob]);

  const persist = useCallback(async () => {
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null; }
    const execute = async () => {
      const current = currentRef.current;
      if (!current || !dirty.current) return;
      if (!current.title.trim()) throw new Error("Enter a video title to save your changes.");
      const serial = editSerial.current;
      setSaveStatus("Saving…");
      const saved = savedRef.current;
      const pendingBrief = pendingProductBrief.current?.taskId === current.taskId ? pendingProductBrief.current : null;
      const patch = {
        revision: saved?.revision ?? current.revision,
        ...(current.title !== saved?.title ? { title: current.title } : {}),
        ...(JSON.stringify(current.input) !== JSON.stringify(saved?.input) ? { input: current.input } : {}),
        ...(pendingBrief ? { productBrief: pendingBrief.payload } : JSON.stringify(current.productBrief) !== JSON.stringify(saved?.productBrief) ? { productBrief: current.productBrief } : {}),
        ...(current.storyboard && JSON.stringify(current.storyboard) !== JSON.stringify(saved?.storyboard) ? { storyboard: current.storyboard } : {})
      };
      if (Object.keys(patch).length === 1 && saved) { acceptTask(saved, visibleView.current === "agent"); return; }
      const result = await request<{ task: WorkspaceTask }>(`/tasks/${current.taskId}`, { method: "PATCH", body: JSON.stringify(patch) });
      if (pendingBrief && pendingProductBrief.current === pendingBrief) pendingProductBrief.current = null;
      if (currentRef.current?.taskId !== current.taskId) return;
      savedRef.current = result.task;
      if (serial === editSerial.current) acceptTask(result.task, visibleView.current === "agent");
      else {
        currentRef.current = currentRef.current ? { ...currentRef.current, revision: result.task.revision } : null;
        if (visibleView.current === "agent") setTask(currentRef.current);
        setSaveStatus("Saving…");
      }
    };
    const pending = queue.current.catch(() => {}).then(execute);
    queue.current = pending;
    try { await pending; } catch (error) { setSaveStatus("Not saved — retry below"); setMessage(error instanceof Error ? error.message : "Unable to save your changes."); throw error; }
  }, [acceptTask, request]);

  const editTask = useCallback((update: (current: WorkspaceTask) => WorkspaceTask) => {
    if (!currentRef.current) return;
    const next = update(currentRef.current);
    currentRef.current = next; dirty.current = true; editSerial.current += 1;
    setTask(next); setSaveStatus("Unsaved changes");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { void persist().catch(() => {}); }, 650);
  }, [persist]);

  const entryEffectsDoneRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const navigation = navigationSerial.current;
    const active = () => !controller.signal.aborted && navigation === navigationSerial.current;
    const staticPathParams = staticCreateSearchFromPath(window.location.pathname);
    const params = new URLSearchParams(window.location.search);
    if (staticPathParams) {
      staticPathParams.forEach((value, key) => { if (!params.has(key)) params.set(key, value); });
    }
    const createIntent = aidreamcapesCreateIntentFromSearchParams(params);
    const handoff = workspaceHandoffFromSearchParams(params);
    const resumingGuestDraft = params.get("resumeDraft") === "1";
    const queryView = params.get("view");
    const hasHandoffInput = Boolean(handoff.prompt || createIntent || handoff.scene);
    const requestedView = isWorkspaceView(queryView) ? queryView : initialView;
    const handoffView = requestedView === "home" && hasHandoffInput
      ? initialView === "home" ? "agent" : initialView : requestedView;
    const entryView = initialPreset ? initialPreset.kind === "photo" ? "images" : "video" : handoffView;
    const taskId = initialTaskId ?? params.get("task");
    // Entry handoff (view, stored inputs, URL canonicalization) belongs to the
    // page load that carried it. Re-runs of this effect — a customer signing
    // in, catalog refreshes — must not drag the visitor back to the entry view
    // or rewrite the URL of a view they navigated to since.
    const runEntryEffects = !entryEffectsDoneRef.current;
    if (runEntryEffects) entryEffectsDoneRef.current = true;
    if (runEntryEffects && !initialPreset && !resumingGuestDraft && !taskId) {
      const entryPrompt = handoff.prompt ?? createIntent?.prompt;
      if (entryPrompt) setPrompt(entryPrompt);
      if (handoff.aspect) setComposerAspect(handoff.aspect);
      if (handoff.duration) setComposerDuration(handoff.duration);
      const entryScene = initialCatalog?.scenes.find((item) => item.id === handoff.scene);
      if (entryScene) {
        setQuickStartSceneId(entryScene.id);
        setBatchSceneId(entryScene.id);
        if (entryView === "agent") setSelectedSceneId(entryScene.id);
      }
      if (entryView === "images" || createIntent?.kind === "photo") {
        setImageInput((current) => ({ ...current, ...(entryPrompt ? { prompt: entryPrompt } : {}), ...(handoff.aspect ? { aspect: handoff.aspect } : {}) }));
      }
    }
    if (runEntryEffects && entryView === "library" && handoff.filter) setLibraryFilter(handoff.filter);
    if (runEntryEffects) setView(entryView);
    if (runEntryEffects && !taskId && !resumingGuestDraft) {
      // Initial SSR consumed the bounded cookie. Long free-form inputs use
      // this tab's storage, never a URL parameter or a public data fetch.
      try {
        const stored = readWorkspaceEntry(sessionStorage.getItem(entryCookieName(entryView)) ?? undefined, entryView);
        if (stored) {
          const input = workspaceHandoffFromSearchParams(new URLSearchParams(stored.query));
          if (input.prompt) {
            if (entryView === "images") setImageInput(current => ({ ...current, prompt: input.prompt! }));
            else setPrompt(input.prompt);
          }
          const intent = aidreamcapesCreateIntentFromSearchParams(new URLSearchParams(stored.query));
          if (intent?.kind === "video" && intent.productUrl) setEntryProductUrl(intent.productUrl);
          sessionStorage.removeItem(entryCookieName(entryView));
        }
      } catch { /* The SSR transfer remains usable when tab storage is blocked. */ }
      document.cookie = `${entryCookieName(entryView)}=; Path=${basePath}/app/create; Max-Age=0; SameSite=Lax`;
      if (entryView === "home") {
        const imported = readAgentChatImport(siteId);
        if (imported) {
          clearAgentChatImport(siteId);
          setComposerTab("AI Video");
          setPromptByTab((current) => ({ ...current, "home:AI Video": imported.prompt }));
          const importedSkill = normalizePromptStyleSlug(imported.skillSlug);
          if (importedSkill && !isPromptStyleOperation(importedSkill)) setComposerSkillSlug(importedSkill);
          const importedAssetIds = Array.from(new Set([
            ...(imported.attachmentIds ?? []),
            ...(imported.referenceAssetIds ?? [])
          ])).slice(0, 12);
          if (importedAssetIds.length && customer?.id) {
            const importedUrls = importedAssetIds.map((id) =>
              `/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customer.id)}/assets/${encodeURIComponent(id)}/download?preview=1`
            );
            setVideoReferenceUrls(importedUrls);
          }
        }
      }
      const canonical = new URL(window.location.href);
      canonical.pathname = staticViewHref(basePath, entryView);
      // The Library mirrors its page number in ?page= so back/forward and
      // shared links reopen the same page; every other entry still starts from
      // a clean address.
      const libraryPageParam = entryView === "library" ? Number(canonical.searchParams.get("page")) : 0;
      canonical.search = "";
      if (entryView === "library" && Number.isFinite(libraryPageParam) && libraryPageParam > 1) canonical.searchParams.set("page", String(Math.trunc(libraryPageParam)));
      // Account sections are deep-linkable; every other entry starts clean.
      if (entryView !== "account") canonical.hash = "";
      window.history.replaceState(window.history.state, "", canonical);
    }
    if (runEntryEffects && customerId && !taskId && params.get("resumeDraft") === "1" && initialCatalog) {
      params.delete("resumeDraft");
      const restoredUrl = `${window.location.pathname}${params.size ? `?${params.toString()}` : ""}${window.location.hash}`;
      window.history.replaceState(window.history.state, "", restoredUrl);
      try {
        const raw = window.sessionStorage.getItem(guestDraftHandoffKey(siteId));
        if (raw) {
          const handoff = JSON.parse(raw) as Partial<GuestDraftHandoff>;
          window.sessionStorage.removeItem(guestDraftHandoffKey(siteId));
          const age = Date.now() - Number(handoff.savedAt);
          const fresh = handoff.version === 1 && Number.isFinite(handoff.savedAt) && age >= 0 && age < 30 * 60 * 1000;
          if (fresh) {
            if (handoff.tab === "AI Video Agent" || handoff.tab === "AI Video" || handoff.tab === "AI Image") setComposerTab(handoff.tab);
            if (typeof handoff.prompt === "string" && handoff.prompt.length <= WORKSPACE_PROMPT_MAX_LENGTH) setPrompt(handoff.prompt);
            if (typeof handoff.title === "string" && handoff.title.length <= 160) setComposerTitle(handoff.title);
            if (typeof handoff.aspect === "string" && WORKSPACE_ASPECTS.includes(handoff.aspect as TaskInput["options"]["aspect"])) setComposerAspect(handoff.aspect as TaskInput["options"]["aspect"]);
            if (Number.isSafeInteger(Number(handoff.duration)) && Number(handoff.duration) > 0 && Number(handoff.duration) <= 120) setComposerDuration(Number(handoff.duration));
            if (typeof handoff.modelId === "string" && handoff.modelId.length <= 2048 && initialCatalog?.models.some((item) => item.id === handoff.modelId)) setComposerModel(handoff.modelId);
            if (handoff.view === "batch" && typeof handoff.batchSceneId === "string" && initialCatalog?.scenes.some((item) => item.id === handoff.batchSceneId)) {
              setBatchSceneId(handoff.batchSceneId);
              setView("batch");
              setMessage("Your batch draft details were restored. Please add your product photos again.");
            } else if (typeof handoff.sceneId === "string" && initialCatalog?.scenes.some((item) => item.id === handoff.sceneId)) {
              setSelectedSceneId(handoff.sceneId);
              setView("agent");
              setStep("input");
              setMessage("Your video details were restored. Please upload your product photos again.");
            }
            const quickStartScene = typeof handoff.quickStartSceneId === "string" ? initialCatalog?.scenes.find((item) => item.id === handoff.quickStartSceneId) : undefined;
            if (quickStartScene) setQuickStartSceneId(quickStartScene.id);
          }
        }
      } catch {
        // Ignore expired or malformed browser-only handoff data.
      }
    }
    // Both SSR and /catalog include the customer's actors. Task details do not need
    // the complete Library payload before they can be displayed.
    const loads: Promise<unknown>[] = [];
    if (!initialCatalog) {
      loads.push(request<{ catalog: WorkspaceCatalog }>("/catalog", { signal: controller.signal }).then((result) => { if (!controller.signal.aborted) setCatalog(result.catalog); }));
    }
    // Prompt-optimization skills (admin-curated) are only loaded for signed-in
    // customers; the endpoint is authenticated and guests cannot use it.
    if (customerId) {
      loads.push(request<{ skills: { slug: string; title: string; summary: string; isDefault: boolean; kind?: "style" | "operation"; people?: string; peopleHint?: string }[] }>("/prompt-skills", { signal: controller.signal }).then((result) => {
        if (controller.signal.aborted) return;
        setPromptSkills(result.skills);
        const preferred = result.skills.find((skill) => skill.isDefault) ?? result.skills[0];
        setComposerSkillSlug((current) => current || preferred?.slug || "");
      }).catch(() => { }));
    }
    if (customerId && taskId) {
      setLoading(true);
      loads.push(request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}`, { signal: controller.signal }).then((result) => {
        if (active()) {
          acceptTask(result.task); setView("agent");
          const requestedStep = steps.some((item) => item.id === params.get("step")) ? params.get("step") as Step : "input";
          setStep(result.task.input.direct
            ? result.task.video?.finalUrl ? "delivery" : "input"
            : requestedStep);
        }
      }));
    } else if (customerId && (entryView === "home" || entryView === "subtitles")) {
      setLoading(true);
      // Home and Subtitle Studio only need the newest tasks; the Library owns
      // its own paged loader below.
      loads.push(request<{ tasks: WorkspaceTask[]; total?: number }>(`/tasks?limit=${LIBRARY_PAGE_SIZE}&offset=0`, { signal: controller.signal }).then((result) => { if (active()) { setTasks(result.tasks); setLibraryTotal(result.total ?? result.tasks.length); } }));
    }
    void Promise.allSettled(loads).then((results) => {
      if (!active()) return;
      const failed = results.find((result) => result.status === "rejected");
      if (failed?.status === "rejected") setMessage(failed.reason instanceof Error ? failed.reason.message : "Couldn't load your workspace.");
      setLoading(false);
    });
    return () => controller.abort();
  }, [acceptTask, customerId, initialCatalog, initialTaskId, initialView, initialPreset, request, siteId]);

  const taskRunning = Boolean(operationActive || task?.status === "rendering" || clipsProcessing);
  const taskId = task?.taskId;
  const homeTasksInFlight = view === "home" && (inlineRun?.state === "running" || tasks.some((item) => taskStatusInFlight(deriveTaskStatus(item))));
  useEffect(() => {
    if (!customerId || view !== "home") return;
    const controller = new AbortController();
    void request<{ tasks: WorkspaceTask[]; total?: number }>(`/tasks?limit=${LIBRARY_PAGE_SIZE}&offset=0`, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      mergeTaskList(result.tasks);
      if (typeof result.total === "number") setLibraryTotal(result.total);
    }).catch(() => {});
    return () => controller.abort();
  }, [customerId, mergeTaskList, request, view]);
  useEffect(() => {
    if (!customerId || !homeTasksInFlight) return;
    return startWorkspacePolling(async (signal) => {
      try {
        const result = await request<{ tasks: WorkspaceTask[]; total?: number }>(`/tasks?limit=${LIBRARY_PAGE_SIZE}&offset=0`, { signal });
        if (signal.aborted) return;
        mergeTaskList(result.tasks);
        if (typeof result.total === "number") setLibraryTotal(result.total);
      } catch { /* keep the last known cards until the next refresh */ }
    }, 4000);
  }, [customerId, homeTasksInFlight, mergeTaskList, request]);
  // After a home generation starts, wait for the new Recent videos section to
  // render and bring its complete header + cards into view.
  useEffect(() => {
    if (!customer || view !== "home") return;
    const taskId = pendingHomeResultsScrollRef.current;
    if (!taskId || !tasks.some((item) => item.taskId === taskId)) return;
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      if (cancelled) return;
      const target = homeRecentVideosRef.current;
      if (!target) return;
      pendingHomeResultsScrollRef.current = null;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => { cancelled = true; window.cancelAnimationFrame(frame); };
  }, [customer, tasks, view]);
  useEffect(() => {
    if (!taskId || !customerId || !taskRunning) return;
    return startWorkspacePolling(async (signal) => {
      if (dirty.current || busy) return;
      const revision = currentRef.current?.revision;
      try {
        const result = await request<{ task: WorkspaceTask }>(`/tasks/${taskId}`, { signal });
        if (!signal.aborted && !dirty.current && currentRef.current?.taskId === taskId && currentRef.current.revision === revision) acceptTask(result.task);
      } catch (error) { if (!signal.aborted) setMessage((error as Error).message); }
    }, 3500);
  }, [acceptTask, busy, customerId, request, taskId, taskRunning]);

  useEffect(() => {
    const current = currentRef.current;
    if (!current?.storyboard || dirty.current || !customerId || taskRunning || view !== "agent" || step !== "storyboard") return;
    const controller = new AbortController();
    const actions = current.storyboard.shots.flatMap((shot) => (["generate_shot", ...(scene?.needsActor ? ["compose_shot"] : [])]).map((action) => ({ shotId: shot.shotId, action })));
    void Promise.allSettled(actions.map(async ({ shotId, action }) => {
      const result = await request<{ quote: ActionQuote }>(`/tasks/${current.taskId}/quote?action=${action}&shotId=${encodeURIComponent(shotId)}`, { signal: controller.signal });
      return { key: `${current.taskId}:${shotId}:${action}`, quote: result.quote };
    })).then((results) => { if (!controller.signal.aborted) setQuotes((values) => { const next = { ...values }; results.forEach((result) => { if (result.status === "fulfilled") next[result.value.key] = result.value.quote; }); return next; }); });
    return () => controller.abort();
  }, [customerId, request, scene?.needsActor, step, task?.revision, task?.taskId, taskRunning, view]);

  useEffect(() => {
    // The AI Image tab of the Home composer quotes too, so a model change there
    // updates the estimated cost before the customer reaches the image page.
    const imageSurface = view === "images" || (view === "home" && composerTab === "AI Image");
    if (!imageSurface || !customer || (imageInput.toolId === "custom" && !imageInput.prompt.trim()) || !imageInput.assetUrls.length) { setImageQuote(null); return; }
    let cancelled = false;
    setImageQuote(null);
    const timer = setTimeout(() => {
      void request<{ quote: ActionQuote }>("/images/quote", { method: "POST", body: JSON.stringify(imageInput) }).then((result) => { if (!cancelled) setImageQuote(result.quote); }).catch((error) => { if (!cancelled) setImageQuote({ available: false, credits: null, currency: "credits", reason: error.message }); });
    }, 650);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [customer, imageInput, request, view, composerTab]);

  useEffect(() => {
    const imageSurface = view === "images" || (view === "home" && composerTab === "AI Image");
    if (!imageSurface || !customerId) return;
    return startWorkspacePolling(async (signal) => {
      try {
        const result = await request<ImageResult>("/images", { signal });
        if (!signal.aborted) setImageResults(result);
      } catch (error) { if (!signal.aborted) setMessage((error as Error).message); }
    }, 5000, true);
  }, [composerTab, customerId, request, view]);

  // Library → Images tab: the customer's generated (output) images, newest first.
  useEffect(() => {
    if (view !== "library" || libraryTab !== "images" || !customerId || !siteId) return;
    let cancelled = false;
    setLibraryImagesLoading(true); setLibraryImagesError("");
    const url = `/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customerId)}/assets?kind=image&role=output&limit=60`;
    fetch(url, { credentials: "same-origin", cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(`http_${response.status}`)))
      .then((payload: { assets?: Array<LibraryImageAsset & { mimeType?: string }> }) => {
        if (cancelled) return;
        const rows = (payload.assets || []).filter((asset) => (typeof asset.mimeType === "string" ? asset.mimeType.startsWith("image/") : true) && asset.previewStatus !== "loading");
        setLibraryImages(rows);
      })
      .catch(() => { if (!cancelled) { setLibraryImages([]); setLibraryImagesError("Your images could not be loaded. Try again."); } })
      .finally(() => { if (!cancelled) setLibraryImagesLoading(false); });
    return () => { cancelled = true; };
  }, [customerId, libraryImagesReload, libraryTab, siteId, view]);

  useEffect(() => {
    if (!imageDetailAsset) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setImageDetailAsset(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [imageDetailAsset]);

  const deleteLibraryImage = useCallback(async (asset: LibraryImageAsset) => {
    if (!customerId || libraryImageDeleting) return;
    if (!window.confirm(`Delete “${asset.label || "this image"}”? This cannot be undone.`)) return;
    setLibraryImageDeleting(true);
    try {
      const response = await customerFetch(siteId, `/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customerId)}/assets/${encodeURIComponent(asset.id)}`, { method: "DELETE", credentials: "same-origin", headers: { ...csrfHeader(`customer_csrf_${siteId}`), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}) } });
      if (!response.ok) throw new Error("asset_delete_failed");
      setLibraryImages((current) => current.filter((entry) => entry.id !== asset.id));
      setLibraryImageSelected((current) => { const next = new Set(current); next.delete(asset.id); return next; });
      setImageDetailAsset((current) => current?.id === asset.id ? null : current);
    } catch { setMessage("Could not delete this image. Please try again."); }
    finally { setLibraryImageDeleting(false); }
  }, [customerId, csrfToken, libraryImageDeleting, siteId]);

  const deleteSelectedLibraryImages = useCallback(async () => {
    if (!customerId || libraryImageDeleting) return;
    const targets = libraryImages.filter((asset) => libraryImageSelected.has(asset.id));
    if (!targets.length) return;
    if (!window.confirm(`Delete ${targets.length} image${targets.length === 1 ? "" : "s"}? This cannot be undone.`)) return;
    setLibraryImageDeleting(true);
    const removed: string[] = [];
    try {
      for (const asset of targets) {
        const response = await customerFetch(siteId, `/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customerId)}/assets/${encodeURIComponent(asset.id)}`, { method: "DELETE", credentials: "same-origin", headers: { ...csrfHeader(`customer_csrf_${siteId}`), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}) } });
        if (response.ok) removed.push(asset.id);
      }
      if (removed.length) {
        setLibraryImages((current) => current.filter((asset) => !removed.includes(asset.id)));
        setLibraryImageSelected(new Set());
        setLibraryImageSelection(false);
      } else setMessage("Could not delete the selected images.");
    } catch { setMessage("Could not delete the selected images. Please try again."); }
    finally { setLibraryImageDeleting(false); }
  }, [customerId, csrfToken, libraryImageDeleting, libraryImages, libraryImageSelected, siteId]);

  // ------------------------------------------------------------ library pages ---
  const libraryPageCount = Math.max(1, Math.ceil((libraryTotal ?? 0) / LIBRARY_PAGE_SIZE));

  const cacheLibraryPage = useCallback((page: number, pageTasks: WorkspaceTask[], total: number) => {
    const cache = libraryPageCache.current;
    cache.set(page, { tasks: pageTasks, total, at: Date.now() });
    // Revisits only touch a handful of neighbours; drop the coldest entries.
    while (cache.size > 12) {
      const coldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!coldest) break;
      cache.delete(coldest[0]);
    }
  }, []);

  const requestLibraryPage = useCallback((page: number, queryText = librarySearchDebounced) => {
    const key = `${page}:${queryText}`;
    const existing = libraryPageRequests.current.get(key);
    if (existing) return existing;
    const query = queryText ? `&q=${encodeURIComponent(queryText)}` : "";
    const pending = request<{ tasks: WorkspaceTask[]; total?: number }>(`/tasks?limit=${LIBRARY_PAGE_SIZE}&offset=${(page - 1) * LIBRARY_PAGE_SIZE}${query}`)
      .finally(() => { if (libraryPageRequests.current.get(key) === pending) libraryPageRequests.current.delete(key); });
    libraryPageRequests.current.set(key, pending);
    return pending;
  }, [librarySearchDebounced, request]);

  const loadLibraryPage = useCallback(async (page: number, options: { force?: boolean } = {}) => {
    if (!customerId) return;
    const serial = ++libraryFetchSerial.current;
    const cached = options.force ? undefined : libraryPageCache.current.get(page);
    if (cached) {
      setTasks(cached.tasks);
      setLibraryTotal(cached.total);
    }
    setLibraryPageLoading(!cached);
    try {
      const result = await requestLibraryPage(page);
      const total = result.total ?? result.tasks.length;
      cacheLibraryPage(page, result.tasks, total);
      if (serial !== libraryFetchSerial.current) return;
      setTasks(result.tasks);
      setLibraryTotal(total);
      // The list may have shrunk elsewhere (delete in another tab); clamp back.
      const pages = Math.max(1, Math.ceil(total / LIBRARY_PAGE_SIZE));
      if (page > pages) setLibraryPage(pages);
    } catch (error) {
      if (serial === libraryFetchSerial.current && !cached) setMessage((error as Error).message);
    } finally {
      if (serial === libraryFetchSerial.current) setLibraryPageLoading(false);
    }
  }, [cacheLibraryPage, customerId, requestLibraryPage]);

  useEffect(() => { libraryPageRef.current = libraryPage; }, [libraryPage]);

  useEffect(() => {
    const timer = window.setTimeout(() => setLibrarySearchDebounced(librarySearch.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [librarySearch]);

  useEffect(() => {
    if (!customerId || view !== "library") return;
    void loadLibraryPage(libraryPage);
  }, [customerId, libraryPage, loadLibraryPage, view, librarySearchDebounced]);

  // Prefetch only the next page's list JSON while the browser is idle. The
  // previous page is already in memory, and search results must not pollute
  // the unfiltered page cache. Media stays lazy per visible card.
  useEffect(() => {
    if (!customerId || view !== "library" || libraryPageCount < 2 || librarySearchDebounced) return;
    const nextPage = libraryPage + 1;
    if (nextPage > libraryPageCount || libraryPageCache.current.has(nextPage) || libraryPageRequests.current.has(`${nextPage}:`)) return;
    const timer = window.setTimeout(() => {
      void requestLibraryPage(nextPage, "")
        .then((result) => cacheLibraryPage(nextPage, result.tasks, result.total ?? result.tasks.length))
        .catch(() => { /* Prefetch is best-effort. */ });
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [cacheLibraryPage, customerId, libraryPage, libraryPageCount, librarySearchDebounced, requestLibraryPage, view]);

  const goToLibraryPage = useCallback((page: number) => {
    const next = Math.max(1, Math.min(page, libraryPageCount));
    libraryPageRef.current = next;
    setLibraryPage(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next > 1) url.searchParams.set("page", String(next));
      else url.searchParams.delete("page");
      window.history.replaceState(window.history.state, "", url);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [libraryPageCount]);

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedTaskIds([]);
  }, []);

  const toggleTaskSelection = useCallback((taskId: string) => {
    setSelectedTaskIds((ids) => ids.includes(taskId) ? ids.filter((id) => id !== taskId) : [...ids, taskId]);
  }, []);

  // Selection belongs to what is on screen; a page/filter/search change clears
  // it, and Escape leaves selection mode entirely.
  useEffect(() => { setSelectedTaskIds([]); }, [libraryPage, libraryFilter, librarySearchDebounced]);
  useEffect(() => {
    if (!selectionMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      exitSelectionMode();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [exitSelectionMode, selectionMode]);

  // Keep the library live while a clip is still with the provider, so a
  // finished or rejected shot leaves "Working" without a manual reload. Only
  // the visible page is refreshed, never the whole scroll history.
  const libraryInFlight = view === "library" && tasks.some((item) =>
    item.operation?.state === "pending" || item.operation?.state === "run" ||
    (item.storyboard?.shots ?? []).some((shot) =>
      Boolean(shot.compositeGenerationJobId) && (shot.compositeStatus === "run" || shot.compositeStatus === "pending") ||
      (shot.versions ?? []).some((version) => Boolean(version.generationJobId) && (version.status === "run" || version.status === "pending"))
    )
  );
  useEffect(() => {
    if (!customerId || !libraryInFlight) return;
    return startWorkspacePolling(async (signal) => {
      try {
        const page = libraryPageRef.current;
        const result = await requestLibraryPage(page, "");
        if (signal.aborted || page !== libraryPageRef.current) return;
        const total = result.total ?? result.tasks.length;
        cacheLibraryPage(page, result.tasks, total);
        setLibraryTotal(total);
        setTasks((current) => result.tasks.map((item) => {
          const saved = current.find((entry) => entry.taskId === item.taskId);
          return saved && saved.revision > item.revision ? saved : item;
        }));
      } catch { /* Library refresh should not interrupt browsing. */ }
    }, 4000);
  }, [cacheLibraryPage, customerId, libraryInFlight, requestLibraryPage]);

  useEffect(() => {
    if (!customerId) return;
    return startWorkspacePolling(async (signal) => {
      try {
        const result = await request<{ customerBalance: { balance: number; reserved: number } | null }>("/balance", { signal });
        if (!signal.aborted && result.customerBalance) setBalance(result.customerBalance.balance - result.customerBalance.reserved);
      } catch { /* Balance refresh should not interrupt the current workflow. */ }
    }, 4000, customer?.balance == null);
  }, [customerId, customer?.balance, request]);

  // $1 first-video offer: eligibility, the purchased flag and the offer price
  // are all resolved server-side. Refresh on view changes so a completed
  // checkout (redirect back to /app/create/starter-offer) flips the entry.
  const loadStarterOffer = useCallback(async () => {
    if (!customerId) return;
    try {
      const result = await request<{ state: StarterOfferState["state"]; priceId?: string | null; freeCredits?: StarterFreeCredits }>("/starter-offer");
      setStarterOffer({ state: result.state, priceId: result.priceId ?? null, freeCredits: result.freeCredits });
    } catch { /* The offer entry stays hidden until the state resolves. */ }
  }, [customerId, request]);
  useEffect(() => {
    if (!customerId) return;
    void loadStarterOffer();
  }, [customerId, loadStarterOffer, view]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  useEffect(() => {
    if (modal !== "actors" && modal !== "product" && modal !== "templates" && modal !== "promptOptimizer") return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    privateModalRef.current?.querySelector<HTMLButtonElement>('button[aria-label="Close dialog"]')?.focus();
    const handle = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (modal === "promptOptimizer") promptOptimizerDismissRef.current();
        else closeModal();
        return;
      }
      if (event.key !== "Tab") return;
      const controls = Array.from(privateModalRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), audio[controls], [tabindex="0"]') ?? []);
      const first = controls[0]; const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", handle);
    return () => { document.body.style.overflow = overflow; document.removeEventListener("keydown", handle); if (previous?.isConnected) previous.focus(); };
  }, [closeModal, modal]);

  function updateUrl(nextTask: WorkspaceTask | null, nextStep: Step = "input", nextView: View = nextTask ? "agent" : view) {
    const url = new URL(window.location.href);
    if (nextTask) {
      url.pathname = `${basePath}/app/create`;
      url.search = new URLSearchParams({ task: nextTask.taskId, step: nextStep }).toString();
    } else {
      // Fixed view paths keep the address bar free of query state.
      url.pathname = staticViewHref(basePath, nextView);
      url.search = "";
      url.hash = "";
    }
    window.history.replaceState(window.history.state, "", url);
  }

  // ---- Per-module composer drafts -----------------------------------------
  // Every module (UGC Video, AI Multi, AI Video, AI Image, Text to Video …)
  // keeps its own prompt, references, settings and actor selection. Switching
  // modules saves the current draft and restores the target module's draft, so
  // editing one module never leaks into another.
  type ComposerDraft = {
    composerVideoType: string; composerSkillSlug: string; composerOperationSlug: string; composerRequestedOutputCount: number; composerTab: HomeComposerTab;
    multiCastIds: string[]; multiCastLookIds: Record<string, string>; composerDuration: TaskInput["options"]["duration"]; composerAspect: TaskInput["options"]["aspect"];
    composerModel: string; composerResolution: string; composerActorId: string; composerActorLookId: string; composerProducts: ComposerProduct[];
    composerTitle: string; imageInput: HomeComposerImageInput; videoReferenceUrls: string[]; videoReferenceFiles: string[];
    audioReferenceFiles: string[]; activeCuratedTitle: string;
  };
  const composerDrafts = useRef<Record<string, ComposerDraft>>({});
  function captureComposerDraft(): ComposerDraft {
    return {
      composerVideoType, composerSkillSlug, composerOperationSlug, composerRequestedOutputCount, composerTab, multiCastIds, multiCastLookIds,
      composerDuration, composerAspect, composerModel, composerResolution, composerActorId, composerActorLookId,
      composerProducts, composerTitle, imageInput, videoReferenceUrls, videoReferenceFiles,
      audioReferenceFiles, activeCuratedTitle
    };
  }
  function applyComposerDraft(draft: ComposerDraft) {
    const restoredStyleSlug = normalizePromptStyleSlug(draft.composerSkillSlug);
    const legacyOperationSlug = isPromptStyleOperation(restoredStyleSlug);
    const activeStyleSlug = resolveActivePromptStyleSlug(promptSkills, legacyOperationSlug ? "" : restoredStyleSlug);
    setComposerSkillSlug(activeStyleSlug);
    const activeOperationSlug = resolveActivePromptOperationSlug(promptSkills, legacyOperationSlug ? restoredStyleSlug : normalizePromptStyleSlug(draft.composerOperationSlug ?? ""));
    setComposerOperationSlug(activeOperationSlug);
    setComposerRequestedOutputCount(activeOperationSlug && Number.isSafeInteger(Number(draft.composerRequestedOutputCount)) ? Number(draft.composerRequestedOutputCount) : 0);
    setComposerVideoType(activeStyleSlug || normalizeWan30VideoTypeId(draft.composerVideoType) || "general_product");
    setComposerTab(draft.composerTab);
    setMultiCastIds(draft.multiCastIds);
    setMultiCastLookIds(draft.multiCastLookIds ?? {});
    setComposerDuration(draft.composerDuration);
    setComposerAspect(draft.composerAspect);
    setComposerModel(draft.composerModel);
    setComposerResolution(draft.composerResolution);
    setComposerActorId(draft.composerActorId);
    setComposerActorLookId(draft.composerActorLookId ?? "");
    setComposerProducts(draft.composerProducts);
    setComposerTitle(draft.composerTitle);
    setImageInput(draft.imageInput);
    setVideoReferenceUrls(draft.videoReferenceUrls);
    setVideoReferenceFiles(draft.videoReferenceFiles);
    setAudioReferenceFiles(draft.audioReferenceFiles);
    setActiveCuratedTitle(draft.activeCuratedTitle);
  }
  function resetComposerDraft() {
    applyComposerDraft({
      composerVideoType: "general_product", composerSkillSlug: "", composerOperationSlug: "", composerRequestedOutputCount: 0, composerTab: "AI Video", multiCastIds: [], multiCastLookIds: {},
      composerDuration: 15, composerAspect: "9:16", composerModel: "", composerResolution: "", composerActorId: "", composerActorLookId: "",
      composerProducts: [], composerTitle: "", imageInput: { prompt: "", assetUrls: [], aspect: "1:1", toolId: initialImageTool },
      videoReferenceUrls: [], videoReferenceFiles: [], audioReferenceFiles: [], activeCuratedTitle: ""
    });
  }

  async function navigate(next: View) {
    if (next !== view) {
      composerDrafts.current[view] = captureComposerDraft();
      const restored = composerDrafts.current[next];
      if (restored) applyComposerDraft(restored); else resetComposerDraft();
    }
    const navigation = ++navigationSerial.current;
    visibleView.current = next;
    setView(next); setMobileOpen(false); setMessage(""); window.scrollTo({ top: 0 }); setLoading(false);
    // Keep the editor refs until the queued save succeeds. The module can render
    // immediately while failed edits remain recoverable in the original editor.
    if (next !== "agent") { setTask(null); updateUrl(null, "input", next); }
    else {
      // Menu navigation to Text to Video must always land on the initial
      // compact composer. The scene-guided stepped form is only for explicit
      // scene entry (template picker, quick start, product import, deep links).
      if (!currentRef.current) {
        setSelectedSceneId("");
        const url = new URL(window.location.href);
        if (url.searchParams.has("scene")) { url.searchParams.delete("scene"); window.history.replaceState(window.history.state, "", url); }
      }
      setTask(currentRef.current); updateUrl(currentRef.current, step, next);
    }
    const save = persist().then(() => {
      if (navigation === navigationSerial.current && next !== "agent") {
        currentRef.current = null; savedRef.current = null;
      }
    }).catch(() => {
      if (navigation !== navigationSerial.current || !currentRef.current) return;
      visibleView.current = "agent";
      setView("agent"); setTask(currentRef.current); setLoading(false);
      updateUrl(currentRef.current, step, "agent");
    });
    if (next === "library" && customerId) {
      // The Library pager owns its own loader; revalidate the page the
      // customer was reading so a task finished elsewhere shows up.
      if (navigation === navigationSerial.current) void loadLibraryPage(libraryPageRef.current);
    }
    await save;
  }

  function openAccount(section: AccountSection = "overview") {
    setAccountSection(section);
    void navigate("account").then(() => {
      if (section === "overview" || typeof window === "undefined") return;
      window.history.replaceState(window.history.state, "", `#${accountHashFor(section)}`);
    });
  }

  function composerInput(selected: SceneSchema, preset?: ComposerPreset): TaskInput {
    const input = defaultInput(selected);
    const actorId = preset?.actorId ?? composerActorId;
    if (selected.needsActor && actorId) {
      input.actorId = actorId;
      const selectedActor = catalog?.actors.find((item) => item.actorId === actorId);
      const requestedLookId = preset?.actorLookId ?? composerActorLookId;
      const selectedLook = selectedActor ? resolveActorLook(selectedActor, requestedLookId) : undefined;
      if (selectedLook && !selectedLook.isDefault) input.actorLookId = selectedLook.lookId;
    }
    if (view === "multi" && multiCastIds.length) {
      input.castActorIds = multiCastIds;
      const castLooks = multiCastIds.map((id) => {
        const castActor = catalog?.actors.find((item) => item.actorId === id);
        const look = castActor ? resolveActorLook(castActor, multiCastLookIds[id]) : undefined;
        return look && !look.isDefault ? look.lookId : "";
      });
      if (castLooks.some(Boolean)) input.castActorLookIds = castLooks;
    }
    const effectiveOptions = homeComposerVideoOptions(catalog, preset?.modelId ?? composerModel, preset?.aspect ?? composerAspect, preset?.duration ?? composerDuration, preset?.resolution ?? composerResolution);
    input.options.duration = preset?.duration ?? effectiveOptions.selectedDuration ?? composerDuration;
    input.options.aspect = preset?.aspect ?? effectiveOptions.selectedAspect ?? composerAspect;
    const resolution = preset?.resolution ?? effectiveOptions.selectedResolution ?? composerResolution;
    if (resolution) input.options.resolution = resolution;
    if (preset?.referenceVideos?.length) input.referenceVideos = preset.referenceVideos;
    if (preset?.referenceAudios?.length) input.referenceAudios = preset.referenceAudios;
    input.options.subtitle = selected.needsActor && Boolean(catalog?.subtitles?.available);
    const modelId = preset?.modelId ?? (composerModel || effectiveOptions.model?.id);
    if (modelId) input.modelId = modelId;
    const imageField = selected.sections.flatMap((section) => section.fields).find((field) => field.type === "images" && field.required);
    const referenceUrls = preset?.referenceUrls ?? composerProducts.map((asset) => asset.previewUrl);
    // Direct mode sends every uploaded reference. The provider capability (not
    // the scene's four-photo storyboard guideline) sets the ceiling here.
    const imageLimit = catalog?.imageReferenceMax ?? imageField?.max ?? 4;
    if (imageField && referenceUrls.length) input.images[imageField.id] = referenceUrls.slice(0, imageLimit);
    const requiredText = selected.sections.flatMap((section) => section.fields).find((field) => field.required && (field.type === "text" || field.type === "textarea"));
    if (prompt.trim() && requiredText) input.fields[requiredText.id] = prompt.trim();
    // Direct mode ignores scene fields for generation, so keeping the prompt in
    // the required field only satisfies draft validation; it is never sent as
    // product facts. The creative direction is the complete provider prompt.
    input.direct = true;
    input.creativeDirection = prompt.trim();
    return input;
  }

  async function selectScene(selected: SceneSchema, preset?: ComposerPreset) {
    try { await persist(); } catch { return; }
    setQuickStartSceneId("");
    currentRef.current = null; savedRef.current = null;
    setSelectedSceneId(selected.id);
    setDraftReferenceUrls(preset?.referenceUrls ?? composerProducts.map((asset) => asset.previewUrl));
    if (preset?.duration) setComposerDuration(preset.duration);
    if (preset?.aspect) setComposerAspect(preset.aspect);
    if (preset?.modelId) setComposerModel(preset.modelId);
    setComposerTitle(preset?.title ?? activePreset?.title ?? ((view === "product" || view === "videoLink") && composerTitle ? composerTitle : selected.name));
    setMessage("");
    setTask(null);
    setStep("input");
    setView("agent");
    visibleView.current = "agent";
    updateUrl(null, "input", "agent");
    window.history.replaceState({ ...window.history.state, scene: selected.id }, "");
  }

  /**
   * 场景表单提交（文字转视频 / 产品链接共用）：校验 → 取生成预报价 → 弹出
   * 确认框；确认后建稿并自动生成，全程停留在当前模块页，不再跳去编辑器。
   */
  async function saveSceneDraft(scene: SceneSchema, surface: "agent" | "product") {
    const selected = scene;
    const input = composerInput(selected, { aspect: composerAspect, duration: composerDuration, modelId: composerModel, referenceUrls: draftReferenceUrls });
    const fields = selected.sections.flatMap((section) => section.fields);
    const requiredImage = fields.find((field) => field.type === "images" && field.required);
    const requiredText = fields.find((field) => field.required && (field.type === "text" || field.type === "textarea"));
    if (!requiredImage || !(input.images[requiredImage.id]?.length)) { setMessage("Add at least one product photo before saving this draft."); return; }
    const draftDescription = activePreset?.kind === "video" ? input.creativeDirection : requiredText ? input.fields[requiredText.id] : "";
    if (!String(draftDescription ?? "").trim()) { setMessage("Describe your video in one sentence before saving this draft."); return; }
    if (!customer) { continueToLoginWithDraft(); return; }
    setBusy(true); setMessage("");
    try {
      const selectedProductBrief = [...composerProducts].reverse().find((asset) => asset.confirmedBrief && Object.values(input.images).some((urls) => urls.includes(asset.previewUrl)))?.confirmedBrief;
      const productBrief = selectedProductBrief ? {
        sourceUrl: selectedProductBrief.sourceUrl,
        fetchedPageUrl: selectedProductBrief.fetchedPageUrl,
        title: selectedProductBrief.title,
        description: selectedProductBrief.description,
        possiblePrice: selectedProductBrief.possiblePrice,
        selectionConfirmed: selectedProductBrief.selectionConfirmed,
        priceConfirmed: selectedProductBrief.priceConfirmed,
        reviewRequired: selectedProductBrief.reviewRequired,
        customerConfirmedAt: selectedProductBrief.customerConfirmedAt,
      } : undefined;
      const source = activePreset?.kind === "video" ? { sourcePage: activePreset.sourcePage, presetId: activePreset.presetId, sourceUpdatedAt: activePreset.sourceUpdatedAt } : undefined;
      const quoted = await request<{ quote: ActionQuote }>("/generation-quote", { method: "POST", body: JSON.stringify({ direct: true, modelId: input.modelId || undefined, duration: input.options.duration, aspect: input.options.aspect, resolution: input.options.resolution || undefined, imageInputCount: draftReferenceUrls.length }) });
      setPendingGenerate({ scene: selected, input, title: composerTitle.trim() || selected.name, productBrief, source, surface, quote: quoted.quote });
    } catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  /**
   * 场景创建表单（文字转视频与产品链接页共用）：产品图片条 + 一句话描述 +
   * Create video。agent 面带返回按钮整页渲染；product 面内嵌在产品链接页。
   */
  function sceneCreateForm(scene: SceneSchema, surface: "agent" | "product") {
    const imageLimit = scene.sections.flatMap((section) => section.fields).find((field) => field.type === "images" && field.required)?.max ?? 4;
    return <>
      {surface === "agent" && <div className={styles.pageTitle}><button className={styles.linkButton} onClick={() => { setSelectedSceneId(""); setDraftReferenceUrls([]); updateUrl(null, "input", "agent"); const url = new URL(window.location.href); url.searchParams.delete("scene"); window.history.replaceState(window.history.state, "", url); }}><ArrowLeft size={15} /><span>Back to Text to Video</span></button><h1>{scene.name}</h1><p>Add the product photos and a short brief for this scene. Confirm to create the video task and start generation right here.</p></div>}
      <section className={`${styles.formSection} ${styles.videoDraftForm}`}>
        <h2>1. Add your product and idea</h2>
        <p>Start with at least one clear product photo and a short description. You can adjust the prompt and photos before generating.</p>
        <div className={styles.fields}>
          <div className={styles.field}>
            <div className={styles.sectionHead}><span className={styles.fieldLabel}>Product photos<span className={styles.photoCountChip} aria-label={`Product photos: ${draftReferenceUrls.length} of ${imageLimit}`}>{draftReferenceUrls.length} / {imageLimit}</span></span><button type="button" className={styles.linkButton} disabled={working} onClick={() => setModal("product")}>Import product details</button></div>
            <FileDropZone className={`${styles.imageStrip} ${styles.draftImageStrip}`} activeClassName={styles.dropActive} disabled={working || !customer} onFiles={importDraftReferenceFiles}>
              {draftReferenceUrls.length < imageLimit && <div className={styles.draftReferenceColumn}>
                <label className={`${styles.upload} ${styles.draftPhotoUpload}`}><Upload size={19} /><span>{busy ? "Uploading…" : "Add photo"}</span><input aria-label="Upload product photos" accept="image/*" type="file" multiple disabled={working || !customer} onChange={(event) => { void uploadDraftReferences(event.target.files); event.target.value = ""; }} /></label>
              </div>}
              {draftReferenceUrls.map((url, index) => <div className={`${styles.imageSlot} ${styles.draftPhotoSlot}`} key={`${url}-${index}`} title="Drag to reorder" {...reorderHandlers(index, working, moveDraftReference)}><img loading="lazy" decoding="async" src={url} alt={`Product photo ${index + 1}`} /><span className={styles.photoIndex} aria-hidden="true">{index + 1}</span><button type="button" className={styles.removeImage} disabled={working} aria-label={`Remove product photo ${index + 1}`} onClick={() => setDraftReferenceUrls((items) => items.filter((_, position) => position !== index))}><X size={12} /></button></div>)}
            </FileDropZone>
            <span className={styles.help}>Drag photos to reorder. Image 1 is the main product photo the rest of the shots must match.</span>
            {!customer && <span className={styles.help}>Log in to upload photos and save this draft.</span>}
          </div>
          <label className={styles.field}><span className={styles.fieldLabel}>Describe your video in one sentence</span><textarea className={styles.input} value={prompt} maxLength={WORKSPACE_PROMPT_MAX_LENGTH} onPaste={(event) => {
            const files = takePasteFiles(event);
            if (!files.length || !customer) return;
            event.preventDefault();
            importDraftReferenceFiles(files);
          }} onChange={(event) => setPrompt(event.target.value)} placeholder="What should viewers notice about your product?" /><span className={styles.help}>{prompt.length} / {WORKSPACE_PROMPT_MAX_LENGTH} characters</span></label>
        </div>
        {scene.needsActor && <p className={styles.help} style={{ marginTop: 16 }}>You can choose an actor after saving the draft.</p>}
        {surface !== "product" && importedBriefNotice()}
        {/* Same control row as the home composer's footer: the draft honours
        the shared composer state, so a choice made here carries everywhere. */}
        <div className={styles.parameterGrid} style={{ marginTop: 18 }}>
          <div className={styles.field}><span className={styles.fieldLabel}>Video model</span><WorkspaceSelect ariaLabel="Video model" disabled={busy} value={composerModel || activeModel?.id || ""} options={editorModelOptions} onChange={selectEditorModel} placeholder="No model connected" /></div>
          <div className={styles.field}><span className={styles.fieldLabel}>Duration</span><DurationInput ariaLabel="Video duration in seconds" value={composerDurationRange ? Math.min(composerDurationRange.max, Math.max(composerDurationRange.min, composerDuration)) : nearestTierValue(composerDuration, composerDurationTiers)} min={composerDurationRange?.min ?? composerDurationTiers[0] ?? composerDuration} max={composerDurationRange?.max ?? composerDurationTiers[composerDurationTiers.length - 1] ?? composerDuration} tiers={composerDurationRange ? undefined : composerDurationTiers} disabled={busy} onChange={(seconds) => setComposerDuration(seconds)} /></div>
          <div className={styles.field}><span className={styles.fieldLabel}>Aspect ratio</span><WorkspaceSelect ariaLabel="Aspect ratio" disabled={busy} value={composerAspect} options={editorAspectOptions} onChange={(value) => setComposerAspect(value as TaskInput["options"]["aspect"])} /></div>
          {composerModelResolutions.length > 0 && <div className={styles.field}><span className={styles.fieldLabel}>Resolution</span><WorkspaceSelect ariaLabel="Video resolution" disabled={busy} value={composerResolution || composerModelResolutions[0]} options={composerModelResolutions.map((value) => ({ value, label: value }))} onChange={(value) => setComposerResolution(value)} /></div>}
        </div>
        <div className={styles.footerActions}>
          {composerQuote?.available && composerQuote.credits != null && <span className={styles.help} role="status">Estimated cost: {creditLabel(composerQuote.credits)}</span>}
          <button className={`${styles.button} ${styles.primary}`} disabled={busy} onClick={() => void saveSceneDraft(scene, surface)}>{busy ? <Loader2 size={16} className={styles.spin} /> : <Check size={16} />}<span>Create video</span></button>
        </div>
      </section>
      {surface === "agent" && canBrowseTemplates && templatePickerCallout()}
    </>;
  }

  async function uploadDraftReferences(files: FileList | File[] | null) {
    if (!files?.length) return;
    if (!customer) { continueToLoginWithDraft(); return; }
    const imageField = selectedScene?.sections.flatMap((section) => section.fields).find((field) => field.type === "images" && field.required);
    const limit = imageField?.max ?? 4;
    const available = Math.max(0, limit - draftReferenceUrls.length);
    if (!available) return;
    setBusy(true); setMessage("");
    try {
      for (const file of Array.from(files).slice(0, available)) {
        const asset = await uploadAsset(file);
        setDraftReferenceUrls((items) => [...items, asset.previewUrl].slice(0, limit));
        setComposerProducts((items) => [...items.filter((item) => item.previewUrl !== asset.previewUrl), asset].slice(-4));
      }
    } catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  async function createBatch(items: BatchDraftItem[]) {
    if (!customer) { continueToLoginWithDraft(); return; }
    setBusy(true); setMessage(""); setBatchNotice("");
    try {
      const result = await request<{ tasks: WorkspaceTask[]; failed: { index: number; error: string }[] }>("/tasks/batch", {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ items }),
      });
      setTasks((current) => [...result.tasks, ...current.filter((item) => !result.tasks.some((created) => created.taskId === item.taskId))]);
      setBatchOpen(false);
      setView("library"); setLibraryFilter("all"); setMobileOpen(false); updateUrl(null, "input", "library");
      if (result.failed.length) setBatchNotice(`${result.tasks.length} drafts created. ${result.failed.length} couldn't be created.`);
      else setBatchNotice(`${result.tasks.length} ${result.tasks.length === 1 ? "draft" : "drafts"} created and saved to your Library.`);
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }

  async function openTask(item: Pick<WorkspaceTask, "taskId">) {
    setBusy(true); setMessage("");
    try {
      await persist();
      const result = await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(item.taskId)}`);
      acceptTask(result.task); setView("agent");
      const nextStep = result.task.input.direct
        ? result.task.video?.finalUrl ? "delivery" : "input"
        : result.task.video?.finalUrl ? "delivery" : result.task.storyboard ? "storyboard" : "input";
      setStep(nextStep); updateUrl(result.task, nextStep);
    }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  async function startNewVideo() {
    await persist().catch(() => {});
    currentRef.current = null; savedRef.current = null; dirty.current = false;
    visibleView.current = "agent";
    setTask(null); setStep("input"); setView("agent"); setMessage(""); setMessageAction(false);
    updateUrl(null, "input", "agent");
  }

  async function retryTaskRender(taskId: string) {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const current = (await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}`)).task;
      await dispatchActionOrFollowServer(taskId, { revision: current.revision, action: "render" }, (t) =>
        t.status === "rendering" || Boolean(t.video && (t.video.status === "run" || t.video.finalUrl)));
      setMessage("Finishing your video…");
      const finalTask = await pollTaskUntil(taskId, (next) => Boolean(next.video?.finalUrl) || next.video?.status === "fail", 600000);
      void refreshBalanceSoon();
      if (finalTask.video?.status === "fail") throw new Error(finalTask.video.error ? humanError(finalTask.video.error) : "The video could not be finished.");
      setMessage(`Your video “${finalTask.title}” is ready — find it in your Library.`);
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }

  async function retryDirectTask() {
    if (!task || busy) return;
    setBusy(true); setMessage("");
    try {
      const current = (await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(task.taskId)}`)).task;
      const shot = current.storyboard?.shots[0];
      const version = shot?.versions.find((item) => item.vid === shot.curVer) ?? shot?.versions.at(-1);
      if (shot && version?.clipUrl && version.status === "done") {
        await request(`/tasks/${encodeURIComponent(task.taskId)}/actions`, { method: "POST", body: JSON.stringify({ revision: current.revision, action: "render" }) });
        setMessage("Finishing your video…");
        const finalTask = await pollTaskUntil(task.taskId, (next) => Boolean(next.video?.finalUrl) || next.video?.status === "fail", 600000);
        if (finalTask.video?.status === "fail") throw new Error(finalTask.video.error ? humanError(finalTask.video.error) : "The video could not be finished.");
        setMessage(`Your video “${finalTask.title}” is ready — find it in your Library.`);
        return;
      }
      await autoRunVideoTask(task.taskId);
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }

  async function runAction(action: Action, extra: { shotId?: string; versionId?: string; language?: string } = {}) {
    if (!task || busy || (operationActive && action !== "resume")) return;
    setBusy(true); setMessage("");
    try {
      await persist();
      const current = savedRef.current!;
      let quoteToken: string | undefined;
      if (action === "generate_shot" || action === "compose_shot") {
        const key = `${current.taskId}:${extra.shotId}:${action}`;
        const result = await request<{ quote: ActionQuote }>(`/tasks/${current.taskId}/quote?action=${action}&shotId=${encodeURIComponent(extra.shotId ?? "")}`);
        const previous = quotes[key];
        setQuotes((values) => ({ ...values, [key]: result.quote }));
        if (!result.quote.available) throw new Error(humanError(result.quote.reason) || "Generation isn't available with these settings.");
        if (!previous?.available || previous.credits !== result.quote.credits) {
          setMessage(`The current price is ${creditLabel(result.quote.credits)}. Review the updated price and click Generate again.`);
          return;
        }
        quoteToken = result.quote.quoteToken;
      }
      const result = await request<{ task: WorkspaceTask }>(`/tasks/${current.taskId}/actions`, { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ revision: current.revision, action, ...extra, ...(quoteToken ? { quoteToken } : {}) }) });
      acceptTask(result.task);
      const nextStep = action === "storyboard" || action === "reroll" ? "storyboard" : action === "render" ? result.task.video?.finalUrl ? "delivery" : "render" : step;
      setStep(nextStep); updateUrl(result.task, nextStep);
    } catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  async function removeTask(item: WorkspaceTask) {
    if (!window.confirm(`Delete “${item.title}”? This permanently removes this task from your library.`)) return;
    setBusy(true);
    try {
      await request(`/tasks/${item.taskId}`, { method: "DELETE", headers: { "If-Match": String(item.revision) } });
      setTasks((items) => items.filter((entry) => entry.taskId !== item.taskId));
      // Backfill the page so the grid never ends on a short last page, and
      // step back when the deleted card was the only one left.
      const page = libraryPageRef.current;
      libraryPageCache.current.delete(page);
      if (tasks.length <= 1 && page > 1) goToLibraryPage(page - 1);
      else void loadLibraryPage(page, { force: true });
    }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  /** Inline rename for one library card: PATCH title + If-Match revision. */
  async function renameTask(item: WorkspaceTask, title: string): Promise<boolean> {
    const next = title.trim().slice(0, 160);
    if (!next) return false;
    if (next === item.title) return true;
    try {
      const result = await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(item.taskId)}`, {
        method: "PATCH",
        headers: { "If-Match": String(item.revision) },
        body: JSON.stringify({ title: next }),
      });
      setTasks((items) => items.map((entry) => entry.taskId === item.taskId
        ? { ...entry, title: result.task.title, revision: result.task.revision }
        : entry));
      // Keep the open editor in sync without marking local edits dirty; the
      // server advanced the revision, so the save baseline moves with it.
      if (currentRef.current?.taskId === item.taskId) {
        currentRef.current = { ...currentRef.current, title: result.task.title, revision: result.task.revision };
        if (savedRef.current?.taskId === item.taskId) savedRef.current = { ...savedRef.current, title: result.task.title, revision: result.task.revision };
        if (visibleView.current === "agent") setTask(currentRef.current);
      }
      return true;
    } catch (error) {
      setMessage((error as Error).message);
      return false;
    }
  }

  /**
   * Bulk delete: one confirm, then sequential DELETE per task with its own
   * If-Match revision. In-flight tasks are skipped (their clips/render are
   * still owned by the worker) and the page reloads from the server.
   */
  async function deleteSelectedTasks() {
    if (busy || bulkDeleting) return;
    const selected = tasks.filter((item) => selectedTaskIds.includes(item.taskId));
    if (!selected.length) return;
    const deletable = selected.filter((item) => !taskStatusInFlight(deriveTaskStatus(item)));
    const skipped = selected.length - deletable.length;
    if (!deletable.length) {
      setMessage("These videos are still being generated. Try again when they finish.");
      return;
    }
    const noun = deletable.length === 1 ? "video" : "videos";
    const skipNote = skipped ? ` ${skipped} ${skipped === 1 ? "video that is" : "videos that are"} still generating will be skipped.` : "";
    if (!window.confirm(`Delete ${deletable.length} selected ${noun}? This permanently removes ${deletable.length === 1 ? "it" : "them"} from your library.${skipNote}`)) return;
    setBulkDeleting(true);
    const deletedIds: string[] = [];
    let failures = 0;
    try {
      for (const item of deletable) {
        try {
          await request(`/tasks/${encodeURIComponent(item.taskId)}`, { method: "DELETE", headers: { "If-Match": String(item.revision) } });
          deletedIds.push(item.taskId);
        } catch { failures += 1; }
      }
      if (deletedIds.length) {
        setTasks((items) => items.filter((entry) => !deletedIds.includes(entry.taskId)));
        exitSelectionMode();
        const page = libraryPageRef.current;
        libraryPageCache.current.delete(page);
        const remaining = tasks.filter((entry) => !deletedIds.includes(entry.taskId)).length;
        if (remaining <= 0 && page > 1) goToLibraryPage(page - 1);
        else await loadLibraryPage(page, { force: true });
      }
      if (failures) setMessage(`${deletedIds.length ? `${deletedIds.length} deleted. ` : ""}${failures} ${failures === 1 ? "video" : "videos"} could not be deleted. Refresh the page and try again.`);
    } finally {
      setBulkDeleting(false);
    }
  }

  async function uploadAsset(file: File): Promise<ImportedProductAsset> {
    if (!customer) throw new Error("Please log in to upload your images.");
    const prepared = await prepareCustomerImageUploadFile(file);
    const body = new FormData(); body.append("file", prepared.file); body.append("label", file.name.replace(/\.[^.]+$/, "")); body.append("role", "input");
    const response = await customerFetch(siteId, `/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customer.id)}/assets`, { method: "POST", credentials: "same-origin", headers: { ...csrfHeader(`customer_csrf_${siteId}`), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}) }, body });
    const result = await response.json();
    if (!response.ok || !result.asset?.previewUrl) throw new Error(result.message || humanError(result.error) || "Your image could not be uploaded.");
    return result.asset as ImportedProductAsset;
  }

  async function upload(file: File): Promise<string> { return (await uploadAsset(file)).previewUrl; }

  async function uploadField(field: SceneField, files: FileList | File[] | null) {
    if (!files?.length || !task) return;
    setBusy(true); setMessage("");
    try {
      const available = Math.max(0, (field.max ?? 4) - (currentRef.current?.input.images[field.id]?.length ?? 0));
      for (const file of Array.from(files).slice(0, available)) {
        const url = await upload(file);
        editTask((current) => ({ ...current, input: { ...current.input, images: { ...current.input.images, [field.id]: [...(current.input.images[field.id] ?? []), url] } } }));
      }
      await persist();
    } catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  async function uploadActor(file: File | undefined) {
    if (!file) return;
    setBusy(true); setMessage("");
    try { const url = await upload(file); setActorDraft((current) => ({ ...current, imageUrl: url })); }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  async function uploadAvatarProduct(file: File | undefined) {
    if (!file) return;
    if (!customer) { window.location.assign(currentLoginHref()); return; }
    setBusy(true); setMessage("");
    try {
      const asset = await uploadAsset(file);
      setAvatarProductImages((current) => [...current, asset.previewUrl].slice(0, 4));
    } catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  /** 主持人视频共用的校验与入参构建：生成与「Save as draft」两条路径走同一份输入。 */
  function prepareAvatarGeneration(): { input: TaskInput; title: string } | null {
    if (!customer) { window.location.assign(currentLoginHref()); return null; }
    const selectedActor = catalog?.actors.find((item) => item.actorId === avatarSelectionId);
    const selectedActorLook = selectedActor ? resolveActorLook(selectedActor, avatarSelectionLookId) : undefined;
    const presenterScene = catalog?.scenes.find((item) => item.id === "presenter_showcase");
    if (!selectedActor || !selectedActorLook || !presenterScene) { setMessage("Choose an actor before continuing."); return null; }
    if (!avatarProductImages.length) { setMessage("Add at least one product photo before continuing."); return null; }
    if (!avatarScript.trim()) { setMessage("Add a script or key talking points before continuing."); return null; }
    if (avatarModelUnavailable) { setMessage("No connected video model currently supports actor speech."); return null; }

    const input = defaultInput(presenterScene);
    input.actorId = selectedActor.actorId;
    if (!selectedActorLook.isDefault) input.actorLookId = selectedActorLook.lookId;
    // Direct mode submits one clip straight to the upstream video model: the
    // script is the verbatim prompt. The actor portrait rides through
    // input.actorId (first reference slot upstream) and the voice sample
    // through referenceAudios. Product references stay customer-owned uploads
    // only: the ownership check rejects site catalog URLs inside the list.
    input.images.productImages = avatarProductImages.slice(0, avatarImageFieldMax);
    if (selectedActor.voice.refAudio) input.referenceAudios = [selectedActor.voice.refAudio];
    input.fields.sellingPoints = avatarScript.trim();
    input.creativeDirection = avatarScript.trim();
    input.direct = true;
    input.options.aspect = selectedAvatarAspect as TaskInput["options"]["aspect"];
    input.options.duration = selectedAvatarDuration as TaskInput["options"]["duration"];
    if (selectedAvatarResolution) input.options.resolution = selectedAvatarResolution;
    input.options.language = selectedAvatarLanguage;
    input.options.subtitle = Boolean(catalog?.subtitles?.available);
    if (avatarModel) input.modelId = avatarModel.id;
    return { input, title: `${selectedActor.name} video` };
  }

  function clearAvatarComposer() {
    setAvatarScript(""); setAvatarProductImages([]); setAvatarSelectionId(""); setAvatarSelectionLookId("");
  }

  /** 确认后直接提交上游生成：direct 单镜头直出，任务即时进入生成状态。 */
  async function createAvatarGeneration() {
    const prepared = prepareAvatarGeneration();
    if (!prepared) return;
    setBusy(true); setMessage("");
    try {
      const result = await request<{ task: WorkspaceTask }>("/tasks", {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ sceneId: "presenter_showcase", input: prepared.input, title: prepared.title }),
      });
      setTasks((current) => [result.task, ...current.filter((item) => item.taskId !== result.task.taskId)]);
      void refreshBalanceSoon();
      clearAvatarComposer();
      setInlineRun({ taskId: result.task.taskId, title: result.task.title, status: "Preparing your video…", state: "running" });
      setMessage(`Generating “${result.task.title}” — progress is shown below and in your Library.`);
      setMessageKind("info");
      setMessageAction(true);
      window.scrollTo({ top: 0 });
      await autoRunVideoTask(result.task.taskId);
    } catch (error) { setMessage((error as Error).message); setMessageKind("error"); } finally { setBusy(false); }
  }

  /** 确认弹窗中的「Save as draft」：只保存主持人视频的脚本与设置，不触发生成。 */
  async function saveAvatarDraft() {
    const prepared = prepareAvatarGeneration();
    if (!prepared) return;
    setBusy(true); setMessage("");
    try {
      const result = await request<{ task: WorkspaceTask }>("/tasks", {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ sceneId: "presenter_showcase", input: prepared.input, title: prepared.title }),
      });
      setTasks((current) => [result.task, ...current.filter((item) => item.taskId !== result.task.taskId)]);
      clearAvatarComposer();
      setMessage(`Saved “${result.task.title}” to your Library as a draft. Open it anytime to review and generate.`);
      setMessageKind("info");
      setMessageAction(true);
    } catch (error) { setMessage((error as Error).message); setMessageKind("error"); } finally { setBusy(false); }
  }

  /** 提交前弹出费用确认：报价口径与图生视频一致（direct 直出 + 参考图/音频计数）。 */
  async function openAvatarSubmitConfirm() {
    if (!customer) { window.location.assign(currentLoginHref()); return; }
    const selectedActor = catalog?.actors.find((item) => item.actorId === avatarSelectionId);
    if (!selectedActor) { setMessage("Choose an actor before continuing."); return; }
    if (!avatarProductImages.length) { setMessage("Add at least one product photo before continuing."); return; }
    if (!avatarScript.trim()) { setMessage("Add a script or key talking points before continuing."); return; }
    if (avatarModelUnavailable) { setMessage("No connected video model currently supports actor speech."); return; }
    setBusy(true); setMessage("");
    try {
      const result = await request<{ quote: { available: boolean; credits?: number; reason?: string } }>("/generation-quote", {
        method: "POST",
        body: JSON.stringify({
          direct: true,
          modelId: avatarModel?.id || undefined,
          duration: selectedAvatarDuration,
          aspect: selectedAvatarAspect,
          resolution: selectedAvatarResolution || undefined,
          imageInputCount: Math.min(avatarImageFieldMax, avatarProductImages.length + 1),
          audioInputCount: selectedActor.voice.refAudio ? 1 : 0
        })
      });
      setPendingAvatarSubmit({ quote: result.quote });
    } catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  async function createActor(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const result = await request<{ actor: ActorAsset }>("/actors", { method: "POST", body: JSON.stringify({ ...actorDraft, ...(creatingClone ? { category: "clone" } : {}) }) });
      setCatalog((current) => current ? { ...current, actors: [...current.actors, result.actor] } : current);
      if (task) updateInput((input) => ({ ...input, actorId: result.actor.actorId, actorLookId: undefined }));
      else if (presenterStudioEnabled) { setAvatarSelectionId(result.actor.actorId); setAvatarSelectionLookId(""); }
      setCreatingActor(false); setCreatingClone(false); setActorDraft({ name: "", gender: "female", ageRange: "25-30", imageUrl: "", languages: ["en"] });
      if (task || (presenterStudioEnabled && modal === "actors")) setModal(null);
    } catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  async function deleteActor(actor: ActorAsset) {
    if (!window.confirm(`Delete “${actor.name}” from your avatars?`)) return;
    setBusy(true); setMessage("");
    try { await request(`/actors/${encodeURIComponent(actor.actorId)}`, { method: "DELETE" }); setCatalog((current) => current ? { ...current, actors: current.actors.filter((item) => item.actorId !== actor.actorId) } : current); }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  /** Reference upload limits, mirrored from the two server routes. */
  const REFERENCE_UPLOAD_LIMITS: Record<PendingReference["kind"], number> = { image: 32 * 1024 * 1024, video: 100 * 1024 * 1024, audio: 20 * 1024 * 1024 };

  function formatUploadSize(bytes: number) {
    return bytes >= 1024 * 1024 ? `${Math.round(bytes / (1024 * 1024))} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function trackPendingUpload(kind: PendingReference["kind"], file: File): string {
    const id = crypto.randomUUID();
    const localUrl = URL.createObjectURL(file);
    pendingObjectUrls.current.set(id, localUrl);
    setPendingReferences((current) => [...current, { id, kind, localUrl, name: file.name, status: "working" }]);
    return id;
  }

  function completePendingUpload(id: string) {
    const url = pendingObjectUrls.current.get(id);
    if (url) { URL.revokeObjectURL(url); pendingObjectUrls.current.delete(id); }
    setPendingReferences((current) => current.filter((item) => item.id !== id));
  }

  function failPendingUpload(id: string, message: string) {
    setPendingReferences((current) => current.map((item) => item.id === id ? { ...item, status: "failed" as const, message } : item));
    // Keep the failed tile briefly so it is clear which file failed.
    window.setTimeout(() => completePendingUpload(id), 6000);
  }

  /**
   * Optimistic reference upload: the picked file shows immediately, each file
   * fails on its own, and the composer stays usable while bytes are in flight.
   */
  async function runReferenceUpload(kind: PendingReference["kind"], file: File, run: () => Promise<string>, commit: (url: string) => void) {
    if (!customer) { continueToLoginWithDraft(); return; }
    const limit = REFERENCE_UPLOAD_LIMITS[kind];
    if (file.size > limit) {
      setMessage(`${file.name} is ${formatUploadSize(file.size)} — the limit for this file type is ${formatUploadSize(limit)}. Use a smaller file.`);
      setMessageKind("error");
      return;
    }
    setMessage("");
    const id = trackPendingUpload(kind, file);
    try {
      const url = await run();
      commit(url);
      // Warm the video poster right away so the reference tile shows a frame
      // instead of a black box on first render.
      if (kind === "video") void fetch(`${url}${url.includes("?") ? "&" : "?"}poster=1`, { credentials: "same-origin" }).catch(() => undefined);
      completePendingUpload(id);
      invalidateCustomerAssets(siteId, customer.id);
      window.dispatchEvent(new Event("customer-assets:updated"));
    } catch (error) {
      const text = (error as Error).message || "Your file could not be uploaded. Try again.";
      setMessage(text); setMessageKind("error");
      failPendingUpload(id, text);
    }
  }

  async function uploadImageReference(file: File | undefined) {
    if (!file) return;
    await runReferenceUpload("image", file, () => upload(file), (url) => setImageInput((current) => current.assetUrls.includes(url) ? current : { ...current, assetUrls: [...current.assetUrls, url].slice(0, 4) }));
  }

  function composerVideoReferenceLimit(): number {
    return homeComposerVideoOptions(catalog, composerModel, composerAspect, composerDuration, composerResolution).model?.referenceImageMax ?? 4;
  }

  async function uploadVideoReference(file: File) {
    await runReferenceUpload("image", file, () => upload(file), (url) => setVideoReferenceUrls((current) => current.includes(url) ? current : [...current, url].slice(0, composerVideoReferenceLimit())));
  }

  /** Adds existing customer asset URLs to the composer without uploading them again. */
  function addComposerReferenceUrl(urls: string[], mode: "video" | "image") {
    if (!urls.length) return;
    if (mode === "image") setImageInput((current) => ({ ...current, assetUrls: [...current.assetUrls, ...urls.filter((url) => !current.assetUrls.includes(url))].slice(0, catalog?.imageReferenceMax ?? 4) }));
    else setVideoReferenceUrls((current) => [...current, ...urls.filter((url) => !current.includes(url))].slice(0, composerVideoReferenceLimit()));
  }

  /** Assets page: reuse a stored upload in a fresh video or image. */
  async function applyAssetToComposer(url: string, mode: "video" | "image") {
    // Switch first so the handoff lands in the target module's draft.
    const navigation = navigate(mode === "image" ? "images" : "home");
    addComposerReferenceUrl([url], mode);
    setComposerTab(mode === "image" ? "AI Image" : "AI Video");
    await navigation;
  }

  /** Assets page: a presenter portrait becomes a normal reference upload. */
  async function applyActorToComposer(actor: ActorAsset, lookId?: string) {
    setBusy(true); setMessage("");
    try {
      const selectedLook = resolveActorLook(actor, lookId);
      const candidates = [selectedLook?.portraitFallbackUrl, selectedLook?.imageUrl, actor.portraitFallbackUrl, actor.imageUrl].filter((url, index, list): url is string => Boolean(url) && list.indexOf(url) === index);
      let blob: Blob | null = null;
      let lastStatus = 0;
      for (const url of candidates) {
        const response = await customerFetch(siteId, url);
        lastStatus = response.status;
        const contentType = response.headers.get("content-type") ?? "";
        if (response.ok && contentType.startsWith("image/")) { blob = await response.blob(); break; }
      }
      if (!blob) throw new Error(`Could not load ${actor.name}'s photo (${lastStatus || "unavailable"})`);
      const extension = blob.type.includes("png") ? "png" : blob.type.includes("jpeg") ? "jpg" : "webp";
      const file = new File([blob], `${actor.actorId}${selectedLook && !selectedLook.isDefault ? `-${selectedLook.lookId}` : ""}.${extension}`, { type: blob.type || "image/webp" });
      const navigation = navigate("home");
      setComposerTab("AI Video");
      void uploadVideoReference(file);
      await navigation;
    } catch (error) {
      setMessage((error as Error).message); setMessageKind("error");
    } finally { setBusy(false); }
  }

  /** 参考视频/音频走工作台专用上传接口（顾客资产同一存储链路）。 */
  async function uploadReferenceFile(file: File, kind: "video" | "audio") {
    await runReferenceUpload(kind, file, async () => {
      const body = new FormData(); body.append("file", file);
      const response = await customerFetch(siteId, `/api/sites/${encodeURIComponent(siteId)}/aivideosugc/reference-upload`, { method: "POST", credentials: "same-origin", headers: { ...csrfHeader(`customer_csrf_${siteId}`), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}) }, body });
      const result = await response.json();
      if (!response.ok || !result.asset?.url) throw new Error(result.message || humanError(result.error) || "Your file could not be uploaded.");
      return result.asset.url as string;
    }, (url) => (kind === "video" ? setVideoReferenceFiles : setAudioReferenceFiles)((current) => [...current, url].slice(0, 4)));
  }

  /** 拖拽/粘贴导入：把图片文件加入草稿参考图（尊重场景上限）。 */
  function importDraftReferenceFiles(files: File[]) {
    void uploadDraftReferences(files.filter((file) => fileKind(file) === "image"));
  }

  function moveDraftReference(from: number, to: number) {
    setDraftReferenceUrls((current) => moveItem(current, from, to));
  }

  /** 拖拽/粘贴导入：把图片文件加入演讲者工作台的产品参考图。 */
  function importAvatarProductFiles(files: File[]) {
    for (const file of files) {
      if (fileKind(file) !== "image") continue;
      if (avatarProductImages.length >= avatarUserImageMax) break;
      void uploadAvatarProduct(file);
    }
  }

  // 演讲者工作台整页接受图片粘贴（上传区复制 Ctrl+V 即贴入）。可编辑元素
  // 保留原生粘贴；脚本框自己的 onPaste 已把图片转给上传器。
  useEffect(() => {
    if (view !== "actors" || !presenterStudioEnabled || !customer) return;
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) => fileKind(file) === "image");
      if (!files.length) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      event.preventDefault();
      importAvatarProductFiles(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  function moveAvatarProductImage(from: number, to: number) {
    setAvatarProductImages((current) => moveItem(current, from, to));
  }

  /** 拖拽/粘贴导入：把图片文件加入任务字段图片列表。 */
  function importTaskFieldImages(field: SceneField, files: File[]) {
    void uploadField(field, files.filter((file) => fileKind(file) === "image"));
  }

  /** 把任务的提交表单回填到首页作曲家门，用户可再编辑；重新提交会创建一个新视频。 */
  function prefillFromTask(item: WorkspaceTask, options: { fillHomeComposer?: boolean } = {}) {
    setDetailTaskId(null);
    resetPromptOptimizationState();
    // Presenter tasks go back to the AI actor studio with every previous
    // setting restored, so regenerating is one click away.
    const presenterActor = !options.fillHomeComposer && item.sceneId === "presenter_showcase" && item.input.actorId && presenterStudioEnabled
      ? catalog?.actors.find((entry) => entry.actorId === item.input.actorId)
      : undefined;
    if (presenterActor) {
      const presenterLook = resolveActorLook(presenterActor, item.input.actorLookId);
      const presenterLookImage = presenterLook?.imageUrl ?? presenterActor.imageUrl;
      const excludedActorImages = new Set([presenterActor.imageUrl, presenterActor.portraitFallbackUrl, presenterLook?.imageUrl, presenterLook?.portraitFallbackUrl].filter((value): value is string => Boolean(value)));
      setAvatarSelectionId(presenterActor.actorId);
      setAvatarSelectionLookId(presenterLook && !presenterLook.isDefault ? presenterLook.lookId : "");
      setAvatarProductImages((item.input.images.productImages ?? []).filter((url) => !excludedActorImages.has(url) && url !== presenterLookImage));
      setAvatarScript(String(item.input.creativeDirection ?? (typeof item.input.fields.sellingPoints === "string" ? item.input.fields.sellingPoints : "")).trim());
      if (item.input.modelId) setAvatarModelId(item.input.modelId);
      setAvatarAspect(item.input.options.aspect);
      setAvatarDuration(item.input.options.duration);
      setAvatarResolution(item.input.options.resolution ?? "");
      setAvatarLanguage(item.input.options.language);
      setMessageAction(false);
      setMessage(`Your previous ${presenterActor.name} video settings are loaded. Adjust anything, then generate.`);
      void navigate("actors");
      return;
    }
    const targetTab = item.sceneId === "text_to_video" ? "AI Video Agent" : "AI Video";
    const restoredActor = item.input.actorId ? catalog?.actors.find((entry) => entry.actorId === item.input.actorId) ?? null : null;
    const restoredLook = restoredActor ? resolveActorLook(restoredActor, item.input.actorLookId) : undefined;
    const actorImages = new Set([
      ...(restoredActor ? [restoredActor.imageUrl, restoredActor.portraitFallbackUrl] : []),
      ...(restoredActor ? actorLooks(restoredActor).flatMap((look) => [look.imageUrl, look.portraitFallbackUrl]) : [])
    ].filter((value): value is string => Boolean(value)));
    const productImages = Object.values(item.input.images).flat().filter((url) => !actorImages.has(url));
    const navigation = navigate("home");
    setComposerTab(targetTab);
    writePromptAt(`home:${targetTab}`, String(item.input.fields.description ?? item.input.creativeDirection ?? Object.values(item.input.fields).find((value) => typeof value === "string" && value.trim()) ?? ""));
    if (item.input.modelId) setComposerModel(item.input.modelId);
    setComposerAspect(item.input.options.aspect);
    setComposerDuration(item.input.options.duration);
    setComposerResolution(item.input.options.resolution ?? "");
    setVideoReferenceUrls(productImages);
    setVideoReferenceFiles(item.input.referenceVideos ?? []);
    setAudioReferenceFiles(item.input.referenceAudios ?? []);
    if (restoredActor) {
      setComposerActorId(restoredActor.actorId);
      setComposerActorLookId(restoredLook && !restoredLook.isDefault ? restoredLook.lookId : "");
    } else {
      setComposerActorId(item.input.actorId ?? "");
      setComposerActorLookId(item.input.actorId ? item.input.actorLookId ?? "" : "");
    }
    setComposerTitle("");
    setMessageAction(false);
    setMessage("Your previous settings are loaded. Adjust anything, then generate to create a new video.");
    void navigation;
  }

  function setComposerActor(actor: ActorAsset | null, look?: ActorLook | null) {
    setComposerActorId(actor?.actorId ?? "");
    const selectedLook = actor ? resolveActorLook(actor, look?.lookId) : undefined;
    setComposerActorLookId(actor && selectedLook && !selectedLook.isDefault ? selectedLook.lookId : "");
  }

  function continueHomeComposer(tab: HomeComposerTab, selection: HomeComposerVideoSelection) {
    // 一切生成入口都要求已登录：未登录时先把当前表单存为游客草稿，再跳转登录。
    if (!customer) { continueToLoginWithDraft(); return; }
    if (tab === "AI Image") { void navigate("images"); return; }
    setComposerModel(selection.modelId ?? ""); setComposerAspect(selection.aspect); setComposerDuration(selection.duration);
    if (selection.resolution) setComposerResolution(selection.resolution);
    void openGenerateConfirm(tab, selection);
  }

  /**
   * Wan3.0 提示词优化：把作曲家当前的描述与视频类型/参数交给后端，按 skill 的
   * 七段结构渲染成可直接粘贴的中文提示词。后端是异步 job（实测 40-80 秒），
   * 这里提交后每 3 秒轮询一次，结果在弹层里展示，采用后写回作曲家输入框。
   */
  function optimizationProductBrief() {
    const briefSource = composerProducts.find((item) => item.confirmedBrief)?.confirmedBrief;
    return briefSource ? {
      title: briefSource.title?.value,
      description: briefSource.description?.value,
      price: briefSource.possiblePrice?.value,
      variants: briefSource.variants?.value?.map((variant) => [variant.label, variant.price ? `${variant.price}${variant.currency ? ` ${variant.currency}` : ""}` : ""].filter(Boolean).join(" · ")).filter(Boolean)
    } : undefined;
  }

  /** The image references in the same global order as the unified @img1..@imgN tokens:
   * actor portrait(s) first, then product photos in upload order. */
  function optimizationReferences(): { url: string; role: "actor" | "product" }[] {
    if (composerTab !== "AI Video") return [];
    const actorList = view === "multi" && multiCastIds.length
      ? multiCastIds
          .map((actorId) => catalog?.actors.find((actor) => actor.actorId === actorId))
          .filter((actor): actor is ActorAsset => Boolean(actor))
      : (() => {
          const actor = composerActorId ? catalog?.actors.find((item) => item.actorId === composerActorId) : undefined;
          return actor ? [actor] : [];
        })();
    const actorUrls = actorList
      .map((actor) => {
        const lookId = view === "multi" ? multiCastLookIds[actor.actorId] : composerActorLookId;
        return resolveActorLookImage(actor, lookId);
      })
      .filter((url): url is string => Boolean(url));
    const actorPortraitUrls = new Set(
      actorList.flatMap((actor) => [actor.imageUrl, actor.portraitFallbackUrl, ...actorLooks(actor).flatMap((look) => [look.imageUrl, look.portraitFallbackUrl])])
        .filter((url): url is string => Boolean(url))
    );
    const productUrls = videoReferenceUrls.filter((url) => !actorPortraitUrls.has(url));
    const references: { url: string; role: "actor" | "product" }[] = [
      ...actorUrls.map((url) => ({ url, role: "actor" as const })),
      ...productUrls.map((url) => ({ url, role: "product" as const }))
    ];
    // Match the optimizer API ceiling (12) so every uploaded product photo is
    // considered; the composer already bounds photos to the selected model.
    return references.slice(0, 12);
  }

  function loadOptimizerConversations(medium: "video" | "image"): OptimizerConversation[] {
    const key = siteId ? optimizerHistoryStorageKey(siteId, customerId) : "";
    if (key && optimizerHistoryKeyRef.current !== key) {
      optimizerHistoryRef.current = readOptimizerHistory(key);
      optimizerHistoryKeyRef.current = key;
    }
    return optimizerHistoryRef.current[medium];
  }

  function persistOptimizerHistory(store: OptimizerHistoryStore) {
    const nextStore = {
      ...store,
      version: OPTIMIZER_HISTORY_STORAGE_VERSION
    };
    optimizerHistoryRef.current = nextStore;
    const key = siteId ? optimizerHistoryStorageKey(siteId, customerId) : "";
    if (key) {
      optimizerHistoryKeyRef.current = key;
      try { window.localStorage.setItem(key, JSON.stringify(nextStore)); } catch { /* browser storage may be unavailable */ }
    }
    setOptimizerHistoryStore(nextStore);
  }

  function upsertOptimizerConversation(medium: "video" | "image", conversation: OptimizerConversation): OptimizerConversation {
    const existing = optimizerHistoryRef.current[medium].find((item) => item.id === conversation.id);
    const now = Date.now();
    const candidate: OptimizerConversation = {
      ...conversation,
      createdAt: existing?.createdAt ?? conversation.createdAt,
      updatedAt: now
    };
    const conversations = normalizeOptimizerHistoryConversations([
      candidate,
      ...optimizerHistoryRef.current[medium].filter((item) => item.id !== candidate.id)
    ]);
    persistOptimizerHistory({
      ...optimizerHistoryRef.current,
      [medium]: conversations
    });
    return conversations.find((item) => item.id === candidate.id) ?? candidate;
  }

  function optimizerContextFor(medium: "video" | "image"): OptimizerHistoryContext {
    if (medium === "image") {
      return {
        medium,
        workflowSlug: findStaticAdWorkflow(imageAdWorkflowSlug).slug,
        aspectRatio: imageInput.aspect,
        resolution: imageInput.resolution || "1K",
        referenceUrls: imageInput.assetUrls.slice(0, 4)
      };
    }
    const fallbackResolution = (catalog?.models.find((model) => model.id === composerModel) ?? activeModel)?.resolutions?.[0] || "";
    return {
      medium,
      videoTypeId: normalizeWan30VideoTypeId(composerVideoType) ?? "general_product",
      skillSlug: resolveActivePromptStyleSlug(promptSkills, composerSkillSlug) || "",
      operationSlug: resolveActivePromptOperationSlug(promptSkills, composerOperationSlug) || "",
      durationSeconds: composerDuration,
      aspectRatio: composerAspect,
      resolution: composerResolution || fallbackResolution,
      referenceUrls: optimizationReferences().map((reference) => reference.url)
    };
  }

  function openOptimizerConversation(
    conversation: OptimizerConversation,
    medium: "video" | "image",
    options: { batchIndex?: number; variantIndex?: number; viewingPreviousBrief?: boolean } = {}
  ) {
    const batchIndex = Math.max(0, Math.min(options.batchIndex ?? conversation.batches.length - 1, conversation.batches.length - 1));
    const activeBatch = conversation.batches[batchIndex];
    const variantIndex = Math.max(0, Math.min(options.variantIndex ?? 0, Math.max((activeBatch?.variants.length ?? 1) - 1, 0)));
    const activeVariant = activeBatch?.variants[variantIndex];
    if (!activeBatch || !activeVariant) return;
    const fallbackRefs = medium === "image" ? imageInput.assetUrls.slice(0, 4) : optimizationReferences().map((reference) => reference.url);
    const workflowSlug = activeBatch.context?.workflowSlug ?? imageAdWorkflowSlug;
    setOptimizerFeedback("");
    setOptimizerVariantIndex(variantIndex);
    setCopiedOptimizedPrompt(false);
    setPromptOptimizer({
      status: "succeeded",
      sourcePrompt: conversation.sourcePrompt,
      optimizedPrompt: activeVariant.prompt,
      variants: activeBatch.variants,
      batches: conversation.batches,
      activeBatchIndex: batchIndex,
      conversationId: conversation.id,
      viewingPreviousBrief: Boolean(options.viewingPreviousBrief),
      refs: activeBatch.context?.referenceUrls ?? fallbackRefs,
      medium,
      ...(activeBatch.context ? { context: activeBatch.context } : {}),
      ...(medium === "image" ? { skillTitle: findStaticAdWorkflow(workflowSlug).title } : {})
    });
    setModal("promptOptimizer");
  }

  function findOptimizerResultMatch(medium: "video" | "image", promptText: string): OptimizerResultMatch | null {
    const normalizedPrompt = normalizeOptimizerPromptForMatch(promptText);
    if (!normalizedPrompt) return null;
    const context = optimizerContextFor(medium);
    const stateBatches = promptOptimizer?.medium === medium ? promptOptimizer.batches : undefined;
    if (promptOptimizer && stateBatches?.length) {
      const match = findOptimizerPromptMatch(stateBatches, normalizedPrompt, context);
      const batch = match ? stateBatches[match.batchIndex] : undefined;
      const variant = match && batch ? batch.variants[match.variantIndex] : undefined;
      if (match && batch && variant) {
        return { batch, batchIndex: match.batchIndex, variantIndex: match.variantIndex, source: "state", state: promptOptimizer };
      }
    }
    for (const conversation of loadOptimizerConversations(medium)) {
      const match = findOptimizerPromptMatch(conversation.batches, normalizedPrompt, context);
      if (!match) continue;
      const batch = conversation.batches[match.batchIndex];
      const variant = batch?.variants[match.variantIndex];
      if (batch && variant) {
        return { batch, batchIndex: match.batchIndex, variantIndex: match.variantIndex, source: "history", conversation };
      }
    }
    return null;
  }

  function openMatchedOptimizerResult(match: OptimizerResultMatch, medium: "video" | "image") {
    if (match.source === "history" && match.conversation) {
      openOptimizerConversation(match.conversation, medium, {
        batchIndex: match.batchIndex,
        variantIndex: match.variantIndex,
        viewingPreviousBrief: false
      });
      return;
    }
    const state = match.state;
    const variant = match.batch.variants[match.variantIndex] ?? match.batch.variants[0];
    if (!state || !variant) return;
    setOptimizerFeedback("");
    setOptimizerVariantIndex(match.variantIndex);
    setCopiedOptimizedPrompt(false);
    setPromptOptimizer({
      status: "succeeded",
      sourcePrompt: state.sourcePrompt,
      optimizedPrompt: variant.prompt,
      variants: match.batch.variants,
      batches: state.batches ?? [match.batch],
      activeBatchIndex: match.batchIndex,
      conversationId: state.conversationId,
      viewingPreviousBrief: false,
      refs: match.batch.context?.referenceUrls ?? state.refs,
      medium,
      ...(match.batch.context ? { context: match.batch.context } : {}),
      ...(state.skillTitle ? { skillTitle: state.skillTitle } : {})
    });
    setModal("promptOptimizer");
  }

  /** Reopen an optimization result that already matches this composer prompt. */
  function openExistingOptimizerResult(medium: "video" | "image", promptText: string): boolean {
    const match = findOptimizerResultMatch(medium, promptText);
    if (!match) return false;
    openMatchedOptimizerResult(match, medium);
    return true;
  }

  /** Open the latest saved optimization without starting a new model job. */
  function openLatestOptimizerResult(medium: "video" | "image") {
    const promptText = medium === "image" ? imageInput.prompt : prompt;
    const match = findOptimizerResultMatch(medium, promptText);
    if (match) {
      openMatchedOptimizerResult(match, medium);
      return;
    }
    const conversation = loadOptimizerConversations(medium)[0];
    if (conversation?.batches.length) {
      openOptimizerConversation(conversation, medium, {
        batchIndex: conversation.batches.length - 1,
        viewingPreviousBrief: true
      });
      return;
    }
    const state = promptOptimizer;
    const batches = state?.medium === medium ? state.batches : undefined;
    if (!state || !batches?.length) return;
    const batchIndex = batches.length - 1;
    const batch = batches[batchIndex];
    const variant = batch?.variants[0];
    if (!variant) return;
    setOptimizerFeedback("");
    setOptimizerVariantIndex(0);
    setCopiedOptimizedPrompt(false);
    setPromptOptimizer({
      ...state,
      status: "succeeded",
      optimizedPrompt: variant.prompt,
      variants: batch.variants,
      activeBatchIndex: batchIndex,
      viewingPreviousBrief: true,
      medium,
      ...(batch.context ? { context: batch.context } : {})
    });
    setModal("promptOptimizer");
  }

  // Keep the composer's stored prompt style/enhancement aligned with the
  // active options it actually displays; stale slugs must never reach the
  // optimizer request.
  useEffect(() => {
    if (!promptSkills.length) return;
    setComposerSkillSlug((current) => resolveActivePromptStyleSlug(promptSkills, current));
    setComposerOperationSlug((current) => resolveActivePromptOperationSlug(promptSkills, current));
  }, [promptSkills]);

  async function optimizeCurrentPrompt(overrideSource?: string, options?: OptimizerRunOptions) {
    const isDirectClick = overrideSource === undefined && options === undefined;
    if (composerTab === "AI Image" && !options?.previousPrompt && !options?.feedback) {
      const imageSource = (overrideSource ?? imageInput.prompt).trim();
      if (isDirectClick && imageSource && !promptOptimizing && customer && openExistingOptimizerResult("image", imageSource)) return;
      await optimizeCurrentImagePrompt(overrideSource, options);
      return;
    }
    const source = (overrideSource ?? prompt).trim();
    if (!source) return;
    if (!customer) { continueToLoginWithDraft(); return; }
    if (promptOptimizing) return;
    if (isDirectClick && openExistingOptimizerResult("video", source)) return;
    const followUp = Boolean(options?.previousPrompt || options?.feedback);
    const feedback = options?.feedback?.trim() || undefined;
    const previousPrompt = options?.previousPrompt?.trim() || undefined;
    const reviewBrief = options?.reviewBrief ?? (followUp ? promptOptimizer?.reviewBrief : undefined);
    const reviewBriefPayload = buildReviewBriefPayload(reviewBrief);
    let conversationId: string;
    let conversationSourcePrompt: string;
    let existingBatches: OptimizerBatch[];
    if (followUp) {
      conversationId = promptOptimizer?.conversationId ?? newOptimizerConversationId();
      conversationSourcePrompt = promptOptimizer?.sourcePrompt ?? source;
      existingBatches = promptOptimizer?.batches ?? [];
    } else {
      conversationId = newOptimizerConversationId();
      conversationSourcePrompt = source;
      existingBatches = [];
    }
    const outputCount = OPTIMIZER_SINGLE_OUTPUT_COUNT;
    const basedOn = options?.basedOn;
    const lastRequest: OptimizerLastRequest = {
      followUp,
      ...(feedback ? { feedback } : {}),
      ...(previousPrompt ? { previousPrompt } : {}),
      outputCount,
      ...(basedOn ? { basedOn } : {}),
      ...(reviewBrief ? { reviewBrief } : {})
    };
    const existingActiveBatchIndex = existingBatches.length
      ? (followUp ? (promptOptimizer?.activeBatchIndex ?? existingBatches.length - 1) : existingBatches.length - 1)
      : 0;
    const clampedActiveBatchIndex = Math.max(0, Math.min(existingActiveBatchIndex, Math.max(0, existingBatches.length - 1)));
    const activeExistingBatch = existingBatches[clampedActiveBatchIndex];
    const activeExistingVariant = activeExistingBatch?.variants[0];
    // Snapshot the references this run sees, so a later add/remove/reorder can be
    // detected instead of shipping a prompt that points at the wrong photo.
    const optimizationRefs = optimizationReferences();
    const refsForOptimization = optimizationRefs.map((reference) => reference.url);
    const referenceRoles = optimizationRefs.map((reference) => reference.role);
    const resolvedSkillSlug = resolveActivePromptStyleSlug(promptSkills, composerSkillSlug) || undefined;
    const resolvedOperationSlug = resolveActivePromptOperationSlug(promptSkills, composerOperationSlug) || undefined;
    const resolvedVideoType = normalizeWan30VideoTypeId(composerVideoType) ?? "general_product";
    const resolvedResolution = composerResolution || (catalog?.models.find((model) => model.id === composerModel) ?? activeModel)?.resolutions?.[0] || undefined;
    const optimizerContext: OptimizerHistoryContext = {
      medium: "video",
      videoTypeId: resolvedVideoType,
      skillSlug: resolvedSkillSlug ?? "",
      operationSlug: resolvedOperationSlug ?? "",
      durationSeconds: composerDuration,
      aspectRatio: composerAspect,
      resolution: resolvedResolution ?? "",
      referenceUrls: refsForOptimization
    };
    const startedAt = Date.now();
    const runSerial = ++optimizerRunSerial.current;
    if (!followUp) {
      setOptimizerFeedback("");
    }
    setPromptBeforeOptimize(null);
    setPromptOptimizer({
      status: "submitting",
      sourcePrompt: conversationSourcePrompt,
      medium: "video",
      startedAt,
      conversationId,
      viewingPreviousBrief: false,
      ...(activeExistingBatch && activeExistingVariant ? {
        optimizedPrompt: activeExistingVariant.prompt,
        variants: activeExistingBatch.variants
      } : {}),
      batches: existingBatches,
      activeBatchIndex: clampedActiveBatchIndex,
      lastRequest,
      ...(reviewBrief ? { reviewBrief } : {})
    });
    setOptimizerVariantIndex(0);
    setCopiedOptimizedPrompt(false);
    setModal("promptOptimizer");
    // The confirmed product brief rides along so the optimized prompt states
    // real product facts (name, materials, sizes, price) instead of guesses.
    const productBrief = optimizationProductBrief();
    try {
      const idempotencyKey = crypto.randomUUID();
      let accepted: { jobId: string } | undefined;
      for (let attempt = 0; attempt < OPTIMIZER_POST_ATTEMPTS; attempt += 1) {
        try {
          accepted = await request<{ jobId: string }>("/prompt-optimizations", {
            method: "POST",
            body: JSON.stringify({
              prompt: source,
              videoTypeId: resolvedVideoType,
              skillSlug: resolvedSkillSlug,
              operationSlug: resolvedOperationSlug,
              durationSeconds: composerDuration,
              aspectRatio: composerAspect,
              resolution: resolvedResolution,
              referenceUrls: refsForOptimization,
              referenceRoles,
              productBrief,
              ...(reviewBriefPayload ? { reviewBrief: reviewBriefPayload } : {}),
              requestedOutputCount: outputCount,
              ...(feedback ? { feedback } : {}),
              ...(previousPrompt ? { previousPrompt } : {})
            }),
            headers: { "Idempotency-Key": idempotencyKey }
          });
          break;
        } catch (error) {
          if (runSerial !== optimizerRunSerial.current) return;
          if (!isTransientOptimizerNetworkError(error) || attempt === OPTIMIZER_POST_ATTEMPTS - 1) throw error;
          await new Promise((resolve) => setTimeout(resolve, [1000, 2000, 4000][attempt] ?? 4000));
          if (runSerial !== optimizerRunSerial.current) return;
        }
      }
      if (!accepted) {
        setPromptOptimizer((current) => current ? { ...current, status: "failed", error: optimizerErrorMessage("Failed to fetch"), errorCode: "Failed to fetch" } : null);
        return;
      }
      if (runSerial !== optimizerRunSerial.current) {
        void request(`/prompt-optimizations/${accepted.jobId}`, { method: "DELETE" }).catch(() => undefined);
        return;
      }
      setPromptOptimizer((current) => current ? { ...current, status: "polling", jobId: accepted.jobId, jobStatus: "queued", phase: "queued" } : current);
      let transientPollFailures = 0;
      for (let attempt = 0; attempt < OPTIMIZER_POLL_ATTEMPTS; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, OPTIMIZER_POLL_INTERVAL_MS));
        if (runSerial !== optimizerRunSerial.current) return;
        let job: OptimizerJobView;
        try {
          ({ job } = await request<{ job: OptimizerJobView }>(`/prompt-optimizations/${accepted.jobId}`));
          transientPollFailures = 0;
        } catch (error) {
          if (runSerial !== optimizerRunSerial.current) return;
          if (isTransientOptimizerNetworkError(error) && transientPollFailures < OPTIMIZER_MAX_POLL_RETRIES) {
            transientPollFailures += 1;
            setPromptOptimizer((current) => current && current.status === "polling" ? { ...current, connectionIssue: true } : current);
            continue;
          }
          throw error;
        }
        if (runSerial !== optimizerRunSerial.current) return;
        if (job.status === "succeeded" && job.result?.optimizedPrompt) {
          const { variants, cutPoint } = optimizerVariantsFromResult(job.result);
          const firstVariant = variants[0];
          if (!firstVariant) return;
          const versionNumber = existingBatches.length + 1;
          const versionLabel = optimizerVersionLabel(existingBatches.length);
          const suggestions = sanitizeStoredOptimizerSuggestions(job.result.suggestions);
          const batch: OptimizerBatch = {
            round: versionNumber,
            variants: [{
              ...firstVariant,
              id: `optimized-${versionNumber}`,
              label: versionLabel
            }],
            ...(suggestions ? { suggestions } : {}),
            ...(feedback ? { feedback } : {}),
            ...(basedOn ? { basedOn } : {}),
            sourcePrompt: conversationSourcePrompt,
            context: optimizerContext,
            createdAt: Date.now()
          };
          const now = Date.now();
          const conversation = upsertOptimizerConversation("video", {
            id: conversationId,
            sourcePrompt: conversationSourcePrompt,
            batches: [...existingBatches, batch],
            createdAt: now,
            updatedAt: now
          });
          const nextBatches = conversation.batches;
          const nextActiveBatchIndex = nextBatches.length - 1;
          const activeVariant = nextBatches[nextActiveBatchIndex]?.variants[0];
          setPromptOptimizer({
            status: "succeeded",
            sourcePrompt: conversationSourcePrompt,
            optimizedPrompt: activeVariant?.prompt ?? job.result.optimizedPrompt,
            variants: activeVariant ? [activeVariant] : undefined,
            ...(cutPoint ? { variantCutPoint: cutPoint } : {}),
            batches: nextBatches,
            activeBatchIndex: nextActiveBatchIndex,
            conversationId: conversation.id,
            viewingPreviousBrief: false,
            refs: refsForOptimization,
            medium: "video",
            context: optimizerContext,
            jobId: accepted.jobId,
            startedAt,
            lastRequest
          });
          setOptimizerVariantIndex(0);
          setOptimizerFeedback("");
          return;
        }
        if (job.status === "failed") {
          const rawError = job.error?.message || "";
          setPromptOptimizer((current) => current ? { ...current, status: "failed", jobId: accepted.jobId, startedAt, error: optimizerErrorMessage(rawError), errorCode: rawError || undefined } : null);
          return;
        }
        if (job.status === "queued" || job.status === "running") {
          setPromptOptimizer((current) => current && (current.status === "polling" || current.status === "submitting") ? {
            ...current,
            status: "polling",
            jobId: accepted.jobId,
            jobStatus: job.status,
            ...(job.phase ? { phase: job.phase } : {}),
            ...(job.heartbeatAt ? { heartbeatAt: job.heartbeatAt } : {}),
            ...(job.updatedAt ? { updatedAt: job.updatedAt } : {}),
            connectionIssue: false
          } : current);
        }
      }
      if (runSerial !== optimizerRunSerial.current) return;
      setPromptOptimizer((current) => current ? { ...current, status: "failed", jobId: accepted.jobId, startedAt, error: optimizerErrorMessage("prompt_optimization_timeout"), errorCode: "prompt_optimization_timeout" } : null);
    } catch (error) {
      if (runSerial !== optimizerRunSerial.current) return;
      setPromptOptimizer((current) => current ? { ...current, status: "failed", connectionIssue: false, error: optimizerErrorMessage((error as Error).message), errorCode: (error as Error).message } : null);
    }
  }

  /** AI Image：按所选静态广告工作流优化图片提示词，多版本结果同样在弹层里切换与采用。 */
  async function optimizeCurrentImagePrompt(overrideSource?: string, options?: OptimizerRunOptions) {
    const source = (overrideSource ?? imageInput.prompt).trim();
    if (!source) return;
    if (!customer) { continueToLoginWithDraft(); return; }
    if (promptOptimizing) return;
    const followUp = Boolean(options?.previousPrompt || options?.feedback);
    const feedback = options?.feedback?.trim() || undefined;
    const previousPrompt = options?.previousPrompt?.trim() || undefined;
    const workflow = findStaticAdWorkflow(imageAdWorkflowSlug);
    let conversationId: string;
    let conversationSourcePrompt: string;
    let existingBatches: OptimizerBatch[];
    if (followUp) {
      conversationId = promptOptimizer?.conversationId ?? newOptimizerConversationId();
      conversationSourcePrompt = promptOptimizer?.sourcePrompt ?? source;
      existingBatches = promptOptimizer?.batches ?? [];
    } else {
      conversationId = newOptimizerConversationId();
      conversationSourcePrompt = source;
      existingBatches = [];
    }
    const outputCount = OPTIMIZER_SINGLE_OUTPUT_COUNT;
    const basedOn = options?.basedOn;
    const lastRequest: OptimizerLastRequest = {
      followUp,
      ...(feedback ? { feedback } : {}),
      ...(previousPrompt ? { previousPrompt } : {}),
      outputCount,
      ...(basedOn ? { basedOn } : {})
    };
    const existingActiveBatchIndex = existingBatches.length
      ? (followUp ? (promptOptimizer?.activeBatchIndex ?? existingBatches.length - 1) : existingBatches.length - 1)
      : 0;
    const clampedActiveBatchIndex = Math.max(0, Math.min(existingActiveBatchIndex, Math.max(0, existingBatches.length - 1)));
    const activeExistingBatch = existingBatches[clampedActiveBatchIndex];
    const activeExistingVariant = activeExistingBatch?.variants[0];
    const refsForOptimization = imageInput.assetUrls.slice(0, 4);
    const optimizerContext: OptimizerHistoryContext = {
      medium: "image",
      workflowSlug: workflow.slug,
      aspectRatio: imageInput.aspect,
      resolution: imageInput.resolution || "1K",
      referenceUrls: refsForOptimization
    };
    const startedAt = Date.now();
    const runSerial = ++optimizerRunSerial.current;
    if (!followUp) setOptimizerFeedback("");
    setPromptBeforeOptimize(null);
    setPromptOptimizer({
      status: "submitting",
      sourcePrompt: conversationSourcePrompt,
      medium: "image",
      skillTitle: workflow.title,
      startedAt,
      conversationId,
      viewingPreviousBrief: false,
      ...(activeExistingBatch && activeExistingVariant ? {
        optimizedPrompt: activeExistingVariant.prompt,
        variants: activeExistingBatch.variants
      } : {}),
      batches: existingBatches,
      activeBatchIndex: clampedActiveBatchIndex,
      lastRequest
    });
    setOptimizerVariantIndex(0);
    setCopiedOptimizedPrompt(false);
    setModal("promptOptimizer");
    try {
      const idempotencyKey = crypto.randomUUID();
      let accepted: { jobId: string } | undefined;
      for (let attempt = 0; attempt < OPTIMIZER_POST_ATTEMPTS; attempt += 1) {
        try {
          accepted = await request<{ jobId: string }>("/image-prompt-optimizations", {
            method: "POST",
            body: JSON.stringify({
              prompt: source,
              workflowSlug: workflow.slug,
              aspectRatio: imageInput.aspect,
              resolution: imageInput.resolution || "1K",
              referenceUrls: refsForOptimization,
              productBrief: optimizationProductBrief(),
              requestedOutputCount: outputCount,
              ...(feedback ? { feedback } : {}),
              ...(previousPrompt ? { previousPrompt } : {})
            }),
            headers: { "Idempotency-Key": idempotencyKey }
          });
          break;
        } catch (error) {
          if (runSerial !== optimizerRunSerial.current) return;
          if (!isTransientOptimizerNetworkError(error) || attempt === OPTIMIZER_POST_ATTEMPTS - 1) throw error;
          await new Promise((resolve) => setTimeout(resolve, [1000, 2000, 4000][attempt] ?? 4000));
          if (runSerial !== optimizerRunSerial.current) return;
        }
      }
      if (!accepted) {
        setPromptOptimizer((current) => current ? { ...current, status: "failed", error: optimizerErrorMessage("Failed to fetch"), errorCode: "Failed to fetch" } : null);
        return;
      }
      if (runSerial !== optimizerRunSerial.current) {
        void request(`/image-prompt-optimizations/${accepted.jobId}`, { method: "DELETE" }).catch(() => undefined);
        return;
      }
      setPromptOptimizer((current) => current ? { ...current, status: "polling", jobId: accepted.jobId, jobStatus: "queued", phase: "queued" } : current);
      let transientPollFailures = 0;
      for (let attempt = 0; attempt < OPTIMIZER_POLL_ATTEMPTS; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, OPTIMIZER_POLL_INTERVAL_MS));
        if (runSerial !== optimizerRunSerial.current) return;
        let job: OptimizerJobView;
        try {
          ({ job } = await request<{ job: OptimizerJobView }>(`/image-prompt-optimizations/${accepted.jobId}`));
          transientPollFailures = 0;
        } catch (error) {
          if (runSerial !== optimizerRunSerial.current) return;
          if (isTransientOptimizerNetworkError(error) && transientPollFailures < OPTIMIZER_MAX_POLL_RETRIES) {
            transientPollFailures += 1;
            setPromptOptimizer((current) => current && current.status === "polling" ? { ...current, connectionIssue: true } : current);
            continue;
          }
          throw error;
        }
        if (runSerial !== optimizerRunSerial.current) return;
        if (job.status === "succeeded" && job.result?.optimizedPrompt) {
          const { variants, cutPoint } = optimizerVariantsFromResult(job.result);
          const firstVariant = variants[0];
          if (!firstVariant) return;
          const versionNumber = existingBatches.length + 1;
          const versionLabel = optimizerVersionLabel(existingBatches.length);
          const suggestions = sanitizeStoredOptimizerSuggestions(job.result.suggestions);
          const batch: OptimizerBatch = {
            round: versionNumber,
            variants: [{
              ...firstVariant,
              id: `optimized-${versionNumber}`,
              label: versionLabel
            }],
            ...(suggestions ? { suggestions } : {}),
            ...(feedback ? { feedback } : {}),
            ...(basedOn ? { basedOn } : {}),
            sourcePrompt: conversationSourcePrompt,
            context: optimizerContext,
            createdAt: Date.now()
          };
          const now = Date.now();
          const conversation = upsertOptimizerConversation("image", {
            id: conversationId,
            sourcePrompt: conversationSourcePrompt,
            batches: [...existingBatches, batch],
            createdAt: now,
            updatedAt: now
          });
          const nextBatches = conversation.batches;
          const nextActiveBatchIndex = nextBatches.length - 1;
          const activeVariant = nextBatches[nextActiveBatchIndex]?.variants[0];
          setPromptOptimizer({
            status: "succeeded",
            sourcePrompt: conversationSourcePrompt,
            optimizedPrompt: activeVariant?.prompt ?? job.result.optimizedPrompt,
            variants: activeVariant ? [activeVariant] : undefined,
            ...(cutPoint ? { variantCutPoint: cutPoint } : {}),
            batches: nextBatches,
            activeBatchIndex: nextActiveBatchIndex,
            conversationId: conversation.id,
            viewingPreviousBrief: false,
            refs: refsForOptimization,
            medium: "image",
            context: optimizerContext,
            skillTitle: workflow.title,
            jobId: accepted.jobId,
            startedAt,
            lastRequest
          });
          setOptimizerVariantIndex(0);
          setOptimizerFeedback("");
          return;
        }
        if (job.status === "failed") {
          const rawError = job.error?.message || "";
          setPromptOptimizer((current) => current ? { ...current, status: "failed", jobId: accepted.jobId, startedAt, error: optimizerErrorMessage(rawError), errorCode: rawError || undefined } : null);
          return;
        }
        if (job.status === "queued" || job.status === "running") {
          setPromptOptimizer((current) => current && (current.status === "polling" || current.status === "submitting") ? {
            ...current,
            status: "polling",
            jobId: accepted.jobId,
            jobStatus: job.status,
            ...(job.phase ? { phase: job.phase } : {}),
            ...(job.heartbeatAt ? { heartbeatAt: job.heartbeatAt } : {}),
            ...(job.updatedAt ? { updatedAt: job.updatedAt } : {}),
            connectionIssue: false
          } : current);
        }
      }
      if (runSerial !== optimizerRunSerial.current) return;
      setPromptOptimizer((current) => current ? { ...current, status: "failed", jobId: accepted.jobId, startedAt, error: optimizerErrorMessage("prompt_optimization_timeout"), errorCode: "prompt_optimization_timeout" } : null);
    } catch (error) {
      if (runSerial !== optimizerRunSerial.current) return;
      setPromptOptimizer((current) => current ? { ...current, status: "failed", connectionIssue: false, error: optimizerErrorMessage((error as Error).message), errorCode: (error as Error).message } : null);
    }
  }

  /** Bring the prompt editor back into view after the optimizer dialog closes. */
  function scrollToHomeComposer() {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = document.querySelector<HTMLElement>("section[aria-label='Create your next project']");
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  /** 采用优化结果：写回作曲家输入框（采用当前选中的提示词），并关闭弹层。 */
  function adoptOptimizedPrompt() {
    const { batch } = activeOptimizerBatch(promptOptimizer);
    const variants = batch?.variants ?? promptOptimizer?.variants ?? [];
    const selectedVariant = variants[optimizerVariantIndex] ?? variants[0];
    const optimizedPrompt = selectedVariant?.prompt ?? promptOptimizer?.optimizedPrompt;
    const canAdopt = Boolean(optimizedPrompt) && (promptOptimizer?.status === "succeeded" || Boolean(batch?.variants.length));
    if (promptOptimizer && canAdopt && optimizedPrompt) {
      if (promptOptimizer.medium === "image") {
        setImageInput((current) => ({ ...current, prompt: optimizedPrompt }));
      } else {
        if (promptOptimizer.sourcePrompt && promptOptimizer.sourcePrompt !== optimizedPrompt) {
          setPromptBeforeOptimize(promptOptimizer.sourcePrompt);
        }
        setPrompt(optimizedPrompt);
        // Bind the snapshot to the prompt that now sits in the composer: only an
        // adopted result can go stale when its photos are added, removed or reordered.
        setOptimizedRefsSnapshot(promptOptimizer.refs ?? []);
      }
    }
    setOptimizerFeedback("");
    setModal(null);
    scrollToHomeComposer();
  }

  /** Undo an adopted optimization: restore the prompt text from before the rewrite. */
  function undoOptimizedPrompt() {
    if (promptBeforeOptimize == null) return;
    const original = promptBeforeOptimize;
    setPromptBeforeOptimize(null);
    setPrompt(original);
    setOptimizedRefsSnapshot(null);
  }

  /** Clear optimizer notice/snapshot when the composer moves on to a new brief. */
  function resetPromptOptimizationState() {
    setPromptBeforeOptimize(null);
    setOptimizedRefsSnapshot(null);
    setPromptOptimizer(null);
    setOptimizerFeedback("");
  }

  /** True when the adopted prompt’s reference photos were added, removed or reordered. */
  function optimizedRefsStale(): boolean {
    if (!optimizedRefsSnapshot || composerTab !== "AI Video" || !prompt.trim()) return false;
    const currentRefs = optimizationReferences().map((reference) => reference.url);
    if (optimizedRefsSnapshot.length !== currentRefs.length) return true;
    return optimizedRefsSnapshot.some((url, index) => url !== currentRefs[index]);
  }

  /** 优化弹层里的重试：失败后按上一次请求重试；首次失败则用同一份原文重新发起。 */
  function retryPromptOptimization() {
    const current = promptOptimizer;
    const source = current?.sourcePrompt ?? "";
    if (!current || !source) return;
    const last = current.lastRequest;
    if (last?.followUp) {
      const options: OptimizerRunOptions = {
        ...(last.feedback ? { feedback: last.feedback } : {}),
        ...(last.previousPrompt ? { previousPrompt: last.previousPrompt } : {}),
        outputCount: OPTIMIZER_SINGLE_OUTPUT_COUNT,
        ...(last.basedOn ? { basedOn: last.basedOn } : {}),
        ...(last.reviewBrief ? { reviewBrief: last.reviewBrief } : {})
      };
      if (current.medium === "image") void optimizeCurrentImagePrompt(source, options);
      else void optimizeCurrentPrompt(source, options);
      return;
    }
    setPromptOptimizer(null);
    setOptimizerVariantIndex(0);
    setOptimizerFeedback("");
    if (current.medium === "image") void optimizeCurrentImagePrompt(source);
    else void optimizeCurrentPrompt(source, current.reviewBrief ? { reviewBrief: current.reviewBrief } : undefined);
  }

  /** 从当前原始提示词开始新的优化，旧提示词保留在 Earlier prompts。 */
  function restartPromptOptimization() {
    const current = promptOptimizer;
    const source = current?.sourcePrompt ?? "";
    if (!current || !source) return;
    setPromptOptimizer(null);
    setOptimizerVariantIndex(0);
    setOptimizerFeedback("");
    if (current.medium === "image") void optimizeCurrentImagePrompt(source);
    else void optimizeCurrentPrompt(source, current.reviewBrief ? { reviewBrief: current.reviewBrief } : undefined);
  }

  /** 按用户反馈继续生成下一条提示词：以当前选中的提示词为基准，追加到历史。 */
  function regenerateOptimizedPrompt() {
    const current = promptOptimizer;
    if (!current || promptOptimizing) return;
    const { batch, index: activeIndex } = activeOptimizerBatch(current);
    const variants = batch?.variants ?? current.variants ?? [];
    const selected = variants[optimizerVariantIndex] ?? variants[0];
    const feedback = optimizerFeedback.trim();
    if (!selected?.prompt) return;
    const selectedVersionLabel = optimizerVersionLabel(activeIndex);
    const options: OptimizerRunOptions = {
      ...(feedback ? { feedback } : {}),
      previousPrompt: selected.prompt,
      outputCount: OPTIMIZER_SINGLE_OUTPUT_COUNT,
      basedOn: selectedVersionLabel,
      ...(current.reviewBrief ? { reviewBrief: current.reviewBrief } : {})
    };
    if (current.medium === "image") void optimizeCurrentImagePrompt(current.sourcePrompt, options);
    else void optimizeCurrentPrompt(current.sourcePrompt, options);
  }

  /** 取消正在执行的优化：立即停止前端轮询，并通知后台标记失败、释放配额。 */
  function cancelPromptOptimization() {
    const current = promptOptimizer;
    if (!current || (current.status !== "submitting" && current.status !== "polling")) return;
    optimizerRunSerial.current += 1;
    setPromptOptimizer({ ...current, status: "failed", error: optimizerErrorMessage("async_job_cancelled"), errorCode: "async_job_cancelled" });
    if (current.jobId) {
      const path = current.medium === "image" ? `/image-prompt-optimizations/${current.jobId}` : `/prompt-optimizations/${current.jobId}`;
      void request(path, { method: "DELETE" }).catch(() => undefined);
    }
  }

  /** 关闭优化弹层时，若仍在执行则一并取消，避免后台任务变成无人接收的孤儿。 */
  function dismissPromptOptimizerModal() {
    if (promptOptimizing) cancelPromptOptimization();
    setOptimizerFeedback("");
    closeModal();
    scrollToHomeComposer();
  }

  // Keep the modal Escape listener pointed at the current render's closer so
  // a running optimization is cancelled and the composer anchor is restored.
  useEffect(() => {
    promptOptimizerDismissRef.current = dismissPromptOptimizerModal;
  });

  /** 组建生成入参并弹出二次确认（展示预计积分），确认后才真正创建任务。 */
  async function openGenerateConfirm(tab: HomeComposerTab, selection: HomeComposerVideoSelection) {
    let sceneId = tab === "AI Video" ? (activePreset?.kind === "video" ? presetSceneId : quickStartSceneId || "process_demo") : "text_to_video";
    // A chosen presenter appears on camera, so a scene without an actor is
    // switched to the presenter showcase instead of silently ignoring it.
    if (tab === "AI Video" && selection.actorId) {
      const current = catalog?.scenes.find((item) => item.id === sceneId);
      if (!current?.needsActor) sceneId = "presenter_showcase";
    }
    const selected = catalog?.scenes.find((item) => item.id === sceneId);
    if (!selected) return;
    const referenceUrls = tab === "AI Video" ? videoReferenceUrls : [];
    const referenceVideos = tab === "AI Video" ? videoReferenceFiles : [];
    const referenceAudios = tab === "AI Video" ? audioReferenceFiles : [];
    if (!customer) { continueToLoginWithDraft(); return; }
    setBusy(true); setMessage("");
    try {
      const input = composerInput(selected, { ...selection, referenceUrls, referenceVideos, referenceAudios });
      if (selected.id === "text_to_video") input.fields.description = prompt.trim();
      const requiredText = selected.sections.flatMap((section) => section.fields).find((field) => field.required && (field.type === "text" || field.type === "textarea"));
      if (requiredText && selected.id !== "text_to_video" && !String(input.fields[requiredText.id] ?? "").trim() && prompt.trim()) input.fields[requiredText.id] = prompt.trim();
      setPendingGenerate({ scene: selected, input, title: composerTitle.trim() || selected.name, surface: "composer" });
    } catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  /** 确认后：建稿并自动规划分镜、逐镜生成、合成成片，全程停留在当前页。 */
  async function runConfirmedGeneration() {
    const pending = pendingGenerate;
    if (!pending || !customer) return;
    setPendingGenerate(null); setBusy(true); setMessage(""); setMessageAction(false); setInlineRun(null);
    try {
      const result = await request<{ task: WorkspaceTask }>("/tasks", { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ sceneId: pending.scene.id, input: pending.input, title: pending.title, ...(pending.productBrief ? { productBrief: pending.productBrief } : {}), ...(pending.source ? { preset: pending.source } : {}) }) });
      setTasks((current) => [result.task, ...current.filter((item) => item.taskId !== result.task.taskId)]);
      if (view === "home") pendingHomeResultsScrollRef.current = result.task.taskId;
      void refreshBalanceSoon();
      resetPromptOptimizationState();
      if (pending.surface === "composer") {
        setPrompt(""); setVideoReferenceUrls([]); setVideoReferenceFiles([]); setAudioReferenceFiles([]); setComposerProducts([]); setComposerTitle(""); setComposerActorId(""); setComposerActorLookId("");
      } else {
        // 场景表单提交（文字转视频/产品链接）：清空表单并停留在当前模块页。
        setSelectedSceneId(""); setDraftReferenceUrls([]); setComposerProducts([]); setVideoReferenceUrls([]); setVideoReferenceFiles([]); setAudioReferenceFiles([]); setComposerTitle(""); setPrompt(""); setPresets((current) => ({ ...current, video: undefined })); setPresetSceneId(undefined);
        const url = new URL(window.location.href);
        if (url.searchParams.has("scene")) { url.searchParams.delete("scene"); window.history.replaceState(window.history.state, "", url); }
      }
      setInlineRun({ taskId: result.task.taskId, title: result.task.title, status: pending.surface === "composer" ? "Preparing your video…" : "Starting…", state: "running" });
      setMessage(`Draft saved. Generating “${result.task.title}” — progress and the finished video will appear on this page.`);
      setMessageKind("info");
      setMessageAction(true);
      await autoRunVideoTask(result.task.taskId);
    } catch (error) {
      const reason = (error as Error).message;
      setMessage(reason);
      setMessageKind("error");
      setMessageAction(false);
      setInlineRun({ taskId: "", title: pending.title, status: reason, state: "failed", soft: false });
      if (view === "home") window.scrollTo({ top: 0, behavior: "smooth" });
    } finally { setBusy(false); }
  }

  /**
   * 确认弹窗中的「Save as draft」：只创建草稿任务（与生成同一条 POST /tasks），
   * 不触发分镜/生成/合成；表单随保存清空，横幅提供 Library 入口。
   */
  async function saveConfirmedDraft() {
    const pending = pendingGenerate;
    if (!pending || !customer) return;
    setPendingGenerate(null); setBusy(true); setMessage("");
    try {
      const result = await request<{ task: WorkspaceTask }>("/tasks", { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ sceneId: pending.scene.id, input: pending.input, title: pending.title, ...(pending.productBrief ? { productBrief: pending.productBrief } : {}), ...(pending.source ? { preset: pending.source } : {}) }) });
      setTasks((current) => [result.task, ...current.filter((item) => item.taskId !== result.task.taskId)]);
      resetPromptOptimizationState();
      if (pending.surface === "composer") {
        setPrompt(""); setVideoReferenceUrls([]); setVideoReferenceFiles([]); setAudioReferenceFiles([]); setComposerProducts([]); setComposerTitle(""); setComposerActorId(""); setComposerActorLookId(""); setInlineRun(null);
      } else {
        setSelectedSceneId(""); setDraftReferenceUrls([]); setComposerProducts([]); setVideoReferenceUrls([]); setVideoReferenceFiles([]); setAudioReferenceFiles([]); setComposerTitle(""); setPrompt(""); setPresets((current) => ({ ...current, video: undefined })); setPresetSceneId(undefined);
        const url = new URL(window.location.href);
        if (url.searchParams.has("scene")) { url.searchParams.delete("scene"); window.history.replaceState(window.history.state, "", url); }
      }
      setMessage(`Saved “${result.task.title}” to your Library as a draft. Open it anytime to review and generate.`);
      setMessageKind("info");
      setMessageAction(true);
    } catch (error) {
      setMessage((error as Error).message);
      setMessageKind("error");
    } finally { setBusy(false); }
  }

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  /** 生成阶段播报：顶部横幅 + 本页内嵌进度卡同步更新。 */
  function announceRun(text: string) {
    setMessage(text);
    setMessageKind("info");
    setInlineRun((current) => current ? { ...current, status: text } : current);
  }

  /** 确认生成/任务终态后立刻拉一次余额，不等下一个轮询周期。 */
  async function refreshBalanceSoon() {
    try {
      const result = await request<{ customerBalance: { balance: number; reserved: number } | null }>("/balance");
      if (result.customerBalance) setBalance(result.customerBalance.balance - result.customerBalance.reserved);
    } catch { /* The 4s balance poll will catch up. */ }
  }

  async function pollTaskUntil(taskId: string, ready: (task: WorkspaceTask) => boolean, timeoutMs = 600000): Promise<WorkspaceTask> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const { task } = await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}`);
      mergeTask(task);
      if (ready(task)) return task;
      if (task.error) throw new Error(humanError(task.error) || task.error);
      if (Date.now() > deadline) throw new Error("Generation is taking longer than expected. Progress will keep updating here and in your Library.");
      await sleep(3000);
    }
  }

  // The server advances direct tasks on its own now (post-storyboard dispatch
  // and post-settlement stitching). A 409 task_busy/shot_busy/revision_conflict
  // usually means the server already started this step — recheck and keep
  // polling instead of failing the run.
  async function dispatchActionOrFollowServer(taskId: string, body: Record<string, unknown>, alreadyMoving: (task: WorkspaceTask) => boolean) {
    try {
      return await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}/actions`, { method: "POST", body: JSON.stringify(body) });
    } catch (error) {
      const current = (await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}`)).task;
      if (alreadyMoving(current)) return { task: current };
      throw error;
    }
  }

  async function autoRunVideoTask(taskId: string) {
    try {
      let current = (await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}`)).task;
      mergeTask(current);
      if (!current.storyboard?.shots.length) {
        await request(`/tasks/${encodeURIComponent(taskId)}/actions`, { method: "POST", body: JSON.stringify({ revision: current.revision, action: "storyboard" }) });
        announceRun(current.input.direct ? "Preparing your video…" : "Planning your storyboard…");
        current = await pollTaskUntil(taskId, (task) => Boolean(task.storyboard?.shots.length));
      }
      for (const shot of current.storyboard!.shots) {
        // A retry only regenerates the shots that are not finished yet, so it
        // never charges again for clips that already exist.
        if (shot.genStatus === "done") continue;
        // The quote endpoint returns { quote }; treating the envelope as the
        // quote silently skipped dispatch for every direct task.
        const { quote } = await request<{ quote: ActionQuote }>(`/tasks/${encodeURIComponent(taskId)}/quote?action=generate_shot&shotId=${encodeURIComponent(shot.shotId)}`);
        if (!quote.available) throw new Error(humanError(quote.reason) || "Generation isn't available with these settings.");
        await dispatchActionOrFollowServer(taskId, { revision: (await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}`)).task.revision, action: "generate_shot", shotId: shot.shotId, quoteToken: quote.quoteToken }, (t) =>
          Boolean(t.operation && ["pending", "run"].includes(t.operation.state)) ||
          t.storyboard?.shots.some((s) => s.shotId === shot.shotId && s.genStatus === "run") || false);
        announceRun(current.input.direct ? "Generating your video…" : `Generating shot ${(current.storyboard!.shots.indexOf(shot) + 1)} / ${current.storyboard!.shots.length}…`);
        current = await pollTaskUntil(taskId, (task) => task.operation?.state === "done" || task.operation?.state === "fail", current.input.direct ? 2_700_000 : 420_000);
        void refreshBalanceSoon();
        if (current.operation?.state === "fail") throw new Error(current.operation.error ? humanError(current.operation.error) : "A shot failed to generate. Open the video in your Library to retry.");
      }
      const fresh = await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}`);
      await dispatchActionOrFollowServer(taskId, { revision: fresh.task.revision, action: "render" }, (t) =>
        t.status === "rendering" || Boolean(t.video && (t.video.status === "run" || t.video.finalUrl)));
      announceRun(fresh.task.input.direct ? "Finishing your video…" : "Stitching your final video…");
      const finalTask = await pollTaskUntil(taskId, (task) => Boolean(task.video?.finalUrl) || task.video?.status === "fail", 600000);
      void refreshBalanceSoon();
      announceRun(`Your video “${finalTask.title}” is ready — it's shown on this page.`);
      setInlineRun((current) => current && current.taskId === taskId ? { ...current, state: "ready", status: `Your video “${finalTask.title}” is ready.`, videoUrl: finalTask.video?.finalUrl } : current);
    } catch (error) {
      // A tracking hiccup after a successful submit (transient request failure
      // while polling/dispatching) must not claim the generation failed: the
      // upstream job keeps running. Re-read the task and report its real state.
      let taskStillGenerating = false;
      try {
        const latest = await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}`);
        mergeTask(latest.task);
        const t = latest.task;
        taskStillGenerating = t.operation?.state === "run" || t.operation?.state === "pending" ||
          Boolean(t.storyboard?.shots.some((shot) => shot.genStatus === "run")) ||
          t.status === "rendering" || Boolean(t.video && (t.video.status === "run" || !t.video.finalUrl && t.video.status !== "fail"));
      } catch { /* fall back to the original error when even the re-read fails */ }
      if (taskStillGenerating) {
        const soft = "Still generating in the background — this can take a few more minutes.";
        setMessage(soft);
        setMessageKind("info");
        setInlineRun((current) => current && current.taskId === taskId ? { ...current, state: "running", soft: true, status: soft } : current);
        // Re-read once more after the page stops tracking, so a finished or
        // failed job replaces the soft "still generating" note on its own.
        window.setTimeout(() => { void recheckInlineRun(taskId); }, 45_000);
      } else {
        setMessage((error as Error).message);
        setMessageKind("error");
        setInlineRun((current) => current && current.taskId === taskId ? { ...current, state: "failed", soft: false, status: (error as Error).message } : current);
      }
    }
  }

  /** Re-read an inline run without dispatching new work (used by "Check progress"). */
  async function recheckInlineRun(taskId: string) {
    try {
      const { task } = await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}`);
      mergeTask(task);
      if (task.video?.finalUrl) {
        setInlineRun((current) => current && current.taskId === taskId ? { ...current, state: "ready", soft: false, status: `Your video “${task.title}” is ready.`, videoUrl: task.video?.finalUrl } : current);
        void refreshBalanceSoon();
        return;
      }
      const failedShot = task.storyboard?.shots.find((shot) => shot.genStatus === "fail");
      if (task.video?.status === "fail" || failedShot || task.operation?.state === "fail") {
        const reason = task.video?.error || failedShot?.error || task.operation?.error || "The generation stopped before the video was finished.";
        setInlineRun((current) => current && current.taskId === taskId ? { ...current, state: "failed", soft: false, status: humanError(reason) || reason } : current);
        return;
      }
      const running = task.operation?.state === "run" || task.operation?.state === "pending" ||
        Boolean(task.storyboard?.shots.some((shot) => shot.genStatus === "run")) ||
        task.video?.status === "run";
      setInlineRun((current) => current && current.taskId === taskId
        ? { ...current, state: running ? "running" : "failed", soft: running, status: running ? "Still generating — this can take a few more minutes." : "This task is not generating right now. Open it in your Library to retry." }
        : current);
    } catch (error) {
      setMessage((error as Error).message);
      setMessageKind("error");
    }
  }

  /** Restore a failed inline run's inputs into the home composer without starting a new generation. */
  async function restoreInlineRunInputs(taskId: string) {
    try {
      const { task } = await request<{ task: WorkspaceTask }>(`/tasks/${encodeURIComponent(taskId)}`);
      prefillFromTask(task, { fillHomeComposer: true });
      setInlineRun(null);
      setMessage("Your previous prompt, photos and actor are back in the form. Adjust anything, then generate again.");
      setMessageKind("info");
    } catch (error) {
      setMessage((error as Error).message);
      setMessageKind("error");
    }
  }

  /** Featured video → prompt template + one reference frame (no copying). */
  function applyCuratedVideo(video: CuratedVideo) {
    setComposerTab("AI Video");
    writePromptAt(`${view}:AI Video`, video.prompt.slice(0, WORKSPACE_PROMPT_MAX_LENGTH));
    // Same model resolution as the composer so the frame count respects the
    // reference limit the customer actually sees.
    const effectiveModel = homeComposerVideoOptions(catalog, composerModel, composerAspect, composerDuration, composerResolution).model;
    const frameLimit = effectiveModel?.referenceImageMax ?? 4;
    const frames = (video.frames?.length ? video.frames : [video.cover]).slice(0, Math.max(frameLimit, 0));
    if (frames.length) setVideoReferenceUrls(frames);
    setActiveCuratedTitle(video.title);
    setMessage(`Loaded “${video.title}” as a prompt template${frames.length > 1 ? ` with ${frames.length} reference frames` : ""}. Adjust it to your product, then generate.`);
    setMessageKind("info");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function fillQuickStart(item: NonNullable<WorkspaceCatalog["quickStarts"]>[number]) {
    const suggestion = item.label.trim();
    setQuickStartSceneId(item.sceneId);
    setComposerTab("AI Video Agent");
    writePromptAt(`${view}:AI Video Agent`, `Use “${suggestion}” as the direction for a video featuring my product. Keep product details accurate and based on confirmed facts, then end with a clear call to action.`);
    if (item.aspect) setComposerAspect(item.aspect);
    if (item.duration) setComposerDuration(item.duration);
    window.requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[aria-label="Describe your video idea"]')?.focus());
  }

  async function generateImage() {
    if (!customer) { window.location.assign(currentLoginHref()); return; }
    setBusy(true); setMessage(""); setMessageKind("info"); setImageGenerationError(null);
    try {
      const quoted = await request<{ quote: ActionQuote }>("/images/quote", { method: "POST", body: JSON.stringify(imageInput) });
      if (!quoted.quote.available) throw new Error(humanError(quoted.quote.reason));
      if (!imageQuote?.available || imageQuote.credits !== quoted.quote.credits) {
        const note = `The current price is ${creditLabel(quoted.quote.credits)}. Review it and click Generate again.`;
        setImageQuote(quoted.quote); setMessage(note); setImageGenerationError(note); return;
      }
      const result = await request<{ job: ImageResult["jobs"][number]; customerBalance?: number }>("/images", { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ ...imageInput, quoteToken: quoted.quote.quoteToken }) });
      setImageResults((current) => ({ ...current, jobs: [result.job, ...current.jobs.filter((job) => job.id !== result.job.id)] }));
      if (result.customerBalance != null) setBalance(result.customerBalance);
    } catch (error) {
      const reason = (error as Error).message;
      setMessage(reason); setMessageKind("error"); setImageGenerationError(reason);
    } finally { setBusy(false); }
  }

  function importProducts(assets: ImportedProductAsset[], title?: string, brief?: ConfirmedProductBrief) {
    if (!assets.length) return;
    if (brief) setConfirmedProductBriefs((items) => [...items, brief].slice(-10));
    if (task && scene) {
      const field = scene.sections.flatMap((section) => section.fields).find((field) => field.type === "images" && field.refKind === "product");
      if (brief) pendingProductBrief.current = { taskId: task.taskId, payload: brief };
      editTask((current) => {
        const existing = field ? (current.input.images[field.id] ?? []) : [];
        const selected = [...existing, ...assets.map((asset) => asset.previewUrl)].slice(0, field?.max ?? 4);
        return {
          ...current,
          ...(title ? { title: title.slice(0, 120) } : {}),
          ...(brief ? { productBrief: taskProductBriefSnapshot(brief) } : {}),
          ...(field ? { input: { ...current.input, images: { ...current.input.images, [field.id]: selected } } } : {}),
        };
      });
    } else if (view === "images" || (view === "home" && composerTab === "AI Image")) {
      setImageInput((current) => ({ ...current, assetUrls: [...current.assetUrls, ...assets.map((asset) => asset.previewUrl)].slice(0, catalog?.imageReferenceMax ?? 4) }));
    } else {
      // Confirming a preview REPLACES the previous product selection: the
      // composer works on one product at a time and the library keeps the
      // history, so a fresh confirm overwrites instead of accumulating.
      // Every selected photo is kept; the first one carries the product brief.
      setComposerProducts(assets.map((asset, index) => (index === 0 && brief ? { ...asset, confirmedBrief: brief } : asset)));
      if (selectedSceneId || view === "product" || view === "videoLink") setDraftReferenceUrls(assets.map((asset) => asset.previewUrl));
      // The compact Home composer takes the imported product photos straight
      // into its reference row so a pasted link is immediately usable. Respect
      // the selected model's reference limit instead of the legacy 4-photo cap.
      if (!selectedSceneId && composerTab === "AI Video") {
        const importedUrls = assets.map((asset) => asset.previewUrl);
        const limit = composerVideoReferenceLimit();
        setVideoReferenceUrls((current) => [
          ...importedUrls,
          ...current.filter((url) => !importedUrls.includes(url))
        ].slice(0, limit));
      }
      if (title) setComposerTitle(title.slice(0, 120));
      if (brief) {
        const importedPrompt = importedProductPromptText(brief);
        if (importedPrompt) setPrompt((current) => mergeImportedProductPrompt(current, importedPrompt, WORKSPACE_PROMPT_MAX_LENGTH));
      }
    }
    setModal(null);
    if (customerId) void fetchProductImports();
  }

  function importProduct(asset: ImportedProductAsset, title?: string, brief?: ConfirmedProductBrief) {
    importProducts([asset], title, brief);
  }

  /** 产品链接历史：点击一条记录，把它回填成当前创建表单的产品。 */
  function backfillProductImport(record: ProductImportRecord) {
    if (!record.previewUrl) { setMessage("This product's photo is no longer available. Import the link again."); return; }
    let brief: ConfirmedProductBrief | undefined;
    try { brief = confirmedBriefFromSnapshot(record.brief as ProductBriefSnapshotLike); } catch { brief = undefined; }
    // Restore every photo that was imported with this link. History rows written
    // before the photo list existed fall back to the stored cover image.
    const restoredUrls = brief?.importedAssetUrls?.length ? brief.importedAssetUrls : [record.previewUrl];
    const restored: ComposerProduct[] = restoredUrls.map((url, index) => ({
      id: index === 0 ? record.assetId : `${record.id}-${index}`,
      previewUrl: url,
      ...(record.title ? { label: record.title } : {}),
      ...(index === 0 && brief ? { confirmedBrief: brief } : {}),
    }));
    // Backfilling from the library also replaces the current selection.
    setComposerProducts(restored);
    setDraftReferenceUrls(restoredUrls);
    if (record.title) setComposerTitle(record.title.slice(0, 120));
    if (brief && composerTab !== "AI Image" && view !== "images") {
      const importedPrompt = importedProductPromptText(brief);
      if (importedPrompt) setPrompt((current) => mergeImportedProductPrompt(current, importedPrompt, WORKSPACE_PROMPT_MAX_LENGTH));
    }
    setMessage("");
    window.requestAnimationFrame(() => document.querySelector("section[aria-label='Create your video']")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  /** 产品链接历史：从库里移除一条记录（软删除）。 */
  async function deleteProductImport(importId: string) {
    if (!customerId) return;
    try {
      const response = await customerFetch(siteId, `/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customerId)}/product-imports/${encodeURIComponent(importId)}`, {
        method: "DELETE",
        credentials: "same-origin",
        cache: "no-store",
        headers: { ...customerJsonHeaders(siteId), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}) }
      });
      if (response.ok) setProductImports((items) => items.filter((item) => item.id !== importId));
      else setMessage("Could not remove this product. Try again.");
    } catch { setMessage("Could not remove this product. Try again."); }
  }

  function importedBriefNotice() {
    const brief = confirmedProductBriefs[confirmedProductBriefs.length - 1];
    const savedBrief = task?.productBrief;
    if (!brief && !savedBrief) return null;
    const title = brief?.title?.value ?? savedBrief?.title?.value;
    const description = brief?.description?.value ?? savedBrief?.description?.value;
    const priceAmount = brief?.possiblePrice?.value.amount ?? savedBrief?.possiblePrice?.amount;
    const priceCurrency = brief?.possiblePrice?.value.currency ?? savedBrief?.possiblePrice?.currency;
    const priceSourceLabel = brief?.possiblePrice?.sourceLabel ?? savedBrief?.possiblePrice?.sourceLabel;
    const sourceUrl = brief?.fetchedPageUrl ?? savedBrief?.fetchedPageUrl;
    return <div className={styles.notice} role="status">
      <strong>Product page details saved for review.</strong>
      {title && <p><span>Product name: </span>{title}</p>}
      {description && <p>{description}</p>}
      {priceAmount && <p><span>Possible price · unconfirmed: </span><span>{priceCurrency ? `${priceCurrency} ` : ""}</span><span>{priceAmount}</span>{priceSourceLabel && <><span> · from </span><span>{priceSourceLabel}</span></>}<span>.</span></p>}
      {sourceUrl && <p><span>Source: </span><a href={sourceUrl} target="_blank" rel="noreferrer">{sourceUrl}</a></p>}
    </div>;
  }

  async function uploadProduct(file: File | undefined) {
    if (!file) return;
    setBusy(true); setMessage("");
    try { importProduct(await uploadAsset(file)); }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }

  function updateInput(update: (input: TaskInput) => TaskInput) {
    editTask((current) => ({ ...current, input: update(current.input) }));
  }
  function editShot(shotId: string, patch: Partial<StoryboardShot>) {
    editTask((current) => ({ ...current, storyboard: current.storyboard ? { ...current.storyboard, source: "user_edited", shots: current.storyboard.shots.map((shot) => shot.shotId === shotId ? { ...shot, ...patch } : shot) } : undefined }));
  }
  function reorderShot(shotId: string, direction: -1 | 1) {
    editTask((current) => {
      if (!current.storyboard) return current;
      const shots = [...current.storyboard.shots]; const from = shots.findIndex((item) => item.shotId === shotId); const to = from + direction;
      if (to < 0 || to >= shots.length) return current;
      [shots[from], shots[to]] = [shots[to], shots[from]];
      let start = 0;
      return { ...current, storyboard: { ...current.storyboard, source: "user_edited", shots: shots.map((shot) => { const updated = { ...shot, start, end: start + shot.duration }; start += shot.duration; return updated; }) } };
    });
  }

  async function logout() {
    try { await persist(); } catch { return; }
    setBusy(true);
    try {
      const response = await customerFetch(siteId, logoutPath ?? `/api/sites/${siteId}/auth/logout`, { method: "POST", credentials: "same-origin", headers: customerJsonHeaders(siteId) });
      if (!response.ok) throw new Error("Couldn't sign out. Please try again.");
      window.location.assign(loginHref);
    } catch (error) { setMessage((error as Error).message); setBusy(false); }
  }

  // $1 first-video offer checkout: eligibility is re-validated server-side and
  // Stripe returns to /app/create/starter-offer, where the state refetch runs.
  async function claimStarterOffer() {
    if (!customer) { window.location.assign(currentLoginHref()); return; }
    setStarterOfferClaiming(true);
    setMessage("");
    try {
      const response = await customerFetch(siteId, `/api/sites/${encodeURIComponent(siteId)}/checkout/subscription`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json", ...customerJsonHeaders(siteId), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}) },
        body: JSON.stringify({ customerId: customer.id, priceId: starterOffer?.priceId ?? undefined })
      });
      const result = await response.json().catch(() => ({})) as { checkoutUrl?: string; error?: string; message?: string };
      if (!response.ok || !result.checkoutUrl) throw new Error(result.message || humanError(result.error) || "We couldn't start the $1 checkout. Please try again.");
      window.location.assign(result.checkoutUrl);
    } catch (error) {
      setMessage((error as Error).message);
      setStarterOfferClaiming(false);
    }
  }

  const moduleIcons = { ...workspaceModuleIcons, batch: Layers3, multi: Layers3, home: Home, tools: Layers3, library: Library, assets: Images, presenters: UserRound, inspirations: Lightbulb, analytics: Clapperboard, teams: UserRound, developer: LockKeyhole, twin: WandSparkles, clone: FileVideo, chat: MessageSquare, subtitles: Captions, starterOffer: Gift };
  // The First Video Offer page is readable without an account: guests get the
  // same offer copy with a log-in CTA, so the entry is visible for them too.
  // Signed-in customers only keep the entry while they can buy or use the
  // offer; once consumed (or for existing customers) it disappears. An eligible
  // state without a purchasable price means Stripe isn't wired up yet, so the
  // entry stays hidden instead of showing a claim button that cannot check out.
  const guestStarterOffer = !customer;
  // Guests have no account state to read, so the page renders the offer copy
  // with a log-in CTA instead of the customer's eligibility result.
  const starterOfferView: StarterOfferState | undefined = customer
    ? starterOffer ?? undefined
    : { state: "eligible", priceId: "login-required", freeCredits: undefined };
  const starterPricingHref = `${basePath}/pricing`;
  const starterOfferNavVisible = guestStarterOffer || (starterOffer?.state === "eligible" && Boolean(starterOffer?.priceId)) || starterOffer?.state === "purchased";
  const renderNavLink = (item: (typeof WORKSPACE_MODULES)[number]) => {
    const Icon = moduleIcons[item.id as keyof typeof moduleIcons];
    return <a key={item.id} href={workspaceViewHref(basePath, item.id)} className={`${styles.navitem} ${view === item.id || ((view === "agent" || view === "video") && item.id === "home") ? styles.active : ""}`} title={item.summary} aria-current={view === item.id || ((view === "agent" || view === "video") && item.id === "home") ? "page" : undefined} aria-disabled={busy} onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault(); if (!busy) void navigate(item.id);
    }}><Icon size={21} strokeWidth={1.8} /><span>{item.title}</span>{item.status && <small className={`${styles.planned} ${item.status === "simulation" ? styles.simulation : ""}`}>{item.status === "simulation" ? "Simulation" : "Planned"}</small>}</a>;
  };
  // Every module renders in the sidebar permanently: the owner asked for one
  // click instead of a collapsible "All features" drawer.
  const groupModules = (group: "main" | "characters" | "explore") => (WORKSPACE_NAV_GROUPS.find((entry) => entry.id === group)?.views ?? [])
    .map((id) => WORKSPACE_MODULES.find((item) => item.id === id))
    .filter((item): item is (typeof WORKSPACE_MODULES)[number] => Boolean(item))
    .filter((item) => item.id !== "starterOffer" || starterOfferNavVisible);
  const navGroups = WORKSPACE_NAV_GROUPS.map((group) => ({ ...group, items: groupModules(group.id) }));
  const mobilePrimaryTabs = (["home", "multi", "library", "assets"] as const)
    .map((id) => WORKSPACE_MODULES.find((item) => item.id === id))
    .filter((item): item is (typeof WORKSPACE_MODULES)[number] => Boolean(item));
  const isMobileTabActive = (id: WorkspaceView) => view === id || ((view === "agent" || view === "video") && id === "home");
  const sceneOptions = (catalog?.scenes ?? []).map((item) => ({ value: item.id, label: item.name }));
  const editorModelOptions = (() => {
    const models = catalog?.models ?? [];
    if (catalog?.familyPickerEnabled && (catalog.families?.length ?? 0)) {
      // One entry per family; the value is the channel this family resolves to
      // for the current specs, so the picker never shows four raw labels of the
      // same family.
      return catalog.families!.map((family) => {
        const channel = resolveFamilyChannel(models, family, { aspect: composerAspect, duration: composerDuration, resolution: composerResolution }, composerModel) ?? family.channels[0];
        return { value: channel, label: family.displayName, disabled: !family.available || Boolean(scene?.needsActor && !family.nativeSpeech) };
      });
    }
    const displayLabels = models.map((model) => displayModel(model.model));
    const labelCounts = displayLabels.reduce((counts, label) => counts.set(label, (counts.get(label) ?? 0) + 1), new Map<string, number>());
    return models.map((model, index) => ({
      value: model.id,
      label: (labelCounts.get(displayLabels[index]) ?? 0) > 1 ? model.label : displayLabels[index],
      disabled: !model.available || Boolean(scene?.needsActor && !model.nativeSpeech)
    }));
  })();
  const selectEditorModel = (value: string) => {
    const family = catalog?.familyPickerEnabled ? familyForChannel(catalog.families, value) : undefined;
    const resolved = family ? resolveFamilyChannel(catalog!.models, family, { aspect: composerAspect, duration: composerDuration, resolution: composerResolution }, value) : undefined;
    setComposerModel(resolved ?? value);
  };
  const editorStyleOptions = (scene?.styleOptions ?? []).map((item) => ({ value: item.value, label: item.label }));
  const editorLanguageOptions = (catalog?.languages ?? []).map((item) => ({ value: item.value, label: item.label }));
  // Default the composer to the published pricing channel (Wan 2.6 1080p):
  // it matches the 15s=20cr rate card on the pricing page and is the channel
  // the $1 starter offer grants 20 credits at purchase; videos use normal pricing.
  // Catalog order follows provider priority, which currently surfaces a
  // 30cr/15s row first.
  const FIRST_VIDEO_CHANNEL_MODEL_ID = "aiprov_aivideosugc_wan1080";
  const activeModel = catalog?.models.find((model) => model.available && model.id === FIRST_VIDEO_CHANNEL_MODEL_ID)
    ?? catalog?.models.find((model) => model.available)
    ?? catalog?.models[0];
  const selectedModel = catalog?.models.find((model) => model.id === (task?.input.modelId || composerModel)) ?? activeModel;
  // Storyboard editor options follow the selected channel, so the parameter set
  // and the credit label always match what the platform configured for it.
  const editorModel = catalog?.models.find((model) => model.id === (task?.input.modelId || activeModel?.id)) ?? activeModel;
  // Per-second channels sell any whole second inside their vendor window; tier
  // channels walk their published tier list in the same stepper. The editor and
  // the composer footer both follow the channel that is actually selected.
  const editorDurationRange = editorModel?.durationMode === "range"
    ? { min: editorModel.minDuration, max: editorModel.maxDuration }
    : undefined;
  const composerSelectedModel = catalog?.models.find((model) => model.id === (composerModel || activeModel?.id)) ?? activeModel;
  const composerDurationRange = composerSelectedModel?.durationMode === "range"
    ? { min: composerSelectedModel.minDuration, max: composerSelectedModel.maxDuration }
    : undefined;
  const durationTiersFor = (model: typeof editorModel) => [...new Set((catalog?.durations ?? [])
    .filter((item) => !model || model.durations.includes(item.value))
    .map((item) => item.value))].sort((left, right) => left - right);
  const editorDurationTiers = durationTiersFor(editorModel);
  const composerDurationTiers = durationTiersFor(composerSelectedModel);
  const editorAspectOptions = (catalog?.aspects ?? [])
    .filter((item) => !editorModel || editorModel.aspects.includes(item))
    .map((item) => ({ value: item, label: item }));
  const composerModelResolutions = (catalog?.models.find((model) => model.id === composerModel) ?? activeModel)?.resolutions ?? [];

  // ---- AI Multi cast -------------------------------------------------------
  const castActorEntries = multiCastIds
    .map((id) => {
      const actor = (catalog?.actors ?? []).find((entry) => entry.actorId === id);
      const look = actor ? resolveActorLook(actor, multiCastLookIds[id]) ?? actorDefaultLook(actor) : undefined;
      return actor && look ? { actor, look } : null;
    })
    .filter((entry): entry is { actor: ActorAsset; look: ActorLook } => Boolean(entry));
  const castActors = castActorEntries.map(({ actor }) => actor);
  const multiReferenceMax = (catalog?.models.find((model) => model.id === composerModel) ?? activeModel)?.referenceImageMax ?? 4;
  const multiProductImages = videoReferenceUrls.filter((url) => !castActorEntries.some(({ look }) => look.imageUrl === url || look.portraitFallbackUrl === url)).length;
  // Actors occupy reference slots too (their portrait is attached), so the
  // remaining budget is the model limit minus actors minus product photos.
  const multiCapacity = multiReferenceMax - castActorEntries.length - multiProductImages;
  const addCastActor = (actorId: string, look?: ActorLook | null) => {
    if (multiCastIds.includes(actorId)) return;
    if (multiCapacity <= 0) return;
    const actor = catalog?.actors.find((entry) => entry.actorId === actorId);
    const selectedLook = actor ? resolveActorLook(actor, look?.lookId) ?? actorDefaultLook(actor) : undefined;
    setMultiCastIds((current) => [...current, actorId]);
    if (selectedLook) {
      setMultiCastLookIds((current) => ({ ...current, [actorId]: selectedLook.lookId }));
      setVideoReferenceUrls((current) => current.includes(selectedLook.imageUrl) ? current : [...current, selectedLook.imageUrl]);
    }
    if (!composerActorId) {
      setComposerActorId(actorId);
      setComposerActorLookId(selectedLook && !selectedLook.isDefault ? selectedLook.lookId : "");
    }
  };
  const removeCastActor = (actorId: string) => {
    const actor = catalog?.actors.find((entry) => entry.actorId === actorId);
    const look = actor ? resolveActorLook(actor, multiCastLookIds[actorId]) ?? actorDefaultLook(actor) : undefined;
    setMultiCastIds((current) => current.filter((id) => id !== actorId));
    setMultiCastLookIds((current) => { const next = { ...current }; delete next[actorId]; return next; });
    if (look) setVideoReferenceUrls((current) => current.filter((url) => url !== look.imageUrl && url !== look.portraitFallbackUrl));
    setComposerActorId((current) => current === actorId ? "" : current);
    if (composerActorId === actorId) setComposerActorLookId("");
  };
  const durationCapability = catalog?.durations.find((duration) => duration.value === task?.input.options.duration);
  const batchScene = catalog?.scenes.find((item) => item.id === batchSceneId) ?? catalog?.scenes[0];
  const actorSpeechSupported = !scene?.needsActor || Boolean(selectedModel?.nativeSpeech);
  const canGenerate = !task?.sourceAnalysis?.synthetic && Boolean(durationCapability?.generationAvailable && selectedModel?.available && actorSpeechSupported);
  const canBrowseTemplates = presenterStudioEnabled && Boolean(initialTemplateGallery?.options.length) && !task && ["home", "video", "images", "agent"].includes(view);
  const templateHandoffConsumed = useRef(false);
  useEffect(() => {
    if (!canBrowseTemplates || templateHandoffConsumed.current) return;
    const url = new URL(window.location.href);
    const staticParams = staticCreateSearchFromPath(window.location.pathname);
    if (staticParams) staticParams.forEach((value, key) => { if (!url.searchParams.has(key)) url.searchParams.set(key, value); });
    if (url.searchParams.get("templates") !== "1" && !initialHandoff?.templates) return;
    templateHandoffConsumed.current = true;
    const handoff = initialHandoff?.templates ? initialHandoff : workspaceHandoffFromSearchParams(url.searchParams);
    if (handoff.kind && initialTemplateGallery?.options.some((item) => item.kind === handoff.kind) && handoff.kind !== templateModuleKind) {
      // The gallery follows the module, so a handoff for the other module
      // opens that module instead of mixing both template kinds.
      if (handoff.kind === "photo") { setView("images"); setComposerTab("AI Image"); }
      else { setView("video"); setComposerTab("AI Video"); }
      setTemplateCategoryFilter("all");
    } else if (handoff.category && initialTemplateGallery?.categories.some((item) => item.id === handoff.category)) {
      setTemplateCategoryFilter(handoff.category);
    }
    setModal("templates");
    url.searchParams.delete("templates");
    window.history.replaceState(window.history.state, "", url);
  }, [canBrowseTemplates, initialTemplateGallery, initialHandoff, templateModuleKind]);
  // The gallery is scoped to the module: the image workspace only offers
  // photo templates and the video workspaces only offer video templates.
  const templateCategories = (initialTemplateGallery?.categories ?? []).filter((category) => category.id === templateModuleKind);
  const visibleTemplates = (initialTemplateGallery?.options ?? []).filter((item) => {
    if (item.kind !== templateModuleKind) return false;
    if (templateCategoryFilter !== "all" && !item.categoryIds.includes(templateCategoryFilter)) return false;
    const query = templateSearch.trim().toLocaleLowerCase();
    return !query || item.title.toLocaleLowerCase().includes(query) || item.prompt.toLocaleLowerCase().includes(query);
  });
  useEffect(() => {
    if (templateCategoryFilter !== "all" && !templateCategories.some((category) => category.id === templateCategoryFilter)) {
      setTemplateCategoryFilter("all");
    }
  }, [templateCategories, templateCategoryFilter]);

  // The library list and the reference reel above it share one filtered set,
  // so a reel frame always belongs to a card that is visible right below.
  // Buckets match what each card badge shows: failed cards surface their error
  // notice, in-progress cards are actively generating, completed cards have a
  // final video, and cancelled cards only appear under "All videos".
  const libraryCardBucket = (item: WorkspaceTask): "active" | "failed" | "completed" | "cancelled" => {
    const view = deriveTaskStatus(item);
    if (view.status === "completed") return "completed";
    if (view.status === "cancelled") return "cancelled";
    if (view.status === "failed") return "failed";
    return "active";
  };
  const libraryItems = tasks.filter((item) => {
    if (libraryFilter === "all") return true;
    const bucket = libraryCardBucket(item);
    return bucket === (libraryFilter === "draft" ? "active" : libraryFilter);
  });
  const selectedDownloadable = libraryItems.filter((item) => selectedTaskIds.includes(item.taskId) && Boolean(item.video?.finalUrl));
  const selectedDownloadableCount = selectedDownloadable.length;
  const downloadSelectedTasks = useCallback(() => {
    for (const item of selectedDownloadable) {
      const url = item.video?.finalUrl;
      if (!url) continue;
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${(item.title || "video").replace(/[\/:*?"<>|]+/g, "-").slice(0, 80)}.mp4`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    }
  }, [selectedDownloadable]);

  // Newest first is the server order; "Oldest" reverses the page for review.
  const sortedLibraryItems = librarySort === "oldest" ? [...libraryItems].reverse() : libraryItems;
  // Only cards present on this page count: a stale id can never be deleted.
  const selectedTaskIdSet = new Set(selectedTaskIds);
  const selectedLibraryCount = tasks.filter((item) => selectedTaskIdSet.has(item.taskId)).length;
  const selectionHasInFlight = tasks.some((item) => selectedTaskIdSet.has(item.taskId) && taskStatusInFlight(deriveTaskStatus(item)));
  const curatedTags = Array.from(new Set(curatedVideos.flatMap((video) => video.tags))).slice(0, 8);
  const libraryMedia = new Map(libraryItems.map((item) => [item.taskId, taskMedia(item, catalog?.scenes.find((entry) => entry.id === item.sceneId))]));
  const libraryReelItems: LibraryReelItem[] = libraryItems.flatMap((item) => {
    const media = libraryMedia.get(item.taskId) ?? [];
    const images = media.filter((entry) => entry.kind === "image");
    return images.map((entry, index) => ({
      id: `${item.taskId}:${index}:${entry.url}`,
      taskId: item.taskId,
      title: item.title,
      url: entry.url,
      label: entry.label,
      count: images.length
    }));
  }).slice(0, 18);

  const isComposerView = view === "home" || view === "agent" || view === "video" || view === "images" || view === "multi";
  const optimizerUiMedium: "video" | "image" = composerTab === "AI Image" ? "image" : "video";
  const optimizerUiPrompt = optimizerUiMedium === "image" ? imageInput.prompt : prompt;
  const savedOptimizerConversations = optimizerHistoryStore[optimizerUiMedium];
  const hasInMemoryOptimizerResult = promptOptimizer?.medium === optimizerUiMedium && Boolean(promptOptimizer.batches?.length);
  const hasOptimizationResult = savedOptimizerConversations.length > 0 || hasInMemoryOptimizerResult;
  const optimizerHistoryCount = savedOptimizerConversations.length || (hasInMemoryOptimizerResult ? 1 : 0);
  const optimizationResultMatchesPrompt = !promptOptimizing && hasOptimizationResult && Boolean(optimizerUiPrompt.trim()) && Boolean(findOptimizerResultMatch(optimizerUiMedium, optimizerUiPrompt));
  const optimizerHistoryProps = {
    onViewLastOptimization: () => openLatestOptimizerResult(optimizerUiMedium),
    hasOptimizationResult,
    optimizationResultMatchesPrompt,
    optimizationHistoryCount: optimizerHistoryCount
  };
  // Keep text beside icons/conditional children in host elements: browser
  // translation replaces bare Text nodes that React would otherwise remove.
  return <div className={`${styles.workspace} ${collapsed ? styles.collapsed : ""} ${mobileOpen ? styles.mobileOpen : ""} ${dark ? styles.dark : ""} ${isComposerView ? styles.mobileComposerView : ""}`} translate="yes">
    <WorkspaceEntryBehavior />
    {mobileOpen && <button className={styles.closeOverlay} onClick={() => setMobileOpen(false)} aria-label="Close navigation" />}
    {/* Browser translation can change aria-label before React hydrates; keep the
        real text while suppressing the resulting attribute-only mismatch. */}
    <aside className={styles.sidebar} aria-label="Workspace navigation" suppressHydrationWarning>
      <a className={styles.brand} href={basePath || "/"} aria-label="AIVideosUGC storefront"><WorkspaceBrandLogo /><span>AIVideosUGC</span></a>
      <button type="button" className={styles.drawerClose} onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={20} aria-hidden="true" /></button>
      <div className={styles.navScroll}>
        {navGroups.map((group) => group.items.length ? <div key={group.id}>
          {group.title ? <><div className={styles.navdivider} /><div className={styles.navlabel}>{group.title}</div></> : null}
          {group.items.map(renderNavLink)}
        </div> : null)}
      </div>
      <div className={styles.navfooter}>{customer && <button type="button" className={`${styles.navitem} ${view === "account" ? styles.active : ""}`} aria-current={view === "account" ? "page" : undefined} onClick={() => openAccount("overview")}><UserRound size={22} strokeWidth={1.8} /><span>My account</span></button>}<button className={styles.navitem} onClick={() => setModal("support")}><Headphones size={22} strokeWidth={1.8} /><span>Support</span></button></div>
    </aside>
    <div className={styles.body}>
      <header className={styles.toolbar}>
        <div className={styles.toolbarLeft}><button className={`${styles.iconButton} ${styles.mobileMenu}`} onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={23} /></button><button className={`${styles.iconButton} ${styles.desktopMenu}`} onClick={() => { if (window.innerWidth <= 760) setMobileOpen(true); else setCollapsed(!collapsed); }} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}><PanelLeftClose size={23} /></button><button className={styles.pillButton} onClick={() => setModal("guide")}><Play size={15} fill="currentColor" /><span>Watch Tutorial</span></button>{canBrowseTemplates && <button type="button" className={`${styles.button} ${styles.primary} ${styles.templateToolbarButton}`} onClick={() => setModal("templates")} aria-label="Choose a template"><Clapperboard size={15} /><span>Choose template</span></button>}</div>
        <div className={styles.toolbarRight}>{balance != null && <span className={styles.balance}><span>{balance.toLocaleString()}</span><span>{balance === 1 ? " credit" : " credits"}</span></span>}<button className={`${styles.button} ${styles.primary}`} onClick={() => setModal("support")} aria-label="Book a Call"><PhoneCall size={16} /><span className={styles.toolbarCallLabel}>Book a Call</span></button><button className={styles.iconButton} onClick={() => setDark(!dark)} aria-label={dark ? "Use light theme" : "Use dark theme"}>{dark ? <Moon size={21} /> : <Sun size={21} />}</button>{customer ? <CustomerAccountMenu accountHref={workspaceAccountHref} creditsHref={`${workspaceAccountHref}#account-credits`} customer={{ balance: { available: balance ?? customer.balance }, email: customer.email, name: customer.name }} onNavigate={(href) => {
          if (!href.startsWith(workspaceAccountHref)) return false;
          const hash = href.includes("#") ? href.slice(href.indexOf("#")) : "";
          openAccount(hash ? accountSectionFromHash(hash) : "overview");
          return true;
        }} onSignOut={logout} receiptsHref={`${workspaceAccountHref}#account-purchases`} siteId={siteId} surface="workspace" tone={dark ? "dark" : "light"} /> : <a className={styles.button} href={loginHref} onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          if (["home", "video", "images", "agent", "batch"].includes(view)) continueToLoginWithDraft();
          else window.location.assign(currentLoginHref());
        }}>Log In</a>}</div>
      </header>
      <main className={`${styles.main} ${view === "home" || view === "agent" || view === "video" || view === "images" ? styles.composerMain : ""} ${view === "actors" && presenterStudioEnabled ? styles.creatorMain : ""} ${view === "subtitles" ? styles.studioMain : ""} ${view === "chat" ? styles.chatMain : ""}`}>
        {message && <div className={`${styles.notice} ${messageKind === "error" ? styles.error : ""}`} role="alert"><span>{message}</span>{messageAction && <button className={styles.linkButton} onClick={() => { setMessageAction(false); viewLibraryRecord(inlineRun?.taskId ?? tasks[0]?.taskId); }}><span>View in Library </span><ArrowRight size={14} /></button>}{saveStatus.startsWith("Not saved") && <button className={styles.linkButton} onClick={() => void persist().catch(() => {})}>Retry saving</button>}<button className={styles.iconButton} onClick={() => { setMessage(""); setMessageAction(false); }} aria-label="Dismiss message"><X size={15} /></button></div>}
        {inlineRun && <section className={`${styles.panel} ${styles.inlineRun} ${inlineRun.state === "failed" ? styles.inlineRunFailed : ""}`} aria-live="polite">
          <h2>{inlineRun.state === "ready" ? "Your video is ready" : inlineRun.state === "failed" ? "Generation stopped" : "Generating your video"}</h2>
          <p className={styles.help} style={{ margin: "4px 0 0" }}>{inlineRun.title} · {inlineRun.status}</p>
          <div className={styles.footerActions}>
            {inlineRun.state === "ready" && inlineRun.videoUrl && <a className={`${styles.button} ${styles.primary}`} href={inlineRun.videoUrl} download><Download size={16} /><span>Download video</span></a>}
            {inlineRun.state === "failed" && inlineRun.taskId && <button className={`${styles.button} ${styles.primary}`} onClick={() => void restoreInlineRunInputs(inlineRun.taskId)}><RotateCcw size={16} /><span>Try again</span></button>}
            {inlineRun.state === "running" && inlineRun.soft && <button className={styles.button} onClick={() => void recheckInlineRun(inlineRun.taskId)}><RotateCcw size={16} /><span>Check progress</span></button>}
            <button className={styles.linkButton} onClick={() => { const taskId = inlineRun.taskId; setInlineRun(null); viewLibraryRecord(taskId); }}><span>Open Library </span><ArrowRight size={15} /></button>
          </div>
        </section>}
        {batchNotice && <div className={styles.notice} role="status"><span>{batchNotice}</span><button className={styles.iconButton} onClick={() => setBatchNotice("")} aria-label="Dismiss batch result"><X size={15} /></button></div>}
        {subtitleJob && view !== "subtitles" && (
          <div className={styles.subtitleJobPill} role="status">
            <Loader2 size={14} className={styles.spin} aria-hidden />
            <span>{subtitleOpLabel(subtitleJob.opId)} for “{subtitleJob.taskTitle}” · {subtitleElapsed}s — you can keep working meanwhile.</span>
            <button type="button" onClick={() => void navigate("subtitles")}>Open Subtitle Studio <ArrowRight size={13} /></button>
          </div>
        )}
        {((view === "home" || view === "video" || view === "images" || view === "agent") && (task ? task.sourceTemplate : activePreset)) && renderTemplate((task ? task.sourceTemplate : activePreset)!)}
        {view === "home" && <>
          <div className={styles.greeting}><h1>{customer?.name ? `Hello, ${customer.name.split(" ")[0]}` : "Good Evening"}</h1><p><span>Let’s turn your ideas into video </span><Sparkles size={20} /></p></div>
          <HomeComposer
            tab={composerTab} onTabChange={setComposerTab} prompt={prompt} onPromptChange={handleComposerPrompt}
            catalog={catalog} actors={catalog?.actors ?? []} modelId={composerModel} onModelChange={setComposerModel}
            aspect={composerAspect} onAspectChange={setComposerAspect} duration={composerDuration} onDurationChange={setComposerDuration}
            resolution={composerResolution} onResolutionChange={setComposerResolution} creditsNote={composerCreditsNote}
            videoReferenceUrls={videoReferenceUrls} onVideoReferenceUpload={(file) => void uploadVideoReference(file)}
            onVideoReferenceMove={(from, to) => setVideoReferenceUrls((current) => moveItem(current, from, to))}
            videoReferenceFiles={videoReferenceFiles} onVideoFileUpload={(file) => void uploadReferenceFile(file, "video")} onVideoFileRemove={(index) => setVideoReferenceFiles((current) => current.filter((_, i) => i !== index))} onVideoFileMove={(from, to) => setVideoReferenceFiles((current) => moveItem(current, from, to))}
            audioReferenceFiles={audioReferenceFiles} onAudioFileUpload={(file) => void uploadReferenceFile(file, "audio")} onAudioFileRemove={(index) => setAudioReferenceFiles((current) => current.filter((_, i) => i !== index))} onAudioFileMove={(from, to) => setAudioReferenceFiles((current) => moveItem(current, from, to))}
            onVideoReferenceRemove={(index) => setVideoReferenceUrls((current) => current.filter((_, position) => position !== index))}
            imageInput={imageInput} onImageInputChange={setImageInput} onImageReferenceUpload={(file) => void uploadImageReference(file)}
            onImageReferenceRemove={(index) => setImageInput((current) => ({ ...current, assetUrls: current.assetUrls.filter((_, position) => position !== index) }))} onImageReferenceMove={(from, to) => setImageInput((current) => ({ ...current, assetUrls: moveItem(current.assetUrls, from, to) }))}
            siteId={siteId} customerId={customer?.id} pendingReferences={pendingReferences} onAddImageReferenceUrl={addComposerReferenceUrl} onOpenRecreate={curatedVideos.length ? () => setModal("recreate") : undefined} onOpenSkills={promptSkills.length ? () => setModal("skills") : undefined} recreateLabel={activeCuratedTitle} onClearRecreate={() => setActiveCuratedTitle("")} skillLabel={promptSkills.find((skill) => skill.slug === composerSkillSlug)?.title} onClearSkill={() => setComposerSkillSlug("")} csrfToken={csrfToken}
            presenterId={composerActorId} presenter={catalog?.actors.find((actor) => actor.actorId === composerActorId) ?? null} presenterLookId={composerActorLookId} onPresenterChange={setComposerActor} onImportUrl={() => setModal("product")} onContinue={continueHomeComposer} onLogin={() => continueToLoginWithDraft()} disabled={working} canUpload={Boolean(customer)} loginHref={loginHref}
            videoTypeId={composerVideoType} onVideoTypeChange={(value) => { const normalized = normalizeWan30VideoTypeId(value) ?? "general_product"; setComposerVideoType(normalized); setComposerSkillSlug(normalizePromptStyleSlug(normalized) || "higgsfield-ugc-review-local"); }}
            promptSkills={promptSkills} promptSkillSlug={composerSkillSlug} onPromptSkillChange={(slug) => { const normalized = normalizePromptStyleSlug(slug) || "higgsfield-ugc-review-local"; setComposerSkillSlug(normalized); setComposerVideoType(normalized); }} promptOperationSlug={composerOperationSlug} onPromptOperationChange={handlePromptOperationChange} imageAdWorkflowSlug={imageAdWorkflowSlug} onImageAdWorkflowChange={setImageAdWorkflowSlug}
            onOptimizePrompt={() => void optimizeCurrentPrompt()} promptOptimizing={promptOptimizing} {...optimizerHistoryProps} referenceMismatch={optimizedRefsStale()} onReoptimize={() => void optimizeCurrentPrompt()} optimizedNotice={promptBeforeOptimize !== null} onUndoPromptOptimize={undoOptimizedPrompt}
            imageCreditsNote={composerImageCreditsNote}
            onImageGenerate={() => void generateImage()} imageGenerateDisabled={!customer || !imageQuote?.available}
          />
          {importedBriefNotice()}
          {customer && starterOffer?.state === "eligible" && starterOffer.priceId && <section className={styles.panel} aria-live="polite">
            <span className={styles.badge}>FIRST VIDEO OFFER</span>
            <h2 style={{ margin: "10px 0 0" }}>Your first 15s product video — just $1</h2>
            <p className={styles.help} style={{ margin: "6px 0 0" }}><span style={{ textDecoration: "line-through" }}>$2.80</span> · 64% OFF · 20 credits — enough for one 15-second video.</p>
            <div className={styles.footerActions}>
              <button className={`${styles.button} ${styles.primary}`} disabled={starterOfferClaiming || working || !starterOffer.priceId} onClick={() => void claimStarterOffer()}>{starterOfferClaiming ? "Starting checkout…" : "Claim your $1 video"}</button>
              <button className={styles.linkButton} onClick={() => void navigate("starterOffer")}><span>See the offer</span><ArrowRight size={15} /></button>
            </div>
          </section>}
          {customer && starterOffer?.state === "purchased" && <section className={styles.panel} aria-live="polite">
            <h2 style={{ margin: "0 0 4px" }}>Your $1 first-video credits are ready</h2>
            <p className={styles.help} style={{ margin: "4px 0 0" }}>20 credits added — enough for one 15-second video at the normal price. Finish it from the composer below; the credits are used automatically.</p>
            <div className={styles.footerActions}>
              <button className={`${styles.button} ${styles.primary}`} onClick={() => void navigate("video")}><span>Finish your first video</span><ArrowRight size={15} /></button>
            </div>
          </section>}
          {customer && composerTab === "AI Image" && <section className={styles.section} aria-labelledby="home-image-results">
            <div className={styles.sectionHead}><h2 id="home-image-results">Your images</h2>{imageResults.assets.length > 0 && <button type="button" className={styles.linkButton} onClick={() => { setLibraryTab("images"); void navigate("library"); }}><span>View all images</span><ArrowRight size={14} /></button>}</div>
            {renderImageResultCards("Add a product photo (and an AI actor if you like) and describe the image above.")}
          </section>}
          {canBrowseTemplates && templatePickerCallout()}
          {customer && curatedVideos.length > 0 && <section className={styles.section} aria-label="Featured videos">
            <div className={styles.sectionHead}><h2>Featured videos</h2><span className={styles.help}>{`${curatedVideos.length} examples`}</span></div>
            <div className={styles.showcaseFilters} role="group" aria-label="Filter featured videos">
              {["all", ...curatedTags].map((tag) => {
                const count = tag === "all" ? curatedVideos.length : curatedVideos.filter((video) => video.tags.includes(tag)).length;
                return <button key={tag} type="button" className={`${styles.choice} ${curatedTag === tag ? styles.selected : ""}`} aria-pressed={curatedTag === tag} onClick={() => setCuratedTag(tag)}>{tag === "all" ? "All" : tag} <span className={styles.showcaseCount}>{count}</span></button>;
              })}
              <label className={styles.showcaseSearch}><Search size={14} aria-hidden="true" /><input type="search" value={curatedSearch} onChange={(event) => setCuratedSearch(event.target.value)} placeholder="Search featured videos" aria-label="Search featured videos" /></label>
            </div>
            <div className={styles.showcaseGrid}>
              {curatedVideos.filter((video) => (curatedTag === "all" || video.tags.includes(curatedTag)) && (!curatedSearch.trim() || `${video.title} ${video.creator} ${video.tags.join(" ")}`.toLowerCase().includes(curatedSearch.trim().toLowerCase()))).map((video) => <article key={video.id} className={styles.showcaseCard}>
                <div className={styles.showcaseCover}>
                  <ShowcasePreview cover={video.cover} video={video.video} />
                  <span className={styles.showcaseDuration}>{video.durationSeconds ? `${video.durationSeconds}s` : video.aspect}</span>
                </div>
                <div className={styles.showcaseCopy}>
                  <strong>{video.title}</strong>
                  <span>{video.creator}</span>
                </div>
                <button type="button" className={styles.showcaseUse} disabled={working} onClick={() => applyCuratedVideo(video)}>Use this video</button>
              </article>)}
            </div>
          </section>}
{customer && tasks.length > 0 && <section ref={homeRecentVideosRef} id="home-recent-videos" className={`${styles.section} ${styles.homeResultsAnchor}`}><div className={styles.sectionHead}><h2>Recent videos</h2><button className={styles.linkButton} onClick={() => viewLibraryRecord(tasks[0]?.taskId)}><span>View Library </span><ArrowRight size={15} /></button></div>{renderTaskCards(tasks.slice(0, 3))}</section>}
        </>}

        {view === "starterOffer" && (
          <div className={starterStyles.page}>
            <header className={starterStyles.hero}>
              <span className={starterStyles.eyebrow}>Starter offers</span>
              <h1>Start with a video — pick the offer that fits you</h1>
              <p className={starterStyles.lead}>
                Buy your first 15-second product video for <b>$1</b>, or join the creator programme and get it <b>free</b>. Both are one-time starter offers for new accounts.
              </p>
            </header>

            {customer && !starterOffer && <div className={starterStyles.loading}><Loader2 size={22} className={styles.spin} /><span>Checking your offer…</span></div>}

            {starterOfferView && (
              <section className={starterStyles.offers} aria-label="Starter offers">
                {/* 01 · one-time $1 pack: 20 credits, normal pricing afterwards */}
                <article className={starterStyles.card}>
                  <div className={starterStyles.body}>
                    <div className={starterStyles.top}>
                      <span className={starterStyles.tag}>First video offer</span>
                    </div>
                    <h2>
                      {starterOfferView.state === "eligible" || starterOfferView.state === "purchased"
                        ? starterOfferView.state === "purchased" ? "20 credits added — create your first 15s video" : "Your first 15s product video — just $1"
                        : starterOfferView.state === "consumed" ? "This offer has been used" : "This offer is for new customers"}
                    </h2>
                    <p className={starterStyles.sub}>
                      {starterOfferView.state === "eligible" && starterOfferView.priceId
                        ? "A complete, ready-to-post video with full quality and no watermark."
                        : starterOfferView.state === "purchased"
                          ? "Your 20 credits cover one 15-second video at the normal price. The composer uses them automatically."
                          : starterOfferView.state === "consumed"
                            ? "The $1 starter offer is one-time. Standard credit packs are available any time."
                            : starterOfferView.state === "ineligible"
                              ? "The $1 starter offer is one-time and new-customer only. Standard credit packs are available any time."
                              : "The $1 starter offer is being set up. Your eligibility stays on your account."}
                    </p>

                    {starterOfferView.state === "eligible" && starterOfferView.priceId ? (
                      <>
                        <ul className={starterStyles.bullets}>
                          <li><Check size={15} strokeWidth={2.4} />20 credits — enough for one 15-second video</li>
                          <li><Check size={15} strokeWidth={2.4} />Full resolution, no watermark</li>
                          <li><Check size={15} strokeWidth={2.4} />One-time payment, no subscription</li>
                        </ul>
                        <div className={starterStyles.note}>
                          <b>What happens next</b>
                          After checkout, 20 credits are added to your balance automatically — enough for one 15-second video at the normal price. Create it straight from this page.
                        </div>
                      </>
                    ) : null}

                    {starterOfferView.state === "eligible" && !starterOfferView.priceId ? (
                      <div className={starterStyles.note}>
                        <b>Not available right now</b>
                        The $1 starter offer is being set up. Check back soon — your eligibility stays on your account.
                      </div>
                    ) : null}
                  </div>

                  <div className={starterStyles.action}>
                    {guestStarterOffer ? (
                      <>
                        <div className={starterStyles.priceRow}>
                          <span className={starterStyles.price}>$1</span>
                          <span className={starterStyles.strike}>$2.80</span>
                          <span className={starterStyles.save}>64% off</span>
                        </div>
                        <a className={`${starterStyles.button} ${starterStyles.buttonPrimary}`} href={loginHref}>
                          <span>Log in to claim your $1 video</span>
                        </a>
                        <a className={starterStyles.footnoteLink} href={starterPricingHref}>See pricing</a>
                        <span className={starterStyles.footnote}>Takes about a minute.</span>
                      </>
                    ) : starterOfferView.state === "eligible" && starterOfferView.priceId ? (
                      <>
                        <div className={starterStyles.priceRow}>
                          <span className={starterStyles.price}>$1</span>
                          <span className={starterStyles.strike}>$2.80</span>
                          <span className={starterStyles.save}>64% off</span>
                        </div>
                        <button
                          className={`${starterStyles.button} ${starterStyles.buttonPrimary}`}
                          disabled={starterOfferClaiming || working || !starterOfferView.priceId}
                          onClick={() => void claimStarterOffer()}
                          type="button"
                        >
                          {starterOfferClaiming ? "Starting checkout…" : "Claim your $1 video"}
                        </button>
                        <span className={starterStyles.footnote}>Takes about a minute.</span>
                      </>
                    ) : starterOfferView.state === "purchased" ? (
                      <>
                        <div className={starterStyles.value}>20 credits<small>One 15-second video</small></div>
                        <button className={`${starterStyles.button} ${starterStyles.buttonPrimary}`} onClick={() => void navigate("video")} type="button">
                          <span>Create your video</span><ArrowRight size={15} />
                        </button>
                      </>
                    ) : (
                      <button className={`${starterStyles.button} ${starterStyles.buttonGhost}`} onClick={() => void navigate("home")} type="button">
                        <span>Back to Home</span><ArrowRight size={15} />
                      </button>
                    )}
                  </div>
                </article>

                {/* 02 · creator free credits (reuses /partners#free-credits) */}
                {(() => {
                  const freeCredits = starterOfferView.freeCredits;
                  const state = freeCredits?.state ?? "not_applied";
                  const programHref = `${basePath}/partners#free-credits`;
                  return (
                    <article className={`${starterStyles.card} ${starterStyles.featured}`}>
                      <div className={starterStyles.body}>
                        <div className={starterStyles.top}>
                          <span className={`${starterStyles.tag} ${starterStyles.tagGreen}`}>Free credits for creators</span>
                        </div>
                        <h2>Get your first video free</h2>
                        <p className={starterStyles.sub}>
                          Post a video with <b>#AIVideosUGC</b> and we will credit your account once we review it.
                        </p>
                        <ol className={starterStyles.steps}>
                          <li>
                            <span className={starterStyles.n}>1</span>
                            <span><b>Post your video</b><span>Share it on TikTok, Instagram or YouTube Shorts with #AIVideosUGC.</span></span>
                          </li>
                          <li>
                            <span className={starterStyles.n}>2</span>
                            <span><b>Send us the link</b><span>Paste the post link on the programme page.</span></span>
                          </li>
                          <li>
                            <span className={starterStyles.n}>3</span>
                            <span><b>Get 20–60 credits</b><span>Reviewed by hand, usually within 48 hours.</span></span>
                          </li>
                        </ol>
                        <p className={starterStyles.metaLine}>One grant per creator<i>·</i>20–60 credits<i>·</i>Credits never expire</p>
                        {state === "pending" ? <p className={starterStyles.sub} style={{ marginTop: 8 }}>Your application is <b>pending review</b> — you&rsquo;ll get an email either way, usually within 48 hours.</p> : null}
                        {state === "approved" ? <p className={starterStyles.sub} style={{ marginTop: 8 }}>You received <b>{freeCredits?.state === "approved" ? freeCredits.grantedCredits : 0} free credits</b>. Use them to create your first video now.</p> : null}
                        {state === "rejected" ? <p className={starterStyles.sub} style={{ marginTop: 8 }}>Your last application was not approved. You can submit another video post from the programme page.</p> : null}
                      </div>
                      <div className={starterStyles.action}>
                        <div className={starterStyles.value}>
                          {state === "approved" ? `${freeCredits?.state === "approved" ? freeCredits.grantedCredits : 0} credits` : "20–60 credits"}
                          <small>Enough for one 15s video</small>
                        </div>
                        {state === "approved" ? (
                          <button className={`${starterStyles.button} ${starterStyles.buttonPrimary}`} onClick={() => void navigate("video")} type="button">
                            <span>Create your video</span><ArrowRight size={15} />
                          </button>
                        ) : (
                          <a className={`${starterStyles.button} ${state === "pending" ? starterStyles.buttonGhost : starterStyles.buttonPrimary}`} href={programHref}>
                            <span>{state === "pending" ? "View your application" : state === "rejected" ? "Try again on the programme page" : "Join the free-credits programme"}</span><ArrowRight size={15} />
                          </a>
                        )}
                        <span className={starterStyles.footnote}>Reviewed by hand.</span>
                      </div>
                    </article>
                  );
                })()}
              </section>
            )}

            <p className={starterStyles.metaLine} style={{ marginTop: 24 }}>Both offers are for new accounts. Standard credit packs are always available from the pricing page.</p>
          </div>
        )}

        {view === "tools" && <>
          <div className={styles.pageTitle}><h1>All Tools</h1><p>Start with a signature tool, or browse the rest of the workspace.</p></div>
          <section className={styles.section} aria-label="Featured tools">
            <div className={styles.sectionHead}><h2>Featured</h2><span className={styles.help}>Avatar, Twin, and Ad Clone</span></div>
            <WorkspaceTools all views={WORKSPACE_FEATURED} featured disabled={working} onNavigate={(next) => void navigate(next)} />
          </section>
          <section className={styles.section} aria-label="All tools">
            <div className={styles.sectionHead}><h2>All tools</h2></div>
            <WorkspaceTools all views={WORKSPACE_ALL_TOOL_VIEWS} disabled={working} onNavigate={(next) => void navigate(next)} />
          </section>
        </>}
        {view === "account" && <WorkspaceAccountPanel
          basePath={basePath}
          customer={accountCustomer ?? null}
          initialSection={accountSection}
          loginHref={loginForAccount}
          siteId={siteId}
          siteSlug={siteSlug}
          tone={dark ? "dark" : "light"}
        />}
        {view === "inspirations" && <EmbeddedInspirations initialPage={initialInspirations} endpoint={`${api}/inspirations`} basePath={basePath} />}
        {view === "videoLink" && <UrlToVideoPage siteId={siteId} customerId={customer?.id} csrfToken={csrfToken} loginHref={loginHref} initialUrl={entryProductUrl} onImported={importProduct} onImportedMany={importProducts} products={composerProducts} disabled={working} onCreate={() => { const selected = catalog?.scenes.find((item) => item.id === "process_demo"); if (selected) selectScene(selected); }} />}
        {view === "product" && <ProductVideoPage siteId={siteId} customerId={customer?.id} csrfToken={csrfToken} loginHref={loginHref} initialUrl={entryProductUrl} onImported={importProduct} onImportedMany={importProducts} disabled={working} imports={productImports} importsLoading={productImportsLoading} onBackfill={backfillProductImport} onDeleteImport={(importId) => void deleteProductImport(importId)} createSlot={productCreateScene ? sceneCreateForm(productCreateScene, "product") : null} />}
        {view === "batch" && <BatchDraftPage />}
        {view === "video" && <><div className={styles.pageTitle}><h1>{initialVideoTool === "image-to-video" ? "Image to Video" : "AI Video"}</h1><p>Describe your video and add reference photos, then review the saved draft before generation.</p></div>
          <HomeComposer
            tab="AI Video" showTabs={false} onTabChange={setComposerTab} prompt={prompt} onPromptChange={handleComposerPrompt}
            catalog={catalog} actors={catalog?.actors ?? []} modelId={composerModel} onModelChange={setComposerModel}
            aspect={composerAspect} onAspectChange={setComposerAspect} duration={composerDuration} onDurationChange={setComposerDuration}
            resolution={composerResolution} onResolutionChange={setComposerResolution} creditsNote={composerCreditsNote}
            videoReferenceUrls={videoReferenceUrls} onVideoReferenceUpload={(file) => void uploadVideoReference(file)}
            onVideoReferenceMove={(from, to) => setVideoReferenceUrls((current) => moveItem(current, from, to))}
            videoReferenceFiles={videoReferenceFiles} onVideoFileUpload={(file) => void uploadReferenceFile(file, "video")} onVideoFileRemove={(index) => setVideoReferenceFiles((current) => current.filter((_, i) => i !== index))} onVideoFileMove={(from, to) => setVideoReferenceFiles((current) => moveItem(current, from, to))}
            audioReferenceFiles={audioReferenceFiles} onAudioFileUpload={(file) => void uploadReferenceFile(file, "audio")} onAudioFileRemove={(index) => setAudioReferenceFiles((current) => current.filter((_, i) => i !== index))} onAudioFileMove={(from, to) => setAudioReferenceFiles((current) => moveItem(current, from, to))}
            onVideoReferenceRemove={(index) => setVideoReferenceUrls((current) => current.filter((_, position) => position !== index))}
            imageInput={imageInput} onImageInputChange={setImageInput} onImageReferenceUpload={(file) => void uploadImageReference(file)}
            onImageReferenceRemove={(index) => setImageInput((current) => ({ ...current, assetUrls: current.assetUrls.filter((_, position) => position !== index) }))} onImageReferenceMove={(from, to) => setImageInput((current) => ({ ...current, assetUrls: moveItem(current.assetUrls, from, to) }))}
            siteId={siteId} customerId={customer?.id} pendingReferences={pendingReferences} onAddImageReferenceUrl={addComposerReferenceUrl} onOpenRecreate={curatedVideos.length ? () => setModal("recreate") : undefined} onOpenSkills={promptSkills.length ? () => setModal("skills") : undefined} recreateLabel={activeCuratedTitle} onClearRecreate={() => setActiveCuratedTitle("")} skillLabel={promptSkills.find((skill) => skill.slug === composerSkillSlug)?.title} onClearSkill={() => setComposerSkillSlug("")} csrfToken={csrfToken}
            presenterId={composerActorId} presenter={catalog?.actors.find((actor) => actor.actorId === composerActorId) ?? null} presenterLookId={composerActorLookId} onPresenterChange={setComposerActor} onImportUrl={() => setModal("product")} onContinue={continueHomeComposer} onLogin={() => continueToLoginWithDraft()} disabled={working} canUpload={Boolean(customer)} loginHref={loginHref}
            videoTypeId={composerVideoType} onVideoTypeChange={(value) => { const normalized = normalizeWan30VideoTypeId(value) ?? "general_product"; setComposerVideoType(normalized); setComposerSkillSlug(normalizePromptStyleSlug(normalized) || "higgsfield-ugc-review-local"); }}
            promptSkills={promptSkills} promptSkillSlug={composerSkillSlug} onPromptSkillChange={(slug) => { const normalized = normalizePromptStyleSlug(slug) || "higgsfield-ugc-review-local"; setComposerSkillSlug(normalized); setComposerVideoType(normalized); }} promptOperationSlug={composerOperationSlug} onPromptOperationChange={handlePromptOperationChange} imageAdWorkflowSlug={imageAdWorkflowSlug} onImageAdWorkflowChange={setImageAdWorkflowSlug}
            onOptimizePrompt={() => void optimizeCurrentPrompt()} promptOptimizing={promptOptimizing} {...optimizerHistoryProps} referenceMismatch={optimizedRefsStale()} onReoptimize={() => void optimizeCurrentPrompt()} optimizedNotice={promptBeforeOptimize !== null} onUndoPromptOptimize={undoOptimizedPrompt}
          />
          {canBrowseTemplates && templatePickerCallout()}
        </>}

        {view === "agent" && !task && !selectedScene && <>
          <div className={styles.sectionHead}>
            <div className={styles.pageTitle}><h1>Text to Video</h1><p>Turn a written idea and product details into a finished video. We generate it and save it to your Library.</p></div>
            <div className={styles.choices} role="group" aria-label="Video mode">
              <button type="button" className={`${styles.choice} ${styles.selected}`} aria-pressed="true" onClick={() => void navigate("agent")}>Text to Video</button>
              <button type="button" className={styles.choice} aria-pressed="false" onClick={() => void navigate("video")}>AI Video (with Photos)</button>
            </div>
          </div>
          {loading && <div className={styles.empty}><Loader2 size={24} className={styles.spin} /><span>Loading your workspace…</span></div>}
          <HomeComposer
            tab="AI Video Agent" showTabs={false} onTabChange={setComposerTab} prompt={prompt} onPromptChange={handleComposerPrompt}
            catalog={catalog} actors={catalog?.actors ?? []} modelId={composerModel} onModelChange={setComposerModel}
            aspect={composerAspect} onAspectChange={setComposerAspect} duration={composerDuration} onDurationChange={setComposerDuration}
            resolution={composerResolution} onResolutionChange={setComposerResolution} creditsNote={composerCreditsNote}
            videoReferenceUrls={videoReferenceUrls} onVideoReferenceUpload={(file) => void uploadVideoReference(file)}
            onVideoReferenceMove={(from, to) => setVideoReferenceUrls((current) => moveItem(current, from, to))}
            videoReferenceFiles={videoReferenceFiles} onVideoFileUpload={(file) => void uploadReferenceFile(file, "video")} onVideoFileRemove={(index) => setVideoReferenceFiles((current) => current.filter((_, i) => i !== index))} onVideoFileMove={(from, to) => setVideoReferenceFiles((current) => moveItem(current, from, to))}
            audioReferenceFiles={audioReferenceFiles} onAudioFileUpload={(file) => void uploadReferenceFile(file, "audio")} onAudioFileRemove={(index) => setAudioReferenceFiles((current) => current.filter((_, i) => i !== index))} onAudioFileMove={(from, to) => setAudioReferenceFiles((current) => moveItem(current, from, to))}
            onVideoReferenceRemove={(index) => setVideoReferenceUrls((current) => current.filter((_, position) => position !== index))}
            imageInput={imageInput} onImageInputChange={setImageInput} onImageReferenceUpload={(file) => void uploadImageReference(file)}
            onImageReferenceRemove={(index) => setImageInput((current) => ({ ...current, assetUrls: current.assetUrls.filter((_, position) => position !== index) }))} onImageReferenceMove={(from, to) => setImageInput((current) => ({ ...current, assetUrls: moveItem(current.assetUrls, from, to) }))}
            siteId={siteId} customerId={customer?.id} pendingReferences={pendingReferences} onAddImageReferenceUrl={addComposerReferenceUrl} onOpenRecreate={curatedVideos.length ? () => setModal("recreate") : undefined} onOpenSkills={promptSkills.length ? () => setModal("skills") : undefined} recreateLabel={activeCuratedTitle} onClearRecreate={() => setActiveCuratedTitle("")} skillLabel={promptSkills.find((skill) => skill.slug === composerSkillSlug)?.title} onClearSkill={() => setComposerSkillSlug("")} csrfToken={csrfToken}
            presenterId={composerActorId} presenter={catalog?.actors.find((actor) => actor.actorId === composerActorId) ?? null} presenterLookId={composerActorLookId} onPresenterChange={setComposerActor} onImportUrl={() => setModal("product")} onContinue={continueHomeComposer} onLogin={() => continueToLoginWithDraft()} disabled={working} canUpload={Boolean(customer)} loginHref={loginHref}
            videoTypeId={composerVideoType} onVideoTypeChange={(value) => { const normalized = normalizeWan30VideoTypeId(value) ?? "general_product"; setComposerVideoType(normalized); setComposerSkillSlug(normalizePromptStyleSlug(normalized) || "higgsfield-ugc-review-local"); }}
            promptSkills={promptSkills} promptSkillSlug={composerSkillSlug} onPromptSkillChange={(slug) => { const normalized = normalizePromptStyleSlug(slug) || "higgsfield-ugc-review-local"; setComposerSkillSlug(normalized); setComposerVideoType(normalized); }} promptOperationSlug={composerOperationSlug} onPromptOperationChange={handlePromptOperationChange} imageAdWorkflowSlug={imageAdWorkflowSlug} onImageAdWorkflowChange={setImageAdWorkflowSlug}
            onOptimizePrompt={() => void optimizeCurrentPrompt()} promptOptimizing={promptOptimizing} {...optimizerHistoryProps} referenceMismatch={optimizedRefsStale()} onReoptimize={() => void optimizeCurrentPrompt()} optimizedNotice={promptBeforeOptimize !== null} onUndoPromptOptimize={undoOptimizedPrompt}
          />
          {importedBriefNotice()}
          {canBrowseTemplates && templatePickerCallout()}
        </>}

        {view === "agent" && !task && selectedScene && sceneCreateForm(selectedScene, "agent")}

        {view === "agent" && task && <>
          <div className={styles.editorHeader}><button className={styles.iconButton} aria-label="Back to library" onClick={() => void navigate("library")}><ArrowLeft size={21} /></button><input className={styles.titleInput} aria-label="Video title" value={task.title} maxLength={120} disabled={editingDisabled} onChange={(event) => editTask((current) => ({ ...current, title: event.target.value }))} /><span className={styles.saveStatus} role="status">{saveStatus}</span><span className={styles.badge}>{taskStatusLabel(task)}</span></div>
          {!directTask && <div className={styles.steps}>{steps.map((item, index) => <button key={item.id} className={`${styles.step} ${step === item.id ? styles.selected : ""}`} disabled={item.id !== "input" && !task.storyboard} onClick={() => { setStep(item.id); updateUrl(task, item.id); }}><span className={styles.stepNumber}>{index + 1}</span><span>{item.label}</span></button>)}</div>}
          {clipsProcessing && !operationActive && <div className={styles.notice} role="status">{directTask ? "Your video is processing. You can return from Library when it is ready. Editing is paused to protect your selected inputs." : "Your clips are processing. You can return from Library when they are ready. Editing is paused to protect your selected inputs."}</div>}
          {operationActive && <div className={styles.notice} role="status"><Loader2 size={16} className={styles.spin} style={{ display: "inline", verticalAlign: "middle", marginRight: 8 }} /><span>{task.operation?.action === "render" ? "Rendering your video…" : task.operation?.action === "compose_shot" ? "Preparing your presenter reference…" : task.operation?.action === "generate_shot" ? (directTask ? "Submitting your video…" : "Submitting your clip generation…") : task.operation?.action === "restore_version" ? "Restoring your selected version…" : (directTask ? "Preparing your video…" : "Preparing your storyboard…")}</span><span> Your progress is saved. You can return from Library.</span></div>}
          {(task.error || task.operation?.error) && !directTask && <div className={`${styles.notice} ${styles.error}`} role="alert"><span>{humanError(task.operation?.error || task.error)}</span>{task.operation?.error === "operation_interrupted" && task.operation.state !== "fail" && <button className={styles.linkButton} disabled={busy} onClick={() => void runAction("resume")}>Resume saved action</button>}</div>}
          {task.sourceAnalysis && <section className={styles.notice} aria-label="Ad reference structure"><strong>Ad reference structure</strong><p>{task.sourceAnalysis.synthetic ? "This draft uses a simulated analysis. You can edit and save it; generation is unavailable." : "This draft uses your reviewed ad structure and your own product details."}</p><details><summary>View reference structure</summary><ul>{task.sourceAnalysis.segments.map((segment, index) => <li key={index}><span>{`${segment.start}–${segment.end}s · ${segment.role}: `}</span><span>{segment.visual}</span></li>)}</ul></details></section>}
          {step === "input" && directTask && <section className={styles.panel}>
            <div className={styles.sectionHead}><div><h2>{directFinalUrl ? "Your video is ready" : directFailure || directStalled ? "Let's try that again" : "Creating your video"}</h2><p className={styles.help}>{directFinalUrl ? "Download your video or create another one from a new prompt." : directFailure ? "The last attempt didn't finish. You can try again with the same prompt and photos." : directStalled ? "This video isn't generating right now. Try again to continue where it stopped." : "Your prompt and photos are with the video provider. You can leave this page and return from your Library."}</p></div>{!directFinalUrl && !directFailure && !directStalled && <span className={styles.badge}>{task.operation?.action === "render" ? "Finishing" : "Generating"}</span>}</div>
            {directFinalUrl ? <><video className={styles.video} poster={videoPosterUrl(renderScopedVideoUrl(directFinalUrl, task?.video?.renderId) ?? directFinalUrl)} src={webPlaybackUrl(renderScopedVideoUrl(directFinalUrl, task?.video?.renderId))} controls playsInline preload="metadata" aria-label="Finished video" /><div className={styles.row}><a className={`${styles.button} ${styles.primary}`} href={directFinalUrl} download><Download size={16} /><span>Download video</span></a><button className={styles.button} onClick={() => setStep("delivery")}><Play size={16} /><span>View video</span></button></div><p className={styles.help}>Playback streams the video in its generated quality. Download saves the original file.</p><div className={styles.notice}><span>Generated videos are kept for 15 days, then automatically deleted. Download the ones you want to keep.</span></div></> : directFailure || directStalled ? <div className={`${styles.notice} ${styles.error}`} role="alert"><span>{humanError(directFailure || "Video generation stopped before completion.")}</span></div> : <div className={styles.notice} role="status"><Loader2 size={16} className={styles.spin} style={{ display: "inline", verticalAlign: "middle", marginRight: 8 }} /><span>{task.operation?.action === "render" ? "Finishing your video…" : "Generating your video…"}</span></div>}
            <div className={styles.footerActions}>
              {(directFailure || directStalled) && <button className={`${styles.button} ${styles.primary}`} disabled={busy} onClick={() => void retryDirectTask()}>{busy ? <Loader2 size={16} className={styles.spin} /> : <RotateCcw size={16} />}<span>Try again</span></button>}
              {directFinalUrl && <button className={styles.button} onClick={() => void startNewVideo()}><Plus size={16} /><span>Create another video</span></button>}
              <button className={styles.button} onClick={() => void navigate("library")}><Library size={16} /><span>Back to Library</span></button>
            </div>
          </section>}
          {step === "input" && !directTask && <>
            {scene?.sections.map((section) => {
              const productField = section.fields.find((field) => field.type === "images" && field.required);
              const promptField = section.fields.find((field) => field.required && (field.type === "text" || field.type === "textarea"));
              if (!productField && !promptField) return null;
              return <section key={section.id} className={styles.formSection}><h2>Product and video idea</h2><div className={styles.fields}>{productField && renderField(productField)}{promptField && <label className={styles.field}><span className={styles.fieldLabel}>Describe your video in one sentence</span><textarea className={styles.input} aria-label="Describe your video in one sentence" disabled={editingDisabled} value={String(task.input.fields[promptField.id] ?? "")} maxLength={promptField.max ?? WORKSPACE_PROMPT_MAX_LENGTH} onChange={(event) => updateInput((input) => ({ ...input, fields: { ...input.fields, [promptField.id]: event.target.value } }))} placeholder="What should viewers notice about your product?" /><span className={styles.help}>One clear sentence is enough. You can add more details below.</span></label>}</div></section>;
            })}
            {importedBriefNotice()}
            <details className={styles.advanced}><summary>More details and settings</summary>
            {task.sourceTemplate && <label className={`${styles.formSection} ${styles.field}`}><span className={styles.fieldLabel}>Additional visual direction</span><textarea className={styles.input} aria-label="Additional visual direction" maxLength={WORKSPACE_PROMPT_MAX_LENGTH} disabled={editingDisabled} value={task.input.creativeDirection ?? task.sourceTemplate.prompt} onChange={(event) => editTask((current) => ({ ...current, input: { ...current.input, creativeDirection: event.target.value } }))} /><span className={styles.help}>Optional: add notes about the look or action.</span></label>}
            {scene?.sections.map((section) => {
              const optionalFields = section.fields.filter((field) => !field.required);
              return optionalFields.length ? <section key={section.id} className={styles.formSection}><h2>{section.label} (optional)</h2><div className={styles.fields}>{optionalFields.map((field) => renderField(field))}</div></section> : null;
            })}
          {scene?.needsActor && <section className={styles.formSection}><div className={styles.sectionHead}><div><h2>Your actor</h2><p className={styles.help}>One actor and its voice throughout your video.</p></div><button className={styles.button} disabled={editingDisabled} onClick={() => setModal("actors")}><UserRound size={16} /><span>{actor ? "Change avatar" : "Choose avatar"}</span></button></div>{actor ? <div className={styles.row}><img loading="lazy" decoding="async" src={actorLook?.imageUrl ?? actor.imageUrl} alt={actor.name} width={64} height={70} style={{ objectFit: "contain", borderRadius: 8 }} /><div><strong>{actor.name}{actorLook && !actorLook.isDefault ? ` · ${actorLook.label}` : ""}</strong><p className={styles.help}><span>{actor.voice.label || "Voice profile"}</span><span> · </span><span>{languageLabel(actor.voice.language)}</span></p>{actor.voice.refAudio && <audio src={actor.voice.refAudio} controls preload="none" aria-label={`${actor.name} voice sample`} style={{ height: 30, maxWidth: 220 }} />}</div></div> : <p className={styles.help}>Choose an actor to continue. The actor card includes its voice profile.</p>}</section>}
            <section className={styles.formSection}><h2>Video settings</h2><p>Choose the format, language and style for this video.</p>{catalog?.billing && <div className={styles.notice}><span>{catalog.billing.creditsPerShot}</span><span> credits per generated clip. Your total depends on how many clips and new versions you generate.</span></div>}<div className={styles.parameterGrid}><div className={styles.field}><span className={styles.fieldLabel}>Video model</span><WorkspaceSelect ariaLabel="Video model" disabled={editingDisabled} value={task.input.modelId || activeModel?.id || ""} options={editorModelOptions} onChange={(value) => updateInput((input) => {
      const model = catalog?.models.find((candidate) => candidate.id === value);
      const options = { ...input.options };
      // Keep the saved shot inside the channel's own parameter set.
      // Keep the saved length inside the channel's own shape: a range channel
      // clamps into its window, a tier channel snaps to a declared tier.
      if (model && !modelSupportsDurationSeconds(model, options.duration)) {
        options.duration = (model.durationMode === "range"
          ? Math.min(model.maxDuration, Math.max(model.minDuration, options.duration))
          : model.durations[0] ?? options.duration) as TaskInput["options"]["duration"];
      }
      if (model && !model.aspects.includes(options.aspect)) options.aspect = (model.aspects[0] ?? options.aspect) as TaskInput["options"]["aspect"];
      return { ...input, modelId: value, options };
    })} placeholder="No model connected" /></div><div className={styles.field}><span className={styles.fieldLabel}>Duration</span><DurationInput ariaLabel="Duration in seconds" value={editorDurationRange ? Math.min(editorDurationRange.max, Math.max(editorDurationRange.min, task.input.options.duration)) : nearestTierValue(task.input.options.duration, editorDurationTiers)} min={editorDurationRange?.min ?? editorDurationTiers[0] ?? task.input.options.duration} max={editorDurationRange?.max ?? editorDurationTiers[editorDurationTiers.length - 1] ?? task.input.options.duration} tiers={editorDurationRange ? undefined : editorDurationTiers} disabled={editingDisabled} onChange={(seconds) => updateInput((input) => ({ ...input, options: { ...input.options, duration: seconds } }))} /></div><div className={styles.field}><span className={styles.fieldLabel}>Aspect ratio</span><WorkspaceSelect ariaLabel="Aspect ratio" disabled={editingDisabled} value={task.input.options.aspect} options={editorAspectOptions} onChange={(value) => updateInput((input) => ({ ...input, options: { ...input.options, aspect: value as TaskInput["options"]["aspect"] } }))} /></div><div className={styles.field}><span className={styles.fieldLabel}>Style</span><WorkspaceSelect ariaLabel="Style" disabled={editingDisabled} value={task.input.options.style} options={editorStyleOptions} onChange={(value) => updateInput((input) => ({ ...input, options: { ...input.options, style: value } }))} /></div><div className={styles.field}><span className={styles.fieldLabel}>Language</span><WorkspaceSelect ariaLabel="Language" disabled={editingDisabled} value={task.input.options.language} options={editorLanguageOptions} onChange={(value) => updateInput((input) => ({ ...input, options: { ...input.options, language: value as TaskInput["options"]["language"] } }))} /></div><label className={styles.field}><span className={styles.fieldLabel}>Captions</span><WorkspaceSelect ariaLabel="Captions" className={styles.selectControl} disabled={editingDisabled || !scene?.needsActor} value={String(task.input.options.subtitle)} options={[{ value: "false", label: "Without captions" }, { value: "true", label: "With captions", disabled: catalog?.subtitles?.available === false }]} onChange={(value) => updateInput((input) => ({ ...input, options: { ...input.options, subtitle: value === "true" } }))} />{!scene?.needsActor ? <span className={styles.help}>This scene has no spoken dialogue.</span> : catalog?.subtitles?.available === false ? <span className={styles.help}>Captions are not available for this connection yet.</span> : null}</label>{task.input.options.subtitle && scene?.needsActor && <label className={styles.field}><span className={styles.fieldLabel}>Caption style</span><WorkspaceSelect ariaLabel="Subtitle style" className={styles.selectControl} disabled={editingDisabled} value={task.input.options.subtitleStyle ?? "classic"} options={[{ value: "classic", label: "Classic" }, { value: "bold", label: "Bold" }, { value: "minimal", label: "Minimal" }]} onChange={(value) => updateInput((input) => ({ ...input, options: { ...input.options, subtitleStyle: value as TaskInput["options"]["subtitleStyle"] } }))} /></label>}</div>{catalog?.durations.find((item) => item.value === task.input.options.duration)?.reason && <div className={styles.notice}>{catalog.durations.find((item) => item.value === task.input.options.duration)?.reason ? humanError(catalog.durations.find((item) => item.value === task.input.options.duration)?.reason) : ""}</div>}{scene?.needsActor && !actorSpeechSupported && <div className={styles.notice}>{humanError("native_audio_required")}</div>}</section>
            <MusicTrackPicker siteId={siteId} selectedUrl={task.input.musicUrl} onSelect={(musicUrl) => updateInput((input) => ({ ...input, musicUrl }))} csrfToken={csrfToken} disabled={editingDisabled} />
            {customer && <MusicCatalogPicker siteId={siteId} task={task} csrfToken={csrfToken} disabled={editingDisabled || dirty.current} onTaskUpdated={(next) => { if (currentRef.current?.taskId === next.taskId) acceptTask(next); }} />}
            </details>
            {task.storyboardStale && <div className={styles.notice}>Your details have changed. Review the existing storyboard or generate a new draft. Locked shots will be kept.</div>}
            <div className={styles.footerActions}>{task.storyboard && <button className={styles.button} disabled={editingDisabled} onClick={() => { setStep("storyboard"); updateUrl(task, "storyboard"); }}>View storyboard</button>}<button className={`${styles.button} ${styles.primary}`} disabled={editingDisabled || Boolean(task.sourceAnalysis?.synthetic)} onClick={() => void runAction(task.storyboard ? "reroll" : "storyboard")}>{busy ? <Loader2 size={16} className={styles.spin} /> : <Sparkles size={16} />}<span>{task.storyboard ? "Refresh storyboard" : "Generate storyboard"}</span></button></div>
          </>}

          {step === "storyboard" && !directTask && <>
            <div className={styles.sectionHead}><div><h2>Your storyboard</h2><p className={styles.help}>Edit and generate each shot, then choose the versions you want to keep.</p></div><button className={styles.button} disabled={editingDisabled} onClick={() => void runAction("reroll")}><RotateCcw size={15} /><span>New draft</span></button></div>
            {task.storyboardStale && <div className={styles.notice}>Your details changed after this storyboard was created. Refresh the draft to apply them; locked shots stay in place.</div>}
            {task.storyboard?.lang !== task.input.options.language && <div className={styles.notice}><span>Your video language is now </span><span>{languageLabel(task.input.options.language)}</span><span>. Your dialogue has been kept as written.</span><button className={styles.linkButton} disabled={editingDisabled} onClick={() => void runAction("rewrite", { language: task.input.options.language })}>Rewrite dialogue</button></div>}
            {actor && <div className={styles.notice}><UserRound size={16} style={{ display: "inline", verticalAlign: "middle", marginRight: 6 }} /><span>{actor.name}{actorLook && !actorLook.isDefault ? ` · ${actorLook.label}` : ""}</span><span> · The same presenter and voice for all shots </span><button className={styles.linkButton} onClick={() => setModal("actors")}>Change avatar for entire video</button></div>}
            {task.storyboard?.shots.map((shot, index) => renderShot(shot, index))}
            {catalog?.billing && <div className={styles.notice}><span>Each shot generation uses </span><span>{catalog.billing.creditsPerShot}</span><span> credits. A new version is a separate generation.</span></div>}
            <div className={styles.notice}><span>Generated videos are kept for 15 days, then automatically deleted. Download the ones you want to keep.</span></div><div className={styles.footerActions}><button className={styles.button} onClick={() => setStep("input")}><ArrowLeft size={15} /><span>Edit details</span></button><button className={`${styles.button} ${styles.primary}`} disabled={working} onClick={() => { setStep("render"); updateUrl(task, "render"); }}><span>Review & render </span><ArrowRight size={15} /></button></div>
          </>}

          {step === "render" && !directTask && <section className={styles.panel}><h2>Render your video</h2><p className={styles.help}>Your selected shot versions will be assembled into one video.</p><div className={styles.sourceList}>{task.storyboard?.shots.map((shot, index) => { const version = shot.versions.find((item) => item.vid === shot.curVer); return <div key={shot.shotId} className={styles.sourceRow}><span><span>Shot </span><span>{index + 1}</span><span> · </span><span>{shot.duration}</span><span>s</span></span><span className={styles.badge}>{version?.status === "done" && version.clipUrl ? `Version ${shot.versions.findIndex((item) => item.vid === shot.curVer) + 1} ready` : "Generate this shot first"}</span></div>; })}</div><div className={styles.renderSteps}>{(task.video?.steps ?? [{ id: "confirm", status: "pending" }, { id: "concat", status: "pending" }, { id: "subtitles", status: "pending" }, { id: "audio", status: "pending" }]).map((item) => <div key={item.id} className={styles.renderStep}>{item.status === "done" ? <CheckCircle2 size={22} /> : item.status === "run" ? <Loader2 size={22} className={styles.spin} /> : <Clapperboard size={22} />}<div><h3>{renderLabels[item.id]}</h3><p>{(item.reason ? humanError(item.reason) : "") || (item.status === "run" ? "Working… You can leave and return from Library." : item.status === "done" ? "Complete" : item.status === "skipped" ? "Not required for this video" : item.status === "fail" ? "This step needs attention" : "Ready when your clips are confirmed")}</p></div></div>)}</div>{task.video?.error && <div className={`${styles.notice} ${styles.error}`}>{humanError(task.video.error)}</div>}<div className={styles.footerActions}><button className={styles.button} onClick={() => setStep("storyboard")}>Back to shots</button>{task.video?.finalUrl && <button className={styles.button} onClick={() => setStep("delivery")}>View video</button>}<button className={`${styles.button} ${styles.primary}`} disabled={working || Boolean(clipsProcessing) || task.status === "rendering"} onClick={() => void runAction("render")}>{task.status === "rendering" ? <Loader2 size={16} className={styles.spin} /> : <Clapperboard size={16} />}<span>{task.video?.status === "fail" ? "Retry render" : task.video?.finalUrl ? "Render updated video" : "Render video"}</span></button></div></section>}

          {step === "delivery" && directTask && <section className={styles.panel}>
            <div className={styles.sectionHead}><div><h2>Your video</h2><p className={styles.help}>{directFinalUrl ? "Your video is ready to download." : "Your video is still being prepared."}</p></div></div>
            {directFinalUrl ? <><video className={styles.video} poster={videoPosterUrl(renderScopedVideoUrl(directFinalUrl, task?.video?.renderId) ?? directFinalUrl)} src={webPlaybackUrl(renderScopedVideoUrl(directFinalUrl, task?.video?.renderId))} controls playsInline preload="metadata" aria-label="Finished video" /><div className={styles.row}><a className={`${styles.button} ${styles.primary}`} href={directFinalUrl} download><Download size={16} /><span>Download video</span></a><button className={styles.button} onClick={() => void startNewVideo()}><Plus size={16} /><span>Create another video</span></button><button className={styles.button} onClick={() => setStep("input")}><ArrowLeft size={16} /><span>Back to progress</span></button></div><p className={styles.help}>Playback streams the video in its generated quality. Download saves the original file.</p></> : <div className={styles.empty}><Video size={32} /><h3>Your video isn't ready yet</h3><p>{directFailure ? humanError(directFailure) : "Generation is still in progress."}</p><button className={styles.button} onClick={() => setStep("input")}><ArrowLeft size={16} /><span>Back to progress</span></button></div>}
          </section>}
          {step === "delivery" && !directTask && <section className={styles.panel}><h2>Your finished video</h2>{task.video?.finalUrl ? <><video className={styles.video} poster={videoPosterUrl(renderScopedVideoUrl(task.video.finalUrl, task.video.renderId) ?? task.video.finalUrl)} src={webPlaybackUrl(renderScopedVideoUrl(task.video.finalUrl, task.video.renderId))} controls playsInline preload="metadata" aria-label="Finished video" />{task.video.stale && <div className={styles.notice}>Your storyboard changed after this video was rendered. Render again to include your edits.</div>}<div className={styles.row}><a className={`${styles.button} ${styles.primary}`} href={task.video.finalUrl} download><Download size={16} /><span>Download video</span></a><button className={styles.button} onClick={() => setStep("storyboard")}>Edit storyboard</button></div><p className={styles.help}>Playback streams the video in its generated quality. Download saves the original file.</p><h3 style={{ marginTop: 25 }}>Shot sources</h3><div className={styles.sourceList}>{task.video.clips.map((clip, index) => { const source = [task.storyboard, ...task.storyboardHistory].flatMap((board) => board?.shots ?? []).find((item) => item.shotId === clip.shotId && item.versions.some((version) => version.vid === clip.vid)); return <div key={clip.shotId} className={styles.sourceRow}><span><span>Shot </span><span>{index + 1}</span></span><span><span>Version </span><span>{(source?.versions.findIndex((item) => item.vid === clip.vid) ?? -1) + 1}</span></span><a className={styles.linkButton} href={clip.clipUrl} download><Download size={14} /><span>Clip</span></a></div>; })}</div><details><summary className={styles.help} style={{ cursor: "pointer" }}>Export script and captions</summary><div className={styles.row} style={{ marginTop: 15, flexWrap: "wrap" }}><button className={styles.button} onClick={() => downloadText(`${task.title}-script.txt`, task.video?.clips.map((clip, index) => { const source = [task.storyboard, ...task.storyboardHistory].flatMap((board) => board?.shots ?? []).find((shot) => shot.shotId === clip.shotId && shot.versions.some((version) => version.vid === clip.vid)); const version = source?.versions.find((version) => version.vid === clip.vid); return `Shot ${index + 1}\n${version?.visual ?? ""}\n${version?.voiceover ?? ""}`; }).join("\n\n") ?? "")}><Download size={15} /><span>Script</span></button><button className={styles.button} onClick={() => downloadText(`${task.title}-prompts.json`, JSON.stringify(task.video?.clips.map((clip) => { const source = [task.storyboard, ...task.storyboardHistory].flatMap((board) => board?.shots ?? []).find((shot) => shot.shotId === clip.shotId && shot.versions.some((version) => version.vid === clip.vid)); const version = source?.versions.find((version) => version.vid === clip.vid); return { shot: clip.shotId, prompt: version?.prompt, references: version?.refImgs }; }), null, 2), "application/json")}><Download size={15} /><span>Prompts</span></button>{task.video.subtitleUrl && <a className={styles.button} href={task.video.subtitleUrl} download><Download size={15} /><span>Captions</span></a>}</div></details></> : <div className={styles.empty}><Video size={32} /><h3>Your video isn't ready yet</h3><p>Generate your shots and render your video to see it here.</p><button className={styles.button} onClick={() => setStep("render")}>Go to render</button></div>}</section>}
        </>}

        {view === "agent" && step === "delivery" && !directTask && customer && task?.video?.status === "done" && <VideoPostEditor siteId={siteId} task={task} csrfToken={csrfToken} disabled={editingDisabled || dirty.current} onTaskUpdated={(next) => { if (currentRef.current?.taskId === next.taskId) acceptTask(next); }} />}

        {view === "analytics" && (customer ? <AnalyticsWorkbench siteId={siteId} csrfToken={csrfToken} disabled={working} /> : <section className={styles.panel}><h1>Performance</h1><p>Log in to import and compare your advertising results.</p><a className={styles.button} href={`${basePath}/login?next=${encodeURIComponent(workspaceViewHref(basePath, "analytics"))}`}>Log in</a></section>)}
        {view === "chat" && (customer ? <AgentChatWorkbench siteId={siteId} basePath={basePath} csrfToken={csrfToken} /> : <section className={styles.panel}><h1>AI Assistant</h1><p>Log in to chat with your AI assistant.</p><a className={styles.button} href={`${basePath}/login?next=${encodeURIComponent(workspaceViewHref(basePath, "chat"))}`}>Log in</a></section>)}
        {view === "subtitles" && subtitleNotice && <div className={styles.notice} role="status"><span>{subtitleNotice}</span><button className={styles.iconButton} onClick={() => setSubtitleNotice("")} aria-label="Dismiss message"><X size={15} /></button></div>}
        {view === "subtitles" && (customer ? <SubtitleWorkbench siteId={siteId} csrfToken={csrfToken} activeJob={subtitleJob} onJobStarted={onSubtitleJobStarted} createVideoHref={workspaceViewHref(basePath, "video")} /> : <section className={styles.panel}><h1>Subtitle Studio</h1><p>Log in to add subtitles to your finished videos.</p><a className={styles.button} href={`${basePath}/login?next=${encodeURIComponent(workspaceViewHref(basePath, "subtitles"))}`}>Log in</a></section>)}

        {view === "teams" && <TeamBrandWorkbench siteId={siteId} customerId={customer?.id ?? ""} csrfToken={csrfToken} disabled={working} />}

        {view === "developer" && (customer ? <DeveloperWorkbench siteId={siteId} customerId={customer.id} csrfToken={csrfToken} disabled={working} /> : <section className={styles.panel}><h1>Developer access</h1><p>Log in to manage API keys and webhook endpoints for your workspace.</p><a className={styles.button} href={`${basePath}/login?next=${encodeURIComponent(workspaceViewHref(basePath, "developer"))}`}>Log in</a></section>)}

        {view === "assets" && <AssetsLibrary
          siteId={siteId}
          customerId={customer?.id}
          csrfToken={csrfToken}
          busy={working}
          onUseAsset={(input) => { void applyAssetToComposer(input.url, input.mode); }}
          onLogin={() => continueToLoginWithDraft()}
        />}

        {view === "multi" && <section className={styles.section} aria-labelledby="workspace-multi-title">
          <header>
            <p className={styles.eyebrow}>AI Multi</p>
            <h1 id="workspace-multi-title" style={{ margin: "4px 0 6px" }}>Several actors, one conversation</h1>
            <p className={styles.help} style={{ maxWidth: 760 }}>Cast the actors, attach a product if they talk about one, then describe how they interact. This model accepts up to {multiReferenceMax} reference photos in total (actors + product).</p>
          </header>
          <div className={styles.castRow}>
            <button type="button" className={styles.castAddButton} disabled={multiCapacity <= 0} onClick={() => setMultiCastPickerOpen(true)} title={multiCapacity <= 0 ? `This model allows ${multiReferenceMax} references in total` : "Add actor"}><UserPlus size={18} aria-hidden="true" /><span>Add actor</span></button>
            {castActorEntries.map(({ actor, look }, index) => <div key={actor.actorId} style={{ display: "flex", alignItems: "center", gap: 10, padding: 8, border: "1px solid var(--line, #e3e6ec)", borderRadius: 12, minWidth: 180 }}>
              <span style={{ position: "relative", width: 44, height: 58, flex: "none", borderRadius: 8, background: "var(--canvas, #f4f5f9)", display: "grid", placeItems: "center", fontSize: 13, fontWeight: 700, color: "var(--muted, #73777d)", overflow: "hidden" }}>
                {actor.name.slice(0, 2).toUpperCase()}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={look.portraitFallbackUrl ?? look.imageUrl} alt="" width={44} height={58} onError={(event) => { event.currentTarget.style.visibility = "hidden"; }} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
              </span>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <b style={{ fontSize: 13 }}>{actor.name}</b>
                <span style={{ fontSize: 11, color: "var(--muted, #73777d)" }}>{`${index === 0 ? "Host" : "Guest"} · ${look.label}`}</span>
              </div>
              <button type="button" className={styles.iconButton} aria-label={`Remove ${actor.name}`} onClick={() => removeCastActor(actor.actorId)}><X size={14} /></button>
            </div>)}
            
          </div>
          <p className={styles.help} style={{ margin: "0 0 14px" }}>{multiCapacity <= 0 ? "This model's reference budget is used up — remove a product photo or pick a model with more references." : `${castActors.length} actor${castActors.length === 1 ? "" : "s"} · ${multiProductImages} product reference${multiProductImages === 1 ? "" : "s"} · ${Math.max(0, multiCapacity)} slot${multiCapacity === 1 ? "" : "s"} left`}</p>
          <HomeComposer
            tab="AI Video" showTabs={false} onTabChange={setComposerTab} prompt={prompt} onPromptChange={handleComposerPrompt}
            stepLabels={["Cast", "Product (optional)", "Script", "Generate"]}
            placeholderOverride="Describe how the actors interact with each other — e.g. “the host shows the product to the guest, she reacts, then they both recommend it”."
            catalog={catalog} actors={catalog?.actors ?? []} modelId={composerModel} onModelChange={setComposerModel}
            aspect={composerAspect} onAspectChange={setComposerAspect} duration={composerDuration} onDurationChange={setComposerDuration}
            resolution={composerResolution} onResolutionChange={setComposerResolution} creditsNote={composerCreditsNote}
            videoReferenceUrls={videoReferenceUrls} onVideoReferenceUpload={(file) => void uploadVideoReference(file)}
            onVideoReferenceMove={(from, to) => setVideoReferenceUrls((current) => moveItem(current, from, to))}
            videoReferenceFiles={videoReferenceFiles} onVideoFileUpload={(file) => void uploadReferenceFile(file, "video")} onVideoFileRemove={(index) => setVideoReferenceFiles((current) => current.filter((_, i) => i !== index))} onVideoFileMove={(from, to) => setVideoReferenceFiles((current) => moveItem(current, from, to))}
            audioReferenceFiles={audioReferenceFiles} onAudioFileUpload={(file) => void uploadReferenceFile(file, "audio")} onAudioFileRemove={(index) => setAudioReferenceFiles((current) => current.filter((_, i) => i !== index))} onAudioFileMove={(from, to) => setAudioReferenceFiles((current) => moveItem(current, from, to))}
            onVideoReferenceRemove={(index) => {
              // Cast portraits and the reference strip are one selection: removing
              // the photo below also drops the actor card above (the reverse is
              // handled by removeCastActor).
              const removed = videoReferenceUrls[index];
              setVideoReferenceUrls((current) => current.filter((_, position) => position !== index));
              if (!removed) return;
              for (const entry of castActorEntries) {
                if (entry.look.imageUrl === removed || entry.look.portraitFallbackUrl === removed) removeCastActor(entry.actor.actorId);
              }
            }}
            imageInput={imageInput} onImageInputChange={setImageInput} onImageReferenceUpload={(file) => void uploadImageReference(file)}
            onImageReferenceRemove={(index) => setImageInput((current) => ({ ...current, assetUrls: current.assetUrls.filter((_, position) => position !== index) }))} onImageReferenceMove={(from, to) => setImageInput((current) => ({ ...current, assetUrls: moveItem(current.assetUrls, from, to) }))}
            siteId={siteId} customerId={customer?.id} pendingReferences={pendingReferences} onAddImageReferenceUrl={addComposerReferenceUrl} onOpenRecreate={curatedVideos.length ? () => setModal("recreate") : undefined} onOpenSkills={promptSkills.length ? () => setModal("skills") : undefined} recreateLabel={activeCuratedTitle} onClearRecreate={() => setActiveCuratedTitle("")} skillLabel={promptSkills.find((skill) => skill.slug === composerSkillSlug)?.title} onClearSkill={() => setComposerSkillSlug("")} csrfToken={csrfToken}
            presenterId={composerActorId} presenter={catalog?.actors.find((actor) => actor.actorId === composerActorId) ?? null} mentionActors={castActors} onPresenterChange={(actor) => setComposerActorId(actor?.actorId ?? "")} hidePresenterButton onImportUrl={() => setModal("product")} onContinue={continueHomeComposer} onLogin={() => continueToLoginWithDraft()} disabled={busy} canUpload={Boolean(customer)} loginHref={loginHref}
            promptSkills={promptSkills} promptSkillSlug={composerSkillSlug} onPromptSkillChange={(slug) => { const normalized = normalizePromptStyleSlug(slug) || "higgsfield-ugc-review-local"; setComposerSkillSlug(normalized); setComposerVideoType(normalized); }} promptOperationSlug={composerOperationSlug} onPromptOperationChange={handlePromptOperationChange} imageAdWorkflowSlug={imageAdWorkflowSlug} onImageAdWorkflowChange={setImageAdWorkflowSlug}
            onOptimizePrompt={() => void optimizeCurrentPrompt()} promptOptimizing={promptOptimizing} {...optimizerHistoryProps} referenceMismatch={optimizedRefsStale()} onReoptimize={() => void optimizeCurrentPrompt()} optimizedNotice={promptBeforeOptimize !== null} onUndoPromptOptimize={undoOptimizedPrompt}
          />
          <PresenterPicker open={multiCastPickerOpen} actors={catalog?.actors ?? []} selectedId={undefined} onClose={() => setMultiCastPickerOpen(false)} onSelect={(actor, look) => { addCastActor(actor.actorId, look); setMultiCastPickerOpen(false); }} />
        </section>}

        {view === "presenters" && <PresentersLibrary
          actors={catalog?.actors ?? []}
          customerId={customer?.id}
          busy={working}
          onDelete={(actor) => { void deleteActor(actor); }}
          onLogin={() => continueToLoginWithDraft()}
          onUse={(actor, look) => { void navigate("video"); setComposerActor(actor, look); }}
          onCreate={() => {
            void (async () => {
              await navigate("actors");
              setActorSearch(""); setActorGenderFilter("all");
              setCreatingClone(false); setCreatingActor(true);
              setActorDraft({ name: "", gender: "female", ageRange: "25-30", imageUrl: "", languages: ["en"] });
              setModal("actors");
              window.setTimeout(() => document.querySelector<HTMLElement>("[data-actor-form]")?.scrollIntoView({ block: "start", behavior: "smooth" }), 160);
            })();
          }}
        />}

        {view === "library" && <>
          <div className={styles.sectionHead}>
            <div className={styles.pageTitle}><h1>Your Library</h1><p>{libraryTab === "images" ? "Download the images you generated." : "Pick up where you left off or download a finished video."}</p></div>
            <button className={`${styles.button} ${styles.primary}`} onClick={() => void navigate(libraryTab === "images" ? "images" : "home")}><Plus size={16} /><span>{libraryTab === "images" ? "New image" : "New video"}</span></button>
          </div>
          <div className={`${styles.choices} ${styles.libraryChoices}`} role="tablist" aria-label="Library type" style={{ marginBottom: 16 }}>
            <button type="button" role="tab" aria-selected={libraryTab === "videos"} className={`${styles.choice} ${libraryTab === "videos" ? styles.selected : ""}`} onClick={() => setLibraryTab("videos")}>Videos</button>
            <button type="button" role="tab" aria-selected={libraryTab === "images"} className={`${styles.choice} ${libraryTab === "images" ? styles.selected : ""}`} onClick={() => setLibraryTab("images")}>Images</button>
          </div>
          {libraryTab === "videos" && <>
          {customer && libraryItems.length > 0 && <div className={styles.notice}><span>Generated videos are kept for 15 days, then automatically deleted. Download the ones you want to keep.</span></div>}
          {customer && !loading && libraryReelItems.length > 0 && <LibraryReferenceReel items={libraryReelItems} onOpen={setDetailTaskId} />}
          <div className={styles.libraryToolbar}>
            <label className={styles.librarySearch}>
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                value={librarySearch}
                onChange={(event) => { setLibrarySearch(event.target.value); if (libraryPage !== 1) goToLibraryPage(1); }}
                placeholder="Search your videos"
                aria-label="Search your videos"
              />
            </label>
            <div className={styles.librarySort} role="group" aria-label="Sort videos">
              <button type="button" className={`${styles.choice} ${librarySort === "newest" ? styles.selected : ""}`} aria-pressed={librarySort === "newest"} onClick={() => setLibrarySort("newest")}>Newest</button>
              <button type="button" className={`${styles.choice} ${librarySort === "oldest" ? styles.selected : ""}`} aria-pressed={librarySort === "oldest"} onClick={() => setLibrarySort("oldest")}>Oldest</button>
            </div>
            <button
              type="button"
              className={styles.librarySelect}
              aria-pressed={selectionMode}
              aria-controls="library-bulk-actions"
              disabled={!customer || loading || bulkDeleting || libraryItems.length === 0}
              onClick={() => { if (selectionMode) exitSelectionMode(); else setSelectionMode(true); }}
            >
              <Check size={15} />
              <span>{selectionMode ? "Selecting" : "Select"}</span>
            </button>
          </div>
          {selectionMode && libraryItems.length > 0 && <div id="library-bulk-actions" className={styles.selectionBar} role="region" aria-label="Bulk actions">
            <span className={styles.selectionCount} role="status" aria-live="polite">{selectedLibraryCount} selected</span>
            {selectionHasInFlight && <span className={styles.selectionNote}>Videos still generating are skipped.</span>}
            <div className={styles.selectionActions}>
              <button
                type="button"
                className={styles.button}
                disabled={bulkDeleting || selectedDownloadableCount === 0}
                onClick={() => downloadSelectedTasks()}
                title={selectedDownloadableCount === 0 ? "Selected videos are not finished yet" : undefined}
              >
                <Download size={15} />
                <span>{selectedDownloadableCount > 0 ? `Download ${selectedDownloadableCount}` : "Download selected"}</span>
              </button>
              <button
                type="button"
                className={`${styles.button} ${styles.selectionDanger}`}
                disabled={busy || bulkDeleting || selectedLibraryCount === 0}
                onClick={() => void deleteSelectedTasks()}
              >
                {bulkDeleting ? <Loader2 size={15} className={styles.spin} /> : <Trash2 size={15} />}
                <span>{bulkDeleting ? "Deleting…" : "Delete selected"}</span>
              </button>
              <button type="button" className={styles.button} disabled={bulkDeleting} onClick={exitSelectionMode}>Cancel</button>
            </div>
          </div>}
          <div className={`${styles.choices} ${styles.libraryChoices}`} style={{ marginBottom: 20 }}>{["all", "active", "failed", "completed"].map((filter) => <button key={filter} className={`${styles.choice} ${libraryFilter === filter ? styles.selected : ""}`} onClick={() => { setLibraryFilter(filter); if (libraryPage !== 1) goToLibraryPage(1); }}>{filter === "all" ? "All videos" : filter === "active" ? "In progress" : filter === "failed" ? "Failed" : "Completed"}</button>)}</div>
          {!customer
            ? <div className={styles.empty}><Library size={30} /><h3>Your videos belong here</h3><p>Log in to see your private video library.</p><a href={loginHref} className={`${styles.button} ${styles.primary}`}>Log In</a></div>
            : loading || libraryPageLoading
              ? <div className={styles.empty}><Loader2 className={styles.spin} size={25} /><span>Loading your videos…</span></div>
              : libraryItems.length
                ? renderTaskCards(sortedLibraryItems)
                : <div className={styles.empty}><FileVideo size={32} /><h3>No videos here yet</h3><p>Open AI Video, add a product photo and a short description, then press Generate. Finished videos appear here.</p><button className={styles.button} onClick={() => void navigate("home")}>Create a video</button></div>}
          {view === "library" && customer && libraryPageCount > 1 && (
            <div className={styles.libraryPagerWrap}>
              <p className={styles.libraryPageCount} aria-live="polite">
                {libraryFilter === "all"
                  ? `Showing ${(libraryPage - 1) * LIBRARY_PAGE_SIZE + 1}–${Math.min(libraryPage * LIBRARY_PAGE_SIZE, libraryTotal ?? 0)} of ${libraryTotal ?? 0}`
                  : `${libraryItems.length} on this page`}
              </p>
              <nav className={styles.libraryPager} aria-label="Library pages">
                <button type="button" className={styles.libraryPageNav} aria-label="Previous page" disabled={libraryPage <= 1 || libraryPageLoading} onClick={() => goToLibraryPage(libraryPage - 1)}><ChevronLeft size={15} /></button>
                {libraryPageWindow(libraryPage, libraryPageCount).map((entry, index) => entry === "gap"
                  ? <span key={`gap-${index}`} className={styles.libraryPageGap} aria-hidden="true">…</span>
                  : entry === libraryPage
                    ? <span key={entry} aria-current="page" className={`${styles.libraryPageNum} ${styles.libraryPageCurrent}`}>{entry}</span>
                    : <button key={entry} type="button" className={styles.libraryPageNum} disabled={libraryPageLoading} onClick={() => goToLibraryPage(entry)}>{entry}</button>)}
                <button type="button" className={styles.libraryPageNav} aria-label="Next page" disabled={libraryPage >= libraryPageCount || libraryPageLoading} onClick={() => goToLibraryPage(libraryPage + 1)}><ChevronRight size={15} /></button>
              </nav>
            </div>
          )}
          </>}
          {libraryTab === "images" && (() => {
            if (!customer) return <div className={styles.empty}><ImageIcon size={30} /><h3>Your images belong here</h3><p>Log in to see your generated images.</p><a href={loginHref} className={`${styles.button} ${styles.primary}`}>Log In</a></div>;
            const query = libraryImageSearch.trim().toLowerCase();
            const visible = libraryImages
              .filter((asset) => !query || `${asset.label || ""}`.toLowerCase().includes(query))
              .sort((left, right) => libraryImageSort === "newest"
                ? String(right.createdAt ?? "").localeCompare(String(left.createdAt ?? ""))
                : String(left.createdAt ?? "").localeCompare(String(right.createdAt ?? "")));
            const selectedCount = libraryImageSelected.size;
            const exitSelection = () => { setLibraryImageSelection(false); setLibraryImageSelected(new Set()); };
            return <>
              <div className={styles.libraryToolbar}>
                <label className={styles.librarySearch}>
                  <Search size={15} aria-hidden="true" />
                  <input
                    type="search"
                    value={libraryImageSearch}
                    onChange={(event) => setLibraryImageSearch(event.target.value)}
                    placeholder="Search your images"
                    aria-label="Search your images"
                  />
                </label>
                <div className={styles.librarySort} role="group" aria-label="Sort images">
                  <button type="button" className={`${styles.choice} ${libraryImageSort === "newest" ? styles.selected : ""}`} aria-pressed={libraryImageSort === "newest"} onClick={() => setLibraryImageSort("newest")}>Newest</button>
                  <button type="button" className={`${styles.choice} ${libraryImageSort === "oldest" ? styles.selected : ""}`} aria-pressed={libraryImageSort === "oldest"} onClick={() => setLibraryImageSort("oldest")}>Oldest</button>
                </div>
                <button
                  type="button"
                  className={styles.librarySelect}
                  aria-pressed={libraryImageSelection}
                  aria-controls="library-image-bulk-actions"
                  disabled={libraryImages.length === 0 || libraryImageDeleting}
                  onClick={() => { if (libraryImageSelection) exitSelection(); else setLibraryImageSelection(true); }}
                >
                  <Check size={15} />
                  <span>{libraryImageSelection ? "Selecting" : "Select"}</span>
                </button>
              </div>
              {libraryImageSelection && libraryImages.length > 0 && <div id="library-image-bulk-actions" className={styles.selectionBar} role="region" aria-label="Bulk image actions">
                <span className={styles.selectionCount} role="status" aria-live="polite">{selectedCount} selected</span>
                <div className={styles.selectionActions}>
                  <button
                    type="button"
                    className={styles.button}
                    disabled={libraryImageDeleting || selectedCount === 0}
                    onClick={() => {
                      for (const asset of libraryImages.filter((item) => libraryImageSelected.has(item.id))) {
                        const link = document.createElement("a");
                        link.href = asset.downloadUrl || asset.previewUrl;
                        link.download = "";
                        document.body.appendChild(link);
                        link.click();
                        link.remove();
                      }
                    }}
                  >
                    <Download size={15} />
                    <span>{selectedCount > 0 ? `Download ${selectedCount}` : "Download selected"}</span>
                  </button>
                  <button type="button" className={`${styles.button} ${styles.selectionDanger}`} disabled={libraryImageDeleting || selectedCount === 0} onClick={() => void deleteSelectedLibraryImages()}>
                    {libraryImageDeleting ? <Loader2 size={15} className={styles.spin} /> : <Trash2 size={15} />}
                    <span>{libraryImageDeleting ? "Deleting…" : "Delete selected"}</span>
                  </button>
                  <button type="button" className={styles.button} disabled={libraryImageDeleting} onClick={exitSelection}>Cancel</button>
                </div>
              </div>}
              <div className={styles.choices} style={{ marginBottom: 20 }}>
                <button type="button" className={`${styles.choice} ${styles.selected}`} aria-pressed="true">All images</button>
              </div>
              {libraryImagesLoading
                ? <div className={styles.empty}><Loader2 className={styles.spin} size={25} /><span>Loading your images…</span></div>
                : libraryImagesError
                  ? <div className={styles.empty}><ImageIcon size={30} /><h3>Your images could not be loaded</h3><p>{libraryImagesError}</p><button className={styles.button} onClick={() => setLibraryImagesReload((count) => count + 1)}>Try again</button></div>
                  : visible.length
                    ? <div className={styles.taskGrid} translate="no">{visible.map((asset) => <LibraryImageCard
                        key={asset.id}
                        asset={asset}
                        selectable={libraryImageSelection}
                        selected={libraryImageSelected.has(asset.id)}
                        disabled={libraryImageDeleting}
                        onToggleSelect={() => setLibraryImageSelected((current) => { const next = new Set(current); if (next.has(asset.id)) next.delete(asset.id); else next.add(asset.id); return next; })}
                        onOpen={() => setImageDetailAsset(asset)}
                        onDelete={() => void deleteLibraryImage(asset)}
                      />)}</div>
                    : libraryImages.length
                      ? <div className={styles.empty}><ImageIcon size={30} /><h3>No images match your search</h3><p>Try a different keyword.</p></div>
                      : <div className={styles.empty}><ImageIcon size={32} /><h3>No images here yet</h3><p>Open AI Image, add a product photo and a short description, then press Generate. Your generated images appear here.</p><button className={styles.button} onClick={() => void navigate("images")}>Create an image</button></div>}
              {imageDetailAsset && <div className={styles.modalOverlay} onClick={(event) => { if (event.target === event.currentTarget) setImageDetailAsset(null); }}>
                <section className={styles.modal} role="dialog" aria-modal="true" aria-label="Image details">
                  <div className={styles.modalHeader}>
                    <div><h2>{imageDetailAsset.label || "Generated image"}</h2>{imageDetailAsset.createdAt ? <p className={styles.help}>{new Date(imageDetailAsset.createdAt).toLocaleString()}</p> : null}</div>
                    <button type="button" className={styles.iconButton} onClick={() => setImageDetailAsset(null)} aria-label="Close dialog"><X size={23} /></button>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageDetailAsset.previewUrl} alt={imageDetailAsset.label || "Generated image"} style={{ display: "block", maxWidth: "100%", maxHeight: "68vh", margin: "0 auto 16px", borderRadius: 12 }} />
                  <div className={styles.row}>
                    <a className={`${styles.button} ${styles.primary}`} href={imageDetailAsset.downloadUrl || imageDetailAsset.previewUrl} download><Download size={15} /><span>Download</span></a>
                    <button type="button" className={`${styles.button} ${styles.selectionDanger}`} disabled={libraryImageDeleting} onClick={() => void deleteLibraryImage(imageDetailAsset)}><Trash2 size={15} /><span>Delete</span></button>
                  </div>
                </section>
              </div>}
            </>;
          })()}
        </>}

        {view === "actors" && presenterStudioEnabled && <>
          <div className={styles.creatorHeading}>
            <div><span className={styles.creatorEyebrow}>ACTOR STUDIO</span><h1>AI Avatar</h1><p>Choose a presenter, add your product photo and share the message you want them to cover.</p></div>
            {customer && <span className={styles.creatorDraftHint}>Your work saves as a draft first</span>}
          </div>
          <div className={styles.creatorStudio}>
            <section className={styles.creatorLeft} aria-label="Presenter and product">
              <div className={styles.creatorProduct}>
                <div className={styles.creatorProductHeading}><div><span className={styles.creatorLabel}>PRODUCT REFERENCES</span><p>Add a clear photo of the product in your video.</p></div><span>{avatarProductImages.length} / {avatarUserImageMax}</span></div>
                <FileDropZone className={styles.creatorProductGrid} activeClassName={styles.dropActive} disabled={!customer || working} onFiles={importAvatarProductFiles}>
                  {avatarProductImages.length < avatarUserImageMax && <label className={`${styles.creatorUpload} ${!customer || working ? styles.creatorUploadDisabled : ""}`}><Upload size={21} /><strong>{busy ? "Uploading…" : "Add product photo"}</strong><span>{`PNG or JPG · drag & drop or paste anywhere · up to ${avatarUserImageMax} photo${avatarUserImageMax === 1 ? "" : "s"}`}</span><input type="file" accept="image/*" disabled={working || !customer} aria-label="Upload product photo" onChange={(event) => { void uploadAvatarProduct(event.target.files?.[0]); event.target.value = ""; }} /></label>}
                  {avatarProductImages.map((url, index) => <div className={styles.creatorProductImage} key={`${url}-${index}`} {...reorderHandlers(index, working, moveAvatarProductImage)}><img src={url} alt={`Product reference ${index + 1}`} /><button className={styles.removeImage} disabled={working} aria-label={`Remove product reference ${index + 1}`} onClick={() => setAvatarProductImages((current) => current.filter((_, position) => position !== index))}><X size={12} /></button></div>)}
                </FileDropZone>
                {!customer && <a className={styles.creatorLogin} href={loginHref}>Log in to upload a product photo</a>}
              </div>
              <div className={styles.creatorPortrait}>
                {avatarSelection ? <img src={resolveActorLookFallbackImage(avatarSelection, avatarSelectionLookId)} alt={`${avatarSelection.name}${avatarSelectionLook ? ` — ${avatarSelectionLook.label}` : ""}`} /> : <div className={styles.creatorPortraitEmpty}><UserRound size={42} /><strong>Choose an actor</strong><span>Preview your selected actor here</span></div>}
                {avatarSelection && <span className={styles.creatorPortraitTag}><span className={styles.creatorStatusDot} />Presenter selected{avatarSelectionLook && !avatarSelectionLook.isDefault ? ` · ${avatarSelectionLook.label}` : ""}</span>}
              </div>
              <div className={styles.creatorSelection}>
                <div>
                  <span className={styles.creatorLabel}>PRESENTER</span>
                  <h2>{avatarSelection?.name ?? "No presenter selected"}</h2>
                  {avatarSelection && <p><span>{avatarSelection.genderLabel ?? (avatarSelection.gender === "female" ? "Women" : "Men")}</span><span> · </span><span>{avatarSelection.ageRange}</span></p>}
                  {avatarSelection && <p className={styles.help}><span>Scene · </span><span>{avatarSelectionLook?.label ?? avatarSelection.scene ?? "Default"}</span>{actorLooks(avatarSelection).length > 1 ? <span>{` · ${actorLooks(avatarSelection).length} scenes`}</span> : null}</p>}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button className={styles.button} disabled={working} onClick={() => { setActorSearch(""); setActorGenderFilter("all"); setModal("actors"); }}><UserRound size={16} /><span>{avatarSelection ? "Change" : "Choose presenter"}</span></button>
                  {avatarSelection && <button className={styles.button} disabled={working} onClick={() => setActorSceneDialog({ actorId: avatarSelection.actorId, lookId: avatarSelectionLook?.lookId })}><Video size={16} /><span>View scenes</span></button>}
                  <button className={styles.button} disabled={working} onClick={() => { setActorSearch(""); setActorGenderFilter("all"); setCreatingClone(true); setCreatingActor(true); setActorDraft({ name: "", gender: "female", ageRange: "25-30", imageUrl: "", languages: ["en"] }); setModal("actors"); }}><Sparkles size={16} /><span>Create AI clone</span></button>
                </div>
              </div>
              {avatarSelection?.voice.refAudio && <div className={styles.creatorVoice}><span><span className={styles.creatorLabel}>VOICE PROFILE</span><strong>{avatarSelection.voice.label || "Presenter voice"}</strong></span><audio controls preload="none" src={avatarSelection.voice.refAudio} aria-label={`${avatarSelection.name} voice sample`} /></div>}
            </section>

            <section className={styles.creatorEditor} aria-label="Video script and settings">
              <div className={styles.creatorEditorHeader}><div><span className={styles.creatorLabel}>SCRIPT & TALKING POINTS</span><span className={styles.creatorHelp}><span>Edit the exact dialogue in your storyboard before generation.</span></span></div><span className={styles.creatorTab}><span className={styles.creatorTabDot} />Script</span></div>
              <label className={styles.creatorScriptField}>
                <span className={styles.srOnly}>Script and key talking points</span>
                <textarea value={avatarScript} maxLength={WORKSPACE_PROMPT_MAX_LENGTH} disabled={working} onPaste={(event) => {
                  const files = takePasteFiles(event);
                  if (!files.length || !customer || working) return;
                  event.preventDefault();
                  importAvatarProductFiles(files);
                }} onChange={(event) => setAvatarScript(event.target.value)} placeholder="Write a product script or list verified points for the presenter to cover…" />
              </label>
              <div className={styles.creatorScriptFooter}><span>Keep claims accurate and based on your product details.</span><span>{avatarScript.length} / {WORKSPACE_PROMPT_MAX_LENGTH}</span></div>
              {avatarModelUnavailable && <div className={`${styles.notice} ${styles.creatorModelNotice}`}>Presenter video needs a model that supports image references and audio input together. No connected model supports that yet.</div>}
              {!avatarModels.length && !avatarModelUnavailable && <div className={`${styles.notice} ${styles.creatorModelNotice}`}>No presenter-ready video model is available right now. You can save your setup as a draft and return later.</div>}
              <div className={styles.creatorSettings}>
                <label className={styles.creatorSetting}><span>Video model</span><WorkspaceSelect
                  ariaLabel="Video model"
                  className={styles.selectControl}
                  disabled={working || !avatarModels.length}
                  value={avatarModel?.id ?? ""}
                  options={avatarModelOptions}
                  onChange={(value) => setAvatarModelId(value)}
                  placeholder="Unavailable"
                /></label>
                <label className={styles.creatorSetting}><span>Format</span><WorkspaceSelect
                  ariaLabel="Format"
                  className={styles.selectControl}
                  disabled={working || !avatarAspects.length}
                  value={selectedAvatarAspect}
                  options={avatarAspects.map((aspect) => ({ value: aspect, label: aspect }))}
                  onChange={(value) => setAvatarAspect(value as TaskInput["options"]["aspect"])}
                /></label>
                <label className={styles.creatorSetting}><span>Duration</span>{avatarDurationRange ? <DurationInput
                  ariaLabel="Duration in seconds"
                  className={styles.selectControl}
                  value={selectedAvatarDuration}
                  min={avatarDurationRange.min}
                  max={avatarDurationRange.max}
                  disabled={working}
                  onChange={(seconds) => setAvatarDuration(seconds)}
                /> : <WorkspaceSelect
                  ariaLabel="Duration"
                  className={styles.selectControl}
                  disabled={working || !avatarDurationAvailable}
                  value={String(selectedAvatarDuration)}
                  options={avatarDurations.map((duration) => ({ value: String(duration), label: `${duration} seconds` }))}
                  onChange={(value) => setAvatarDuration(Number(value) as TaskInput["options"]["duration"])}
                />}</label>
                <label className={styles.creatorSetting}><span>Resolution</span><WorkspaceSelect
                  ariaLabel="Resolution"
                  className={styles.selectControl}
                  disabled={working || !avatarResolutions.length}
                  value={selectedAvatarResolution}
                  options={avatarResolutions.map((resolution) => ({ value: resolution, label: resolution }))}
                  onChange={(value) => setAvatarResolution(value)}
                  placeholder="Unavailable"
                /></label>
                {avatarSelection && <label className={styles.creatorSetting}><span>Language</span><WorkspaceSelect
                  ariaLabel="Language"
                  className={styles.selectControl}
                  disabled={working || !avatarLanguageOptions.length}
                  value={selectedAvatarLanguage}
                  options={avatarLanguageOptions.map((language) => ({ value: language.value, label: language.label }))}
                  onChange={(value) => setAvatarLanguage(value as TaskInput["options"]["language"])}
                /></label>}
              </div>
              <div className={styles.creatorActions}>
                <span>{avatarModel ? `${avatarModel.durations.join(" / ")}s · ${avatarModel.aspects.join(" / ")} · ${(avatarModel.resolutions[0] ?? "").toUpperCase() || "720p"}` : "Save a draft now; generation depends on model availability"}</span>
                {customer ? <button className={`${styles.button} ${styles.primary}`} disabled={working || !avatarSelection || !avatarProductImages.length || !avatarScript.trim() || avatarModelUnavailable || Boolean(avatarModel && (!avatarAspects.length || !avatarDurationAvailable))} onClick={() => void openAvatarSubmitConfirm()}><span>{busy ? "Checking cost…" : "Generate video"}</span>{busy ? <Loader2 size={16} className={styles.spin} /> : <ArrowRight size={16} />}</button> : <a className={`${styles.button} ${styles.primary}`} href={loginHref}><span>Log in to continue</span><ArrowRight size={16} /></a>}
              </div>
              <p className={styles.creatorSaveNote}>Confirming submits the video for generation right away — you will see the estimated cost first, and progress appears below and in your Library.</p>
            </section>
          </div>
        </>}
        {view === "actors" && !presenterStudioEnabled && <><div className={styles.pageTitle}><h1>AI Avatars</h1><p>Each avatar has its own attached voice profile.</p></div>{renderActors(false)}<div className={styles.footerActions}><button className={`${styles.button} ${styles.primary}`} onClick={() => void navigate("agent")}><span>Create an avatar video </span><ArrowRight size={15} /></button></div></>}
        {view === "images" && <>
          <div className={styles.pageTitle}>
            <h1>AI Image</h1>
            <p>Create product visuals from your own reference photos.</p>
          </div>
          <HomeComposer
            tab="AI Image" showTabs={false} onTabChange={setComposerTab} prompt={prompt} onPromptChange={handleComposerPrompt}
            catalog={catalog} actors={catalog?.actors ?? []} modelId={composerModel} onModelChange={setComposerModel}
            aspect={composerAspect} onAspectChange={setComposerAspect} duration={composerDuration} onDurationChange={setComposerDuration}
            resolution={composerResolution} onResolutionChange={setComposerResolution} creditsNote={composerCreditsNote}
            videoReferenceUrls={videoReferenceUrls} onVideoReferenceUpload={(file) => void uploadVideoReference(file)}
            onVideoReferenceMove={(from, to) => setVideoReferenceUrls((current) => moveItem(current, from, to))}
            videoReferenceFiles={videoReferenceFiles} onVideoFileUpload={(file) => void uploadReferenceFile(file, "video")} onVideoFileRemove={(index) => setVideoReferenceFiles((current) => current.filter((_, i) => i !== index))} onVideoFileMove={(from, to) => setVideoReferenceFiles((current) => moveItem(current, from, to))}
            audioReferenceFiles={audioReferenceFiles} onAudioFileUpload={(file) => void uploadReferenceFile(file, "audio")} onAudioFileRemove={(index) => setAudioReferenceFiles((current) => current.filter((_, i) => i !== index))} onAudioFileMove={(from, to) => setAudioReferenceFiles((current) => moveItem(current, from, to))}
            onVideoReferenceRemove={(index) => setVideoReferenceUrls((current) => current.filter((_, position) => position !== index))}
            imageInput={imageInput} onImageInputChange={setImageInput} onImageReferenceUpload={(file) => void uploadImageReference(file)}
            onImageReferenceRemove={(index) => setImageInput((current) => ({ ...current, assetUrls: current.assetUrls.filter((_, position) => position !== index) }))} onImageReferenceMove={(from, to) => setImageInput((current) => ({ ...current, assetUrls: moveItem(current.assetUrls, from, to) }))}
            siteId={siteId} customerId={customer?.id} pendingReferences={pendingReferences} onAddImageReferenceUrl={addComposerReferenceUrl} onOpenRecreate={curatedVideos.length ? () => setModal("recreate") : undefined} onOpenSkills={promptSkills.length ? () => setModal("skills") : undefined} recreateLabel={activeCuratedTitle} onClearRecreate={() => setActiveCuratedTitle("")} skillLabel={promptSkills.find((skill) => skill.slug === composerSkillSlug)?.title} onClearSkill={() => setComposerSkillSlug("")} csrfToken={csrfToken}
            onImageGenerate={() => void generateImage()} imageGenerateDisabled={!customer || !imageQuote?.available}
            presenterId={composerActorId} presenter={catalog?.actors.find((actor) => actor.actorId === composerActorId) ?? null} presenterLookId={composerActorLookId} onPresenterChange={setComposerActor} onImportUrl={() => setModal("product")} onContinue={continueHomeComposer} onLogin={() => continueToLoginWithDraft()} disabled={busy} canUpload={Boolean(customer)} loginHref={loginHref} imageAdWorkflowSlug={imageAdWorkflowSlug} onImageAdWorkflowChange={setImageAdWorkflowSlug} onOptimizePrompt={() => void optimizeCurrentPrompt()} promptOptimizing={promptOptimizing} {...optimizerHistoryProps}
          />
          {canBrowseTemplates && templatePickerCallout()}
          {customer && <p className={styles.help} style={{ margin: "12px 0 0" }}>
            {!imageInput.assetUrls.length ? "Add a product reference photo to see the price." : imageInput.toolId === "custom" && !imageInput.prompt.trim() ? "Describe your image to see the current price." : imageQuote?.available ? `This generation costs ${creditLabel(imageQuote.credits)}.` : imageQuote ? humanError(imageQuote.reason) : "Checking the current price…"}
          </p>}
          {customer && <section className={styles.section}>
            <div className={styles.sectionHead}><h2>Your images</h2>{imageResults.assets.length > 0 && <button type="button" className={styles.linkButton} onClick={() => { setLibraryTab("images"); void navigate("library"); }}><span>View all images</span><ArrowRight size={14} /></button>}</div>
            {renderImageResultCards("Add a product reference and description above. Saved images will appear here.")}
          </section>}
        </>}
        {view === "twin" && <TwinWorkbench siteId={siteId} customerId={customer?.id} csrfToken={csrfToken} loginHref={loginForCloneView("twin")} onUseActor={(actorId) => {
          void (async () => {
            try {
              const result = await request<{ catalog: WorkspaceCatalog }>("/catalog");
              if (!actorId.startsWith("custom-") || !result.catalog.actors.some((item) => item.actorId === actorId)) throw new Error("This personal presenter is no longer available.");
              setCatalog(result.catalog); setAvatarSelectionId(actorId); setAvatarSelectionLookId(""); await navigate("actors");
            } catch (error) { setMessage(error instanceof Error ? error.message : "Couldn't open your presenter."); }
          })();
        }} />}
        {view === "clone" && <AdCloneWorkbench siteId={siteId} customerId={customer?.id} csrfToken={csrfToken} loginHref={loginForCloneView("clone")} prefill={adClonePrefill} onPrefillConsumed={() => setAdClonePrefill(null)} onOpenTask={(taskId) => { void openTask({ taskId }); }} onOpenSubtitles={(taskId) => {
        setSubtitleNotice(taskId ? "Your finished remix is listed below — choose it in Subtitle Studio to add subtitles or on-screen copy." : "Choose a finished video below to add subtitles or on-screen copy.");
        void navigate("subtitles");
      }} onRemakeStructure={(structurePrompt) => {
        const navigation = navigate("home");
        setComposerTab("AI Video");
        writePromptAt("home:AI Video", structurePrompt.slice(0, WORKSPACE_PROMPT_MAX_LENGTH));
        setComposerSkillSlug("higgsfield-ugc-review-local");
        setComposerOperationSlug("higgsfield-marketing-adapt-video-local");
        setComposerTitle("");
        setMessage("Reference ad structure loaded. Review the prompt and tap Prompt optimization to create an original video prompt.");
        setMessageKind("info");
        void navigation;
      }} />}
        {view === "rewards" && <><div className={styles.pageTitle}><h1>Refer & Earn</h1></div><div className={styles.empty}><Gift size={33} /><h3>A referral program is not active yet</h3><p>Find your video projects in Library.</p><button className={styles.button} onClick={() => void navigate("library")}>Open Library</button></div></>}
      </main>
      <nav className={styles.mobileTabs} aria-label="Primary navigation">
        {mobilePrimaryTabs.map((item) => {
          const Icon = moduleIcons[item.id as keyof typeof moduleIcons];
          const active = isMobileTabActive(item.id);
          return <a key={item.id} href={workspaceViewHref(basePath, item.id)} className={`${styles.mobileTab} ${active ? styles.mobileTabActive : ""}`} aria-current={active ? "page" : undefined} aria-disabled={busy} onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault(); if (!busy) void navigate(item.id);
          }}><Icon size={21} strokeWidth={1.8} aria-hidden="true" /><span>{item.title}</span></a>;
        })}
        <button type="button" className={styles.mobileTab} onClick={() => setMobileOpen(true)} aria-label="More navigation"><Menu size={21} strokeWidth={1.8} aria-hidden="true" /><span>More</span></button>
      </nav>
    </div>
    {(modal === "guide" || modal === "support") && <WorkspaceHelpDialog kind={modal} onClose={closeModal} supportHref={supportPath ?? `${basePath}/contact-us`} accountHref={customer ? accountHref : undefined} />}
    {modal === "templates" && renderTemplatePickerDialog()}
    {detailTask && (() => {
      // Actor tasks list the presenter portrait first as the model reference,
      // then the product photos; other image kinds keep generic captions.
      const detailActor = detailTask.input.actorId ? catalog?.actors.find((entry) => entry.actorId === detailTask.input.actorId) : undefined;
      const detailActorImage = detailActor ? resolveActorLookImage(detailActor, detailTask.input.actorLookId) : undefined;
      const productRefs = detailTask.input.images.productImages ?? [];
      const referenceImageList = [
        ...(detailActorImage && !productRefs.includes(detailActorImage) ? [{ url: detailActorImage, label: "Model reference" }] : []),
        ...productRefs.map((url, index) => ({ url, label: detailActor ? `Product reference ${index + 1}` : `Reference ${index + 1}` })),
        ...Object.entries(detailTask.input.images).filter(([field]) => field !== "productImages").flatMap(([, urls]) => (urls as string[]).map((url) => ({ url, label: "Reference" })))
      ];
      const description = String(detailTask.input.fields.description ?? detailTask.input.creativeDirection ?? Object.values(detailTask.input.fields).find((value) => typeof value === "string" && value.trim()) ?? "").trim();
      const model = (catalog?.familyPickerEnabled
        ? familyForChannel(catalog.families, detailTask.input.modelId)?.displayName
        : undefined) ?? catalog?.models.find((entry) => entry.id === detailTask.input.modelId)?.label;
      const detailView = deriveTaskStatus(detailTask);
      const running = taskStatusInFlight(detailView);
      const failureCode = detailView.status === "failed" ? detailView.failureCode : undefined;
      const failed = Boolean(failureCode);
      const completed = detailView.status === "completed";
      const statusWord = taskStatusLabel(detailTask);
      const statusClass = failed ? styles.detailStatusIconFail : running ? styles.detailStatusIconRun : completed ? styles.detailStatusIconDone : styles.detailStatusIconDraft;
      const finalUrl = detailTask.video?.finalUrl;
      const referenceVideos = detailTask.input.referenceVideos ?? [];
      const referenceAudios = detailTask.input.referenceAudios ?? [];
      const shotClips = (detailTask.storyboard?.shots ?? []).flatMap((shot, index) => {
        const version = shot.versions?.find((item) => item.vid === shot.curVer) ?? shot.versions?.at(-1);
        return version?.clipUrl && version.status === "done" ? [{ key: shot.shotId, label: `Shot ${index + 1}`, url: version.clipUrl }] : [];
      });
      return <div className={styles.modalOverlay} onClick={(event) => { if (event.target === event.currentTarget) setDetailTaskId(null); }}><section className={`${styles.modal} ${styles.detailModal}`} role="dialog" aria-modal="true" aria-label="Generation details">
        <div className={styles.detailHead}>
          <span className={`${styles.detailStatusIcon} ${statusClass}`} aria-hidden="true">{failed ? <X size={19} /> : running ? <Loader2 className={styles.spin} size={19} /> : completed ? <Check size={19} /> : <FileVideo size={18} />}</span>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 10 }}>{detailTask.title}<span style={{ fontSize: 13, fontWeight: 500, color: failed ? "#dc2626" : running ? "#7c3aed" : completed ? "#16a34a" : "#6b7280" }}>{statusWord}{running ? "…" : ""}</span></h2>
            <p className={styles.detailSubtitle}>{failed ? humanError(failureCode) : "View the full details of this generation."}</p>
          </div>
          <button className={styles.iconButton} onClick={() => setDetailTaskId(null)} aria-label="Close dialog"><X size={23} /></button>
        </div>
        <div className={styles.detailGrid}>
          <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
            <div className={styles.detailSection}>
              <p className={styles.detailSectionLabel}><span className={styles.detailBar} />Result</p>
              {finalUrl ? <video controls preload="metadata" poster={videoPosterUrl(renderScopedVideoUrl(finalUrl, detailTask.video?.renderId) ?? finalUrl)} src={webPlaybackUrl(renderScopedVideoUrl(finalUrl, detailTask.video?.renderId))} className={styles.detailVideo} /> : <div className={`${styles.detailPlaceholder} ${failed ? styles.detailPlaceholderFail : ""}`}>{running ? <><Loader2 className={styles.spin} size={22} /><span>Generation in progress…</span></> : failed ? <><X size={22} /><span>Generation failed</span><span className={styles.detailFailReason}>{humanError(failureCode)}</span></> : <><FileVideo size={22} /><span>No video yet</span></>}</div>}
              {finalUrl && <a className={styles.button} style={{ marginTop: 10 }} href={finalUrl} download><Download size={15} /><span>Download</span></a>}
              {finalUrl && <p className={styles.help} style={{ marginTop: 8 }}>Playback streams the video in its generated quality. Download saves the original file.</p>}
            </div>
            {!detailTask.input.direct && shotClips.length > 0 && <div className={styles.detailSection}>
              <p className={styles.detailSectionLabel}><span className={styles.detailBar} />Generated clips</p>
              <div className={styles.detailMediaGrid}>{shotClips.map((clip) => <figure key={clip.key} className={styles.detailMediaItem}><video controls preload="metadata" playsInline src={webPlaybackUrl(clip.url)} /><figcaption><span>{clip.label}</span><a href={clip.url} download><Download size={13} /><span>Download</span></a></figcaption></figure>)}</div>
            </div>}
            {description && <div className={styles.detailSection}>
              <p className={styles.detailSectionLabel}><span className={styles.detailBar} />Your description</p>
              <p className={styles.detailPrompt}>{description}</p>
            </div>}
            {referenceImageList.length > 0 && <div className={styles.detailSection}>
              <p className={styles.detailSectionLabel}><span className={styles.detailBar} />Reference images</p>
              <div className={styles.detailImages}>{referenceImageList.map((entry, index) => <figure key={`${entry.url}-${index}`} className={styles.detailRefItem}><DetailReferenceImage url={entry.url} label={entry.label} /><figcaption>{entry.label}</figcaption></figure>)}</div>
            </div>}
            {referenceVideos.length > 0 && <div className={styles.detailSection}>
              <p className={styles.detailSectionLabel}><span className={styles.detailBar} />Reference videos</p>
              <div className={styles.detailMediaGrid}>{referenceVideos.map((url, index) => <figure key={`${url}-${index}`} className={styles.detailMediaItem}>
                <video controls preload="metadata" src={url} aria-label={`Reference video ${index + 1}`} />
                <figcaption title={mediaFileName(url, `Video ${index + 1}`)}>{mediaFileName(url, `Video ${index + 1}`)}</figcaption>
              </figure>)}</div>
            </div>}
            {referenceAudios.length > 0 && <div className={styles.detailSection}>
              <p className={styles.detailSectionLabel}><span className={styles.detailBar} />Reference audio</p>
              <div className={styles.detailAudioList}>{referenceAudios.map((url, index) => <div key={`${url}-${index}`} className={styles.detailAudioItem}>
                <span className={styles.detailAudioName} title={mediaFileName(url, `Audio ${index + 1}`)}><Headphones size={13} aria-hidden="true" /><span>{mediaFileName(url, `Audio ${index + 1}`)}</span></span>
                <audio controls preload="none" src={url} aria-label={`Reference audio ${index + 1}`} />
              </div>)}</div>
            </div>}
          </div>
          <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
            <div className={styles.detailSection}>
              <p className={styles.detailSectionLabel}><span className={styles.detailBar} />Basic info</p>
              <dl className={styles.detailKv}>
                <dt>Type</dt><dd>Video</dd>
                <dt>Created</dt><dd>{new Date(detailTask.createdAt).toLocaleString()}</dd>
                <dt>Model</dt><dd>{model ?? "—"}</dd>
                <dt>Status</dt><dd>{statusWord}</dd>
              </dl>
            </div>
            <div className={styles.detailSection}>
              <p className={styles.detailSectionLabel}><span className={styles.detailBar} />Submitted parameters</p>
              <div className={styles.detailChips}>
                <span className={styles.detailChip}>Duration<strong>{detailTask.input.options.duration}s</strong></span>
                <span className={styles.detailChip}>Aspect<strong>{detailTask.input.options.aspect}</strong></span>
                {detailTask.input.options.resolution && <span className={styles.detailChip}>Resolution<strong>{detailTask.input.options.resolution}</strong></span>}
                <span className={styles.detailChip}>Reference images<strong>{referenceImageList.length}</strong></span>
                {referenceVideos.length > 0 && <span className={styles.detailChip}>Reference videos<strong>{referenceVideos.length}</strong></span>}
                {referenceAudios.length > 0 && <span className={styles.detailChip}>Reference audio<strong>{referenceAudios.length}</strong></span>}
              </div>
            </div>
          </div>
        </div>
        <div className={styles.detailFooter}>
          {detailView.status === "failed" && detailView.failureStage === "render" && shotClips.length > 0 && <button type="button" className={styles.button} disabled={busy} onClick={() => void retryTaskRender(detailTask.taskId)}><Clapperboard size={15} /><span>Retry render</span></button>}
          <button type="button" className={`${styles.button} ${styles.primary}`} disabled={running} title={running ? "This video is being generated. Wait for it to finish before regenerating." : undefined} onClick={() => prefillFromTask(detailTask)}><RotateCcw size={15} /><span>{running ? "Generating…" : "Regenerate"}</span></button>
        </div>
      </section></div>;
    })()}
    {pendingGenerate && (() => { const model = catalog?.models.find((item) => item.id === pendingGenerate.input.modelId); const options = [model?.label, `${pendingGenerate.input.options.duration}s`, pendingGenerate.input.options.aspect, pendingGenerate.input.options.resolution].filter(Boolean).join(" · "); const pendingQuote = pendingGenerate.quote ?? composerQuote; const credits = pendingQuote?.available && pendingQuote.credits != null ? pendingQuote.credits : undefined; const direct = Boolean(pendingGenerate.input.direct); const totalCredits = credits; return <div className={styles.modalOverlay} onClick={(event) => { if (event.target === event.currentTarget) setPendingGenerate(null); }}><section className={styles.modal} role="dialog" aria-modal="true" aria-label="Confirm generation" style={{ maxWidth: 470 }}>
      <div className={styles.modalHeader}><h2>Confirm generation</h2><button className={styles.iconButton} onClick={() => setPendingGenerate(null)} aria-label="Close dialog"><X size={23} /></button></div>
      <p className={styles.help} style={{ marginTop: 0 }}>{pendingGenerate.scene.name}</p>
      <p className={styles.help}>{options || "\u00a0"}</p>
      <p className={styles.help} style={{ fontWeight: 600, color: "var(--ink)" }}>{totalCredits != null ? `Estimated cost: ${creditLabel(totalCredits)}` : "Credits will be confirmed at checkout."}{balance != null ? ` · Balance: ${creditLabel(balance)}` : ""}</p>
      {totalCredits != null && <p className={styles.help}>{direct ? `This ${pendingGenerate.input.options.duration}s video is generated as one clip. ` : ""}Credits are held when you confirm and returned automatically if generation fails.</p>}
      <p className={styles.help}>After you confirm, the video is generated in the background — progress and the finished video will appear on this page.</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
        <button type="button" className={styles.button} onClick={() => setPendingGenerate(null)}>Cancel</button>
        <button type="button" className={styles.button} disabled={busy} onClick={() => void saveConfirmedDraft()}>Save as draft</button>
        <button type="button" className={`${styles.button} ${styles.primary}`} disabled={busy || (totalCredits != null && balance != null && balance < totalCredits)} onClick={() => void runConfirmedGeneration()}>Generate now</button>
      </div>
    </section></div>; })()}
    {pendingAvatarSubmit && (() => {
      const quote = pendingAvatarSubmit.quote;
      const credits = quote.available && quote.credits != null ? quote.credits : undefined;
      const options = [selectedAvatarModelLabel, `${selectedAvatarDuration}s`, selectedAvatarAspect, selectedAvatarResolution].filter(Boolean).join(" · ");
      return <div className={styles.modalOverlay} onClick={(event) => { if (event.target === event.currentTarget) setPendingAvatarSubmit(null); }}><section className={styles.modal} role="dialog" aria-modal="true" aria-label="Confirm video submission" style={{ maxWidth: 470 }}>
        <div className={styles.modalHeader}><h2>Confirm video submission</h2><button className={styles.iconButton} onClick={() => setPendingAvatarSubmit(null)} aria-label="Close dialog"><X size={23} /></button></div>
        <p className={styles.help} style={{ marginTop: 0 }}>{avatarSelection ? `${avatarSelection.name} · Presenter video` : "Presenter video"}</p>
        <p className={styles.help}>{options || "\u00a0"}</p>
        {!quote.available ? <p className={styles.help} style={{ fontWeight: 600, color: "#b91c1c" }}>{humanError(quote.reason) || "Generation isn't available with these settings."}</p>
          : <p className={styles.help} style={{ fontWeight: 600, color: "var(--ink)" }}>{credits != null ? `Estimated cost: ${creditLabel(credits)}` : "Credits will be confirmed at checkout."}{balance != null ? ` · Balance: ${creditLabel(balance)}` : ""}</p>}
        {quote.available && credits != null && <p className={styles.help}>Priced the same as image-to-video for now. Credits are held when a shot generates and returned automatically if generation fails.</p>}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
          <button type="button" className={styles.button} onClick={() => setPendingAvatarSubmit(null)}>Cancel</button>
          <button type="button" className={styles.button} disabled={busy} onClick={() => { setPendingAvatarSubmit(null); void saveAvatarDraft(); }}>Save as draft</button>
          <button type="button" className={`${styles.button} ${styles.primary}`} disabled={busy || !quote.available || (credits != null && balance != null && balance < credits)} onClick={() => { setPendingAvatarSubmit(null); void createAvatarGeneration(); }}>Generate now</button>
        </div>
      </section></div>;
    })()}
    {modal === "product" && <div className={styles.modalOverlay} onClick={(event) => { if (event.target === event.currentTarget) closeModal(); }}><section ref={privateModalRef} className={styles.modal} role="dialog" aria-modal="true" aria-label="Add your product"><div className={styles.modalHeader}><h2>Add your product</h2><button className={styles.iconButton} onClick={closeModal} aria-label="Close dialog"><X size={23} /></button></div><p className={styles.help} style={{ margin: "0 0 10px" }}>Or import product details from a product page</p><ProductUrlImport siteId={siteId} customerId={customer?.id} csrfToken={csrfToken} loginHref={loginHref} onImported={importProduct} onImportedMany={importProducts} />{message && <div className={`${styles.notice} ${styles.error}`} role="alert">{message}</div>}</section></div>}
    <ActorSceneDialog
      actor={actorSceneDialogActor}
      initialLookId={actorSceneDialog?.lookId}
      open={Boolean(actorSceneDialogActor)}
      busy={working}
      actionLabel={task ? "Use this actor" : presenterStudioEnabled ? "Use this presenter" : "Use in a video"}
      onClose={() => setActorSceneDialog(null)}
      onUse={(pickedActor, pickedLook) => {
        setActorSceneDialog(null);
        if (task) {
          updateInput((input) => ({ ...input, actorId: pickedActor.actorId, ...(pickedLook && !pickedLook.isDefault ? { actorLookId: pickedLook.lookId } : { actorLookId: undefined }) }));
          setAvatarLanguage(pickedActor.voice.language);
          setModal(null);
          return;
        }
        if (presenterStudioEnabled) {
          setAvatarSelectionId(pickedActor.actorId);
          setAvatarSelectionLookId(pickedLook && !pickedLook.isDefault ? pickedLook.lookId : "");
          setAvatarLanguage(pickedActor.voice.language);
          setModal(null);
          return;
        }
        void startAvatarVideo(pickedActor, pickedLook);
      }}
    />
    {modal === "actors" && <div className={styles.modalOverlay} onClick={(event) => { if (event.target === event.currentTarget) closeModal(); }}><section ref={privateModalRef} className={`${styles.modal} ${presenterStudioEnabled ? styles.actorPickerModal : ""}`} role="dialog" aria-modal="true" aria-label="Choose an actor"><div className={styles.modalHeader}><div><h2>{presenterStudioEnabled ? "Choose an actor" : "Choose your avatar"}</h2>{presenterStudioEnabled && <p className={styles.help}>Preview voice profiles and choose who appears in your video.</p>}</div><button className={styles.iconButton} onClick={closeModal} aria-label="Close dialog"><X size={23} /></button></div>{message && <div className={`${styles.notice} ${styles.error}`} role="alert">{message}</div>}{renderActors(Boolean(task) || (presenterStudioEnabled && view === "actors"))}{!task && (!presenterStudioEnabled || view !== "actors") && <div className={styles.notice}>Choose a video scene first to select the actor for your saved task.</div>}</section></div>}
    {modal === "recreate" && <div className={styles.modalOverlay} onClick={(event) => { if (event.target === event.currentTarget) closeModal(); }}><section className={styles.modal} role="dialog" aria-modal="true" aria-label="Recreate a featured video">
      <div className={styles.modalHeader}><div><h2>Recreate a featured video</h2><p className={styles.help}>Pick an example. We prefill a short prompt and its reference frames — adjust them to your product.</p></div><button className={styles.iconButton} onClick={closeModal} aria-label="Close dialog"><X size={23} /></button></div>
      {curatedVideos.length === 0 ? <p className={styles.modalEmpty}>No featured videos are published yet.</p> : null}
      <div className={styles.modalShowcaseGrid}>
        {curatedVideos.map((video) => <button key={video.id} type="button" className={styles.showcaseCard} onClick={() => { applyCuratedVideo(video); closeModal(); }}>
          <span className={styles.showcaseCover}><img loading="lazy" decoding="async" src={video.cover} alt="" /></span>
          <span className={styles.showcaseCopy}><strong>{video.title}</strong><span>{video.creator}</span></span>
          <span className={styles.showcaseUse}>Use this video</span>
        </button>)}
      </div>
    </section></div>}
    {modal === "promptOptimizer" && (() => {
      const imageOptimization = promptOptimizer?.medium === "image";
      const includedStyleSlug = resolveActivePromptStyleSlug(promptSkills, composerSkillSlug);
      const baseSkillTitle = promptSkills.find((skill) => skill.slug === includedStyleSlug)?.title;
      const operationSkillTitle = promptSkills.find((skill) => skill.slug === resolveActivePromptOperationSlug(promptSkills, composerOperationSlug))?.title;
      const skillTitle = imageOptimization ? (promptOptimizer?.skillTitle ?? "") : [baseSkillTitle, operationSkillTitle].filter(Boolean).join(" + ");
      const batches = promptOptimizer?.batches ?? [];
      const { batch: activeBatch, index: activeBatchIndex } = activeOptimizerBatch(promptOptimizer);
      const optimizerVariants = activeBatch?.variants ?? promptOptimizer?.variants ?? [];
      const selectedVariant = optimizerVariants[optimizerVariantIndex] ?? optimizerVariants[0];
      const displayedPrompt = selectedVariant?.prompt ?? promptOptimizer?.optimizedPrompt ?? "";
      const hasResult = Boolean(displayedPrompt) && (promptOptimizer?.status === "succeeded" || batches.length > 0);
      const activeConversationId = promptOptimizer?.conversationId ?? "";
      const optimizerConversations = loadOptimizerConversations(imageOptimization ? "image" : "video");
      const previousConversations = optimizerConversations.filter((conversation) => conversation.id !== activeConversationId);
      const activeVersionLabel = optimizerVersionLabel(activeBatchIndex);
      const promptPositionLabel = activeVersionLabel;
      const activeSourcePrompt = activeBatch?.sourcePrompt ?? promptOptimizer?.sourcePrompt ?? "";
      const feedbackSuggestions = ensurePromptOptimizationSuggestions(
        imageOptimization ? "image" : "video",
        displayedPrompt,
        activeBatch?.suggestions
      );
      const canRegenerate = Boolean(selectedVariant?.prompt) && !promptOptimizing;
      const primaryAction = hasResult ? adoptOptimizedPrompt : promptOptimizer?.status === "failed" ? retryPromptOptimization : undefined;
      const optimizerElapsedSeconds = promptOptimizer?.startedAt ? Math.max(0, Math.floor((optimizerClock - promptOptimizer.startedAt) / 1000)) : 0;
      const optimizerElapsed = formatOptimizerElapsed(optimizerElapsedSeconds);
      return <div className={styles.modalOverlay} onClick={(event) => { if (event.target === event.currentTarget) dismissPromptOptimizerModal(); }}><section ref={privateModalRef} className={`${styles.modal} ${styles.optimizerModal}`} role="dialog" aria-modal="true" aria-label="Prompt optimization">
        <div className={styles.optimizerHead}>
          <span className={styles.optimizerBadge} aria-hidden="true"><WandSparkles size={21} /></span>
          <div className={styles.optimizerHeadCopy}>
            <h2>{imageOptimization ? "Image prompt optimization" : "Prompt optimization"}</h2>
            <p>{imageOptimization ? `Improve your image prompt for the selected ad type${skillTitle ? ` (${skillTitle})` : ""}.` : `Improve your prompt for the selected style${skillTitle ? ` (${skillTitle})` : ""}.`} Usually takes about 1 minute; with multiple reference photos, 1–2 minutes. You can ask for changes afterward and choose the version you want to keep.</p>
          </div>
          <button className={styles.iconButton} onClick={dismissPromptOptimizerModal} aria-label="Close dialog"><X size={23} /></button>
        </div>
        {promptOptimizer && <div className={styles.optimizerBody}>
          {(promptOptimizer.status === "submitting" || promptOptimizer.status === "polling") && <div className={styles.optimizerProgress} role="status" aria-live="polite">
            <div className={styles.optimizerProgressCopy}>
              <Loader2 size={15} className={styles.spin} aria-hidden="true" />
              <span>{promptOptimizer.lastRequest?.followUp ? "Updating your prompt — " : ""}{optimizerStageLabel(promptOptimizer)}</span>
              {promptOptimizer.startedAt ? <span className={styles.optimizerElapsed}>{optimizerElapsed}</span> : null}
            </div>
            <div className={styles.optimizerProgressTrack} aria-hidden="true"><span className={styles.optimizerProgressBar} /></div>
            {optimizerElapsedSeconds >= OPTIMIZER_SLOW_HINT_SECONDS && <p className={styles.optimizerSlowHint}>Still working — this one is taking a little longer than usual.</p>}
          </div>}
          {promptOptimizer.status === "failed" && <div className={`${styles.notice} ${styles.error}`} role="alert" style={{ margin: 0 }}>{promptOptimizer.error || "Prompt optimization failed."}</div>}
          {promptOptimizer.viewingPreviousBrief && <div className={styles.notice} style={{ margin: 0 }}>You're viewing an earlier version. Pick the version you want to use, or start a new optimization.</div>}
          <div className={styles.optimizerWorkspace}>
            <div className={styles.optimizerMain}>
              <details className={styles.optimizerOriginal}>
                <summary><span>Your original prompt</span><span>{activeSourcePrompt.length} characters</span></summary>
                <p className={styles.optimizerText}>{activeSourcePrompt}</p>
              </details>
              {hasResult ? <div className={`${styles.optimizerCard} ${styles.optimizerResult}`}>
                <div className={styles.optimizerResultHead}>
                  <div className={styles.optimizerResultTitle}>
                    <span className={styles.optimizerRoundBadge}>{promptPositionLabel}</span>
                    <h3>Optimized prompt</h3>
                    {skillTitle ? <p className={styles.optimizerResultMeta}>{skillTitle}</p> : null}
                  </div>
                  <button type="button" className={styles.optimizerCopy} onClick={() => { void writeTextToClipboard(displayedPrompt).then((copied) => { if (!copied) return; setCopiedOptimizedPrompt(true); window.setTimeout(() => setCopiedOptimizedPrompt(false), 1600); }); }}>
                    {copiedOptimizedPrompt ? <Check size={13} /> : <Copy size={13} />}<span>{copiedOptimizedPrompt ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <div className={styles.optimizerPromptScroll}>
                  <p className={styles.optimizerText}>{displayedPrompt}</p>
                </div>
              </div> : promptOptimizing ? <div className={styles.optimizerEmptyState} role="status" aria-live="polite">
                <Loader2 size={22} className={styles.spin} aria-hidden="true" />
                <strong>Optimizing your prompt…</strong>
                <span>Usually takes about 1 minute; with multiple reference photos, 1–2 minutes. Your versions stay here so you can come back anytime.</span>
                <div className={styles.optimizerSkeleton} aria-hidden="true"><span /><span /><span /><span /></div>
              </div> : null}
            </div>
            <aside className={styles.optimizerSide}>
              <div className={styles.optimizerSideSection}>
                <div className={styles.optimizerSideHead}><span>Saved versions</span><span>{batches.length ? `${batches.length} ${batches.length === 1 ? "version" : "versions"}` : promptOptimizing ? "Creating…" : "None yet"}</span></div>
                {batches.length ? <div className={styles.optimizerVersionList} role="radiogroup" aria-label="Saved versions">
                  {batches.map((batch, index) => {
                    const versionLabel = optimizerVersionLabel(index);
                    const isActive = index === activeBatchIndex;
                    return <button
                      key={`${batch.createdAt}-${batch.round}-${index}`}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      className={`${styles.optimizerVersionCard} ${isActive ? styles.optimizerVersionCardActive : ""}`}
                      onClick={() => { setPromptOptimizer((current) => current ? { ...current, activeBatchIndex: index } : current); setOptimizerVariantIndex(0); }}
                    >
                      <span className={styles.optimizerVersionRadio} aria-hidden="true">{isActive ? <Check size={12} /> : null}</span>
                      <span className={styles.optimizerVersionCopy}>
                        <span className={styles.optimizerVersionLabel}><strong>{versionLabel}</strong></span>
                        {batch.feedback ? <span className={styles.optimizerVersionSummary}>Based on your changes</span> : null}
                      </span>
                    </button>;
                  })}
                </div> : <p className={styles.optimizerRefineHelp}>{promptOptimizing ? "Your first prompt will appear here when it's ready." : "Your optimized prompts will appear here."}</p>}
              </div>
              {previousConversations.length ? <div className={styles.optimizerSideSection}>
                <div className={styles.optimizerSideHead}><span>Earlier prompts</span><span>{previousConversations.length} saved</span></div>
                <div className={styles.optimizerHistoryList}>
                  {previousConversations.map((conversation) => <div key={conversation.id} className={styles.optimizerHistoryItem}>
                    <button
                      type="button"
                      className={styles.optimizerHistoryOpen}
                      disabled={promptOptimizing}
                      onClick={() => openOptimizerConversation(conversation, imageOptimization ? "image" : "video", { viewingPreviousBrief: true })}
                    >
                      <strong title={conversation.sourcePrompt}>{optimizerConversationTitle(conversation.sourcePrompt)}</strong>
                      <span>{`${conversation.batches.length} version${conversation.batches.length === 1 ? "" : "s"} · ${shortDate(new Date(conversation.updatedAt).toISOString())}`}</span>
                    </button>
                    <button
                      type="button"
                      className={`${styles.optimizerHistoryCopy} ${copiedHistoryPromptId === conversation.id ? styles.optimizerHistoryCopyDone : ""}`}
                      disabled={!conversation.sourcePrompt.trim()}
                      onClick={() => {
                        const promptText = conversation.sourcePrompt.trim();
                        void writeTextToClipboard(promptText).then((copied) => {
                          if (!copied) return;
                          setCopiedHistoryPromptId(conversation.id);
                          window.setTimeout(() => setCopiedHistoryPromptId((current) => current === conversation.id ? null : current), 1600);
                        });
                      }}
                      title={copiedHistoryPromptId === conversation.id ? "Copied" : "Copy prompt"}
                      aria-label={copiedHistoryPromptId === conversation.id ? "Copied earlier prompt" : "Copy earlier prompt"}
                    >
                      {copiedHistoryPromptId === conversation.id ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                    </button>
                  </div>)}
                </div>
              </div> : null}
              {!imageOptimization && includedStyleSlug === "higgsfield-ugc-review-local" ? <div className={styles.optimizerSideSection}>
                <div className={styles.optimizerSideHead}><span>Use &amp; before/after tips</span></div>
                <p className={styles.optimizerRefineHelp}>To show use or a before/after change, include it in your original prompt: how the product is used (for example, open it and take one tablet with water), what should change (before → after or left/right), and any confirmed result.</p>
                <p className={styles.optimizerRefineHelp}>Add real before/after photos first with Add photos and refer to them as @img1, @img2… Only include confirmed usage and results. For natural UGC, write ordinary everyday details and a real room rather than a polished ad script. To edit the original prompt, close this dialog and start a new optimization.</p>
              </div> : null}
              <div className={styles.optimizerRefine}>
                <div className={styles.optimizerSideHead}><span>Adjust this prompt</span></div>
                <p className={styles.optimizerRefineHelp}>Tell us what you'd like to change. Product details, reference images, and dialogue will stay the same.</p>
                {hasResult ? <>
                  {feedbackSuggestions.length > 0 ? <div className={styles.optimizerSuggestions} aria-label="Quick suggestions">
                    {feedbackSuggestions.map((suggestion) => <button key={`${suggestion.label}-${suggestion.feedback}`} type="button" className={styles.optimizerSuggestion} disabled={promptOptimizing} onClick={() => setOptimizerFeedback(suggestion.feedback)}>{suggestion.label}</button>)}
                  </div> : null}
                  <label className={styles.optimizerFeedbackLabel} htmlFor="optimizer-feedback">What would you like to change?</label>
                  <textarea
                    id="optimizer-feedback"
                    className={styles.optimizerFeedbackInput}
                    value={optimizerFeedback}
                    onChange={(event) => setOptimizerFeedback(event.target.value)}
                    maxLength={1500}
                    rows={4}
                    placeholder={imageOptimization ? "e.g. Make the lighting softer and keep the product centered. Keep the same framing and product look." : "e.g. Make the opening faster and add a product close-up. Keep the product details and dialogue unchanged."}
                    disabled={promptOptimizing}
                  />
                  <div className={styles.optimizerFeedbackMeta}><span>{optimizerFeedback.length}/1500</span></div>
                  <button type="button" className={`${styles.button} ${styles.primary} ${styles.optimizerRegenerate}`} disabled={!canRegenerate} onClick={() => void regenerateOptimizedPrompt()}>
                    {promptOptimizing ? <><Loader2 size={15} className={styles.spin} /><span>Updating your prompt…</span></> : <><Sparkles size={15} /><span>Update prompt</span></>}
                  </button>
                </> : <p className={styles.optimizerRefineHelp}>Once your optimized prompt is ready, you can ask for changes here.</p>}
              </div>
            </aside>
          </div>
          <div className={styles.optimizerFooter}>
            <div className={styles.optimizerFooterMeta}>{hasResult ? activeVersionLabel : promptOptimizing ? "Optimizing…" : ""}</div>
            <div className={styles.optimizerFooterActions}>
              {promptOptimizing && <button type="button" className={styles.linkButton} onClick={() => void cancelPromptOptimization()}>Cancel</button>}
              {hasResult && !promptOptimizing && <button type="button" className={styles.linkButton} onClick={restartPromptOptimization}>Start new optimization</button>}
              {promptOptimizer.status === "failed" && hasResult && !promptOptimizing && <button type="button" className={styles.linkButton} onClick={retryPromptOptimization}>{promptOptimizer.lastRequest?.followUp ? "Retry changes" : "Try again"}</button>}
              {promptOptimizer.status === "failed" && !hasResult && <button type="button" className={styles.linkButton} onClick={dismissPromptOptimizerModal}>Close</button>}
              <button type="button" className={`${styles.button} ${styles.primary}`} disabled={promptOptimizing || !primaryAction} onClick={() => primaryAction?.()}>
                {hasResult && !promptOptimizing ? <><Check size={16} /><span>Use this version</span></>
                  : promptOptimizer.status === "failed" && !hasResult ? <><WandSparkles size={15} /><span>Try again</span></>
                  : <><Loader2 size={15} className={styles.spin} /><span>{promptOptimizing ? "Optimizing…" : "Use this version"}</span></>}
              </button>
            </div>
          </div>
        </div>}
      </section></div>;
    })()}
    {batchScene && <BatchDraftDialog open={batchOpen} initialSceneId={batchScene.id} initialInput={composerInput(batchScene)} scenes={catalog?.scenes.map((item) => ({ id: item.id, label: item.name })) ?? []} disabled={busy} onClose={() => setBatchOpen(false)} onSubmit={(items) => void createBatch(items)} />}

  </div>;

  function selectTemplate(option: WorkspaceTemplateOption) {
    // Every asset the template was built from opens in the composer's
    // reference slots; its finished example video never does.
    const referenceImages = (option.referenceImageUrls ?? []).slice(0, 4);
    const referenceVideos = (option.referenceVideoUrls ?? []).slice(0, 4);
    if (option.kind === "video") {
      setView("video");
      setComposerTab("AI Video");
      writePromptAt("video:AI Video", option.prompt);
      setComposerAspect(option.aspect);
      setComposerDuration(option.duration);
      setVideoReferenceUrls(referenceImages);
      setVideoReferenceFiles(referenceVideos);
    } else {
      setView("images");
      setComposerTab("AI Image");
      setImageInput((current) => ({ ...current, prompt: option.prompt, aspect: option.aspect, toolId: option.imageTool, assetUrls: referenceImages }));
    }
    setPresets((current) => ({ ...current, [option.kind]: option }));
    setPresetSceneId(option.sceneId);
    setSelectedSceneId(option.sceneId);
    setComposerTitle(option.title);
    setMessage("");
    const url = new URL(window.location.href);
    url.pathname = staticViewHref(basePath, option.kind === "photo" ? "images" : "video");
    url.search = "";
    url.hash = "";
    window.history.replaceState(window.history.state, "", url);
    setModal(null);
    const main = document.querySelector<HTMLElement>(`main.${styles.main}`);
    window.requestAnimationFrame(() => main?.scrollTo({ top: 0, behavior: "smooth" }));
  }

  function renderTemplatePickerDialog() {
    return <div className={styles.modalOverlay} onClick={(event) => { if (event.target === event.currentTarget) closeModal(); }}><section ref={privateModalRef} className={`${styles.modal} ${styles.templateGalleryModal}`} role="dialog" aria-modal="true" aria-label="Choose a product template">
      <div className={styles.modalHeader}><div><h2>Choose a product template</h2><p className={styles.help}>Pick a scene from the storefront gallery to fill your workspace prompt.</p></div><button className={styles.iconButton} onClick={closeModal} aria-label="Close dialog"><X size={23} /></button></div>
      <label className={styles.templateSearch}><Search size={18} /><input type="search" value={templateSearch} onChange={(event) => setTemplateSearch(event.target.value)} aria-label="Search templates" placeholder="Search templates" /></label>
      <div className={styles.templateFilters} role="group" aria-label="Template type">
        <span className={styles.templateScopeLabel}>{templateModuleKind === "photo" ? "Photo templates" : "Video templates"}</span>
      </div>
      {templateCategories.length > 0 && <div className={styles.templateCategories} role="group" aria-label="Template category">
        <button type="button" aria-pressed={templateCategoryFilter === "all"} className={templateCategoryFilter === "all" ? styles.templateFilterActive : ""} onClick={() => setTemplateCategoryFilter("all")}>All categories</button>
        {templateCategories.map((category) => <button type="button" key={category.id} aria-pressed={templateCategoryFilter === category.id} className={templateCategoryFilter === category.id ? styles.templateFilterActive : ""} onClick={() => setTemplateCategoryFilter(category.id)}>{category.label}</button>)}
      </div>}
      <p className={styles.templateResultCount} aria-live="polite">{visibleTemplates.length} {visibleTemplates.length === 1 ? "template" : "templates"}</p>
      {visibleTemplates.length ? <div className={styles.templateGalleryGrid}>{visibleTemplates.map((option) => <button type="button" key={option.presetId} className={`${styles.templateGalleryCard} ${activePreset?.presetId === option.presetId ? styles.templateGalleryCardSelected : ""}`} onClick={() => selectTemplate(option)} aria-label={`Use ${option.title}`}>
        {/* This is the public preview already used by the homepage picker. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img loading="lazy" decoding="async" src={option.previewUrl} alt={option.imageAlt} />
        <span className={styles.templateGalleryCardCopy}><span className={styles.templateGalleryCardMeta}>{option.categoryIds.slice(0, 2).map((categoryId) => { const category = templateCategories.find((item) => item.id === categoryId); return category ? <small key={category.id}>{category.label}</small> : null; })}</span><strong>{option.title}</strong><span className={styles.templateGalleryCardAction}>{activePreset?.presetId === option.presetId ? <><Check size={15} /> Selected</> : <>Use this template <ArrowRight size={15} /></>}</span></span>
      </button>)}</div> : <div className={styles.templateGalleryEmpty}><Clapperboard size={26} /><p>No templates match your search.</p></div>}
    </section></div>;
  }

  function renderTemplate(preset: WorkspacePreset) {
    const video = preset.kind === "video";
    const selectedScene = task?.sceneId ?? (view === "agent" && selectedSceneId ? selectedSceneId : presetSceneId ?? preset.sceneId);
    return <section className={styles.templateSummary} data-testid="workspace-template" aria-label="Selected template">
      {/* A style preview is not a customer product or a generation reference. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={styles.templatePreview} src={preset.previewUrl} alt={preset.title} decoding="async" />
      <div className={styles.templateCopy}><span className={styles.badge}>{video ? "Video template" : "Image template"}</span><h2>{preset.title}</h2><p>Use this style with your own product photos and details.</p>
        {video && !task && presenterStudioEnabled && <div className={styles.templateScene}><span>Video scene</span><strong>{catalog?.scenes.find((item) => item.id === selectedScene)?.name ?? selectedScene}</strong></div>}
        {video && !task && !presenterStudioEnabled && <div className={styles.templateScene}><span>Video scene</span><WorkspaceSelect
          ariaLabel="Video scene"
          value={selectedScene}
          disabled={working}
          options={sceneOptions}
          onChange={(value) => {
            const nextScene = value as WorkspacePreset["sceneId"]; setPresetSceneId(nextScene);
            if (view === "agent" && selectedSceneId) { setSelectedSceneId(nextScene); window.history.replaceState({ ...window.history.state, scene: nextScene }, ""); }
          }}
        /></div>}
        {video && task && <p>{catalog?.scenes.find((item) => item.id === selectedScene)?.name}</p>}
      </div>
      {!task && <button className={styles.iconButton} disabled={working} aria-label="Remove template" onClick={() => {
        setPresets((current) => ({ ...current, [preset.kind]: undefined })); setPresetSceneId(undefined); setComposerTitle(""); setPrompt("");
        setVideoReferenceUrls([]); setVideoReferenceFiles([]); setAudioReferenceFiles([]); setComposerProducts([]);
        if (!video) setImageInput((current) => ({ ...current, prompt: "", assetUrls: [], toolId: "custom" }));
        const url = new URL(window.location.href); url.pathname = staticViewHref(basePath, view);
        url.search = ""; url.hash = "";
        window.history.replaceState(window.history.state, "", url);
      }}><X size={18} /></button>}
    </section>;
  }

  function templatePickerCallout() {
    return <section className={styles.templatePickerCallout} aria-label="Product templates">
      <div className={styles.templatePickerMessage}>
        <span className={styles.templatePickerIcon}><Clapperboard size={20} /></span>
        <span className={styles.templatePickerText}><strong>Start with a ready-made scene</strong><span>Choose a template from the storefront scene gallery.</span></span>
      </div>
      <button type="button" className={`${styles.button} ${styles.primary} ${styles.templatePickerButton}`} onClick={() => setModal("templates")}><Clapperboard size={16} /><span>Choose a template</span><ArrowRight size={15} /></button>
    </section>;
  }

  async function startAvatarVideo(item: ActorAsset, look?: ActorLook | null) {
    const presenter = catalog?.scenes.find((entry) => entry.needsActor);
    if (!presenter) return;
    try { await persist(); } catch { return; }
    const selectedLook = resolveActorLook(item, look?.lookId);
    setComposerActorId(item.actorId);
    setComposerActorLookId(selectedLook && !selectedLook.isDefault ? selectedLook.lookId : "");
    await selectScene(presenter, { title: `${item.name} product video` });
    setModal(null);
  }

  async function startCloneImage(item: ActorAsset, lookId?: string) {
    const navigation = navigate("images");
    const imageUrl = resolveActorLookImage(item, lookId);
    setImageInput((current) => ({ ...current, assetUrls: [imageUrl, ...current.assetUrls.filter((url) => url !== imageUrl)].slice(0, 4) }));
    setComposerTab("AI Image");
    setModal(null);
    await navigation;
    setMessage(`${item.name} is ready as an image reference. Describe the image you want.`);
    setMessageKind("info");
  }

  function languageLabel(language: string) { return catalog?.languages.find((item) => item.value === language)?.label ?? language; }

  /** Load a saved task's prompt and settings back into the composer with an enhancement operation ready. */
  function startTaskVariation(item: WorkspaceTask, operation: "variations" | "openings") {
    const source = String(item.input.fields.description ?? item.input.creativeDirection ?? Object.values(item.input.fields).find((value) => typeof value === "string" && value.trim()) ?? "").trim();
    if (!source) {
      setMessage("This task has no saved prompt to reuse. Open it and add a prompt first.");
      setMessageKind("error");
      return;
    }
    // Reopen a remix where it was created instead of dropping it into Home.
    if (isAdCloneTask(item)) {
      const snapshot = adCloneSnapshotFromTask(item);
      if (snapshot) {
        setDetailTaskId(null);
        setAdClonePrefill({
          ...snapshot,
          prompt: snapshot.prompt.slice(0, WORKSPACE_PROMPT_MAX_LENGTH),
          nonce: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
          notice: operation === "variations"
            ? "Loaded from Library. Edit the prompt or settings and generate a variation."
            : "Loaded from Library. Edit the prompt or settings and generate a new opening."
        });
        void navigate("clone");
        return;
      }
    }
    const nextPrompt = source.slice(0, WORKSPACE_PROMPT_MAX_LENGTH);
    const baseStyle = resolvePromptStyleForTaskVariation(item.input.options.style, promptSkills);
    setDetailTaskId(null);
    resetPromptOptimizationState();
    const navigation = navigate("home");
    setComposerTab("AI Video");
    writePromptAt("home:AI Video", nextPrompt);
    if (item.input.modelId) setComposerModel(item.input.modelId);
    setComposerAspect(item.input.options.aspect);
    setComposerDuration(item.input.options.duration);
    setComposerResolution(item.input.options.resolution ?? "");
    const restoredVariationActor = item.input.actorId
      ? catalog?.actors.find((actor) => actor.actorId === item.input.actorId)
      : undefined;
    const variationActorImages = new Set([
      ...(restoredVariationActor ? [restoredVariationActor.imageUrl, restoredVariationActor.portraitFallbackUrl] : []),
      ...(restoredVariationActor ? actorLooks(restoredVariationActor).flatMap((look) => [look.imageUrl, look.portraitFallbackUrl]) : [])
    ].filter((url): url is string => Boolean(url)));
    const variationProductImages = Array.from(new Set(
      Object.values(item.input.images)
        .flat()
        .filter((url): url is string => typeof url === "string" && url.length > 0 && !variationActorImages.has(url))
    ));
    const variationModel = homeComposerVideoOptions(
      catalog,
      item.input.modelId ?? composerModel,
      item.input.options.aspect,
      item.input.options.duration,
      item.input.options.resolution ?? ""
    ).model;
    const variationReferenceLimit = variationModel?.referenceImageMax ?? 12;
    setVideoReferenceUrls(variationProductImages.slice(0, variationReferenceLimit));
    setVideoReferenceFiles(item.input.referenceVideos ?? []);
    setAudioReferenceFiles(item.input.referenceAudios ?? []);
    if (item.input.actorId) {
      setComposerActorId(item.input.actorId);
      setComposerActorLookId(item.input.actorLookId ?? "");
    } else {
      setComposerActorId("");
      setComposerActorLookId("");
    }
    setComposerSkillSlug(baseStyle);
    setComposerOperationSlug(operation === "variations" ? "higgsfield-ad-multiplier-local" : "higgsfield-marketing-hook-variants-local");
    setComposerRequestedOutputCount(0);
    setComposerTitle("");
    setMessage(operation === "variations"
      ? "Example loaded. Review the prompt and tap Prompt optimization to generate a version before generating."
      : "Example loaded. Review the prompt and tap Prompt optimization to generate an opening before generating.");
    setMessageKind("info");
    void navigation;
  }

  function renderImageResultCards(emptyDescription: string) {
    const recentAssets = recentImageAssets(imageResults.assets);
    const activeJobs = imageResults.jobs.filter((job) => isActiveImageJob(job.status) && !imageResults.assets.some((asset) => asset.jobId === job.id)).slice(0, 3);
    const failedJobs: ImageResult["jobs"] = [];
    for (const job of imageResults.jobs) {
      if (isActiveImageJob(job.status)) continue;
      if (isFailedImageJob(job.status)) {
        if (!imageResults.assets.some((asset) => asset.jobId === job.id)) failedJobs.push(job);
        if (failedJobs.length >= 3) break;
        continue;
      }
      if (job.status === "succeeded") break;
    }
    const hasResults = Boolean(imageGenerationError) || activeJobs.length > 0 || failedJobs.length > 0 || recentAssets.length > 0;
    return <>
      <div className={styles.taskGrid} style={{ marginTop: 16 }}>
        {imageGenerationError && <article className={styles.taskCard}>
          <div className={`${styles.taskCover} ${styles.taskCoverFailed}`}><ImageIcon size={28} /></div>
          <div className={styles.taskContent}>
            <h3>Image generation failed</h3>
            <p>{imageGenerationError}</p>
          </div>
        </article>}
        {activeJobs.map((job) => <article key={job.id} className={styles.taskCard}>
          <div className={styles.taskCover}><Loader2 size={28} className={styles.spin} /></div>
          <div className={styles.taskContent}>
            <h3>Generating your image…</h3>
            <p><span>{job.creditsReserved}</span><span> credits reserved</span></p>
          </div>
        </article>)}
        {failedJobs.map((job) => <article key={job.id} className={styles.taskCard}>
          <div className={`${styles.taskCover} ${styles.taskCoverFailed}`}><ImageIcon size={28} /></div>
          <div className={styles.taskContent}>
            <h3>Image generation failed</h3>
            <p>{imageJobFailureText(job.error)}</p>
          </div>
        </article>)}
        {recentAssets.map((asset) => <article key={asset.id} className={styles.taskCard}>
          <div className={styles.taskCover}><img loading="lazy" decoding="async" src={asset.previewUrl} alt={asset.label || "Generated image"} /></div>
          <div className={styles.taskContent}>
            <h3>{asset.label || "Generated image"}</h3>
            <a href={asset.downloadUrl || asset.previewUrl} download className={styles.linkButton}><Download size={15} /><span>Download</span></a>
          </div>
        </article>)}
      </div>
      {!hasResults && <div className={styles.empty} style={{ marginTop: 16 }}>
        <ImageIcon size={32} /><h3>Your images will appear here</h3><p>{emptyDescription}</p>
      </div>}
    </>;
  }

  function viewLibraryRecord(taskId?: string | null) {
    if (taskId) setDetailTaskId(taskId);
    void navigate("library");
  }

  function renderTaskCards(items: WorkspaceTask[]) {
    return <div className={styles.taskGrid} translate="no">{items.map((item) => {
      const scene = catalog?.scenes.find((entry) => entry.id === item.sceneId);
      const model = catalog?.models.find((entry) => entry.id === item.input.modelId)?.label;
      const description = cardDescription(String(item.input.fields.description ?? item.input.creativeDirection ?? Object.values(item.input.fields).find((value) => typeof value === "string" && value.trim()) ?? ""));
      // A presenter-showcase task also carries the host portrait: surface it in
      // the reference row (count + thumbnail) next to the product photos.
      const needsActor = Boolean(scene?.needsActor);
      const taskActor = needsActor && item.input.actorId
        ? catalog?.actors.find((entry) => entry.actorId === item.input.actorId)
        : undefined;
      const actorPortrait = taskActor ? resolveActorLookImage(taskActor, item.input.actorLookId) : undefined;
      const referenceThumbs = [
        ...(actorPortrait ? [{ src: actorPortrait, label: "Host" }] : []),
        ...(item.input.referenceVideos ?? []).slice(0, 1).map((src) => ({ src: videoPosterUrl(src), label: "Reference video" })),
        ...(item.input.images.productImages ?? []).slice(0, 2).map((src) => ({ src, label: "Product" }))
      ];
      const references = [
        ...(needsActor && actorPortrait ? ["1 host"] : []),
        item.input.images.productImages?.length ? `${item.input.images.productImages.length} photos` : "",
        ...(item.input.referenceVideos?.length ? [`${item.input.referenceVideos.length} videos`] : []),
        ...(item.input.referenceAudios?.length ? [`${item.input.referenceAudios.length} audio`] : [])
      ].filter(Boolean).join(" · ");
      const statusView = deriveTaskStatus(item);
      const itemRunning = taskStatusInFlight(statusView);
      const failureCode = statusView.status === "failed" ? statusView.failureCode : undefined;
      const failureReason = failureCode ? humanError(failureCode) : "";
      // A direct task can stop between the storyboard and the paid clip when
      // the browser leaves mid-flow. The server has no error in that case, so
      // the card must still say why nothing is happening instead of showing a
      // silent "Ready to render" state.
      const directWaiting = item.input.direct && statusView.status === "ready"
        && (item.storyboard?.shots.length ?? 0) > 0
        && item.storyboard!.shots.every((shot) => shot.genStatus === "pending");
      const cardNotice = failureReason || (directWaiting ? "Generation hasn't started for this video. Open it and tap Try again." : "");
      const badgeLabel = taskStatusLabel(item);
      const statusTone = itemRunning ? "progress" as const : failureReason ? "error" as const : statusView.status === "completed" ? "done" as const : "idle" as const;
      return <LibraryTaskCard
        key={item.taskId}
        title={item.title}
        statusLabel={badgeLabel}
        statusTone={statusTone}
        failureReason={cardNotice || undefined}
        description={description || undefined}
        sceneName={scene?.name}
        modelLabel={model}
        createdAtLabel={shortDate(item.createdAt)}
        duration={item.input.options.duration}
        aspect={item.input.options.aspect}
        resolution={item.input.options.resolution}
        referenceSummary={references || undefined}
        referenceThumbs={referenceThumbs}
        media={libraryMedia.get(item.taskId) ?? taskMedia(item, scene)}
        disabled={busy || itemRunning || bulkDeleting}
        openDisabled={busy}
        onOpen={() => setDetailTaskId(item.taskId)}
        onDelete={() => void removeTask(item)}
        downloadUrl={item.video?.finalUrl}
        selectable={selectionMode}
        selected={selectedTaskIdSet.has(item.taskId)}
        selectDisabled={bulkDeleting}
        onToggleSelect={() => toggleTaskSelection(item.taskId)}
        onRename={(title) => renameTask(item, title)}
        onRetryRender={item.video?.status === "fail"
          ? () => {
            if (!window.confirm("Retry rendering? Existing clips are reused; no new generation is charged.")) return;
            void retryTaskRender(item.taskId);
          }
          : undefined}
        retryDisabled={busy || itemRunning || bulkDeleting}
        onMakeVariations={() => startTaskVariation(item, "variations")}
        onNewOpenings={() => startTaskVariation(item, "openings")}
      />;
    })}</div>;
  }

  function renderActors(selectable: boolean) {
    const allActors = catalog?.actors ?? [];
    const genderCounts = {
      all: allActors.length,
      female: allActors.filter((item) => item.gender === "female").length,
      male: allActors.filter((item) => item.gender === "male").length
    };
    const matches = (item: ActorAsset) => (actorGenderFilter === "all" || item.gender === actorGenderFilter)
      && (!actorSearch.trim() || actorSearchText(item).includes(actorSearch.trim().toLowerCase()));
    const builtIn = catalog?.actors.filter((item) => !item.actorId.startsWith("custom-") && matches(item)) ?? [];
    const custom = catalog?.actors.filter((item) => item.actorId.startsWith("custom-") && matches(item)) ?? [];
    const clonePeople = custom.filter((item) => item.category === "clone");
    const ownPeople = custom.filter((item) => item.category !== "clone");
    const group = (items: ActorAsset[]) => <div className={styles.actorGrid}>{items.map((item) => {
      const looks = actorLooks(item);
      const selected = task ? task.input.actorId === item.actorId : avatarSelectionId === item.actorId;
      const selectedLookId = task
        ? (task.input.actorId === item.actorId ? task.input.actorLookId : undefined)
        : (avatarSelectionId === item.actorId ? avatarSelectionLookId : undefined);
      const visibleLook = resolveActorLook(item, selectedLookId) ?? actorDefaultLook(item);
      const needsScenePicker = looks.length > 1;
      return <article key={item.actorId} className={`${styles.actor} ${selected ? styles.selected : ""}`}>
        <ActorPortrait key={visibleLook?.lookId ?? "default"} actor={item} lookId={visibleLook?.lookId} />
        <div className={styles.actorContent}>
          <strong>{item.name}{item.category === "clone" && <span className={styles.cloneBadge}>AI Clone</span>}</strong>
          <p><span>{item.genderLabel ?? (item.gender === "female" ? "Women" : "Men")}</span><span> · </span><span>{item.ageRange}</span></p>
          <p><span>{looks.length > 1 ? `${looks.length} scenes` : (visibleLook?.scene ?? item.scene)}</span><span>{looks.length > 1 ? ` · ${visibleLook?.label ?? item.name}` : visibleLook?.style || item.style ? ` · ${visibleLook?.style || item.style}` : ""}</span></p>
          {item.description && <p>{item.description}</p>}
          {item.talent && <p className={styles.actorTalent}>{item.talent}</p>}
          <p className={styles.actorVoice}><Headphones size={13} /><span>{item.voice.label || "Voice profile"}</span></p>
          {item.sampleLine && <blockquote className={styles.actorLine}><span>“</span><span>{item.sampleLine}</span><span>”</span></blockquote>}
          {item.voice.refAudio && <audio controls preload="none" src={item.voice.refAudio} aria-label={`${item.name} voice sample`} />}
          {!selectable && <button className={styles.button} style={{ width: "100%", marginTop: 10 }} disabled={working} onClick={() => { if (needsScenePicker) setActorSceneDialog({ actorId: item.actorId, lookId: visibleLook?.lookId }); else void startAvatarVideo(item, visibleLook); }}><Video size={15} /><span>Use in a video</span></button>}
          {selectable && <button className={styles.button} style={{ width: "100%", marginTop: 10 }} disabled={editingDisabled} onClick={() => {
            if (needsScenePicker) { setActorSceneDialog({ actorId: item.actorId, lookId: visibleLook?.lookId }); return; }
            if (task) updateInput((input) => ({ ...input, actorId: item.actorId, actorLookId: undefined }));
            else { setAvatarSelectionId(item.actorId); setAvatarSelectionLookId(""); }
            setAvatarLanguage(item.voice.language);
            setModal(null);
          }}>{selected ? <Check size={15} /> : <Plus size={15} />}<span>{selected ? "Selected" : "Use this presenter"}</span></button>}
          {item.category === "clone" && <button className={styles.button} style={{ width: "100%", marginTop: 8 }} disabled={working} onClick={() => void startCloneImage(item, visibleLook?.lookId)}><ImageIcon size={15} /><span>Use in image</span></button>}
          {item.actorId.startsWith("custom-") && <button className={styles.linkButton} disabled={working} onClick={() => void deleteActor(item)}><Trash2 size={13} /><span>Delete avatar</span></button>}
        </div>
      </article>;
    })}</div>;
    return <>
      <div className={styles.sectionHead} style={{ marginTop: 24 }}><h3>AI clones</h3>{customer ? <button className={styles.button} disabled={working} onClick={() => { setCreatingClone(true); setCreatingActor(true); setActorDraft({ name: "", gender: "female", ageRange: "25-30", imageUrl: "", languages: ["en"] }); window.setTimeout(() => document.querySelector<HTMLElement>("[data-actor-form]")?.scrollIntoView({ block: "start", behavior: "smooth" }), 120); }}><Plus size={15} /><span>Create AI clone</span></button> : <a className={styles.button} href={loginHref}>Log in to create a clone</a>}</div>
      <p className={styles.help}>A clone is a reusable person built from your portrait. It can be selected for videos and image references. Voice training is not connected.</p>
      {clonePeople.length ? group(clonePeople) : <p className={styles.help}>{actorSearch || actorGenderFilter !== "all" ? "No clones match this search and gender." : "Create an AI clone from a clear portrait."}</p>}
      <div className={styles.sectionHead} style={{ marginTop: 24 }}><h3><span>Available avatars · </span><span>{builtIn.length}</span></h3></div>
      <div className={styles.choices} role="group" aria-label="Filter avatars by gender" style={{ marginBottom: 14 }}>
        {(["all", "female", "male"] as const).map((gender) => <button key={gender} type="button" aria-pressed={actorGenderFilter === gender} className={`${styles.choice} ${actorGenderFilter === gender ? styles.selected : ""}`} onClick={() => setActorGenderFilter(gender)}><span>{gender === "all" ? "All" : gender === "female" ? "Women" : "Men"}</span><span> · </span><span>{genderCounts[gender]}</span></button>)}
      </div>
      <label className={styles.actorSearch}><Search size={16} /><span className={styles.srOnly}>Search actors</span><input value={actorSearch} onChange={(event) => setActorSearch(event.target.value)} placeholder="Search by name, character or scene" /></label>{builtIn.length ? group(builtIn) : <p className={styles.help}>{actorSearch ? "No actors match this search and gender." : "No preset avatars match this gender."}</p>}
      <div className={styles.sectionHead} style={{ marginTop: 24 }}><h3>My avatars</h3>{customer ? <button className={styles.button} disabled={working} onClick={() => { setCreatingClone(false); setCreatingActor(!creatingActor); window.setTimeout(() => document.querySelector<HTMLElement>("[data-actor-form]")?.scrollIntoView({ block: "start", behavior: "smooth" }), 120); }}><Plus size={15} /><span>Use my own</span></button> : <a className={styles.button} href={loginHref}>Log in to add an avatar</a>}</div>
      {ownPeople.length ? group(ownPeople) : <p className={styles.help}>{actorSearch || actorGenderFilter !== "all" ? "No avatars match this search and gender." : "Add a clear portrait to use your own presenter."}</p>}
      {creatingActor && customer && <form data-actor-form className={styles.formSection} style={{ marginTop: 18 }} onSubmit={(event) => void createActor(event)}><h2>{creatingClone ? "Create an AI clone" : "Create your avatar"}</h2><p>{creatingClone ? "Add a clear portrait. This clone becomes a reusable person for videos and image references. Voice training is not connected." : "Add a clear face photo. Its voice profile will stay with this avatar."}</p><div className={styles.fields}>
        <div className={styles.field}><span className={styles.fieldLabel}>Portrait photo</span><FileDropZone className={styles.imageStrip} activeClassName={styles.dropActive} disabled={busy} onFiles={(files) => { const image = files.find((file) => fileKind(file) === "image"); if (image) void uploadActor(image); }}><label className={styles.upload}><Upload size={20} /><span>{busy ? "Uploading…" : actorDraft.imageUrl ? "Replace portrait" : "Add portrait"}</span><input type="file" accept="image/*" disabled={busy} aria-label="Upload avatar portrait" onChange={(event) => { void uploadActor(event.target.files?.[0]); event.target.value = ""; }} /></label>{actorDraft.imageUrl && <div className={styles.imageSlot}><img loading="lazy" decoding="async" src={actorDraft.imageUrl} alt="Your avatar portrait" /></div>}</FileDropZone></div>
        <label className={styles.field}><span className={styles.fieldLabel}>Name</span><input className={styles.input} required maxLength={80} disabled={busy} value={actorDraft.name} onChange={(event) => setActorDraft((current) => ({ ...current, name: event.target.value }))} /></label>
        <div className={styles.parameterGrid}><label className={styles.field}><span className={styles.fieldLabel}>Gender</span><WorkspaceSelect ariaLabel="Gender" className={styles.selectControl} value={actorDraft.gender} disabled={busy} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]} onChange={(value) => setActorDraft((current) => ({ ...current, gender: value as "female" | "male" }))} /></label><label className={styles.field}><span className={styles.fieldLabel}>Age range</span><WorkspaceSelect ariaLabel="Age range" className={styles.selectControl} disabled={busy} value={actorDraft.ageRange} options={["18-24", "25-30", "30-35", "35-45", "45-55", "55-65", "65-75"].map((value) => ({ value, label: value }))} onChange={(value) => setActorDraft((current) => ({ ...current, ageRange: value }))} /></label></div>
        <div className={styles.field}><span className={styles.fieldLabel}>Languages</span><div className={styles.choices}>{catalog?.languages.map((language) => <button key={language.value} type="button" disabled={busy} className={`${styles.choice} ${actorDraft.languages.includes(language.value) ? styles.selected : ""}`} onClick={() => setActorDraft((current) => ({ ...current, languages: current.languages.includes(language.value) ? current.languages.filter((item) => item !== language.value) : [...current.languages, language.value] }))}>{language.label}</button>)}</div></div>
        <p className={styles.help}>A voice profile guides the tone. This connection does not guarantee an exact voice clone.</p>
      </div><div className={styles.footerActions}><button className={styles.button} type="button" disabled={busy} onClick={() => { setCreatingActor(false); setCreatingClone(false); }}>Cancel</button><button className={`${styles.button} ${styles.primary}`} type="submit" disabled={busy || !actorDraft.imageUrl || !actorDraft.languages.length}>{busy ? "Saving…" : creatingClone ? "Save AI clone" : "Save avatar"}</button></div></form>}
    </>;
  }

  function renderField(field: SceneField) {
    if (!task) return null;
    const value = task.input.fields[field.id] ?? "";
    const setValue = (next: string | string[]) => updateInput((input) => ({ ...input, fields: { ...input.fields, [field.id]: next } }));
    return <div key={field.id} className={styles.field}><span className={styles.fieldLabel}><span>{field.label}</span>{field.required && <span className={styles.required}>*</span>}</span><p className={styles.help}>{field.hint}</p>{field.type === "images" ? <FileDropZone className={styles.imageStrip} activeClassName={styles.dropActive} disabled={working || editingDisabled} onFiles={(files) => importTaskFieldImages(field, files)}>{(task.input.images[field.id] ?? []).map((url, index) => <div key={`${url}-${index}`} className={styles.imageSlot} {...reorderHandlers(index, working || editingDisabled, (from, to) => updateInput((input) => ({ ...input, images: { ...input.images, [field.id]: moveItem(input.images[field.id] ?? [], from, to) } })))}><img loading="lazy" decoding="async" src={url} alt={`${field.label} ${index + 1}`} /><span className={styles.badge}>{index + 1}</span><button className={styles.removeImage} disabled={working} aria-label={`Remove ${field.label} ${index + 1}`} onClick={() => updateInput((input) => ({ ...input, images: { ...input.images, [field.id]: input.images[field.id].filter((_, current) => current !== index) } }))}><X size={12} /></button><p>{field.refKind ? refLabels[field.refKind] : field.label}</p></div>)}{(task.input.images[field.id]?.length ?? 0) < (field.max ?? 4) && <label className={styles.upload}><Upload size={21} /><span>{busy ? "Uploading…" : "Add image"}</span><input aria-label={`Upload ${field.label}`} accept="image/*" type="file" multiple disabled={editingDisabled} onChange={(event) => { void uploadField(field, event.target.files); event.target.value = ""; }} /></label>}</FileDropZone> : field.type === "textarea" ? <><textarea className={styles.input} aria-label={field.label} disabled={editingDisabled} value={String(value)} maxLength={field.max ?? WORKSPACE_PROMPT_MAX_LENGTH} onChange={(event) => setValue(event.target.value)} /><span className={styles.help}><span>{String(value).length}</span><span>{field.max ? ` / ${field.max}` : ""}</span><span> characters</span></span></> : field.type === "select" ? <WorkspaceSelect ariaLabel={field.label} className={styles.selectControl} disabled={editingDisabled} value={String(value)} options={[{ value: "", label: "Choose an option" }, ...(field.options ?? []).map((item) => ({ value: item.value, label: item.label }))]} onChange={(next) => setValue(next)} /> : field.type === "tags" ? <><div className={styles.choices}>{field.options?.map((option) => { const selected = Array.isArray(value) && value.includes(option.value); return <button key={option.value} className={`${styles.choice} ${selected ? styles.selected : ""}`} disabled={editingDisabled} onClick={() => setValue(selected ? (value as string[]).filter((item) => item !== option.value) : [...(Array.isArray(value) ? value : []), option.value])}>{option.label}</button>; })}</div><input className={styles.input} aria-label={`${field.label} custom tags`} disabled={editingDisabled} value={tagDrafts[`${task.taskId}:${field.id}`] ?? (Array.isArray(value) ? value.filter((item) => !field.options?.some((option) => option.value === item)).join(", ") : "")} placeholder="Add your own, separated by commas" onChange={(event) => { setTagDrafts((current) => ({ ...current, [`${task.taskId}:${field.id}`]: event.target.value })); setValue([...(Array.isArray(value) ? value.filter((item) => field.options?.some((option) => option.value === item)) : []), ...event.target.value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean)]); }} /></> : <input className={styles.input} aria-label={field.label} disabled={editingDisabled} value={String(value)} maxLength={field.max ?? 2000} onChange={(event) => setValue(event.target.value)} />}</div>;
  }

  function renderShot(shot: StoryboardShot, index: number) {
    if (!task) return null;
    const version = shot.versions.find((item) => item.vid === shot.curVer);
    const clipQuote = quotes[`${task.taskId}:${shot.shotId}:generate_shot`];
    const compositionQuote = quotes[`${task.taskId}:${shot.shotId}:compose_shot`];
    const refs = imageEntries(task, scene);
    const shotActor = catalog?.actors.find((item) => item.actorId === shot.actorId) ?? actor;
    const shotActorLook = shotActor ? resolveActorLook(shotActor, shotActor.actorId === task.input.actorId ? task.input.actorLookId : undefined) : undefined;
    const availableKinds = [...new Set(refs.map((item) => item.kind))];
    const cjk = ["zh", "ja", "ko"].includes(task.input.options.language);
    const count = cjk ? Array.from(shot.voiceover.replace(/\s/g, "")).length : shot.voiceover.trim().split(/\s+/).filter(Boolean).length;
    return <article key={shot.shotId} className={styles.shot}>
      <header className={styles.shotHeader}><div className={styles.row}><h3><span>Shot </span><span>{index + 1}</span></h3><span className={styles.help}><span>{shot.start}</span><span>s–</span><span>{shot.end}</span><span>s</span></span><span className={styles.badge}>{shot.genStatus === "run" ? "Generating" : shot.genStatus === "done" ? "Ready" : shot.genStatus === "fail" ? "Failed" : shot.genStatus === "expired" ? "Expired" : "Not generated"}</span></div><div className={styles.shotActions}><button className={styles.iconButton} disabled={editingDisabled || index === 0} onClick={() => reorderShot(shot.shotId, -1)} aria-label={`Move shot ${index + 1} up`}><ArrowUp size={16} /></button><button className={styles.iconButton} disabled={editingDisabled || index === (task.storyboard?.shots.length ?? 0) - 1} onClick={() => reorderShot(shot.shotId, 1)} aria-label={`Move shot ${index + 1} down`}><ArrowDown size={16} /></button><button className={styles.iconButton} disabled={editingDisabled} onClick={() => editShot(shot.shotId, { locked: !shot.locked })} aria-label={shot.locked ? `Unlock shot ${index + 1}` : `Lock shot ${index + 1}`} title="Locked shots are kept when making a new storyboard draft">{shot.locked ? <LockKeyhole size={16} /> : <UnlockKeyhole size={16} />}</button></div></header>
      <div className={styles.shotBody}><div className={styles.shotFields}><label className={styles.field}><span className={styles.fieldLabel}>What happens in this shot</span><textarea className={styles.input} disabled={editingDisabled} value={shot.visual} maxLength={4000} onChange={(event) => editShot(shot.shotId, { visual: event.target.value })} /></label>{scene?.needsActor && <label className={styles.field}><span className={styles.fieldLabel}>Dialogue</span><textarea className={styles.input} disabled={editingDisabled} value={shot.voiceover} maxLength={2000} onChange={(event) => editShot(shot.shotId, { voiceover: event.target.value })} /><span className={styles.help}><span>{count}</span> <span>{cjk ? "characters" : "words"}</span><span> · </span><span>{languageLabel(task.input.options.language)}</span></span></label>}<div className={styles.field}><span className={styles.fieldLabel}>Reference images</span><p className={styles.help}>Changes here affect this shot only.</p><div className={styles.imageStrip}>{shot.refKinds.map((kind, refIndex) => {
        const url = shot.refImgs[kind] || (kind === "actor" ? (shotActorLook?.imageUrl ?? shotActor?.imageUrl) : refs.find((item) => item.kind === kind)?.url);
        return <div key={kind} className={styles.imageSlot}>{url ? <img loading="lazy" decoding="async" src={url} alt={kind === "actor" ? shotActor?.name || "Selected avatar" : `${refLabels[kind]} reference`} /> : <div className={styles.upload}>{refLabels[kind]}</div>}<span className={styles.badge}>{refIndex + 1}</span><button className={styles.removeImage} disabled={editingDisabled || kind === "actor" || kind === "composite" || shot.refKinds.length <= 1} title={kind === "actor" ? "The presenter reference keeps your avatar consistent" : kind === "composite" ? "This combined reference is prepared for generation" : shot.refKinds.length <= 1 ? "Keep at least one reference image" : "Remove this reference"} aria-label={`Remove ${refLabels[kind]} reference`} onClick={() => { const imgs = { ...shot.refImgs }; delete imgs[kind]; editShot(shot.shotId, { refKinds: shot.refKinds.filter((item) => item !== kind), refImgs: imgs }); }}><X size={12} /></button><p>{kind === "actor" ? shotActor?.name || "Avatar" : refLabels[kind]}</p>{kind !== "composite" && kind !== "actor" && <WorkspaceSelect ariaLabel={`Change ${refLabels[kind]} reference for shot ${index + 1}`} className={styles.selectControlCompact} disabled={editingDisabled} value={url ?? ""} options={refs.filter((item) => item.kind === kind).map((item, i) => ({ value: item.url, label: `Image ${i + 1}` }))} onChange={(next) => editShot(shot.shotId, { refImgs: { ...shot.refImgs, [kind]: next } })} />}{kind === "actor" && <button className={styles.linkButton} style={{ fontSize: 10 }} onClick={() => setModal("actors")}>Change avatar (all shots)</button>}</div>;
      })}</div><div className={styles.choices}>{availableKinds.filter((kind) => !shot.refKinds.includes(kind)).map((kind) => <button key={kind} className={styles.choice} disabled={editingDisabled} onClick={() => editShot(shot.shotId, { refKinds: [...shot.refKinds, kind], refImgs: { ...shot.refImgs, [kind]: refs.find((item) => item.kind === kind)?.url } })}><Plus size={12} style={{ display: "inline", marginRight: 4 }} /><span>{refLabels[kind]}</span></button>)}</div></div><div className={styles.parameterGrid}>{(["firstFrame", "lastFrame"] as const).map((key) => <label key={key} className={styles.field}><span className={styles.fieldLabel}>{key === "firstFrame" ? "First frame" : "Last frame"}</span><WorkspaceSelect ariaLabel={key === "firstFrame" ? "First frame" : "Last frame"} className={styles.selectControl} disabled={editingDisabled || (key === "firstFrame" ? !selectedModel?.firstFrame : !selectedModel?.lastFrame)} value={shot[key] ?? ""} placeholder="Let the model decide" options={[{ value: "", label: "Let the model decide" }, ...refs.map((item, i) => ({ value: item.url, label: `${item.label} ${i + 1}` }))]} onChange={(value) => editShot(shot.shotId, { [key]: value || undefined })} /></label>)}</div></div><div className={styles.shotAside}><div className={styles.clipPreview}>{version?.clipUrl && version.status === "done" ? <video src={version.clipUrl} controls preload="metadata" playsInline aria-label={`Shot ${index + 1} preview`} /> : <>{shot.genStatus === "run" ? <Loader2 size={34} className={styles.spin} /> : <Video size={34} />}<span>{shot.genStatus === "run" ? "Generating your shot…" : shot.genStatus === "expired" ? "This clip expired and was removed. Generate the shot again." : "Your clip will appear here"}</span></>}</div>{scene?.needsActor && <div className={styles.field}><p className={styles.help}>{shot.compositeStatus === "run" ? "Preparing the presenter with your product…" : shot.refImgs.composite ? "Your presenter reference is ready." : "Prepare one image of your presenter with the product before generating this shot."}</p><button className={styles.button} disabled={working || shot.compositeStatus === "run" || shot.genStatus === "run" || !compositionQuote?.available} title={!compositionQuote?.available ? humanError(compositionQuote?.reason || catalog?.composition?.reason || "workspace_composition_unavailable") : undefined} onClick={() => void runAction("compose_shot", { shotId: shot.shotId })}>{shot.compositeStatus === "run" ? <Loader2 size={15} className={styles.spin} /> : <ImageIcon size={15} />}<span>{shot.refImgs.composite ? "Prepare another reference" : "Prepare presenter reference"}</span><span>{compositionQuote?.credits != null ? ` · ${creditLabel(compositionQuote.credits)}` : ""}</span></button>{!compositionQuote?.available && <p className={styles.help}>{humanError(compositionQuote?.reason || catalog?.composition?.reason || "workspace_composition_unavailable")}</p>}</div>}{shot.error && <p className={`${styles.notice} ${styles.error}`}>{humanError(shot.error)}</p>}{(!canGenerate || !clipQuote?.available) && <p className={styles.help}>{humanError(clipQuote?.reason || durationCapability?.reason || "workspace_quote_required")}</p>}<button className={`${styles.button} ${styles.primary}`} disabled={working || shot.genStatus === "run" || shot.compositeStatus === "run" || !canGenerate || !clipQuote?.available || Boolean(scene?.needsActor && !shot.refImgs.composite)} title={!clipQuote?.available || !canGenerate ? humanError(clipQuote?.reason || durationCapability?.reason || "workspace_video_provider_unavailable") : undefined} onClick={() => void runAction("generate_shot", { shotId: shot.shotId })}>{shot.genStatus === "run" ? <Loader2 size={15} className={styles.spin} /> : <Sparkles size={15} />}<span>{shot.genStatus === "fail" ? "Retry this shot" : version?.clipUrl ? "Generate another version" : "Generate this shot"}</span><span>{clipQuote?.credits != null ? ` · ${creditLabel(clipQuote.credits)}` : ""}</span></button>{shot.versions.length > 0 && <label className={styles.field}><span className={styles.help}>Selected version — restores its details</span><WorkspaceSelect ariaLabel="Restore version" className={styles.selectControl} disabled={editingDisabled} value={shot.curVer ?? ""} placeholder="Choose a version" options={shot.versions.map((item, i) => ({ value: item.vid, label: `Version ${i + 1} · ${new Date(item.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · ${item.status === "done" ? "Ready" : item.status === "fail" ? "Failed" : item.status === "expired" ? "Expired" : "Draft"}` }))} onChange={(value) => void runAction("restore_version", { shotId: shot.shotId, versionId: value })} /></label>}</div></div>
      <details className={styles.shotFooter}><summary>View current shot prompt</summary><pre>{saveStatus === "All changes saved" ? shot.prompt : "Save your changes to refresh this prompt."}</pre></details>
    </article>;
  }
}

function upstreamProviderMessage(code: string): string {
  const start = code.indexOf("{");
  if (start < 0) return "";
  try {
    const parsed = JSON.parse(code.slice(start)) as { error?: { message?: unknown }; message?: unknown };
    const message = typeof parsed.error?.message === "string" ? parsed.error.message : typeof parsed.message === "string" ? parsed.message : "";
    return message.replace(/\s+/g, " ").trim().slice(0, 180);
  } catch { return ""; }
}
/** Nearest published tier for a stored duration, so a channel switch never
 * shows a length the channel does not sell. */
function nearestTierValue(seconds: number, tiers: number[]): number {
  if (!tiers.length) return seconds;
  return tiers.reduce((best, item) => Math.abs(item - seconds) < Math.abs(best - seconds) ? item : best, tiers[0]);
}

/**
 * Duration dropdown for task forms and actor settings: per-second channels
 * list every whole second in their window; tier channels list only the
 * published lengths. Matches the home composer's selector.
 */
function DurationInput({ value, min, max, tiers, disabled, onChange, ariaLabel, className }: {
  value: number; min: number; max: number; tiers?: number[]; disabled?: boolean; onChange: (seconds: number) => void; ariaLabel: string; className?: string;
}) {
  const options = durationChoiceSeconds({ min, max, tiers }).map((seconds) => ({
    value: String(seconds),
    label: `${seconds} s`
  }));
  const selected = options.some((option) => option.value === String(value)) ? String(value) : options[0]?.value ?? "";
  return <WorkspaceSelect
    ariaLabel={ariaLabel}
    className={className}
    disabled={disabled || !options.length}
    value={selected}
    options={options}
    onChange={(next) => onChange(Number(next))}
    placeholder="Unavailable"
  />;
}

function humanError(code?: string) {
  if (!code) return "";
  if (code === "workspace_reference_video_too_long") return "This video is longer than 30 seconds. Trim it to 30 seconds or less and upload again.";
  if (code === "workspace_reference_video_invalid") return "We couldn't read this video. Export it as MP4 (H.264) and upload again.";
  if (code === "workspace_video_reference_too_long") return "This reference video is longer than the selected model accepts. Trim it or choose another model.";
  if (code === "workspace_ffprobe_unavailable") return "The final assembly step hit a temporary server issue. Your generated clips are saved and no credits were charged for the assembly — open the task and retry the render.";
  if (code === "workspace_render_failed") return "The final assembly didn't finish. Your generated clips are saved — open the task and retry the render.";
  if (code === "workspace_clip_media_invalid") return "The generated video file was invalid or incomplete. Please try again or choose another model.";
  if (code === "workspace_clip_not_owned") return "One of the video clips is no longer available. Generate the shot again or choose another model.";
  if (code.includes("local_worker_restarted") || code.includes("local_worker_recovered")) return "Generation was interrupted by a server restart. Please try again.";
  if (code === "workspace_clip_retention_expired") return "This clip was deleted after its 15-day retention period ended. Generate the shot again to create a new version.";
  const providerFailureMessage = videoProviderFailureMessageFromError(code);
  if (providerFailureMessage) return providerFailureMessage;
  if (code.startsWith("workspace_shot_failed")) {
    const reason = code.replace(/^workspace_shot_failed:?\s*/, "").trim();
    if (reason.includes("provider_rejected_reference")) {
      const detail = reason.split(":").slice(2).join(":").trim();
      return `The provider rejected this shot's reference image during content review.${detail ? ` ${detail}` : ""} Choose another safe image and try again.`;
    }
    return reason ? `This shot failed: ${reason}` : "This shot failed. Generate it again.";
  }
  if (code.includes("provider_rejected_reference")) {
    const detail = code.split(":").slice(2).join(":").trim();
    return `The provider rejected this shot's reference image during content review.${detail ? ` ${detail}` : ""} Choose another safe image and try again.`;
  }
  if (/ai_provider_[a-z_]*timeout/.test(code)) return "The video provider did not respond in time. Please retry this shot.";
  if (code.includes("内容审核未通过") || /content (?:review|moderation)|sensitive content|policy violation/i.test(code)) {
    return "This shot was blocked by the video provider's content review. The scene description or a reference image/video was rejected. Edit the description, remove or replace the flagged reference, then submit the shot again.";
  }
  if (code.startsWith("ai_provider_video_create_failed")) {
    const detail = upstreamProviderMessage(code);
    return detail ? `The video provider rejected this shot: ${detail}` : "The video provider rejected this shot. Please retry.";
  }
  if (code.startsWith("ai_provider_video_scene_image")) {
    const detail = upstreamProviderMessage(code);
    return detail ? `The reference image could not be prepared: ${detail}` : "The reference image could not be prepared for this shot.";
  }
  if (code.startsWith("ai_provider_video")) {
    const detail = upstreamProviderMessage(code);
    return detail ? `The video provider failed on this shot: ${detail}` : "The video provider failed on this shot. Please retry.";
  }
  const messages: Record<string, string> = {
    workspace_clone_analysis_mock_only: "This draft uses a simulated reference analysis. You can edit and save it, but generation is unavailable.",
    workspace_template_changed: "This template changed after you opened it. Reopen the card to use its latest version.",
    workspace_template_not_found: "This template is no longer available. Choose another card.",
    workspace_template_request_invalid: "This template link is invalid. Reopen the card from the website.",
    ai_provider_disabled: "This model is currently disabled.",
    billing_configuration_required: "Video pricing is being configured. You can save and edit your draft; paid generation will be available once pricing is confirmed.",
    composition_unavailable: "Presenter reference generation is not connected yet.",
    quote_required: "Checking the current generation price…",
    quote_expired: "Your price quote expired. Please refresh the price and try again.",
    quote_price_changed: "The generation price changed. Review the updated price before continuing.",
    pricing_configuration_mismatch: "The configured video price does not match the published credit amount. Generation is paused until pricing is aligned.",
    shot_busy: "This shot is still processing. Wait for it to finish before trying again.",
    task_busy: "Your video is still processing. Wait for the current action to finish.",
    storyboard_stale: "Your details changed. Refresh the storyboard before generating or rendering.",
    required_field_missing: "Complete the required details and add your product photos before generating.",
    actor_selection_required: "Choose an avatar before generating your storyboard.",
    actor_language_unsupported: "The chosen avatar does not support this language. Choose another avatar or language.",
    actor_identity_required: "Complete the avatar name, gender and age range.",
    actor_voice_not_in_pool: "Choose a voice profile that matches the avatar's gender.",
    actor_language_required: "Select at least one language for your avatar.",
    actor_in_use: "This avatar is used by a saved video. Remove those tasks before deleting it.",
    storyboard_provider_unavailable: "Script generation is not connected yet. Your details are saved.",
    missing_required_prompt_input: "Generation was stopped before it reached the provider because a required field was missing. Retry the generation.",
    worker_dispatch_failed: "The video request could not be sent to the generation service. Please retry.",
    dispatch_outcome_unknown: "The generation service did not confirm the request. Check your Library before retrying.",
    dispatch_finished: "This request was already sent to the generation service.",
    provider_reference_limit: "Too many reference images for the selected model. Remove one or two and retry.",
    actor_product_composite_stale: "Your source photos changed after the presenter reference was prepared. Prepare it again.",
    video_theme_binding_required: "The video theme is not connected. Contact support before generating.",
    video_theme_binding_invalid: "The video theme is unavailable. Contact support before generating.",
    shot_duration_unsupported: "The selected model cannot generate a clip this long. Choose another model or duration.",
    storyboard_response_empty: "Your storyboard came back empty. Please retry.",
    storyboard_provider_failed: "Your storyboard could not be generated. Your details are saved; please retry.",
    storyboard_response_invalid: "The generated storyboard needs another attempt. Please retry.",
    storyboard_unverified_claim: "The generated script contained claims beyond your supplied product facts. Please retry or clarify your details.",
    actor_product_composite_required: "Prepare the presenter reference before generating this shot.",
    native_speech_unsupported: "Choose a video model that supports spoken audio for this scene.",
    voiceover_too_long: "Shorten this shot's dialogue so it fits the shot duration.",
    language_rewrite_required: "Rewrite or edit the dialogue to match the selected video language.",
    subtitles_not_available: "Verified caption timing is not available. Try rendering without captions.",
    speech_timing_provider_required: "Caption timing is not connected yet. Render without captions to continue.",
    speech_timing_provider_unavailable: "The caption timing service is not available right now. Render without captions to continue.",
    keyframe_transport_unsupported: "The current model connection does not support independent first or last frames.",
    audio_reference_transport_unsupported: "The current model connection does not support a voice reference.",
    shot_not_ready: "Generate and confirm every shot before rendering.",
    shot_version_stale: "This shot was edited after its clip was generated. Choose a matching version or generate it again.",
    generation_app_missing: "Generation is not connected to this workspace yet.",
    actor_required: "Choose an avatar before generating this storyboard.", scene_not_found: "This video scene is no longer available.", operation_interrupted: "Your last action was interrupted. Resume it to continue from your saved progress.", workspace_video_provider_unavailable: "No video provider is currently available for this workspace.", generation_unavailable: "This video format is not available for generation yet.", provider_unavailable: "No video model is connected for this request.", model_unavailable: "The selected video model is unavailable.", pricing_unconfigured: "Pricing for this duration has not been configured yet.", insufficient_credits: "You don't have enough credits for this generation.", credits_insufficient: "You don't have enough credits for this generation.", revision_conflict: "This task changed in another window. Reload it from Library.", clips_not_ready: "Generate and confirm every shot before rendering.", missing_required_field: "Complete the required details before generating.", storyboard_required: "Generate a storyboard before continuing.", native_audio_required: "This scene requires a video model that supports spoken audio.", speech_timing_unverified: "Caption timing is not available for these clips yet. Retry without captions or use a model with timed audio.", asset_not_owned: "Choose an image uploaded to your own account.", not_authenticated: "Log in to save and generate a video.", rendering_in_progress: "Your video is already rendering. You can return from Library.", first_frame_unsupported: "The selected model doesn't support a first-frame image.", last_frame_unsupported: "The selected model doesn't support a last-frame image.",
    invalid_action: "This action isn't available for the current state of your video. Refresh it from Library.",
    invalid_title: "Give this video a name before saving.",
    task_title_invalid: "Give this video a valid name.",
    invalid_input: "Some details are missing or invalid. Review them and try again.",
    input_invalid: "Some details are missing or invalid. Review them and try again.",
    invalid_json: "The request could not be read. Refresh the page and try again.",
    idempotency_conflict: "This request was already submitted. Refresh the video from Library to see its latest state.",
    operation_not_cancellable: "This step can no longer be cancelled.",
    operation_superseded: "A newer step replaced this one. Refresh the video from Library.",
    shot_not_found: "This shot is no longer part of the storyboard. Refresh the video and try again.",
    invalid_shot_id: "This shot is no longer part of the storyboard. Refresh the video and try again.",
    version_not_found: "That clip version is no longer available.",
    quote_invalid: "Your price quote is no longer valid. Refresh the price and try again.",
    quote_changed: "Your details changed after the price was quoted. Review the updated price and try again.",
    price_quote_changed: "The generation price changed. Review the updated price before continuing.",
    render_failed: "Your video could not be stitched. Open it from your Library and try again.",
    generation_not_found: "This generation is no longer available. Open the video in your Library and retry.",
    video_processing_failed: "The generation service hit a problem while processing this video. Please retry.",
    video_not_ready: "This video isn't finished yet. Wait for generation to complete.",
    database_readonly: "Saving is temporarily unavailable. Please try again in a few minutes.",
    site_not_found: "This video isn't available on your account.",
    site_mismatch: "This video isn't available on your account.",
    site_not_allowed: "This video isn't available on your account.",
    customer_login_required: "Log in to continue.",
    customer_site_mismatch: "This video isn't available on your account.",
    first_video_offer_ineligible: "The $1 first-video offer is one-time and new-customer only. Standard credit packs are available any time.",
    first_video_offer_exists: "You already claimed the $1 first-video offer.",
    connect_not_ready: "Payments are not enabled for this store yet. Please try again later.",
    price_not_public: "This offer price is not available right now. Please try again later.",
    scene_invalid: "This video scene is no longer available.",
    scene_has_no_actor: "Choose an avatar for this scene before generating.",
    scene_has_no_voiceover: "This scene needs dialogue for the selected model. Add a script or choose another model.",
    voiceover_required: "Add dialogue for this scene or choose a model without spoken audio.",
    actor_not_found: "This avatar is no longer available. Choose another one.",
    actor_incomplete: "Complete the avatar profile before using it.",
    actor_change_requires_storyboard: "Changing the avatar requires a fresh storyboard. Generate it again.",
    actor_product_references_required: "Add your product photos before preparing the presenter reference.",
    actor_voice_snapshot_missing: "Re-select the avatar so its voice is prepared, then generate again.",
    actor_voice_snapshot_invalid: "The avatar's voice preparation is out of date. Re-select the avatar and generate again.",
    actor_voice_snapshot_actor_mismatch: "The prepared voice doesn't match the selected avatar. Re-select the avatar and generate again.",
    duration_invalid: "Choose a supported video length and try again.",
    aspect_invalid: "Choose a supported video format and try again.",
    resolution_invalid: "Choose a supported video quality and try again.",
    resolution_unsupported: "The selected model doesn't support this video quality. Pick another one.",
    creative_direction_required: "Describe your video idea before generating.",
    creative_direction_invalid: "Adjust your video description and try again.",
    language_invalid: "Choose a supported language and try again.",
    language_input_mismatch: "The dialogue doesn't match the selected video language. Rewrite or edit it.",
    images_invalid: "Re-check the photos you attached and try again.",
    reference_missing: "Add the required photos before generating.",
    reference_not_owned: "Choose images uploaded to your own account.",
    reference_not_in_task: "One of the selected references isn't part of this video anymore. Re-select it and try again.",
    reference_order_invalid: "Reorder your reference photos and try again.",
    reference_file_invalid: "That file can't be used as a reference. Try another image or clip.",
    reference_file_required: "Add the required reference file before generating.",
    reference_file_too_large: "That file is too large. Use a smaller file.",
    reference_file_type_unsupported: "That file type isn't supported. Try another image or clip.",
    reference_kind_invalid: "That reference type isn't supported for this field.",
    video_reference_unsupported: "The selected model doesn't support video references. Remove the reference clip or pick another model.",
    audio_reference_unsupported: "The selected model doesn't support voice references. Remove the audio reference or pick another model.",
    composite_generation_required: "Prepare the presenter reference before generating this shot.",
    composition_provider_unavailable: "Presenter reference generation isn't available right now. Please try again.",
    native_audio_missing: "The generated clip has no audible speech. Retry the shot.",
    native_audio_silent: "The generated clip's speech is silent. Retry the shot.",
    generated_speech_differs_from_script: "The spoken audio didn't match the script. Retry the shot.",
    speech_timing_failed: "Caption timing failed for this clip. Render without captions or retry.",
    speech_timing_invalid: "Caption timing isn't valid for this clip. Render without captions.",
    caption_data_missing: "Caption data is missing. Render without captions or retry the shot.",
    caption_line_invalid: "One caption line is invalid. Edit your captions and try again.",
    caption_lines_invalid: "The caption text is invalid. Edit your captions and try again.",
    caption_patch_invalid: "That caption edit isn't valid. Re-check it and try again.",
    caption_timing_invalid: "Caption timings are invalid. Edit your captions and try again.",
    caption_render_stale: "Your captions changed after the video was prepared. Render again.",
    subtitle_invalid: "The subtitle text is invalid. Edit it and try again.",
    subtitle_style_invalid: "That subtitle style isn't available. Pick another one.",
    subtitle_timing_invalid: "Subtitle timings are invalid. Edit them and try again.",
    subtitle_crosses_shot: "A subtitle crosses a shot boundary. Shorten it and try again.",
    clip_not_owned: "A source clip is no longer available. Re-select it before rendering.",
    clip_media_invalid: "A source clip can't be used anymore. Re-select it before rendering.",
    clip_duration_too_short: "A source clip is too short for the timeline. Re-select it.",
    final_duration_mismatch: "The stitched video doesn't match the planned length. Render again.",
    timeline_discontinuous: "The timeline has a gap. Reorder your clips and try again.",
    timeline_duration_mismatch: "The timeline doesn't match the planned length. Adjust your clips and try again.",
    locked_timeline_duration_conflict: "The locked timeline length conflicts with your clips. Adjust them and try again.",
    ffmpeg_unavailable: "Video stitching is temporarily unavailable. Please try again shortly.",
    output_missing: "The finished file is temporarily unavailable. Please render again.",
    output_unavailable: "The finished file is temporarily unavailable. Please render again.",
    output_stale: "This render used outdated sources. Render again with the latest clips.",
    output_not_found: "The finished file is no longer available. Render again.",
    music_file_required: "Add a music file first.",
    music_file_too_large: "That music file is too large. Use a smaller file.",
    music_file_type_unsupported: "That music file type isn't supported. Try another audio file.",
    music_file_invalid: "That music file can't be used. Try another file.",
    music_not_owned: "Choose music uploaded to your own account.",
    music_asset_not_owned: "Choose music uploaded to your own account.",
    music_license_required: "Confirm the music license before using this track.",
    music_license_changed: "The license for this track changed. Review it before using the track.",
    music_ads_license_required: "Advertising use needs a confirmed license for this track.",
    music_source_missing: "The selected music is no longer available. Choose another track.",
    music_source_conflict: "Another change to the music is in progress. Refresh and try again.",
    music_url_invalid: "That music link isn't valid. Check it and try again.",
    music_track_not_found: "This track is no longer available. Choose another one.",
    music_usage_invalid: "This track can't be used in this video. Choose another one.",
    music_generation_not_configured: "Music generation isn't connected yet.",
    music_generation_not_ready: "Your music is still being generated. Wait a moment and try again.",
    music_generation_prompt_invalid: "Describe the music you want in a short prompt and try again.",
    music_generation_duration_invalid: "Choose a supported music length and try again.",
    music_generation_job_not_found: "This music request is no longer available. Start it again.",
    music_generation_task_not_owned: "This music request isn't on your account.",
    request_too_large: "That upload is too large. Use a smaller file.",
    product_brief_confirmation_required: "Confirm the imported product details before generating.",
    product_brief_invalid: "The imported product details are incomplete. Re-import the product page.",
    wan30_prompt_optimization_prompt_required: "Write the prompt you want optimized first.",
    wan30_prompt_optimization_prompt_too_long: "This prompt is too long to optimize. Shorten it and try again.",
    wan30_prompt_optimization_video_type_invalid: "The video type isn't supported for optimization. Pick another type and try again.",
    wan30_prompt_optimization_duration_invalid: "Choose a supported video length and try again.",
    wan30_prompt_optimization_aspect_ratio_invalid: "Choose a supported aspect ratio and try again.",
    wan30_prompt_optimization_resolution_invalid: "Choose a supported resolution and try again.",
    wan30_prompt_optimization_reference_invalid: "One of the reference images can't be used. Replace it and try again.",
    wan30_prompt_optimization_skill_not_found: "The selected prompt style is no longer available. Pick another style and try again.",
    wan30_prompt_optimization_skill_invalid: "The selected prompt style is misconfigured. Contact support if this keeps happening.",
    wan30_prompt_optimization_operation_invalid: "The selected enhancement is not available for this style. Choose another enhancement and try again.",
    wan30_prompt_optimization_operation_not_found: "The selected enhancement is no longer available. Refresh the page and try again.",
    wan30_prompt_optimization_section_labels: "The optimized prompt came back in an internal format. Optimizing again usually fixes it.",
    wan30_prompt_optimization_reference_count_invalid: "Too many reference images. Remove a few and try again.",
    wan30_prompt_optimization_reference_image_invalid: "One of the reference images isn't a supported photo format. Use a JPG, PNG, or WebP image.",
    wan30_prompt_optimization_reference_too_large: "A reference image is too large. Use a smaller file.",
    wan30_prompt_optimization_product_brief_invalid: "The imported product details are incomplete. Re-import the product page.",
    wan30_prompt_optimization_feedback_too_long: "Your change request is too long. Shorten it and try again.",
    wan30_prompt_optimization_unverified_claim: "The revised prompt tried to add an unsupported claim. Your saved version is unchanged. Try again with simpler feedback.",
    wan30_prompt_optimization_unverified_reference_content: "The revised prompt made an unsupported claim about a reference photo. Your saved version is unchanged. Try again.",
    wan30_prompt_optimization_label_recitation: "The revised script read like label text instead of a natural ad. Your saved version is unchanged. Try again or adjust your feedback.",
    wan30_prompt_optimization_repeated_sections: "The updated prompt repeated some sections. Your saved version is unchanged. Please try again.",
    wan30_prompt_optimization_pacing_silent_too_long: "The updated prompt left too long a silent pause. Your saved version is unchanged. Try again or ask for a shorter pause.",
    wan30_prompt_optimization_story_cuts_missing: "The updated prompt is missing some scene details. Your saved version is unchanged. Please try again.",
    wan30_prompt_optimization_inline_dialogue_missing: "The updated prompt is missing some spoken lines. Your saved version is unchanged. Please try again.",
    wan30_prompt_optimization_dialogue_too_thin: "The updated prompt has too little spoken content for the video length. Your saved version is unchanged. Please try again.",
    wan30_prompt_optimization_previous_prompt_required: "Pick a version before updating.",
    wan30_prompt_optimization_previous_prompt_too_long: "The selected version is too long to update. Try a shorter version.",
    wan30_prompt_optimization_variants_required: "Prompt optimization returned an incomplete result. Please try again.",
    wan30_prompt_optimization_variant_invalid: "Prompt optimization returned an incomplete result. Please try again.",
    wan30_prompt_optimization_variant_title_missing: "Prompt optimization returned an incomplete result. Please try again.",
    wan30_prompt_optimization_variant_summary_missing: "Prompt optimization returned an incomplete result. Please try again.",
    wan30_prompt_optimization_variant_copy_not_english: "Prompt optimization returned an incomplete result. Please try again.",
    wan30_prompt_optimization_limit_reached: "You've reached today's optimization limit. Try again tomorrow.",
    wan30_prompt_optimization_legacy_actor_token: "The optimized prompt used an outdated reference format. Please try again.",
    wan30_prompt_optimization_reference_roles_invalid: "The reference order could not be read. Re-select your actor and photos and try again.",
    async_job_stalled: "Prompt optimization stopped responding before it finished. Your prompt wasn't changed. Please try again.",
    async_job_cancelled: "Prompt optimization was cancelled. Your prompt wasn't changed.",
    prompt_optimization_timeout: "Prompt optimization timed out. Your prompt wasn't changed. Please try again.",
    storyboard_facts_invalid: "The generated script didn't pass fact checks against your product details. Retry or clarify your details.",
    shot_count_invalid: "The storyboard came back with an unexpected structure. Please retry.",
    quote_secret_required: "Generation pricing is temporarily unavailable. Please try again shortly."
  };
  return messages[code] ?? messages[code.replace(/^workspace_/, "")] ?? (code.includes("_") ? "This request couldn't be completed with the current settings. Review your details and try again." : code);
}

/** Limit a workspace model family to the channels that are actually eligible
 * for AI Avatar (available, on-camera speech, audio reference and image input).
 * Capabilities shown in the avatar picker are recomputed from those channels so
 * a hidden/incompatible sibling can never leak into the options. */
function refineAvatarModelFamily(family: WorkspaceModelFamily, avatarModels: ReadonlyArray<ModelCapability>): WorkspaceModelFamily | null {
  const models = family.channels
    .map((id) => avatarModels.find((model) => model.id === id))
    .filter((model): model is ModelCapability => Boolean(model));
  if (!models.length) return null;
  const union = <T,>(values: T[][]): T[] => [...new Set(values.flat())];
  const durationValues = models.flatMap((model) => model.durationMode === "range" ? [model.minDuration, model.maxDuration] : model.durations);
  const hasRange = models.some((model) => model.durationMode === "range");
  return {
    ...family,
    available: models.some((model) => model.available),
    durations: union(models.map((model) => model.durations)).sort((left, right) => left - right),
    durationMode: hasRange ? "range" : "tiers",
    minDuration: durationValues.length ? Math.min(...durationValues) : family.minDuration,
    maxDuration: durationValues.length ? Math.max(...durationValues) : family.maxDuration,
    aspects: union(models.map((model) => model.aspects)),
    resolutions: union(models.map((model) => model.resolutions)),
    nativeSpeech: models.some((model) => model.nativeSpeech),
    referenceImageMax: Math.max(...models.map((model) => model.referenceImageMax)),
    videoReferenceMax: Math.max(...models.map((model) => model.videoReferenceMax)),
    audioReferenceMax: Math.max(...models.map((model) => model.audioReferenceMax)),
    channels: models.map((model) => model.id)
  };
}

function displayModel(model: string) {
  const normalized = model.toLowerCase();
  if (normalized.includes("grok")) return normalized.includes("video") ? "Grok Video" : normalized.includes("1.5") ? "Grok Imagine 1.5" : "Grok Imagine";
  if (normalized.includes("seedance")) return "Seedance";
  if (normalized.includes("gemini")) return "Gemini Video";
  if (normalized.includes("veo")) return "Veo";
  if (normalized.includes("wan")) return "Wan Video";
  if (normalized.includes("kling")) return "Kling Video";
  if (normalized.includes("sora")) return "Sora";
  return "Video model";
}
