/**
 * Legacy optimizer results saved before "one version at a time" could contain
 * several complete prompts concatenated into one string (`Version 1 ... Version 2 ...`)
 * or repeated `Style & Mood:` blocks. Passing that combined text back as
 * `previousPrompt` makes the model echo duplicate negative tails, trips the
 * repeated-section validator and forces slow repair attempts.
 *
 * Split those legacy strings into clean single-prompt blocks so history and
 * follow-up refinements only ever handle one usable prompt.
 */
export function splitLegacyCombinedOptimizerPrompt(prompt: string): string[] {
  const trimmed = prompt.trim();
  if (!trimmed) return [];

  const versionHeader = /^[ \t]*Version[ \t]+\d{1,3}[ \t]*:?[ \t]*$/gmi;
  const versionMatches = [...trimmed.matchAll(versionHeader)];
  if (versionMatches.length > 1) {
    const starts = versionMatches.map((match) => match.index ?? 0);
    const blocks = starts
      .map((start, index) => trimmed.slice(start, starts[index + 1] ?? trimmed.length).trim())
      .map((block) => block.replace(/^Version[ \t]+\d{1,3}[ \t]*:?[ \t]*\r?\n?/i, "").trim())
      .filter(Boolean);
    if (blocks.length > 1) return blocks;
  }

  const styleStarts = [...trimmed.matchAll(/^[ \t]*Style[ \t]*&[ \t]*Mood[ \t]*:/gmi)]
    .map((match) => match.index ?? 0);
  if (styleStarts.length > 1) {
    const blocks = styleStarts
      .map((start, index) => trimmed.slice(start, styleStarts[index + 1] ?? trimmed.length).trim())
      .filter(Boolean);
    if (blocks.length > 1) return blocks;
  }

  return [trimmed];
}
