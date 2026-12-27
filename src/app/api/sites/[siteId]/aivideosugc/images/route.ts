import type { NextRequest } from "next/server";
import { workspaceAuth } from "@/lib/aidreamcapes-workspace/auth";
import { workspaceResponse, workspaceFailure, jsonBody, imageTask } from "@/lib/aidreamcapes-workspace/api";
import { verifyQuote } from "@/lib/aidreamcapes-workspace/quote";
import { quoteWorkspaceAction, assetIdForReference } from "@/lib/aidreamcapes-workspace/provider";
import { getCustomerAssetsRelational, toThemeRuntimeAssetRelational } from "@/lib/stores/asset-store";
import { submitGenerationJob } from "@/lib/generation-submit";
import { settleGenerationJobRelational } from "@/lib/stores/job-store";
import { prisma } from "@/lib/prisma";
import { publicUrlForRequest } from "@/lib/session";
import { resolveWorkerBaseUrls } from "@/lib/worker";
import { WorkspaceError } from "@/lib/aidreamcapes-workspace/types";
import { resolveImageFamilyAttempts } from "@/lib/aidreamcapes-workspace/image-models";
import { listPlatformAiProvidersRelational } from "@/lib/stores/platform-store";
import { dispatchWorkspaceJob } from "@/lib/aidreamcapes-workspace/dispatch";
import { workspaceAssetHasMedia } from "@/lib/aidreamcapes-workspace/asset-contracts";
import { listTwinImageResult } from "@/lib/aidreamcapes-workspace/twin-images";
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
    if (twin) return workspaceResponse(await listTwinImageResult(siteId, customerId));
    const twinJobs = await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "GenerationJob" WHERE "siteId" = ${siteId} AND "customerId" = ${customerId} AND "requestJson"->'workspace'->>'priceApp' = 'twin_generator'`;
    const twinJobIds = twinJobs.map(job => job.id);
    const twinJobIdSet = new Set(twinJobIds);
    const [rawJobs, { assets }] = await Promise.all([
      prisma.generationJob.findMany({ where: { siteId, customerId, aiApp: { slug: "image_generator" }, id: { notIn: twinJobIds } }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, status: true, creditsReserved: true, createdAt: true, updatedAt: true, resultJson: true } }),
      getCustomerAssetsRelational({ siteId, customerId, roles: ["output"], take: 100 })
    ]);
    const jobs = rawJobs.map(({ resultJson, ...job }) => {
      const result = resultJson && typeof resultJson === "object" && !Array.isArray(resultJson) ? resultJson as Record<string, unknown> : {};
      const error = typeof result.error === "string" ? result.error.trim() : "";
      return error ? { ...job, error: error.slice(0, 500) } : job;
    });
    const scoped = assets.filter(asset => workspaceAssetHasMedia(asset, { siteId, customerId, kind: "image" })
      && !(asset.jobId && twinJobIdSet.has(asset.jobId)));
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
    const assetIds = await Promise.all(
      Object.values(task.input.images).flat().map((url) => assetIdForReference({ siteId, customerId, url }))
    );
    const baseUrls = resolveWorkerBaseUrls(publicUrlForRequest(request, "/").origin);
    // The quoted channel runs first; if it fails before success, the worker
    // walks the rest of the same model family in the active order.
    const imageProviders = await listPlatformAiProvidersRelational({ providerType: "image" });
    const familyAttempts = resolveImageFamilyAttempts({
      providers: imageProviders,
      providerId: pricing.providerId ?? "",
      aspect: task.input.options.aspect,
      resolution: task.input.options.resolution ?? null,
      quality: task.input.options.quality ?? null
    });
    const providerSelection = {
      mode: "fixed_provider" as const,
      providerId: pricing.providerId,
      fallbackEnabled: familyAttempts.length > 1,
      providerIds: familyAttempts.map((provider) => provider.id)
    };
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
