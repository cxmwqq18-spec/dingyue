import "server-only";

import { prisma } from "@/lib/prisma";
import { relationalUid } from "@/lib/stores/prisma-mappers";

/**
 * Dispatch-time channel fallback.
 *
 * A family may hold several channels that serve the same specs at the same
 * price. When the channel chosen at quote time is cooling down (or was just
 * disabled), the job is dispatched on a sibling with an identical capability
 * and price signature instead of failing the customer. Different prices are
 * never swapped silently — that would break "what you see is what you pay".
 */

export { isChannelCooling, pickFallbackProvider, type ChannelSpecs } from "./ai-channel-fallback-core";

/** Record the swap so the admin can see what served the job. */
export async function recordChannelFallback(params: { fromProviderId: string; toProviderId: string; reason?: string }): Promise<void> {
  await prisma.platformAiChannelEvent.create({
    data: {
      id: relationalUid("aicev"),
      providerId: params.toProviderId,
      kind: "fallback",
      detail: { from: params.fromProviderId, to: params.toProviderId, reason: params.reason ?? "cooling_down" } as never
    }
  }).catch(() => undefined);
}
