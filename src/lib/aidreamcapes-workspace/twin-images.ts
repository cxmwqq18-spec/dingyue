import "server-only";
import { prisma } from "@/lib/prisma";
import { toAssetUploadRelational } from "@/lib/stores/prisma-mappers";
import { toThemeRuntimeAssetRelational } from "@/lib/stores/asset-store";
import { workspaceAssetHasMedia } from "./asset-contracts";

/**
 * Latest AI Twin portrait jobs and their output assets.
 *
 * Queries only the twin_generator jobs and their direct output rows instead of
 * loading the customer's whole output library and filtering it in memory.
 */
export async function listTwinImageResult(siteId: string, customerId: string) {
  const twinJobs = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "GenerationJob"
    WHERE "siteId" = ${siteId} AND "customerId" = ${customerId}
      AND "requestJson"->'workspace'->>'priceApp' = 'twin_generator'
    ORDER BY "createdAt" DESC
    LIMIT 30
  `;
  if (!twinJobs.length) return { jobs: [], assets: [] };
  const ids = twinJobs.map((job) => job.id);
  const [rawJobs, rawAssets] = await Promise.all([
    prisma.generationJob.findMany({
      where: { siteId, customerId, id: { in: ids } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, status: true, creditsReserved: true, createdAt: true, updatedAt: true, resultJson: true }
    }),
    prisma.assetUpload.findMany({
      where: { siteId, customerId, deletedAt: null, role: "output", jobId: { in: ids } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100
    })
  ]);
  const jobs = rawJobs.map(({ resultJson, ...job }) => {
    const result = resultJson && typeof resultJson === "object" && !Array.isArray(resultJson) ? resultJson as Record<string, unknown> : {};
    const error = typeof result.error === "string" ? result.error.trim() : "";
    return error ? { ...job, error: error.slice(0, 500) } : job;
  });
  const assets = rawAssets
    .map((row) => toAssetUploadRelational(row as unknown as Record<string, unknown>))
    .filter((asset) => workspaceAssetHasMedia(asset, { siteId, customerId, kind: "image" }))
    .map(toThemeRuntimeAssetRelational);
  return { jobs, assets };
}
