/**
 * Parse multi-version optimizer output into independently usable prompts.
 *
 * Enhancement skills (Ad Variations / Different Openings / Reference Ad Remake)
 * default to a single clean prompt. When the user explicitly asks for several
 * versions, the native output is one complete video prompt per version, separated
 * by a standalone "Version 1" or "Opening 1" line. Older structured output
 * (Version 01 + Prompt: / Full Prompt: fields) is also understood so drafts don't break.
 */

export type PromptVersionField = { label: string; value: string };

export type PromptVersionOption = {
  id: string;
  label: string;
  /** AI-written short title when the optimizer returns structured variants. */
  title?: string;
  summary: string;
  prompt: string;
  fields: PromptVersionField[];
  raw: string;
};

export type ParsedPromptVersions = {
  kind: "versions";
  originalCutPoint?: string;
  versions: PromptVersionOption[];
};

const STRUCTURED_FIELD_LABELS = [
  "Time Segment",
  "Fixed",
  "Changed",
  "Target Language",
  "Prompt",
  "Acceptance Criteria",
  "First Frame",
  "Spoken Opening",
  "On-screen Text",
  "Evidence",
  "Opening Duration / Total Duration / Join Point",
  "Full Prompt",
  "Seam Check"
] as const;

const STRUCTURED_FIELD_BY_LOWER = new Map(STRUCTURED_FIELD_LABELS.map((label) => [label.toLowerCase(), label]));

function parseStructuredFields(block: string): Record<string, string> {
  const lines = block.split(/\r?\n/);
  const fields: Record<string, string> = {};
  let current: string | null = null;
  let buffer: string[] = [];
  const flush = () => {
    if (!current) return;
    const value = buffer.join("\n").trim();
    if (value) fields[current] = value;
  };
  for (const line of lines) {
    const match = /^([A-Za-z][A-Za-z0-9 /_-]{1,90}):\s*(.*)$/.exec(line);
    const canonical = match ? STRUCTURED_FIELD_BY_LOWER.get(match[1].trim().toLowerCase()) : undefined;
    if (canonical && match) {
      flush();
      current = canonical;
      buffer = [match[2]];
    } else if (current) {
      buffer.push(line);
    }
  }
  flush();
  return fields;
}

function cleanBlockSummary(text: string): string {
  const firstLine = text.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? "";
  return firstLine.length > 96 ? `${firstLine.slice(0, 93)}...` : firstLine;
}

export function parsePromptVersions(value: string | null | undefined): ParsedPromptVersions | null {
  const source = String(value ?? "").trim();
  if (!source) return null;
  const versionPattern = /^(Version|Opening)\s+(\d{1,3})\s*:?\s*$/gmi;
  const matches = [...source.matchAll(versionPattern)];
  if (!matches.length) return null;

  const firstIndex = matches[0].index ?? 0;
  const preamble = source.slice(0, firstIndex).trim();
  const cutMatch = /^Original Cut Point:\s*(.+)$/mi.exec(preamble);
  const versions: PromptVersionOption[] = [];

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    const start = (match.index ?? 0) + match[0].length;
    const end = matches[index + 1]?.index ?? source.length;
    const block = source.slice(start, end).trim();
    if (!block) continue;

    const fields = parseStructuredFields(block);
    const structuredPrompt = fields["Full Prompt"] ?? fields["Prompt"] ?? "";
    const prompt = (structuredPrompt || block).trim();
    if (!prompt) continue;

    const metaLabels = structuredPrompt
      ? ["Changed", "Spoken Opening", "Opening Duration / Total Duration / Join Point", "Time Segment", "Target Language"]
      : [];
    const meta = metaLabels.flatMap((label) => fields[label] ? [{ label, value: fields[label] }] : []);
    const summary = fields["Changed"]
      ?? fields["Spoken Opening"]
      ?? cleanBlockSummary(prompt);
    const kindLabel = match[1].toLowerCase() === "opening" ? "Opening" : "Version";
    const numberLabel = match[2] ?? String(index + 1);
    const label = `${kindLabel} ${numberLabel}`;

    versions.push({
      id: `${kindLabel.toLowerCase()}-${numberLabel}`,
      label,
      summary: summary.length > 96 ? `${summary.slice(0, 93)}...` : summary,
      prompt,
      fields: meta,
      raw: `${match[0].trim()}\n${block}`.trim()
    });
  }

  if (!versions.length) return null;
  return {
    kind: "versions",
    ...(cutMatch?.[1] ? { originalCutPoint: cutMatch[1].trim() } : {}),
    versions
  };
}
