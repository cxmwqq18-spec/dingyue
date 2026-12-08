import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * Published curated templates for the composer's template picker. The bundled
 * list in `src/lib/workspace-video-templates.ts` stays as an offline fallback,
 * so an empty response never leaves the picker blank.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const rows = await prisma.workspaceVideoTemplate.findMany({
    where: { siteId, status: "published" },
    orderBy: [{ sortOrder: "asc" }, { slug: "asc" }]
  }).catch(() => []);
  return NextResponse.json({
    ok: true,
    templates: rows.map((row) => ({
      id: row.slug,
      title: row.title,
      summary: row.summary,
      prompt: row.prompt,
      aspect: row.aspect ?? undefined,
      duration: row.duration ?? undefined,
      cover: row.coverPath,
      tags: row.tags
    }))
  });
}
