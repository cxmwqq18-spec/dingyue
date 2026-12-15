import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { workspaceAuth } from "@/lib/aidreamcapes-workspace/auth";
import { jsonBody, workspaceFailure, workspaceResponse } from "@/lib/aidreamcapes-workspace/api";
import { previewProductBrief, type ProductBriefStage } from "@/lib/aidreamcapes-workspace/product-brief";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ siteId: string }> };

type BriefJob = {
  status: "running" | "done" | "failed";
  stage: ProductBriefStage;
  preview?: unknown;
  error?: string;
  expiresAt: number;
};

// In-memory job table: the workspace runs on a single Node process, and the
// preview result is cached separately by URL anyway.
const jobs = new Map<string, BriefJob>();
const JOB_TTL_MS = 60_000;

function pruneJobs() {
  const now = Date.now();
  for (const [id, job] of jobs) if (job.expiresAt <= now) jobs.delete(id);
}

export async function POST(request: NextRequest, { params }: Context) {
  try {
    const { siteId } = await params;
    const auth = await workspaceAuth(request, siteId, true);
    if (!auth.ok) return auth.response;

    const body = await jsonBody(request);
    if (body.async === true) {
      pruneJobs();
      const jobId = randomUUID();
      jobs.set(jobId, { status: "running", stage: "fetching", expiresAt: Date.now() + JOB_TTL_MS });
      void previewProductBrief(body.url, (stage) => {
        const job = jobs.get(jobId);
        if (job) job.stage = stage;
      })
        .then((preview) => {
          const job = jobs.get(jobId);
          if (!job) return;
          job.status = "done"; job.stage = "ready"; job.preview = preview; job.expiresAt = Date.now() + JOB_TTL_MS;
        })
        .catch((error) => {
          const job = jobs.get(jobId);
          const code = error instanceof Error ? error.message : "product_url_fetch_failed";
          console.warn(JSON.stringify({ event: "product_brief_failed", url: typeof body.url === "string" ? body.url.slice(0, 500) : "", code }));
          if (!job) return;
          job.status = "failed"; job.error = code; job.expiresAt = Date.now() + JOB_TTL_MS;
        });
      return workspaceResponse({ ok: true, jobId }, 202);
    }

    const preview = await previewProductBrief(body.url);
    return workspaceResponse({ ok: true, preview });
  } catch (error) {
    return workspaceFailure(error);
  }
}

export async function GET(request: NextRequest, { params }: Context) {
  try {
    const { siteId } = await params;
    const auth = await workspaceAuth(request, siteId);
    if (!auth.ok) return auth.response;
    const jobId = new URL(request.url).searchParams.get("jobId") ?? "";
    const job = jobs.get(jobId);
    if (!job) return workspaceResponse({ ok: false, error: "product_import_job_not_found" }, 404);
    return workspaceResponse({
      ok: true,
      status: job.status,
      stage: job.stage,
      ...(job.preview ? { preview: job.preview } : {}),
      ...(job.error ? { error: job.error } : {})
    });
  } catch (error) {
    return workspaceFailure(error);
  }
}
