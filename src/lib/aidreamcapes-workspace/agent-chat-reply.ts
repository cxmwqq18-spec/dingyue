import type { AgentChatFollowUp, AgentChatMessageMetadata, AgentChatReplyKind } from "./agent-chat-types";

/**
 * Client- and server-safe helpers for deciding how an assistant reply should be
 * presented. Prompt results get the Copy / Import / Refine action bar; normal
 * answers and guidance get conversational follow-up chips instead.
 */

export const AGENT_CHAT_FOLLOWUP_MARKER = "<<FOLLOWUPS>>";
const FOLLOWUP_MARKER_RE = /<<\s*FOLLOWUPS\s*>>/i;
const CJK_RE = /[\u3400-\u9fff]/u;
const MAX_FOLLOWUPS = 3;
const MAX_LABEL_LENGTH = 28;
const MAX_MESSAGE_LENGTH = 180;

function cleanText(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

export function normalizeFollowUps(value: unknown): AgentChatFollowUp[] {
  const candidates = Array.isArray(value)
    ? value
    : value && typeof value === "object" && Array.isArray((value as Record<string, unknown>).suggestions)
      ? (value as Record<string, unknown>).suggestions as unknown[]
      : [];
  const result: AgentChatFollowUp[] = [];
  const seen = new Set<string>();
  for (const item of candidates) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const raw = item as Record<string, unknown>;
    const label = cleanText(raw.label).slice(0, MAX_LABEL_LENGTH);
    const message = cleanText(raw.message).slice(0, MAX_MESSAGE_LENGTH);
    if (!label || !message) continue;
    const key = `${label.toLowerCase()}\u0000${message.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ label, message });
    if (result.length >= MAX_FOLLOWUPS) break;
  }
  return result;
}

/** Split a trailing hidden `<<FOLLOWUPS>>[...]` block from a provider reply. */
export function extractFollowUpSuggestions(text: string): { content: string; suggestions: AgentChatFollowUp[] } {
  const source = typeof text === "string" ? text : "";
  const match = FOLLOWUP_MARKER_RE.exec(source);
  if (!match) return { content: source.trim(), suggestions: [] };
  const content = source.slice(0, match.index).trim();
  let tail = source.slice(match.index + match[0].length).trim();
  const fence = tail.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) tail = fence[1].trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(tail);
  } catch {
    const arrayMatch = tail.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      try { parsed = JSON.parse(arrayMatch[0]); } catch { parsed = undefined; }
    }
  }
  return { content, suggestions: normalizeFollowUps(parsed) };
}

function countMatches(text: string, pattern: RegExp): number {
  const matches = text.match(pattern);
  return matches ? matches.length : 0;
}

function videoPromptSignalCount(text: string): number {
  let score = 0;
  score += countMatches(text, /(?:^|\n)\s*(?:#{1,4}\s*)?(?:镜头|场景|画面|分镜|shot|scene)\s*[0-9一二三四五六七八九十]+/giu);
  score += countMatches(text, /(?:^|\n)\s*(?:[-*]|\d+[.)])\s*(?:\*\*)?(?:hook|opening|scene|shot|camera|lighting|voiceover|visual|duration|aspect ratio|cta|开场|钩子|场景|镜头|运镜|景别|光线|口播|台词|字幕|时长|画幅)\s*[:：]/gim);
  score += countMatches(text, /(?:camera|lighting|voiceover|storyboard|aspect ratio|product close-up|opening hook|call to action|handheld|b-roll|natural light|soft light|hook|cta)/gi);
  score += countMatches(text, /(?:运镜|景别|构图|光线|口播|台词|字幕|分镜|画幅|竖屏|横屏|特写|中景|全景|开场钩子|行动号召|手持|自然光|柔光)/gu);
  score += countMatches(text, /(?:视频提示词|video prompt|prompt for (?:a|an|the|your) .{0,30}video)/gi);
  score += countMatches(text, /(?:9:16|16:9|1:1|竖屏|横屏|\b\d{1,2}\s*(?:s|sec|seconds?)\b|\b\d{1,2}\s*秒)/giu);
  return score;
}

function hasStructuredPromptBlock(text: string): boolean {
  for (const match of text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
    const block = (match[1] ?? "").trim();
    if (block.length >= 40 && videoPromptSignalCount(block) >= 2) return true;
  }
  return false;
}

const PROMPT_LABEL_RE = /(?:^|\n)\s*(?:#{1,4}\s*)?(?:\*\*)?(?:最终|优化后|视频|生成)?\s*(?:提示词|prompt)(?:\*\*)?\s*(?:如下|：|:)/i;
const GUIDE_RE = /(?:我能帮你|我可以帮你|我能为你|我能做|我可以做|不能做的|我做不到|我无法|以下是我能|下面是我能|what i can do|what can you do|here(?:'s| is) what i can|i can help with|i cannot|i can't)/iu;

export function classifyAgentReply(content: string, metadata?: Pick<AgentChatMessageMetadata, "promptResult">): AgentChatReplyKind {
  if (metadata?.promptResult?.prompt?.trim()) return "prompt";
  const text = (content ?? "").trim();
  if (!text) return "chat";
  if (hasStructuredPromptBlock(text)) return "prompt";
  const labelMatch = PROMPT_LABEL_RE.exec(text);
  if (labelMatch) {
    const rest = text.slice((labelMatch.index ?? 0) + labelMatch[0].length).trim();
    if (rest.length >= 30 && videoPromptSignalCount(rest) >= 2) return "prompt";
  }
  if (GUIDE_RE.test(text)) return "guide";
  const signals = videoPromptSignalCount(text);
  const lines = text.split("\n").filter((line) => line.trim());
  const hasStructure = lines.length >= 4 && (/(?:^|\n)\s*(?:[-*]|\d+[.)])\s+/m.test(text) || lines.some((line) => /[:：]\s*\S/.test(line)));
  if (signals >= 4 && hasStructure) return "prompt";
  return "chat";
}

export function fallbackFollowUps(args: { kind: AgentChatReplyKind; content: string; userContent?: string }): AgentChatFollowUp[] {
  if (args.kind === "prompt") return [];
  const source = `${args.userContent ?? ""}\n${args.content}`;
  if (CJK_RE.test(source)) {
    const productContext = /产品|商品|品牌|卖点|product|brand/iu.test(source);
    return [
      { label: "写一个提示词", message: "帮我写一个视频提示词" },
      { label: "我能帮你做什么", message: "你能帮我做什么？" },
      productContext
        ? { label: "根据产品给创意", message: "根据我的产品给我一个视频创意" }
        : { label: "给我一个视频创意", message: "给我一个 15 秒视频创意" }
    ];
  }
  return [
    { label: "Write a prompt", message: "Help me write a video prompt" },
    { label: "What can you do?", message: "What can you help me with?" },
    { label: "Give me a video idea", message: "Give me a 15-second video idea" }
  ];
}

export function resolveReplyPresentation(
  content: string,
  metadata?: AgentChatMessageMetadata,
  userContent?: string
): { kind: AgentChatReplyKind; followUps: AgentChatFollowUp[] } {
  const kind: AgentChatReplyKind = metadata?.promptResult?.prompt?.trim()
    ? "prompt"
    : metadata?.replyKind ?? classifyAgentReply(content, metadata);
  if (kind === "prompt") return { kind, followUps: [] };
  const stored = normalizeFollowUps(metadata?.suggestedReplies);
  const followUps = stored.length ? stored : fallbackFollowUps({ kind, content, userContent });
  return { kind, followUps };
}

export function buildAssistantReplyMetadata(args: {
  content: string;
  userContent?: string;
  base?: AgentChatMessageMetadata;
  followUps?: AgentChatFollowUp[];
}): AgentChatMessageMetadata {
  const next: AgentChatMessageMetadata = { ...(args.base ?? {}) };
  const kind: AgentChatReplyKind = next.promptResult?.prompt?.trim() ? "prompt" : classifyAgentReply(args.content, next);
  delete next.suggestedReplies;
  next.replyKind = kind;
  if (kind !== "prompt") {
    const parsed = normalizeFollowUps(args.followUps);
    const followUps = parsed.length ? parsed : fallbackFollowUps({ kind, content: args.content, userContent: args.userContent });
    if (followUps.length) next.suggestedReplies = followUps;
  }
  return next;
}

export function followUpPromptLabel(source: string): string {
  return CJK_RE.test(source) ? "你可以这样问" : "Try asking";
}
