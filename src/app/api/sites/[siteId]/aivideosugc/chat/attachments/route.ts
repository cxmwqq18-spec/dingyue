import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { workspaceAuth } from "@/lib/aidreamcapes-workspace/auth";
import { workspaceFailure } from "@/lib/aidreamcapes-workspace/api";
import { WorkspaceError } from "@/lib/aidreamcapes-workspace/types";
import { customerAssetStorageKey, deleteCustomerAssetFileShared, writeCustomerAssetFileShared } from "@/lib/customer-asset-storage";
import { createAssetUploadRelational } from "@/lib/stores/asset-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp"
};

/** Upload an image attached to an AI assistant chat message. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ siteId: string }> }) {
  try {
    const { siteId } = await params;
    const auth = await workspaceAuth(request, siteId, true);
    if (!auth.ok) return auth.response;
    if (siteId !== "site_aidreamcapes") throw new WorkspaceError("workspace_site_not_found", 404);
    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    const form = await request.formData();
    const value = form.get("file");
    if (!(value instanceof File) || value.size < 1) throw new WorkspaceError("agent_chat_attachment_required", 400);
    const mimeType = value.type.toLowerCase().split(";")[0].trim();
    if (!MIME_EXTENSIONS[mimeType]) throw new WorkspaceError("agent_chat_attachment_type_unsupported", 415);
    if (declaredLength > MAX_BYTES + 128 * 1024 || value.size > MAX_BYTES) throw new WorkspaceError("agent_chat_attachment_too_large", 413);
    const bytes = Buffer.from(await value.arrayBuffer());
    if (bytes.length !== value.size) throw new WorkspaceError("agent_chat_attachment_invalid", 400);
    const customerId = auth.current.customer.id;
    const storageKey = customerAssetStorageKey({
      siteId,
      customerId,
      fileName: `chat-${randomUUID()}.${MIME_EXTENSIONS[mimeType]}`
    });
    await writeCustomerAssetFileShared({ storageKey, bytes, mimeType, purpose: "input" });
    try {
      const label = (value.name.replace(/\.[^.]+$/, "").trim() || "Chat image").slice(0, 120);
      const { asset } = await createAssetUploadRelational({
        siteId,
        customerId,
        label,
        mimeType,
        role: "input",
        storageKey,
        subjectRole: "agent_chat_attachment"
      });
      return NextResponse.json({
        ok: true,
        attachment: {
          id: asset.id,
          kind: "image",
          name: label,
          mimeType,
          size: bytes.length,
          url: `/api/sites/${siteId}/aivideosugc/chat/attachments/${asset.id}`
        }
      }, { status: 201 });
    } catch (error) {
      await deleteCustomerAssetFileShared(storageKey).catch(() => undefined);
      throw error;
    }
  } catch (error) {
    return workspaceFailure(error);
  }
}
