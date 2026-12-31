/**
 * Client-safe prompt extraction for the AI assistant's "Import to video" action.
 *
 * Assistant replies often contain a Chinese explanation, a Chinese prompt, an
 * English prompt and import instructions in one message. The video composer
 * should receive one ready-to-use prompt, preferring the English version.
 * Structured optimizer results bypass this helper and import their exact prompt.
 */

const CHINESE_RE = /[\u3400-\u9fff]/g;
const LATIN_RE = /[A-Za-z]/g;

function chineseCount(text: string): number {
  return (text.match(CHINESE_RE) ?? []).length;
}

function latinCount(text: string): number {
  return (text.match(LATIN_RE) ?? []).length;
}

function englishLabel(line: string): { matched: boolean; remainder: string } {
  const cleaned = line.trim().replace(/^#{1,6}\s*/, "").replace(/^\*\*|\*\*$/g, "").replace(/^__|__$/g, "").trim();
  if (!cleaned) return { matched: false, remainder: "" };
  const label = "(?:english(?:\\s+(?:version|prompt|copy|translation|script))?|英文版|英文提示词|英文提示|英文翻译|英文)";
  const withRemainder = new RegExp(`^${label}\\s*(?:[（(][^）)]*[）)])?\\s*[:：]\\s*(.+)$`, "i").exec(cleaned);
  if (withRemainder) return { matched: true, remainder: withRemainder[1].trim() };
  if (new RegExp(`^${label}\\s*(?:[（(][^）)]*[）)])?\\s*[:：]?\\s*$`, "i").test(cleaned)) return { matched: true, remainder: "" };
  return { matched: false, remainder: "" };
}

function isSectionBoundary(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^(?:[一二三四五六七八九十]+|\d+)[、.．)）]\s*\S/.test(trimmed) && chineseCount(trimmed) > 0) return true;
  if (/^\*\*[^*]{1,60}\*\*\s*[:：]?\s*$/.test(trimmed) && chineseCount(trimmed) > 0 && /(?:提示词|导入|说明|步骤|注意|版本|英文|中文|使用)/.test(trimmed)) return true;
  if (/^(?:导入顺序|导入步骤|使用说明|使用步骤|操作步骤|提示词说明|注意事项|备注|合并提示词|提示词|使用方式|导入方式|how to use|import (?:steps?|instructions?)|instructions?|notes?|usage)\s*[:：]?\s*$/i.test(trimmed)) return true;
  return false;
}

function cleanPromptText(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n")
    .filter((line) => !/^\s{0,3}```/.test(line))
    .map((line) => line
      .replace(/^\s{0,3}#{1,6}\s+/, "")
      .replace(/^\s{0,3}>\s?/, "")
      .replace(/^\s{0,3}[-*+]\s+/, "")
      .replace(/^\s{0,3}\d+[.)]\s+/, ""));
  while (lines.length) {
    const first = (lines[0] ?? "").trim();
    if (!first) { lines.shift(); continue; }
    if (first.length < 160 && /^(?:sure|certainly|of course|here(?:'s| is)|below is|i(?:'ve| have) (?:created|prepared|written)|以下|下面是|这是)/i.test(first) && (/:$|：$/.test(first) || /prompt|提示词/i.test(first))) {
      lines.shift();
      continue;
    }
    break;
  }
  while (lines.length) {
    const last = (lines[lines.length - 1] ?? "").trim();
    if (!last) { lines.pop(); continue; }
    if (last.length < 160 && /^(?:let me know|feel free|if you want|需要我|如需|可以继续|告诉我)/i.test(last)) {
      lines.pop();
      continue;
    }
    break;
  }
  return lines.join("\n")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*_]{3,}\s*$/gm, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function englishScore(text: string): number {
  const trimmed = text.trim();
  if (trimmed.length < 40) return -Infinity;
  const chinese = chineseCount(trimmed);
  const latin = latinCount(trimmed);
  if (latin < 30) return -Infinity;
  const ratio = latin / Math.max(1, latin + chinese * 2);
  if (ratio < 0.72) return -Infinity;
  let score = Math.min(trimmed.length, 900) * 0.12 + ratio * 60;
  if (/(?:shot\s*\d|\b\d+\s*[-–]\s*\d+\s*(?:s|sec)|\b\d+\s*(?:s|sec)\b|seconds?\b|timeline|scene\s*\d)/i.test(trimmed)) score += 35;
  if (/(?:camera|close-up|voiceover|dialogue|creator|presenter|product|ugc|vertical|aspect|prompt|style)/i.test(trimmed)) score += 20;
  if (/@(?:img|vid)\d+/i.test(trimmed)) score += 10;
  if (/^(?:here(?:'s| is)|sure|certainly|below is|copy and paste|import|instructions?|how to use|note:)/i.test(trimmed) && trimmed.length < 260) score -= 45;
  if (/(?:打开|导入顺序|操作步骤|使用方法|复制到|粘贴到)/.test(trimmed)) score -= 80;
  return score;
}

function bestScored(candidates: string[]): string {
  let best = "";
  let bestScore = -Infinity;
  for (const raw of candidates) {
    const cleaned = cleanPromptText(raw);
    if (!cleaned) continue;
    const score = englishScore(cleaned);
    if (score > bestScore) {
      best = cleaned;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : "";
}

function labelledEnglishBlocks(lines: string[]): string[] {
  const candidates: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const label = englishLabel(lines[index] ?? "");
    if (!label.matched) continue;
    const buffer: string[] = [];
    if (label.remainder) buffer.push(label.remainder);
    let cursor = index + 1;
    while (cursor < lines.length) {
      const line = lines[cursor] ?? "";
      if (isSectionBoundary(line)) break;
      if (/^\s*```\s*$/.test(line)) { cursor += 1; continue; }
      buffer.push(line);
      cursor += 1;
    }
    const cleaned = cleanPromptText(buffer.join("\n"));
    if (cleaned) candidates.push(cleaned);
    index = Math.max(index, cursor - 1);
  }
  return candidates;
}

function fencedBlocks(text: string): string[] {
  const blocks: string[] = [];
  for (const match of text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
    const cleaned = cleanPromptText(match[1] ?? "");
    if (cleaned) blocks.push(cleaned);
  }
  return blocks;
}

function paragraphGroups(lines: string[]): string[] {
  const paragraphs: string[] = [];
  let buffer: string[] = [];
  const flush = () => {
    if (buffer.length) {
      const text = buffer.join("\n").trim();
      if (text) paragraphs.push(text);
      buffer = [];
    }
  };
  for (const line of lines) {
    if (!line.trim() || isSectionBoundary(line) || englishLabel(line).matched) {
      flush();
      continue;
    }
    buffer.push(line);
  }
  flush();

  // Merge consecutive English paragraphs (blank lines inside one long prompt),
  // stopping at Chinese instructions which belong to another section.
  const groups: string[] = [];
  let current: string[] = [];
  const flushGroup = () => {
    if (current.length) {
      groups.push(current.join("\n\n"));
      current = [];
    }
  };
  for (const paragraph of paragraphs) {
    const cleaned = cleanPromptText(paragraph);
    if (!cleaned) continue;
    const chinese = chineseCount(cleaned);
    const latin = latinCount(cleaned);
    const englishHeavy = latin >= 40 && chinese <= Math.max(2, Math.floor(latin * 0.04));
    if (englishHeavy) {
      current.push(cleaned);
    } else {
      flushGroup();
      groups.push(cleaned);
    }
  }
  flushGroup();
  return groups;
}

export function extractImportPrompt(content: string): string {
  const normalized = content.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return "";
  const lines = normalized.split("\n");

  const labelled = bestScored(labelledEnglishBlocks(lines));
  if (labelled) return labelled;

  const fenced = bestScored(fencedBlocks(normalized));
  if (fenced) return fenced;

  const groups = paragraphGroups(lines);
  const englishGroup = bestScored(groups);
  if (englishGroup) return englishGroup;

  // No English prompt found: return the longest clean prompt-like block rather
  // than importing the whole explanation plus import instructions.
  let fallback = "";
  for (const raw of groups) {
    const cleaned = cleanPromptText(raw);
    if (cleaned.length > fallback.length && cleaned.length >= 20) fallback = cleaned;
  }
  return fallback || cleanPromptText(normalized);
}
