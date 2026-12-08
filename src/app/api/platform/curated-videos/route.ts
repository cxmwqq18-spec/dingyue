import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getCurrentPlatformAdmin, requirePlatformMutation } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

const SITE_ID = "site_aidreamcapes";

function clean(value: unknown, max = 400): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function tags(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => clean(item, 24)).filter(Boolean).slice(0, 8);
  if (typeof value === "string") return value.split(",").map((item) => item.trim().slice(0, 24)).filter(Boolean).slice(0, 8);
  return [];
}

async function requireRead() {
  const current = await getCurrentPlatformAdmin();
  if (!current) return { ok: false as const, response: NextResponse.json({ error: "platform_login_required" }, { status: 401 }) };
  return { ok: true as const };
}

function payload(row: Awaited<ReturnType<typeof prisma.workspaceCuratedVideo.findFirst>>) {
  if (!row) return null;
  return {
    id: row.slug,
    slug: row.slug,
    title: row.title,
    creator: row.creator,
    coverPath: row.coverPath,
    videoPath: row.videoPath ?? "",
    durationSeconds: row.durationSeconds ?? null,
    aspect: row.aspect,
    tags: row.tags,
    promptTemplate: row.promptTemplate,
    referenceFrames: row.referenceFrames,
    status: row.status,
    sortOrder: row.sortOrder
  };
}

export async function GET() {
  const permission = await requireRead();
  if (!permission.ok) return permission.response;
  const rows = await prisma.workspaceCuratedVideo.findMany({ where: { siteId: SITE_ID }, orderBy: [{ sortOrder: "asc" }, { slug: "asc" }] });
  return NextResponse.json({ ok: true, videos: rows.map(payload) });
}

export async function PUT(request: NextRequest) {
  const permission = await requirePlatformMutation(request, { roles: ["super_admin", "ops"], rateLimit: RATE_LIMITS.adminProviderConfig });
  if (!permission.ok) return permission.response;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const title = clean(body.title, 120);
  const promptTemplate = clean(body.promptTemplate, 2000);
  const coverPath = clean(body.coverPath, 400);
  if (!title || !promptTemplate || !coverPath) {
    return NextResponse.json({ error: "curated_video_required_fields" }, { status: 400 });
  }
  const slug = clean(body.slug, 80).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || `showcase-${Date.now().toString(36)}`;
  const row = {
    siteId: SITE_ID,
    slug,
    title,
    creator: clean(body.creator, 80) || "Studio",
    coverPath,
    videoPath: clean(body.videoPath, 400) || null,
    durationSeconds: Number.isFinite(Number(body.durationSeconds)) ? Math.max(1, Math.trunc(Number(body.durationSeconds))) : null,
    aspect: clean(body.aspect, 8) || "9:16",
    tags: tags(body.tags),
    promptTemplate,
    referenceFrames: Array.isArray(body.referenceFrames) ? body.referenceFrames.map((item) => clean(item, 400)).filter(Boolean).slice(0, 6) : clean(body.referenceFrames, 2000).split(",").map((item) => item.trim()).filter(Boolean).slice(0, 6),
    status: body.status === "draft" ? "draft" : "published",
    sortOrder: Number.isFinite(Number(body.sortOrder)) ? Math.trunc(Number(body.sortOrder)) : 100
  };
  const saved = await prisma.workspaceCuratedVideo.upsert({
    where: { siteId_slug: { siteId: SITE_ID, slug } },
    create: { id: `wcv_${slug}`, ...row },
    update: row
  });
  return NextResponse.json({ ok: true, video: payload(saved) });
}

export async function DELETE(request: NextRequest) {
  const permission = await requirePlatformMutation(request, { roles: ["super_admin", "ops"], rateLimit: RATE_LIMITS.adminProviderConfig });
  if (!permission.ok) return permission.response;
  const body = (await request.json().catch(() => ({}))) as { slug?: string };
  const slug = clean(body.slug, 80);
  if (!slug) return NextResponse.json({ error: "curated_video_slug_required" }, { status: 400 });
  await prisma.workspaceCuratedVideo.deleteMany({ where: { siteId: SITE_ID, slug } });
  return NextResponse.json({ ok: true });
}
