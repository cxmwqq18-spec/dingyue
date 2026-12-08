import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Published showcase videos for the workspace home (20 by default). */
export async function GET(request: Request, { params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? "20") || 20, 1), 40);
  const tag = url.searchParams.get("tag")?.trim();
  const rows = await prisma.workspaceCuratedVideo.findMany({
    where: { siteId, status: "published", ...(tag ? { tags: { has: tag } } : {}) },
    orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
    take: limit
  }).catch(() => []);
  return NextResponse.json({
    ok: true,
    videos: rows.map((row) => ({
      id: row.slug,
      title: row.title,
      creator: row.creator,
      cover: row.coverPath,
      video: row.videoPath ?? undefined,
      durationSeconds: row.durationSeconds ?? undefined,
      aspect: row.aspect,
      tags: row.tags,
      prompt: row.promptTemplate,
      frames: row.referenceFrames
    }))
  });
}
