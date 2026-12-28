import "server-only";

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Full local skill files bundled with the release.
 *
 * The database keeps PromptSkill rows for activation/default/order metadata,
 * but the complete SKILL.md + references/craft.md live in `skills/<slug>/` in
 * the deployment package. Runtime resolves the active slug to the full files
 * instead of the lossy `docs/skills/packs` summary.
 */
export const PROMPT_SKILL_FILES_VERSION = "full-skills-2026-12-28-v1";
export const PROMPT_SKILL_FULL_MAX_CHARS = 260_000;

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;

export type LoadedPromptSkillFile = {
  slug: string;
  /** Complete SKILL.md plus references/craft.md, wrapped with source markers. */
  content: string;
  /** SHA-256 of content, used to version the runtime skill identity. */
  sha256: string;
  skillChars: number;
  craftChars: number;
  hasCraftReference: boolean;
};

/** Machine-readable projection of a style skill's native output template. */
export type PromptSkillTemplate = {
  skillSlug: string;
  renderer: "product" | "review" | "try-on" | "tutorial" | "unboxing" | "website" | "brand-film";
  cutCount: number | null;
  minCuts?: number;
  maxCuts?: number;
  timeline: "preflight" | "single" | "even";
  cameraPovs: Array<"STATIC" | "SELFIE" | "FIRST_PERSON_POV" | "MACRO">;
  usesPerCutDialogue?: boolean;
  notes?: string;
};

const cache = new Map<string, LoadedPromptSkillFile>();
const templateCache = new Map<string, PromptSkillTemplate>();

export function promptSkillFilesRoot(): string {
  const configured = process.env.AIDREAMCAPES_SKILLS_DIR?.trim();
  return configured ? path.resolve(configured) : path.join(process.cwd(), "skills");
}

export function clearPromptSkillFileCache(): void {
  cache.clear();
  templateCache.clear();
}

async function readOptionalText(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/**
 * Read the complete skill package for a slug. Returns null only when the slug
 * is unknown/missing; a malformed or oversized skill file throws so a broken
 * deployment cannot silently fall back to an older compressed summary.
 */
export async function loadFullPromptSkillFile(slug: string): Promise<LoadedPromptSkillFile | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const cached = cache.get(slug);
  if (cached) return cached;

  const root = promptSkillFilesRoot();
  const skillDir = path.resolve(root, slug);
  if (!skillDir.startsWith(`${path.resolve(root)}${path.sep}`)) return null;

  const skillPath = path.join(skillDir, "SKILL.md");
  const craftPath = path.join(skillDir, "references", "craft.md");
  const skillMd = await readOptionalText(skillPath);
  if (skillMd === null) return null;

  const craftMd = await readOptionalText(craftPath);
  const parts = [
    `===== Full skill file: skills/${slug}/SKILL.md =====`,
    skillMd.trim(),
  ];
  if (craftMd !== null) {
    parts.push(
      `===== Full skill reference: skills/${slug}/references/craft.md =====`,
      craftMd.trim(),
    );
  }
  const content = parts.join("\n\n");
  if (content.length > PROMPT_SKILL_FULL_MAX_CHARS) {
    throw new Error("prompt_skill_file_too_large");
  }

  const loaded: LoadedPromptSkillFile = {
    slug,
    content,
    sha256: crypto.createHash("sha256").update(content).digest("hex"),
    skillChars: skillMd.length,
    craftChars: craftMd?.length ?? 0,
    hasCraftReference: craftMd !== null,
  };
  cache.set(slug, loaded);
  return loaded;
}

/**
 * Load `references/template.json` for a skill. The full SKILL.md/craft.md stay
 * the creative source of truth; this file only describes the machine-readable
 * output shape and renderer used by the deterministic prompt builder.
 */
export async function loadPromptSkillTemplateFile(slug: string): Promise<PromptSkillTemplate | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const cached = templateCache.get(slug);
  if (cached) return cached;
  const root = promptSkillFilesRoot();
  const templatePath = path.resolve(root, slug, "references", "template.json");
  if (!templatePath.startsWith(`${path.resolve(root)}${path.sep}`)) return null;
  const raw = await readOptionalText(templatePath);
  if (raw === null) return null;
  const parsed = JSON.parse(raw) as PromptSkillTemplate;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("prompt_skill_template_invalid");
  if (parsed.skillSlug !== slug || !parsed.renderer || !Array.isArray(parsed.cameraPovs) || !parsed.timeline) {
    throw new Error("prompt_skill_template_invalid");
  }
  templateCache.set(slug, parsed);
  return parsed;
}
