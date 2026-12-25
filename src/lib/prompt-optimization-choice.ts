import { UNIFIED_PROMPT_STYLES, normalizePromptStyleSlug, promptStyleKind } from "./prompt-style-aliases";

export type PromptSkillChoice = {
  slug: string;
  isDefault?: boolean;
  kind?: "style" | "operation";
};

const DEFAULT_PROMPT_STYLE_SLUG = UNIFIED_PROMPT_STYLES.find((style) => style.isDefault)?.slug ?? UNIFIED_PROMPT_STYLES[0].slug;

function skillKind(skill: PromptSkillChoice): "style" | "operation" | undefined {
  return skill.kind ?? promptStyleKind(skill.slug);
}

/**
 * Pick an active base style slug for an optimizer request.
 * The composer falls back to the default style in the UI when its stored slug
 * is stale, so the request must use that same active style instead of sending
 * the invalid slug and failing with prompt_skill_not_found.
 */
export function resolveActivePromptStyleSlug(active: readonly PromptSkillChoice[], candidate?: string | null): string {
  const normalizedCandidate = normalizePromptStyleSlug(candidate);
  const styles = active.filter((skill) => skillKind(skill) === "style");
  if (normalizedCandidate && promptStyleKind(normalizedCandidate) === "style") {
    const match = styles.find((skill) => normalizePromptStyleSlug(skill.slug) === normalizedCandidate);
    if (match) return match.slug;
  }
  const fallback = styles.find((skill) => skill.isDefault || normalizePromptStyleSlug(skill.slug) === DEFAULT_PROMPT_STYLE_SLUG)
    ?? styles[0];
  if (fallback) return fallback.slug;
  return promptStyleKind(normalizedCandidate) === "style" ? normalizedCandidate : DEFAULT_PROMPT_STYLE_SLUG;
}

/** Pick an active enhancement operation, or omit it when the stored slug is stale. */
export function resolveActivePromptOperationSlug(active: readonly PromptSkillChoice[], candidate?: string | null): string {
  const normalizedCandidate = normalizePromptStyleSlug(candidate);
  if (!normalizedCandidate || promptStyleKind(normalizedCandidate) !== "operation") return "";
  const operations = active.filter((skill) => skillKind(skill) === "operation");
  const match = operations.find((skill) => normalizePromptStyleSlug(skill.slug) === normalizedCandidate);
  return match?.slug ?? "";
}

/**
 * Task.options.style stores the scene look (for example "professional" or
 * "relaxed_daily"), while prompt optimization expects an active PromptSkill
 * slug. Keep a real prompt-style slug when one was stored, otherwise start
 * from the active default style.
 */
export function resolvePromptStyleForTaskVariation(style: string | null | undefined, active: readonly PromptSkillChoice[]): string {
  const normalized = normalizePromptStyleSlug(style);
  return resolveActivePromptStyleSlug(active, promptStyleKind(normalized) === "style" ? normalized : "");
}
