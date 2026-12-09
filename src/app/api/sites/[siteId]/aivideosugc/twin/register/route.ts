import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { workspaceAuth } from "@/lib/aidreamcapes-workspace/auth";
import { workspaceResponse, workspaceFailure, jsonBody } from "@/lib/aidreamcapes-workspace/api";
import { createActor } from "@/lib/aidreamcapes-workspace/store";
import { WORKSPACE_LANGUAGES } from "@/lib/aidreamcapes-workspace/catalogs";
import { customerAssetPreviewUrl } from "@/lib/stores/asset-store";
import { prisma } from "@/lib/prisma";
import { WorkspaceError, type ActorAsset, type VideoLanguage } from "@/lib/aidreamcapes-workspace/types";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ siteId: string }> };

/**
 * Registers a finished twin portrait as a usable AI presenter.
 *
 * The portrait itself is produced by the shared AI Image pipeline (charge,
 * settle and refund all happen there). This route only adds the presenter
 * meaning on top of that finished output: the generated asset is tagged
 * `twin_portrait` and a customer-owned actor is created so the presenter
 * catalog, UGC Video and AI Multi can select it. Idempotent per asset.
 */
export async function POST(request: NextRequest, { params }: Context) {
  try {
    const { siteId } = await params;
    const auth = await workspaceAuth(request, siteId, true);
    if (!auth.ok) return auth.response;
    const customerId = auth.current.customer.id;
    const body = await jsonBody(request);
    if (typeof body.jobId !== "string" || !body.jobId.trim()) throw new WorkspaceError("twin_job_required");

    const job = await prisma.generationJob.findFirst({
      where: { id: body.jobId.trim(), siteId, customerId },
      select: { id: true, status: true, requestJson: true }
    });
    if (!job) throw new WorkspaceError("twin_job_not_found", 404);
    const requestJson = job.requestJson && typeof job.requestJson === "object" && !Array.isArray(job.requestJson) ? job.requestJson as Record<string, unknown> : {};
    const workspace = requestJson.workspace && typeof requestJson.workspace === "object" && !Array.isArray(requestJson.workspace) ? requestJson.workspace as Record<string, unknown> : {};
    if (workspace.priceApp !== "twin_generator") throw new WorkspaceError("twin_job_not_twin", 403);
    if (job.status !== "succeeded") throw new WorkspaceError("twin_job_not_ready", 409);

    const output = await prisma.assetUpload.findFirst({
      where: { siteId, customerId, jobId: job.id, role: "output", deletedAt: null, mimeType: { startsWith: "image/" } },
      orderBy: { createdAt: "desc" },
      select: { id: true, siteId: true, customerId: true, role: true, mimeType: true, storageKey: true, subjectRole: true }
    });
    if (!output) throw new WorkspaceError("twin_output_missing", 409);
    const previewUrl = customerAssetPreviewUrl({ id: output.id, siteId: output.siteId, customerId: output.customerId, role: "output", mimeType: output.mimeType, storageKey: output.storageKey });
    if (output.subjectRole !== "twin_portrait") {
      await prisma.assetUpload.update({ where: { id: output.id }, data: { subjectRole: "twin_portrait" } });
    }
    const asset = { id: output.id, previewUrl, subjectRole: "twin_portrait" as const };

    const [existing] = await prisma.$queryRaw<{ data: ActorAsset }[]>`SELECT "data" FROM "AidreamcapesWorkspaceActor" WHERE "siteId" = ${siteId} AND "customerId" = ${customerId} AND "data"->>'imageUrl' = ${previewUrl} LIMIT 1`;
    if (existing) return workspaceResponse({ actor: existing.data, asset });

    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 80) : "My presenter";
    const gender = body.gender === "male" ? "male" as const : "female" as const;
    const ageRange = typeof body.ageRange === "string" && /^\d{2}[-–]\d{2}$/.test(body.ageRange) ? body.ageRange.replace("–", "-") : "25-34";
    const [minimumAge, maximumAge] = ageRange.split("-").map(Number);
    if (minimumAge < 18 || maximumAge > 90 || minimumAge > maximumAge) throw new WorkspaceError("actor_age_range_invalid");
    const language = WORKSPACE_LANGUAGES.some(entry => entry.value === body.language) ? body.language as VideoLanguage : "en" as VideoLanguage;
    const voice = gender === "female"
      ? { timbre: "warm", label: "Warm & friendly", vocalProfile: "A female voice with a warm, friendly tone, medium-slow pace and moderate breathiness." }
      : { timbre: "low", label: "Deep & resonant", vocalProfile: "A low, resonant male voice with a slower pace and clear chest resonance." };
    const actorId = `custom-${randomUUID()}`;
    const actor: ActorAsset = {
      actorId, name, gender, ageRange, imageUrl: previewUrl, source: "owned",
      description: "Presenting portrait generated from your own photo. Voice training is not connected.",
      identityPrompt: `One ${gender} adult, age ${ageRange}, exactly matching the supplied actor reference's face, hairstyle, clothing and natural skin texture.`,
      voice: { voiceId: `mock:aidreamcapes:${gender}:${actorId}:v1`, gender, timbre: voice.timbre, label: voice.label,
        language, languages: [language], vocalProfile: voice.vocalProfile, refAudio: "", speed: 1, pitch: 0 }
    };
    return workspaceResponse({ actor: await createActor(siteId, customerId, actor), asset }, 201);
  } catch (error) { return workspaceFailure(error); }
}
