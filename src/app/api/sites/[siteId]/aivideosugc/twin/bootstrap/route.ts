import type { NextRequest } from "next/server";
import { workspaceAuth } from "@/lib/aidreamcapes-workspace/auth";
import { workspaceFailure, workspaceResponse } from "@/lib/aidreamcapes-workspace/api";
import { listActors } from "@/lib/aidreamcapes-workspace/store";
import { listCloneConsents } from "@/lib/aidreamcapes-workspace/clones";
import { listCloneSourceAssets } from "@/lib/aidreamcapes-workspace/clone-media";
import { listTwinImageResult } from "@/lib/aidreamcapes-workspace/twin-images";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
type Context = { params: Promise<{ siteId: string }> };

/**
 * Single-round-trip payload for the AI Twin workbench: custom actors, the
 * twin-scoped media list, voice consents and the latest portrait result.
 * Keeping this in one request avoids four auth/database round trips and lets
 * the form become editable immediately while the data arrives.
 */
export async function GET(request: NextRequest, { params }: Context) {
  try {
    const { siteId } = await params;
    const auth = await workspaceAuth(request, siteId);
    if (!auth.ok) return auth.response;
    const customerId = auth.current.customer.id;
    const [actors, assets, consents, image] = await Promise.all([
      listActors(siteId, customerId),
      listCloneSourceAssets(siteId, customerId, "twin"),
      listCloneConsents(siteId, customerId),
      listTwinImageResult(siteId, customerId)
    ]);
    return workspaceResponse({
      actors: actors.filter((actor) => actor.actorId.startsWith("custom-")),
      assets,
      consents: consents.filter((consent) => consent.workflow === "voice_twin"),
      image
    });
  } catch (error) {
    return workspaceFailure(error);
  }
}
