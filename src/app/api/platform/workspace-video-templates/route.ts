import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getCurrentPlatformAdmin, requirePlatformMutation } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

const SITE_ID = "site_aidreamcapes";
const COVER_PREFIX = `/assets/sites/${SITE_ID}/`;
const COVER_EXTENSION = /\.(?:jpe?g|png|webp)$/i;
const CANONICAL_TEMPLATE_SLUGS = new Set([
  "general_product",
  "hook_ad",
  "ugc_review",
  "product_demo",
  "voiceover_explainer",
  "cinematic_launch"
]);

function clean(value: unknown, max = 400): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function tags(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => clean(item, 24)).filter(Boolean).slice(0, 8);
  if (typeof value === "string") return value.split(",").map((item) => item.trim().slice(0, 24)).filter(Boolean).slice(0, 8);
  return [];
}

function validCoverPath(value: string): boolean {
  return value.startsWith(COVER_PREFIX)
    && COVER_EXTENSION.test(value)
    && !value.includes("..")
    && !value.includes("\\")
    && !/[\u0000-\u001f\u007f]/.test(value);
}

function payload(row: Awaited<ReturnType<typeof prisma.workspaceVideoTemplate.findFirst>>) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    prompt: row.prompt,
    aspect: row.aspect ?? "",
    duration: row.duration ?? null,
    coverPath: row.coverPath,
    tags: row.tags,
    status: row.status,
    sortOrder: row.sortOrder
  };
}

async function requireRead() {
  const current = await getCurrentPlatformAdmin();
  if (!current) return { ok: false as const, response: NextResponse.json({ error: "platform_login_required" }, { status: 401 }) };
  return { ok: true as const };
}

export async function GET() {
  const permission = await requireRead();
  if (!permission.ok) return permission.response;
  const rows = await prisma.workspaceVideoTemplate.findMany({
    where: { siteId: SITE_ID },
    orderBy: [{ sortOrder: "asc" }, { slug: "asc" }]
  });
  return NextResponse.json({ ok: true, templates: rows.map(payload) });
}

export async function PUT(request: NextRequest) {
  const permission = await requirePlatformMutation(request, { roles: ["super_admin", "ops"], rateLimit: RATE_LIMITS.adminProviderConfig });
  if (!permission.ok) return permission.response;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const title = clean(body.title, 120);
  const summary = clean(body.summary, 300);
  const prompt = clean(body.prompt, 4000);
  const coverPath = clean(body.coverPath, 400);
  if (!title || !summary || !prompt || !coverPath) {
    return NextResponse.json({ error: "workspace_template_required_fields" }, { status: 400 });
  }
  if (!validCoverPath(coverPath)) {
    return NextResponse.json({ error: "workspace_template_cover_path_invalid" }, { status: 400 });
  }
  const rawSlug = clean(body.slug, 80).toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  const slug = rawSlug || `template-${Date.now().toString(36)}`;
  if (rawSlug && !CANONICAL_TEMPLATE_SLUGS.has(rawSlug) && !/^[a-z0-9][a-z0-9_-]{1,79}$/.test(rawSlug)) {
    return NextResponse.json({ error: "workspace_template_slug_invalid" }, { status: 400 });
  }
  const aspectValue = clean(body.aspect, 8);
  if (aspectValue && !["9:16", "1:1", "16:9"].includes(aspectValue)) {
    return NextResponse.json({ error: "workspace_template_aspect_invalid" }, { status: 400 });
  }
  let duration: number | null = null;
  if (body.duration !== undefined && body.duration !== null && body.duration !== "") {
    const parsed = Number(body.duration);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 60) {
      return NextResponse.json({ error: "workspace_template_duration_invalid" }, { status: 400 });
    }
    duration = parsed;
  }
  const sortOrderRaw = Number(body.sortOrder);
  const sortOrder = Number.isFinite(sortOrderRaw) && Number.isInteger(sortOrderRaw) && Math.abs(sortOrderRaw) <= 10000 ? sortOrderRaw : 100;
  const status = body.status === "draft" ? "draft" : "published";
  const existing = await prisma.workspaceVideoTemplate.findUnique({ where: { siteId_slug: { siteId: SITE_ID, slug } } });
  const row = {
    siteId: SITE_ID,
    slug,
    title,
    summary,
    prompt,
    aspect: aspectValue || null,
    duration,
    coverPath,
    tags: tags(body.tags),
    status,
    sortOrder
  };
  const saved = await prisma.workspaceVideoTemplate.upsert({
    where: { siteId_slug: { siteId: SITE_ID, slug } },
    create: { id: existing?.id ?? `wvt_${SITE_ID.replace(/^site_/, "")}_${slug}`, ...row },
    update: row
  });
  return NextResponse.json({ ok: true, template: payload(saved) });
}

export async function DELETE(request: NextRequest) {
  const permission = await requirePlatformMutation(request, { roles: ["super_admin", "ops"], rateLimit: RATE_LIMITS.adminProviderConfig });
  if (!permission.ok) return permission.response;
  const body = (await request.json().catch(() => ({}))) as { slug?: string };
  const slug = clean(body.slug, 80);
  if (!slug) return NextResponse.json({ error: "workspace_template_slug_required" }, { status: 400 });
  await prisma.workspaceVideoTemplate.deleteMany({ where: { siteId: SITE_ID, slug } });
  return NextResponse.json({ ok: true });
}
