import type { NextRequest } from "next/server";
import { workspaceAuth } from "@/lib/aidreamcapes-workspace/auth";
import { workspaceResponse, workspaceFailure, jsonBody, imageTask } from "@/lib/aidreamcapes-workspace/api";
import { verifyQuote } from "@/lib/aidreamcapes-workspace/quote";
import { quoteWorkspaceAction } from "@/lib/aidreamcapes-workspace/provider";
import { getCustomerAssetsRelational, toThemeRuntimeAssetRelational } from "@/lib/stores/asset-store";
import { submitGenerationJob } from "@/lib/generation-submit";
import { settleGenerationJobRelational } from "@/lib/stores/job-store";
import { prisma } from "@/lib/prisma";
import { publicUrlForRequest } from "@/lib/session";
import { resolveWorkerBaseUrls } from "@/lib/worker";
import { WorkspaceError } from "@/lib/aidreamcapes-workspace/types";
import { dispatchWorkspaceJob } from "@/lib/aidreamcapes-workspace/dispatch";
import { workspaceAssetHasMedia } from "@/lib/aidreamcapes-workspace/asset-contracts";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ siteId: string }> };
export async function GET(request: NextRequest, { params }: Context) {
  try {
    const { siteId } = await params; const auth = await workspaceAuth(request, siteId); if (!auth.ok) return auth.response;
    const customerId = auth.current.customer.id;
    // Twin portrait jobs reuse the AI Image pipeline but are priced by the
    // twin_generator app. They stay out of the AI Image lists and are read
    // back only by the twin workbench (`?app=twin_generator`), so AI Image
    // output is unchanged for existing customers.
    const twin = request.nextUrl.searchParams.get("app") === "twin_generator";
    const twinJobs = await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "GenerationJob" WHERE "siteId" = ${siteId} AND "customerId" = ${customerId} AND "requestJson"->'workspace'->>'priceApp' = 'twin_generator'`;
    const twinJobIds = twinJobs.map(job => job.id);
    const twinJobIdSet = new Set(twinJobIds);
    const [rawJobs, { assets }] = await Promise.all([
      prisma.generationJob.findMany({ where: { siteId, customerId, aiApp: { slug: "image_generator" }, ...(twin ? { id: { in: twinJobIds } } : { id: { notIn: twinJobIds } }) }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, status: true, creditsReserved: true, createdAt: true, updatedAt: true, resultJson: true } }),
      getCustomerAssetsRelational({ siteId, customerId, roles: ["output"], take: 100 })
    ]);
    const jobs = rawJobs.map(({ resultJson, ...job }) => {
      const result = resultJson && typeof resultJson === "object" && !Array.isArray(resultJson) ? resultJson as Record<string, unknown> : {};
      const error = typeof result.error === "string" ? result.error.trim() : "";
      return error ? { ...job, error: error.slice(0, 500) } : job;
    });
    const scoped = assets.filter(asset => workspaceAssetHasMedia(asset, { siteId, customerId, kind: "image" })
      && (twin ? Boolean(asset.jobId && twinJobIdSet.has(asset.jobId)) : !(asset.jobId && twinJobIdSet.has(asset.jobId))));
    return workspaceResponse({ jobs, assets: scoped.map(toThemeRuntimeAssetRelational) });
  } catch (error) { return workspaceFailure(error); }
}
export async function POST(request: NextRequest, { params }: Context) {
  try {
    const { siteId } = await params; const auth = await workspaceAuth(request, siteId, true); if (!auth.ok) return auth.response;
    const body = await jsonBody(request); const customerId = auth.current.customer.id; const task = await imageTask(customerId, body);
    const priceAppSlug = (body as { priceApp?: unknown }).priceApp === "twin_generator" ? "twin_generator" : undefined;
    const expectedCredits = await verifyQuote(task, "generate_image", undefined, body.quoteToken, task.revision, priceAppSlug);
    const pricing = await quoteWorkspaceAction({ siteId, action: "generate_image", task, priceAppSlug });
    if (!pricing.available || pricing.credits !== expectedCredits) throw new WorkspaceError("workspace_quote_price_changed", 409);
    const key = request.headers.get("idempotency-key");
    if (!key || key.length > 180) throw new WorkspaceError("idempotency_key_required", 428);
    const { assets } = await getCustomerAssetsRelational({ siteId, customerId });
    const assetIds = Object.values(task.input.images).flat().map(url => {
      const asset = assets.find(a => a.siteId === siteId && a.customerId === customerId &&
        workspaceAssetHasMedia(a, { siteId, customerId, kind: "image" }) && toThemeRuntimeAssetRelational(a).previewUrl === url);
      if (!asset) throw new WorkspaceError("asset_not_owned", 403);
      return asset.id;
    });
    const baseUrls = resolveWorkerBaseUrls(publicUrlForRequest(request, "/").origin);
    // The quoted channel is the channel that runs the image: job creation prices
    // it, and the dispatch payload pins the same provider so the worker cannot
    // resolve a different one by priority.
    const providerSelection = { mode: "fixed_provider" as const, providerId: pricing.providerId, fallbackEnabled: false };
    const result = await submitGenerationJob({ siteId, customerId, aiAppSlug: "image_generator", entryPoint: "customer_workspace", authContext: { kind: "customer", actorId: customerId },
      idempotencyKey: `ugc-image:${key}`, baseUrls, skipWorkerDispatch: true, includeWorkerPayload: true,
      params: { assetIds, ...(task.input.options.resolution ? { resolution: task.input.options.resolution } : {}), ...(task.input.options.quality ? { quality: task.input.options.quality } : {}), fields: { userDirection: task.input.fields.detail, aspectRatio: task.input.options.aspect, ...(task.input.options.resolution ? { resolution: task.input.options.resolution } : {}), ...(task.input.options.quality ? { quality: task.input.options.quality } : {}) }, providerSelection, workspace: { kind: "image", expectedCredits, ...(task.input.modelId ? { modelId: task.input.modelId } : {}), ...(task.input.options.resolution ? { resolution: task.input.options.resolution } : {}), ...(task.input.options.quality ? { quality: task.input.options.quality } : {}), ...(priceAppSlug ? { priceApp: priceAppSlug } : {}) } } });
    if (result.reused && result.job.status !== "queued") return workspaceResponse({ ok: true, job: { id: result.job.id, status: result.job.status, creditsReserved: result.job.creditsReserved }, customerBalance: result.customerBalance, reused: true }, 202);
    if (result.job.creditsReserved !== expectedCredits) {
      await settleGenerationJobRelational({ siteId, jobId: result.job.id, requestId: `req_${result.job.id}`, status: "failed", error: "workspace_quote_price_changed" });
      throw new WorkspaceError("workspace_quote_price_changed", 409);
    }
    const dispatched = await dispatchWorkspaceJob({ siteId, customerId, job: result.job, siteAiApp: result.siteAiApp, baseUrls, failureCode: "workspace_image_generation_failed",
      requestJson: { ...result.job.requestJson, providerSelection, workspace: { ...(result.job.requestJson.workspace as Record<string, unknown> | undefined), providerId: pricing.providerId } } });
    return workspaceResponse({ ok: true, job: { id: result.job.id, status: result.job.status, creditsReserved: result.job.creditsReserved }, customerBalance: result.customerBalance,
      reused: result.reused || dispatched.admission.state !== "claimed", dispatchNote: dispatched.note }, 202);
  } catch (error) { return workspaceFailure(error); }
}
