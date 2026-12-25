export type ImportedProductBriefPromptSource = {
  title?: { value?: unknown } | null;
  description?: { value?: unknown } | null;
};

function cleanImportedProductText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    // Imported product copy becomes prompt text; never paste the page URL into it.
    .replace(/https?:\/\/[^\s]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Product name + description for the video prompt textarea, without any URL. */
export function importedProductPromptText(brief?: ImportedProductBriefPromptSource | null): string {
  if (!brief) return "";
  const title = cleanImportedProductText(brief.title?.value);
  const description = cleanImportedProductText(brief.description?.value);
  if (!title && !description) return "";
  if (title && description && description.toLowerCase().includes(title.toLowerCase())) return description;
  return [title, description].filter(Boolean).join("\n");
}

/**
 * Prefill an empty prompt, or append imported product facts when the user has
 * already typed other instructions. Never erase their existing prompt and
 * never append the same product facts twice.
 */
export function mergeImportedProductPrompt(current: string, imported: string, maxLength = 10_000): string {
  if (!imported) return current.slice(0, maxLength);
  const existing = current.trim();
  if (!existing) return imported.slice(0, maxLength);
  const existingLower = existing.toLowerCase();
  if (existingLower.includes(imported.toLowerCase())) return existing.slice(0, maxLength);
  const importedTitle = imported.split("\n")[0]?.trim().toLowerCase();
  if (importedTitle && existingLower.includes(importedTitle)) return existing.slice(0, maxLength);
  return `${existing}\n\n${imported}`.slice(0, maxLength).trim();
}
