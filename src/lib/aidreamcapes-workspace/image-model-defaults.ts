/**
 * Client-safe default image model preference (owner decision 2026-12-15:
 * default to GPT Image 2.5).
 *
 * Kept separate from `image-models.ts` because that module pulls in Prisma and
 * is server-only; the composer (a client component) needs this pure helper.
 * The relay publishes two 2.5 variants — prefer the first available one, then
 * fall back to any available family.
 */
export const WORKSPACE_DEFAULT_IMAGE_MODEL_KEYS = ["gpt-image-2.5-sunburst", "gpt-image-2.5-flare", "gpt-image-2.5"] as const;

export function pickDefaultWorkspaceImageModel<T extends { key: string; available: boolean }>(families: readonly T[]): T | undefined {
  for (const key of WORKSPACE_DEFAULT_IMAGE_MODEL_KEYS) {
    const hit = families.find((item) => item.key === key && item.available);
    if (hit) return hit;
  }
  return families.find((item) => item.available);
}
