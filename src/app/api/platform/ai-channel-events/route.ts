import { NextResponse } from "next/server";
import { getCurrentPlatformAdmin } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";

/** Latest channel lifecycle events (discovered / removed / renamed …). The
 * admin inbox reads this so "what changed upstream" never depends on diffing
 * snapshots by hand. */
export async function GET() {
  const current = await getCurrentPlatformAdmin();
  if (!current) return NextResponse.json({ error: "platform_login_required" }, { status: 401 });
  const events = await prisma.platformAiChannelEvent.findMany({
    take: 40,
    orderBy: { createdAt: "desc" },
    select: { id: true, providerId: true, kind: true, detail: true, createdAt: true }
  });
  const providerIds = [...new Set(events.map((event) => event.providerId).filter((id): id is string => Boolean(id)))];
  const providers = providerIds.length
    ? await prisma.platformAiProvider.findMany({ where: { id: { in: providerIds } }, select: { id: true, modelType: true, label: true, providerType: true } })
    : [];
  const byId = new Map(providers.map((provider) => [provider.id, provider]));
  return NextResponse.json({
    ok: true,
    events: events.map((event) => ({
      id: event.id,
      kind: event.kind,
      detail: event.detail,
      createdAt: event.createdAt,
      providerId: event.providerId,
      modelType: event.providerId ? byId.get(event.providerId)?.modelType ?? null : null,
      providerType: event.providerId ? byId.get(event.providerId)?.providerType ?? null : null
    }))
  });
}
