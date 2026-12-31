import type { NextRequest } from "next/server";
import { workspaceAuth } from "@/lib/aidreamcapes-workspace/auth";
import { workspaceFailure, workspaceResponse, jsonBody } from "@/lib/aidreamcapes-workspace/api";
import { importMessageReferenceAssets } from "@/lib/aidreamcapes-workspace/agent-chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Copy an assistant message's public reference-card images into customer assets. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ siteId: string }> }) {
  try {
    const { siteId } = await params;
    const auth = await workspaceAuth(request, siteId, true);
    if (!auth.ok) return auth.response;
    const body = await jsonBody(request);
    const result = await importMessageReferenceAssets({
      customerId: auth.current.customer.id,
      messageId: String(body.messageId ?? "")
    });
    return workspaceResponse({ ok: true, assetIds: result.assetIds, skipped: result.skipped });
  } catch (error) {
    return workspaceFailure(error);
  }
}
