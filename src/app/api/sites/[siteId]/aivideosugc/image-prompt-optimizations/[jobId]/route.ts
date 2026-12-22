import type { NextRequest } from "next/server";
import { cancelAsyncJob, getAsyncJob } from "@/lib/async-jobs";
import { workspaceAuth } from "@/lib/aidreamcapes-workspace/auth";
import { workspaceResponse, workspaceFailure } from "@/lib/aidreamcapes-workspace/api";
import { WorkspaceError } from "@/lib/aidreamcapes-workspace/types";
import { promptOptimizerJobView } from "@/lib/prompt-optimizer-job";

const JOB_KIND = "static_ad_image_prompt_optimization";

export async function GET(request: NextRequest, { params }: { params: Promise<{ siteId: string; jobId: string }> }) {
  try {
    const { siteId, jobId } = await params;
    const auth = await workspaceAuth(request, siteId);
    if (!auth.ok) return auth.response;
    const job = await getAsyncJob(jobId);
    if (!job || job.kind !== JOB_KIND || job.actorId !== auth.current.customer.id || job.metadata.siteId !== siteId) {
      throw new WorkspaceError("wan30_prompt_optimization_job_not_found", 404);
    }
    return workspaceResponse({ ok: true, job: promptOptimizerJobView(job) });
  } catch (error) { return workspaceFailure(error); }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ siteId: string; jobId: string }> }) {
  try {
    const { siteId, jobId } = await params;
    const auth = await workspaceAuth(request, siteId);
    if (!auth.ok) return auth.response;
    const job = await getAsyncJob(jobId);
    if (!job || job.kind !== JOB_KIND || job.actorId !== auth.current.customer.id || job.metadata.siteId !== siteId) {
      throw new WorkspaceError("wan30_prompt_optimization_job_not_found", 404);
    }
    const cancelled = await cancelAsyncJob(jobId);
    return workspaceResponse({ ok: true, job: promptOptimizerJobView(cancelled ?? job) });
  } catch (error) { return workspaceFailure(error); }
}

export const dynamic = "force-dynamic";
