import { NextResponse, type NextRequest } from "next/server";
import { workspaceAuth } from "@/lib/aidreamcapes-workspace/auth";
import { workspaceFailure } from "@/lib/aidreamcapes-workspace/api";
import { WorkspaceError } from "@/lib/aidreamcapes-workspace/types";
import { prisma } from "@/lib/prisma";
import { readCustomerAssetFileByStorageKey } from "@/lib/stores/asset-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ siteId: string; assetId: string }> }) {
  try {
    const { siteId, assetId } = await params;
    const auth = await workspaceAuth(request, siteId);
    if (!auth.ok) return auth.response;
    if (!/^[a-zA-Z0-9_-]{1,180}$/.test(assetId)) throw new WorkspaceError("agent_chat_attachment_invalid", 400);
    const asset = await prisma.assetUpload.findFirst({
      where: {
        id: assetId,
        siteId,
        customerId: auth.current.customer.id,
        subjectRole: "agent_chat_attachment",
        deletedAt: null
      }
    });
    if (!asset || !asset.mimeType.startsWith("image/")) throw new WorkspaceError("agent_chat_attachment_not_found", 404);
    const file = await readCustomerAssetFileByStorageKey({ siteId, customerId: auth.current.customer.id, asset: asset as never });
    return new NextResponse(new Uint8Array(file.bytes), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType || asset.mimeType,
        "Content-Length": String(file.bytes.length),
        "Cache-Control": "private, max-age=86400, immutable",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow"
      }
    });
  } catch (error) {
    return workspaceFailure(error);
  }
}
