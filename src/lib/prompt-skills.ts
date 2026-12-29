import "server-only";

import { prisma } from "@/lib/prisma";
import { loadRuntimePromptSkillFile } from "@/lib/prompt-skill-files";
import { WAN30_PROMPT_SKILL_MD, WAN30_PROMPT_SKILL_VERSION } from "@/lib/wan30-prompt-skill";
import type { Wan30PromptSkillRef } from "@/lib/wan30-video-prompt-optimizer";
import { normalizePromptStyleSlug, promptStyleKind, UNIFIED_PROMPT_STYLES, UNIFIED_PROMPT_STYLE_ORDER, type PromptPeopleMode, type PromptStyleKind } from "@/lib/prompt-style-aliases";

export type PromptSkillOption = {
  slug: string;
  title: string;
  summary: string;
  isDefault: boolean;
  kind: PromptStyleKind;
  people: PromptPeopleMode;
  peopleHint: string;
};

/** The built-in fallback used when a site has no PromptSkill rows yet. */
export function builtInPromptSkill(): Wan30PromptSkillRef & { summary: string; isDefault: true; kind: PromptStyleKind; people: PromptPeopleMode; peopleHint: string } {
  const style = UNIFIED_PROMPT_STYLES.find((item) => item.isDefault) ?? UNIFIED_PROMPT_STYLES[0];
  return {
    slug: style.slug,
    title: style.title,
    summary: style.summary,
    kind: style.kind,
    people: style.people,
    peopleHint: style.peopleHint,
    isDefault: true,
    skillMd: WAN30_PROMPT_SKILL_MD,
    version: WAN30_PROMPT_SKILL_VERSION
  };
}

export async function listActivePromptSkills(siteId: string): Promise<PromptSkillOption[]> {
  const rows = await prisma.promptSkill.findMany({
    where: { siteId, status: "active" },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: { slug: true, title: true, summary: true, isDefault: true }
  });
  if (rows.length) {
    const seen = new Set<string>();
    return rows
      .map((row) => {
        const slug = normalizePromptStyleSlug(row.slug);
        const unified = UNIFIED_PROMPT_STYLES.find((style) => style.slug === slug);
        return { slug, title: unified?.title ?? row.title, summary: unified?.summary ?? row.summary ?? "", isDefault: unified ? unified.isDefault : row.isDefault, kind: unified?.kind ?? promptStyleKind(slug) ?? "style", people: unified?.people ?? "inherit", peopleHint: unified?.peopleHint ?? "Same as base style" };
      })
      .filter((item) => {
        if (seen.has(item.slug)) return false;
        seen.add(item.slug);
        return true;
      })
      .sort((left, right) => (UNIFIED_PROMPT_STYLE_ORDER[left.slug] ?? 99) - (UNIFIED_PROMPT_STYLE_ORDER[right.slug] ?? 99));
  }
  const builtIn = builtInPromptSkill();
  return [{ slug: builtIn.slug, title: builtIn.title, summary: builtIn.summary, isDefault: true, kind: builtIn.kind, people: builtIn.people, peopleHint: builtIn.peopleHint }];
}

/**
 * Replace the legacy compressed DB `skillMd` with the slim runtime skill
 * package (SKILL.md + authoritative output-contract.md) bundled with the
 * release. The DB row still controls activation, ordering, default selection
 * and display copy; the huge offline craft.md is intentionally not injected.
 */
async function resolveFullSkillContent(row: {
  slug: string;
  title: string;
  skillMd: string;
  version: string;
}): Promise<Wan30PromptSkillRef> {
  const slug = normalizePromptStyleSlug(row.slug) || row.slug;
  const runtime = await loadRuntimePromptSkillFile(slug);
  if (!runtime) {
    if (slug.startsWith("higgsfield-")) throw new Error("prompt_skill_file_missing");
    return { slug, title: row.title, skillMd: row.skillMd, version: row.version };
  }
  const baseVersion = row.version.slice(0, 70);
  return {
    slug,
    title: row.title,
    skillMd: runtime.content,
    version: `${baseVersion}+runtime-${runtime.sha256.slice(0, 12)}`,
  };
}

/**
 * Resolve the skill the optimizer should read: the chosen active row, else the
 * site's default active row, else the built-in Wan3.0 skill. Throws
 * "prompt_skill_not_found" when the caller names a skill that is missing or
 * retired so the route can surface a clean 400.
 */
export async function resolvePromptSkill(siteId: string, slug?: string): Promise<Wan30PromptSkillRef> {
  const normalized = normalizePromptStyleSlug(slug);
  if (normalized) {
    // Alias-aware lookup: works both before and after the PromptSkill rows are
    // migrated to the 6 unified slugs (legacy draft slugs still resolve).
    const rows = await prisma.promptSkill.findMany({ where: { siteId, status: "active" }, select: { slug: true, title: true, skillMd: true, version: true, status: true } });
    const row = rows.find((candidate) => candidate.slug === normalized || normalizePromptStyleSlug(candidate.slug) === normalized);
    if (row) return resolveFullSkillContent({ slug: normalizePromptStyleSlug(row.slug), title: row.title, skillMd: row.skillMd, version: row.version });
    throw new Error("prompt_skill_not_found");
  }
  const row = await prisma.promptSkill.findFirst({ where: { siteId, status: "active", isDefault: true }, select: { slug: true, title: true, skillMd: true, version: true } })
    ?? await prisma.promptSkill.findFirst({ where: { siteId, status: "active" }, orderBy: { createdAt: "asc" }, select: { slug: true, title: true, skillMd: true, version: true } });
  if (row) return resolveFullSkillContent(row);
  const builtIn = builtInPromptSkill();
  return { slug: builtIn.slug, title: builtIn.title, skillMd: builtIn.skillMd, version: builtIn.version };
}
