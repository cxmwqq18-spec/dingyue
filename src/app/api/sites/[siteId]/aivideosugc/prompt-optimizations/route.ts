import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAsyncJob, getAsyncJobByIdempotency, type AsyncJobSnapshot } from "@/lib/async-jobs";
import { workspaceAuth } from "@/lib/aidreamcapes-workspace/auth";
import { workspaceFailure, jsonBody } from "@/lib/aidreamcapes-workspace/api";
import { WorkspaceError } from "@/lib/aidreamcapes-workspace/types";
import { getCustomerAssetRelational, getCustomerAssetByStorageKeyRelational, readCustomerAssetFileByStorageKey } from "@/lib/stores/asset-store";
import {
  optimizeWan30VideoPrompt,
  WAN30_PROMPT_OPTIMIZATION_MAX_PROMPT_LENGTH,
  WAN30_PROMPT_OPTIMIZATION_MAX_REFERENCES,
  type Wan30PromptOptimizationInput,
  type Wan30PromptOptimizationResult
} from "@/lib/wan30-video-prompt-optimizer";
import { isWan30VideoTypeId } from "@/lib/wan30-video-prompt-types";
import { resolvePromptSkill } from "@/lib/prompt-skills";
import { isPromptStyleOperation, normalizePromptStyleSlug } from "@/lib/prompt-style-aliases";
import { promptOptimizerJobView, runPromptOptimizerJob } from "@/lib/prompt-optimizer-job";
import { readSiteReferenceImage } from "@/lib/wan30-prompt-reference-files";
import { normalizeReviewBriefPayload } from "@/lib/prompt-review-brief";

const JOB_KIND = "wan30_video_prompt_optimization";
// Per-customer optimization quota is temporarily disabled for open testing;
// keep the job retention window so finished optimization records still expire.
const JOB_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_REFERENCE_IMAGE_BYTES = 8 * 1024 * 1024;
const REFERENCE_IMAGE_MIME_PREFIX = "image/";

type RequestBody = {
  prompt?: unknown;
  videoTypeId?: unknown;
  durationSeconds?: unknown;
  aspectRatio?: unknown;
  resolution?: unknown;
  referenceUrls?: unknown;
  referenceRoles?: unknown;
  productBrief?: unknown;
  requestedOutputCount?: unknown;
  feedback?: unknown;
  previousPrompt?: unknown;
  skillSlug?: unknown;
  operationSlug?: unknown;
  reviewBrief?: unknown;
};

/** 确认过的产品简介：标题/描述/价格/规格，作为优化器的事实锚点。 */
function parseProductBrief(value: unknown): Wan30PromptOptimizationInput["productBrief"] {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) throw new WorkspaceError("wan30_prompt_optimization_product_brief_invalid", 400);
  const record = value as Record<string, unknown>;
  const text = (input: unknown, max: number, code: string): string | undefined => {
    if (input === undefined || input === null) return undefined;
    if (typeof input !== "string" || input.length > max) throw new WorkspaceError(code, 400);
    return input.trim() || undefined;
  };
  let price: { amount: string; currency?: string } | undefined;
  if (record.price !== undefined && record.price !== null) {
    if (typeof record.price !== "object" || Array.isArray(record.price)) throw new WorkspaceError("wan30_prompt_optimization_product_brief_invalid", 400);
    const raw = record.price as Record<string, unknown>;
    if (typeof raw.amount !== "string" || !/^(?:0|[1-9]\d{0,8})(?:\.\d{1,4})?$/.test(raw.amount)) throw new WorkspaceError("wan30_prompt_optimization_product_brief_invalid", 400);
    price = { amount: raw.amount, ...(typeof raw.currency === "string" && /^[A-Z]{3}$/.test(raw.currency) ? { currency: raw.currency } : {}) };
  }
  let variants: string[] | undefined;
  if (record.variants !== undefined && record.variants !== null) {
    if (!Array.isArray(record.variants) || record.variants.length > 24 || record.variants.some((entry) => typeof entry !== "string" || entry.length > 120)) {
      throw new WorkspaceError("wan30_prompt_optimization_product_brief_invalid", 400);
    }
    variants = record.variants.map((entry) => (entry as string).trim()).filter(Boolean);
  }
  const brief: NonNullable<Wan30PromptOptimizationInput["productBrief"]> = {
    ...(text(record.title, 200, "wan30_prompt_optimization_product_brief_invalid") ? { title: text(record.title, 200, "wan30_prompt_optimization_product_brief_invalid") } : {}),
    ...(text(record.description, 800, "wan30_prompt_optimization_product_brief_invalid") ? { description: text(record.description, 800, "wan30_prompt_optimization_product_brief_invalid") } : {}),
    ...(price ? { price } : {}),
    ...(variants?.length ? { variants } : {})
  };
  return Object.keys(brief).length ? brief : undefined;
}

/** Optional structured Review brief (usage / before-after), validated and bounded. */
function parseReviewBrief(value: unknown): Wan30PromptOptimizationInput["reviewBrief"] {
  if (value === undefined || value === null) return undefined;
  try {
    return normalizeReviewBriefPayload(value);
  } catch {
    throw new WorkspaceError("wan30_prompt_optimization_review_brief_invalid", 400);
  }
}

/**
 * 优化请求的参考图来自三个受控来源：
 * 1. 工作台上传的客户资产下载路径（归属校验后按 storageKey 读取）；
 * 2. 工作台上传的客户资产预览路径 /api/local-assets/{storageKey}
 *    （storageKey 内嵌 siteId/customerId，经 safeCustomerAssetStorageKey 归属校验后读取，
 *    与作曲家上传参考图实际持有的 previewUrl 一致）；
 * 3. 模板/示例卡预填的站点自有公开媒体路径（与 SAFE_PREVIEW_PATH 同一 URL 家族，
 *    文件在部署包 public/ 下，按白名单前缀 + 图片扩展名读取）。
 * 其余一律拒绝，避免把任意外链喂给视觉模型。
 */
type ReferenceDescriptor =
  | { kind: "customer"; assetId: string }
  | { kind: "local"; storageKey: string }
  | { kind: "site"; pathname: string };

const SITE_REFERENCE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);
const REFERENCE_URL_BASE = "https://www.aivideosugc.com";

function parseReferences(value: unknown, siteId: string, customerId: string): ReferenceDescriptor[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400);
  const urls = value.map((item) => typeof item === "string" ? item.trim() : "");
  if (urls.length > WAN30_PROMPT_OPTIMIZATION_MAX_REFERENCES) throw new WorkspaceError("wan30_prompt_optimization_reference_count_invalid", 400);
  const customerPrefix = `/api/sites/${siteId}/customers/${customerId}/assets/`;
  const sitePrefixes = [`/ai-image-generation/`, `/ai-video-generation/`, `/assets/sites/${siteId}/`, `/media/${siteId}/`];
  return urls.map((url) => {
    let pathname: string;
    try { pathname = new URL(url, REFERENCE_URL_BASE).pathname; } catch { throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400); }
    if (pathname.startsWith(customerPrefix) && pathname.endsWith("/download")) {
      const assetId = pathname.slice(customerPrefix.length, -"/download".length);
      if (!assetId || assetId.includes("/")) throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400);
      return { kind: "customer", assetId };
    }
    if (pathname.startsWith("/api/local-assets/")) {
      let storageKey: string;
      try { storageKey = decodeURIComponent(pathname.slice("/api/local-assets/".length)); } catch { throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400); }
      if (!storageKey || storageKey.includes("/../")) throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400);
      return { kind: "local", storageKey };
    }
    if (sitePrefixes.some((prefix) => pathname.startsWith(prefix))) {
      return { kind: "site", pathname: normalizeSiteReferencePathname(pathname) };
    }
    throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400);
  });
}

/** 站点媒体路径：解码 + 逐段拒绝穿越，仅接受图片扩展名。 */
function normalizeSiteReferencePathname(pathname: string): string {
  let decoded: string;
  try { decoded = decodeURIComponent(pathname); } catch { throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400); }
  if (decoded.includes("\\") || decoded.includes("\0")) throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400);
  const extension = decoded.slice(decoded.lastIndexOf(".")).toLowerCase();
  if (!decoded.includes("/") || !SITE_REFERENCE_EXTENSIONS.has(extension.slice(1))) {
    throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400);
  }
  const segments = decoded.replace(/^\/+/, "").split("/");
  if (segments.some((part) => part === "." || part === ".." || part === "")) {
    throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400);
  }
  return decoded;
}

function parseReferenceRoles(value: unknown, count: number): Array<"actor" | "product"> | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || value.length !== count) {
    throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400);
  }
  const roles = value.map((item) => item === "actor" ? "actor" as const : item === "product" ? "product" as const : null);
  if (roles.some((role) => !role)) throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400);
  return roles as Array<"actor" | "product">;
}

async function loadReferenceDataUris(references: ReferenceDescriptor[], siteId: string, customerId: string): Promise<string[]> {
  const dataUris: string[] = [];
  for (const reference of references) {
    if (reference.kind === "customer") {
      const { asset } = await getCustomerAssetRelational({ siteId, customerId, assetId: reference.assetId });
      const mimeType = (asset.mimeType || "").toLowerCase();
      if (!mimeType.startsWith(REFERENCE_IMAGE_MIME_PREFIX) || !/image\/(?:jpeg|png|webp)/.test(mimeType)) {
        throw new WorkspaceError("wan30_prompt_optimization_reference_image_invalid", 400);
      }
      const result = await readCustomerAssetFileByStorageKey({ siteId, customerId, asset });
      if (result.bytes.length > MAX_REFERENCE_IMAGE_BYTES) throw new WorkspaceError("wan30_prompt_optimization_reference_too_large", 413);
      dataUris.push(`data:${mimeType};base64,${result.bytes.toString("base64")}`);
      continue;
    }
    if (reference.kind === "local") {
      const { asset } = await getCustomerAssetByStorageKeyRelational({ siteId, customerId, storageKey: reference.storageKey });
      const mimeType = (asset.mimeType || "").toLowerCase();
      if (!mimeType.startsWith(REFERENCE_IMAGE_MIME_PREFIX) || !/image\/(?:jpeg|png|webp)/.test(mimeType)) {
        throw new WorkspaceError("wan30_prompt_optimization_reference_image_invalid", 400);
      }
      const result = await readCustomerAssetFileByStorageKey({ siteId, customerId, asset });
      if (result.bytes.length > MAX_REFERENCE_IMAGE_BYTES) throw new WorkspaceError("wan30_prompt_optimization_reference_too_large", 413);
      dataUris.push(`data:${mimeType};base64,${result.bytes.toString("base64")}`);
      continue;
    }
    const siteImage = await readSiteReferenceImage(siteId, reference.pathname);
    if (!siteImage) throw new WorkspaceError("wan30_prompt_optimization_reference_invalid", 400);
    if (siteImage.bytes.length > MAX_REFERENCE_IMAGE_BYTES) throw new WorkspaceError("wan30_prompt_optimization_reference_too_large", 413);
    dataUris.push(`data:${siteImage.mimeType};base64,${siteImage.bytes.toString("base64")}`);
  }
  return dataUris;
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { Allow: "POST,OPTIONS" } });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ siteId: string }> }) {
  try {
    const { siteId } = await params;
    const auth = await workspaceAuth(request, siteId, true);
    if (!auth.ok) return auth.response;
    const customerId = auth.current.customer.id;
    const body = await jsonBody(request) as RequestBody;

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) throw new WorkspaceError("wan30_prompt_optimization_prompt_required", 400);
    if (prompt.length > WAN30_PROMPT_OPTIMIZATION_MAX_PROMPT_LENGTH) throw new WorkspaceError("wan30_prompt_optimization_prompt_too_long", 400);
    const videoTypeId = body.videoTypeId;
    if (!isWan30VideoTypeId(videoTypeId)) throw new WorkspaceError("wan30_prompt_optimization_video_type_invalid", 400);
    const durationSeconds = Number(body.durationSeconds);
    const aspectRatio = typeof body.aspectRatio === "string" ? body.aspectRatio.trim() : "";
    const resolution = typeof body.resolution === "string" ? body.resolution.trim() : "";
    const references = parseReferences(body.referenceUrls, siteId, customerId);
    const referenceRoles = parseReferenceRoles(body.referenceRoles, references.length);
    const productBrief = parseProductBrief(body.productBrief);
    const reviewBrief = parseReviewBrief(body.reviewBrief);
    let requestedOutputCount: number | undefined;
    if (body.requestedOutputCount !== undefined && body.requestedOutputCount !== null && body.requestedOutputCount !== "") {
      const count = Number(body.requestedOutputCount);
      if (!Number.isSafeInteger(count) || count < 1 || count > 5) {
        throw new WorkspaceError("wan30_prompt_optimization_requested_output_count_invalid", 400);
      }
      if (count > 1) requestedOutputCount = count;
    }
    const feedback = typeof body.feedback === "string" ? body.feedback.trim() : "";
    if (feedback.length > 1500) throw new WorkspaceError("wan30_prompt_optimization_feedback_too_long", 400);
    const previousPrompt = typeof body.previousPrompt === "string" ? body.previousPrompt.trim() : "";
    if (previousPrompt.length > 20000) throw new WorkspaceError("wan30_prompt_optimization_previous_prompt_too_long", 400);
    if (feedback && !previousPrompt) throw new WorkspaceError("wan30_prompt_optimization_previous_prompt_required", 400);
    // 可选 skill：管理员维护的提示词优化技能文件；缺省走站点默认（Wan3.0）。
    const requestedSkillSlug = typeof body.skillSlug === "string" ? body.skillSlug.trim().slice(0, 100) : "";
    let skill: Awaited<ReturnType<typeof resolvePromptSkill>>;
    try {
      skill = await resolvePromptSkill(siteId, requestedSkillSlug || undefined);
    } catch (error) {
      if ((error as Error).message !== "prompt_skill_not_found") throw error;
      // A stale tab or legacy draft can still send an older style slug. The
      // composer already displays the active default style in that case, so use
      // that style instead of rejecting the whole optimization request.
      skill = await resolvePromptSkill(siteId);
    }
    // 可选增强操作：叠加在基础视频风格之上（多版本 / 开头变体 / 参考广告改编）。
    const requestedOperationSlug = typeof body.operationSlug === "string" ? body.operationSlug.trim().slice(0, 100) : "";
    let operationSkill: Awaited<ReturnType<typeof resolvePromptSkill>> | undefined;
    if (requestedOperationSlug) {
      const normalizedOperationSlug = normalizePromptStyleSlug(requestedOperationSlug);
      if (!isPromptStyleOperation(normalizedOperationSlug)) throw new WorkspaceError("wan30_prompt_optimization_operation_invalid", 400);
      try {
        operationSkill = await resolvePromptSkill(siteId, normalizedOperationSlug);
      } catch (error) {
        // Stale enhancement choices fall back to no enhancement, matching the
        // "None" option the composer displays for unavailable operations.
        if ((error as Error).message !== "prompt_skill_not_found") throw error;
      }
    }

    const idempotencyKey = request.headers.get("idempotency-key")?.trim();
    if (!idempotencyKey) throw new WorkspaceError("idempotency_key_required", 400);
    if (idempotencyKey.length > 200) throw new WorkspaceError("idempotency_key_invalid", 400);

    const promptHash = crypto.createHash("sha256").update(prompt).digest("hex");
    const feedbackHash = feedback ? crypto.createHash("sha256").update(feedback).digest("hex") : null;
    const previousPromptHash = previousPrompt ? crypto.createHash("sha256").update(previousPrompt).digest("hex") : null;
    const requestFingerprint = crypto.createHash("sha256").update(JSON.stringify({
      siteId, customerId, promptHash, videoTypeId, durationSeconds, aspectRatio, resolution, references, referenceRoles, productBrief, reviewBrief,
      requestedOutputCount: requestedOutputCount ?? null,
      feedbackHash, previousPromptHash,
      skillSlug: skill.slug, skillVersion: skill.version,
      operationSlug: operationSkill?.slug ?? "", operationVersion: operationSkill?.version ?? ""
    })).digest("hex");
    const scopedIdempotencyKey = `${siteId}:${customerId}:wan30-prompt:${idempotencyKey}`;
    const existingJob = await getAsyncJobByIdempotency({ kind: JOB_KIND, actorId: customerId, idempotencyKey: scopedIdempotencyKey });
    if (existingJob) {
      if (existingJob.metadata.requestFingerprint !== requestFingerprint) {
        return NextResponse.json({ ok: false, error: "idempotency_key_conflict" }, { status: 409 });
      }
      return NextResponse.json({ ok: true, accepted: true, jobId: existingJob.id, job: jobView(existingJob as AsyncJobSnapshot<Wan30PromptOptimizationResult>) }, { status: 202 });
    }

    // 参考图在入库前完成来源校验与字节读取（data URI 传给视觉模型）。
    const referenceImages = await loadReferenceDataUris(references, siteId, customerId);

    const job = await createAsyncJob<Wan30PromptOptimizationResult>({
      kind: JOB_KIND,
      actorId: customerId,
      idempotencyKey: scopedIdempotencyKey,
      ttlMs: JOB_TTL_MS,
      metadata: {
        siteId,
        customerId,
        requestFingerprint,
        sourceHash: promptHash,
        sourceLength: prompt.length,
        phase: "queued",
        heartbeatEnabled: true,
        heartbeatAt: new Date().toISOString(),
        videoTypeId,
        durationSeconds,
        aspectRatio,
        resolution,
        referenceCount: referenceImages.length,
        ...(requestedOutputCount ? { requestedOutputCount } : {}),
        ...(feedback ? { hasFeedback: true } : {}),
        ...(previousPrompt ? { hasPreviousPrompt: true } : {}),
        ...(reviewBrief ? { reviewBrief: { usageMode: reviewBrief.usage?.mode ?? "not-shown", beforeAfterMode: reviewBrief.beforeAfter?.mode ?? "none", authenticity: reviewBrief.authenticity ?? "natural-ugc" } } : {}),
        skillSlug: skill.slug,
        skillTitle: skill.title,
        skillVersion: skill.version,
        ...(operationSkill ? {
          operationSlug: operationSkill.slug,
          operationTitle: operationSkill.title,
          operationVersion: operationSkill.version
        } : {})
      },
      run: (context) => runPromptOptimizerJob(context, (hooks) => optimizeWan30VideoPrompt({
        sourcePrompt: prompt,
        videoTypeId,
        durationSeconds,
        aspectRatio,
        resolution,
        referenceImages,
        ...(referenceRoles ? { referenceRoles } : {}),
        productBrief,
        ...(reviewBrief ? { reviewBrief } : {}),
        skill,
        operationSkill,
        ...(requestedOutputCount ? { requestedOutputCount } : {}),
        ...(feedback ? { feedback } : {}),
        ...(previousPrompt ? { previousPrompt } : {})
      }, hooks))
    });
    if (job.metadata.requestFingerprint !== requestFingerprint) {
      return NextResponse.json({ ok: false, error: "idempotency_key_conflict" }, { status: 409 });
    }
    return NextResponse.json({ ok: true, accepted: true, jobId: job.id, job: jobView(job as AsyncJobSnapshot<Wan30PromptOptimizationResult>) }, { status: 202 });
  } catch (error) { return workspaceFailure(error); }
}

function jobView(job: AsyncJobSnapshot<Wan30PromptOptimizationResult>) {
  return promptOptimizerJobView(job);
}

export const dynamic = "force-dynamic";
