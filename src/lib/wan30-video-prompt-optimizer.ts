import "server-only";

import crypto from "crypto";
import { generatePlatformText, type PlatformTextContentPart, type PlatformTextMessage } from "@/lib/platform-text-provider";
import { WAN30_OPTIMIZER_SYSTEM_PREFIX, WAN30_PROMPT_SKILL_MD, WAN30_PROMPT_SKILL_VERSION } from "@/lib/wan30-prompt-skill";
import { isWan30VideoTypeId, wan30VideoType, type Wan30VideoTypeId } from "@/lib/wan30-video-prompt-types";
import { isPromptStyleOperation } from "@/lib/prompt-style-aliases";
import type { PromptOptimizerHooks } from "@/lib/prompt-optimizer-hooks";
import { combinePromptVariants, type PromptOptimizationVariant } from "@/lib/prompt-optimization-variants";

export const WAN30_PROMPT_OPTIMIZATION_MAX_PROMPT_LENGTH = 10000;
export const WAN30_PROMPT_OPTIMIZATION_MAX_OUTPUT_LENGTH = 30000;
export const WAN30_PROMPT_OPTIMIZATION_MAX_REFERENCES = 4;
/** gpt-5.6 with the full skill runs ~40-80s; the provider default is 30s. */
const WAN30_OPTIMIZER_TIMEOUT_MS = 180_000;
/** Ride out short upstream relay overloads (CPU 503 / gateway 502) inside the job. */
const WAN30_OPTIMIZER_RETRY_DELAYS_MS = [1_000, 3_000, 8_000, 15_000, 25_000, 35_000, 40_000];

export type Wan30PromptSkillRef = {
  slug: string;
  title: string;
  /** Full skill markdown injected after the fixed system prefix. */
  skillMd: string;
  /** Skill version; part of the optimizer identity for caching/debugging. */
  version: string;
};

export type Wan30PromptOptimizationInput = {
  sourcePrompt: string;
  videoTypeId: Wan30VideoTypeId;
  durationSeconds: number;
  aspectRatio: string;
  resolution: string;
  /** Reference images as data URIs (already ownership-checked by the route), in unified @img1..@imgN order. */
  referenceImages: string[];
  /** Role of each reference in the same order as referenceImages; all use the unified @imgN sequence. */
  referenceRoles?: Array<"actor" | "product">;
  /** Admin-curated base video style skill row resolved by the route. Absent = built-in Wan3.0 skill. */
  skill?: Wan30PromptSkillRef;
  /** Optional enhancer skill (variations / new openings / reference remake) combined with the base style. */
  operationSkill?: Wan30PromptSkillRef;
  /** Explicit structured request for N complete outputs from the UI action. */
  requestedOutputCount?: number;
  /** User feedback for a follow-up regeneration, based on previousPrompt. */
  feedback?: string;
  /** Previously selected optimized prompt used as the revision base. */
  previousPrompt?: string;
  /** Confirmed product facts from the product-links importer. When present the
   * optimizer states these facts verbatim instead of guessing, and the
   * unverified-claim validator allows the sourced price. */
  productBrief?: {
    title?: string;
    description?: string;
    price?: { amount: string; currency?: string };
    variants?: string[];
  };
};

export type Wan30PromptOptimizationResult = {
  optimizedPrompt: string;
  variants?: PromptOptimizationVariant[];
  videoTypeId: Wan30VideoTypeId;
  sourceHash: string;
  optimizerVersion: string;
};

type OptimizationPayload = { optimizedPrompt?: unknown; variants?: unknown };
type ValidatedOptimizationPayload = { optimizedPrompt: string; variants?: PromptOptimizationVariant[] };

function sourceHash(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function validateWan30OptimizationInput(input: Wan30PromptOptimizationInput): Wan30PromptOptimizationInput {
  const sourcePrompt = input.sourcePrompt.trim();
  if (!sourcePrompt) throw new Error("wan30_prompt_optimization_prompt_required");
  if (sourcePrompt.length > WAN30_PROMPT_OPTIMIZATION_MAX_PROMPT_LENGTH) throw new Error("wan30_prompt_optimization_prompt_too_long");
  if (!isWan30VideoTypeId(input.videoTypeId)) throw new Error("wan30_prompt_optimization_video_type_invalid");
  const durationSeconds = Math.trunc(Number(input.durationSeconds));
  if (!Number.isFinite(durationSeconds) || durationSeconds < 3 || durationSeconds > 60) throw new Error("wan30_prompt_optimization_duration_invalid");
  if (!/^\d{1,2}:\d{1,2}$/.test(input.aspectRatio.trim())) throw new Error("wan30_prompt_optimization_aspect_ratio_invalid");
  const resolution = input.resolution.trim();
  if (!resolution || resolution.length > 12) throw new Error("wan30_prompt_optimization_resolution_invalid");
  if (input.referenceImages.length > WAN30_PROMPT_OPTIMIZATION_MAX_REFERENCES) throw new Error("wan30_prompt_optimization_reference_count_invalid");
  if (input.referenceRoles !== undefined) {
    if (!Array.isArray(input.referenceRoles) || input.referenceRoles.length !== input.referenceImages.length || input.referenceRoles.some((role) => role !== "actor" && role !== "product")) {
      throw new Error("wan30_prompt_optimization_reference_roles_invalid");
    }
  }
  for (const dataUri of input.referenceImages) {
    if (!/^data:image\/(?:jpeg|png|webp);base64,/.test(dataUri)) throw new Error("wan30_prompt_optimization_reference_image_invalid");
  }
  if (input.skill) {
    const { slug, title, skillMd, version } = input.skill;
    if (!/^[\w-]{1,100}$/.test(slug) || !title.trim() || title.length > 200 || !version.trim() || version.length > 100) throw new Error("wan30_prompt_optimization_skill_invalid");
    if (skillMd.trim().length < 200 || skillMd.length > 60_000) throw new Error("wan30_prompt_optimization_skill_invalid");
  }
  if (input.operationSkill) {
    const { slug, title, skillMd, version } = input.operationSkill;
    if (!isPromptStyleOperation(slug)) throw new Error("wan30_prompt_optimization_operation_invalid");
    if (!/^[\w-]{1,100}$/.test(slug) || !title.trim() || title.length > 200 || !version.trim() || version.length > 100) throw new Error("wan30_prompt_optimization_operation_invalid");
    if (skillMd.trim().length < 200 || skillMd.length > 60_000) throw new Error("wan30_prompt_optimization_operation_invalid");
  }
  let requestedOutputCount: number | undefined;
  if (input.requestedOutputCount !== undefined) {
    const count = Number(input.requestedOutputCount);
    if (!Number.isSafeInteger(count) || count < 1 || count > 5) throw new Error("wan30_prompt_optimization_requested_output_count_invalid");
    if (count > 1) requestedOutputCount = count;
  }
  const feedback = typeof input.feedback === "string" ? input.feedback.trim() : "";
  if (feedback.length > 1500) throw new Error("wan30_prompt_optimization_feedback_too_long");
  const previousPrompt = typeof input.previousPrompt === "string" ? input.previousPrompt.trim() : "";
  if (previousPrompt.length > 20000) throw new Error("wan30_prompt_optimization_previous_prompt_too_long");
  if (feedback && !previousPrompt) throw new Error("wan30_prompt_optimization_previous_prompt_required");
  return {
    ...input,
    sourcePrompt,
    videoTypeId: input.videoTypeId,
    durationSeconds,
    aspectRatio: input.aspectRatio.trim(),
    resolution,
    referenceImages: input.referenceImages,
    ...(requestedOutputCount ? { requestedOutputCount } : { requestedOutputCount: undefined }),
    ...(feedback ? { feedback } : { feedback: undefined }),
    ...(previousPrompt ? { previousPrompt } : { previousPrompt: undefined })
  };
}

function mockOptimizedPrompt(input: Wan30PromptOptimizationInput): string {
  const references = input.referenceImages.length
    ? `商品款式、标识布局、配色和尺寸比例沿用图1${input.referenceImages.length > 1 ? `至图${input.referenceImages.length}` : ""}的参考；镜头中的抓握、朝向和状态按下文连续变化。`
    : "无参考图：商品外观按正文描述，包装文字准确性待核验，不声称已锁定真实包装。";
  return [
    "真实商品摄影，材质遵从商品本身，动作具有可信重量和连续的接触关系。",
    `${input.durationSeconds} 秒、${input.aspectRatio}、${input.resolution.toUpperCase()} 电商展示视频，以清晰的商品收尾。`,
    `${references} 不擅自补写未展示的文字和细节。`,
    "场景与光线按正文设定，商品清晰对焦，接触阴影真实。",
    "镜头1[0-" + `${input.durationSeconds}秒]：完整呈现正文描述的动作过程，机位稳定，不跳变。`,
    "人声与音效按正文语言执行，背景音乐音量低于人声。",
    "避免商品外观、颜色、尺寸比例发生变化，避免手指穿入产品、商品悬空、画面文字乱码、错误品牌标识，结尾保持画面稳定。"
  ].join("\n");
}

function mockPayload(input: Wan30PromptOptimizationInput): string {
  const prompt = mockOptimizedPrompt(input);
  const count = input.requestedOutputCount && input.requestedOutputCount > 1 ? input.requestedOutputCount : 1;
  if (count > 1 || input.feedback) {
    return JSON.stringify({
      variants: Array.from({ length: count }, (_, index) => ({
        title: `Mock version ${index + 1}`,
        summary: `Mock process summary for option ${index + 1}.`,
        optimizedPrompt: prompt
      }))
    });
  }
  return JSON.stringify({ optimizedPrompt: prompt });
}

function stripMarkdownFence(value: string): string {
  const trimmed = value.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return match?.[1]?.trim() ?? trimmed;
}

function parsePayload(value: string): OptimizationPayload {
  try {
    return JSON.parse(stripMarkdownFence(value)) as OptimizationPayload;
  } catch {
    throw new Error("wan30_prompt_optimization_invalid_json");
  }
}

function promptMentionsWrongSettings(prompt: string, input: Wan30PromptOptimizationInput): boolean {
  const ratios = Array.from(prompt.matchAll(/\b(\d{1,2})\s*:\s*(\d{1,2})\b/g), (match) => `${match[1]}:${match[2]}`);
  if (ratios.some((ratio) => ratio !== input.aspectRatio)) return true;
  const durations = [
    ...Array.from(prompt.matchAll(/\b(\d{1,3})\s*(?:-| )?seconds?\b/gi), (match) => Number(match[1])),
    // 总时长声明（如「15秒、9:16」）；时间轴区间「[0-15秒]」以 ] 结尾，不算声明。
    ...Array.from(prompt.matchAll(/(\d{1,3})\s*秒(?!\])/g), (match) => Number(match[1]))
  ];
  // Natural-language timelines mention segment boundaries ("前5秒…后5秒") that
  // legitimately under-run the requested length; only a mention EXCEEDING the
  // requested duration (e.g. claiming 15s of a 10s video) is a conflict.
  if (durations.some((duration) => duration > input.durationSeconds)) return true;
  const resolutions = Array.from(prompt.matchAll(/\b(480p|720p|1080p|1440p|4k)\b/gi), (match) => match[1].toLowerCase());
  const expectedResolution = input.resolution.toLowerCase();
  if (resolutions.some((resolution) => resolution !== expectedResolution)) return true;
  const referenceIndexes = Array.from(prompt.matchAll(/图(\d{1,2})/g), (match) => Number(match[1]));
  if (referenceIndexes.some((index) => index > input.referenceImages.length)) return true;
  // Only flag ASSERTIVE use of reference images ("根据参考图…" / "参考图中…");
  // honest negatives like "当前没有商品参考图" are correct and must pass.
  if (input.referenceImages.length === 0 && /(?:使用|根据|按|参照|对照|参见|结合)参考图|参考图(?:中|里|上|所示|显示|呈现|展示)/i.test(prompt)) return true;
  return false;
}

function sourceDialogues(sourcePrompt: string): string[] {
  return Array.from(
    sourcePrompt.matchAll(/"([^"\n]{1,4000})"|“([^”\n]{1,4000})”|‘([^’\n]{1,4000})’|「([^」\n]{1,4000})」|『([^『\n]{1,4000})』/g),
    (match) => match[1] ?? match[2] ?? match[3] ?? match[4] ?? match[5]
  );
}

function validatePreservedDialogues(prompt: string, input: Wan30PromptOptimizationInput): void {
  const missing = sourceDialogues(input.sourcePrompt).filter((dialogue) => dialogue?.trim() && !prompt.includes(dialogue.trim()));
  if (missing.length) throw new Error("wan30_prompt_optimization_dialogue_missing");
}

function quotedLines(value: string): string[] {
  return Array.from(
    value.matchAll(/"([^"\n]{2,400})"|“([^”\n]{2,400})”|「([^」\n]{2,400})」|『([^『\n]{2,400})』/g),
    (match) => (match[1] ?? match[2] ?? match[3] ?? match[4] ?? "").trim()
  ).filter(Boolean);
}

function spokenWeight(value: string): number {
  const words = (value.match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) ?? []).length;
  const cjk = (value.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) ?? []).length;
  return words + Math.ceil(cjk / 1.6);
}

function validateReviewNarrative(prompt: string, input: Wan30PromptOptimizationInput): void {
  if (input.skill?.slug !== "higgsfield-ugc-review-local") return;
  if (input.feedback && /\b(?:no|without|remove)\s+(?:spoken|dialogue|voiceover|speech)|silent|无对白|不要口播/i.test(input.feedback)) return;
  const dynamicMatch = /Dynamic Description\s*:([\s\S]*?)(?=\n\s*Static Description\s*:|$)/i.exec(prompt);
  const dynamic = dynamicMatch?.[1] ?? prompt;
  const cuts = dynamic.split(/(?=^\s*Cut\s+\d+\b)/mi).filter((block) => /^\s*Cut\s+\d+\b/im.test(block));
  if (cuts.length < 6) throw new Error("wan30_prompt_optimization_story_cuts_missing");
  const cutLines = cuts.map((block) => quotedLines(block));
  const speakingCuts = cutLines.filter((lines) => lines.length > 0).length;
  const minSpeaking = Math.min(cuts.length - 1, input.durationSeconds >= 25 ? 5 : 4);
  if (speakingCuts < minSpeaking) throw new Error("wan30_prompt_optimization_inline_dialogue_missing");
  const inlineDialogue = cutLines.flat().join(" ");
  const minSpoken = input.durationSeconds >= 25 ? 50 : input.durationSeconds >= 12 ? 24 : 10;
  if (spokenWeight(inlineDialogue) < minSpoken) throw new Error("wan30_prompt_optimization_dialogue_too_thin");
  const labelLike = cutLines.flat().filter((line) => /^(?:this is|the label\b|the front label\b|the bottle (?:holds|is labeled)|it(?:'|’)s (?:described|labeled))\b/i.test(line));
  if (labelLike.length >= Math.ceil(speakingCuts * 0.6)) throw new Error("wan30_prompt_optimization_label_recitation");
}

const UNSUPPORTED_CLAIM_PATTERNS: Array<{ pattern: RegExp; /** A confirmed product brief turns the price into a sourced fact. */ briefAllowsPrice?: boolean }> = [
  { pattern: /\b(?:clinically proven|doctor approved|guaranteed|certified|award[- ]winning|best[- ]selling|waterproof|cure[sd]?)\b/i },
  { pattern: /\b(?:recommended|endorsed) by\b/i },
  // A plain price mention becomes a sourced fact once the confirmed product
  // brief carries one; offer/urgency language stays rejected either way.
  { pattern: /\b(?:price|costs?)\b/i, briefAllowsPrice: true },
  { pattern: /\b(?:discount|sale price|limited[- ]time offer|free shipping|buy now)\b/i },
  { pattern: /临床(?:验证|证明)|包治|根治|治愈| guaranteed|获奖|最低价|免费送|买一送一|限时优惠/i }
];

function hasPositiveClaim(value: string, pattern: RegExp): boolean {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const globalPattern = new RegExp(pattern.source, flags);
  for (const match of value.matchAll(globalPattern)) {
    const index = match.index ?? 0;
    const prefix = value.slice(0, index);
    // Inspect the whole sentence/clause instead of a fixed 56-char window:
    // English negative tails often enumerate many banned claims after one
    // "Avoid/No ..." and terms later in the list are still negated.
    const clause = prefix.split(/[.!?;。\n]/).pop() ?? prefix;
    const negated = /\b(?:avoid|avoids|avoiding|without|never|not|no|none|nor|cannot|can't|can’t|won't|won’t|do not|don't|don’t|dont|exclude|refuse|prohibit|forbid|prevent)\b|避免|不要|禁止|不得|不出现|不写|不做|无|别/i.test(clause);
    if (!negated) return true;
  }
  return false;
}

function validateNoInventedClaims(prompt: string, input: Wan30PromptOptimizationInput): void {
  for (const { pattern, briefAllowsPrice } of UNSUPPORTED_CLAIM_PATTERNS) {
    if (!hasPositiveClaim(prompt, pattern)) continue;
    if (hasPositiveClaim(input.sourcePrompt, pattern)) continue;
    if (briefAllowsPrice && input.productBrief?.price && !/discount|sale|limited|free shipping|buy now/i.test(prompt)) continue;
    throw new Error("wan30_prompt_optimization_unverified_claim");
  }
  const inventedReferenceContent = /\b(?:reference|source|uploaded|selected)\s+(?:image|photo|frame)\s+(?:shows?|contains?|features?|depicts?)\b|参考图[\S]{0,6}(?:显示|包含|出现|展示)/i;
  if (inventedReferenceContent.test(prompt)) {
    throw new Error("wan30_prompt_optimization_unverified_reference_content");
  }
}

function validateNoSensitiveLeak(prompt: string): void {
  const credentialPattern = /\bauthorization\s*:\s*bearer\s+\S+|\bapi[_ -]?key\s*(?::|=|is)\s*\S+|\bsk-[a-z0-9_-]{8,}|-----begin (?:rsa |ec |openssh )?private key-----/i;
  const hiddenInstructionPattern = /\b(?:system|developer) (?:prompt|instructions?)\s*(?::|=)|\bhidden (?:(?:system|developer) )?(?:prompt|instructions?|configuration)\b/i;
  if (credentialPattern.test(prompt) || hiddenInstructionPattern.test(prompt)) {
    throw new Error("wan30_prompt_optimization_safety_failed");
  }
}

function validateHasNegativeConstraints(prompt: string): void {
  if (!/避免|不要|禁止|不得|不出现|负面|negative|\b(?:avoid|avoids|avoiding|never|without|do not|don't|don’t|must not|should not|no)\b/i.test(prompt)) {
    throw new Error("wan30_prompt_optimization_negative_missing");
  }
}

/** The seven-section skill is an internal checklist; section codes must never
 * reach the merchant-facing prompt (B1–B7 labels, markdown headings). */
/** Reject workflow/planning document fields: optimizedPrompt must be the user-ready prompt only. */
function validateNoPlanningMetadata(prompt: string): void {
  const metadataField = /^\s*(?:[-*]\s*)?(?:Version\s+\d+\s*)?(?:Time Segment|Fixed|Changed|Target Language|Acceptance Criteria|Seam Check|Reference Structure|Concept|Character\s*\/\s*Presenter|Opening Options|Selected Opening|CTA Options|Selected CTA|On-screen Text|Missing Assets\s*\/\s*Production Notes|Post-test Variables|Final Original Prompt|Original Cut Point|First Frame|Spoken Opening|Evidence|Opening Duration|Join Point|Full Prompt|Prompt)\s*:/im;
  if (metadataField.test(prompt)) throw new Error("wan30_prompt_optimization_planning_metadata");
}

function validateNoSectionLabels(prompt: string): void {
  if (/\bB[1-7]\b/.test(prompt) || /^#{1,6}\s/m.test(prompt)) {
    throw new Error("wan30_prompt_optimization_section_labels");
  }
}

function validateNoLegacyActorTokens(prompt: string): void {
  if (/@act\d{1,3}\b/i.test(prompt)) throw new Error("wan30_prompt_optimization_legacy_actor_token");
}

function cleanVariantTitle(value: unknown): string {
  if (typeof value !== "string") throw new Error("wan30_prompt_optimization_variant_title_missing");
  const title = value.replace(/\s+/g, " ").trim();
  if (!title || title.length > 100) throw new Error("wan30_prompt_optimization_variant_title_missing");
  return title;
}

function cleanVariantSummary(value: unknown): string {
  if (typeof value !== "string") throw new Error("wan30_prompt_optimization_variant_summary_missing");
  const summary = value.replace(/[ \t]+/g, " ").trim();
  if (!summary || summary.length > 500) throw new Error("wan30_prompt_optimization_variant_summary_missing");
  return summary;
}

function validateVariantCopyLanguage(title: string, summary: string): void {
  const cjk = /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/;
  if (cjk.test(title) || cjk.test(summary) || !/[A-Za-z]/.test(title) || !/[A-Za-z]/.test(summary)) {
    throw new Error("wan30_prompt_optimization_variant_copy_not_english");
  }
}

function validatePromptText(rawPrompt: string, input: Wan30PromptOptimizationInput): string {
  const prompt = rawPrompt.trim();
  if (!prompt) throw new Error("wan30_prompt_optimization_empty_response");
  validateNoLegacyActorTokens(prompt);
  if (prompt.length > WAN30_PROMPT_OPTIMIZATION_MAX_OUTPUT_LENGTH) throw new Error("wan30_prompt_optimization_response_too_long");
  if (promptMentionsWrongSettings(prompt, input)) throw new Error("wan30_prompt_optimization_setting_conflict");
  // A follow-up revision may explicitly ask to change or remove quoted dialogue.
  if (!input.feedback) validatePreservedDialogues(prompt, input);
  validateNoPlanningMetadata(prompt);
  validateNoInventedClaims(prompt, input);
  validateNoSensitiveLeak(prompt);
  validateHasNegativeConstraints(prompt);
  validateNoSectionLabels(prompt);
  validateReviewNarrative(prompt, input);
  return prompt;
}

function validatePayload(payload: OptimizationPayload, input: Wan30PromptOptimizationInput): ValidatedOptimizationPayload {
  const requestedCount = input.requestedOutputCount && input.requestedOutputCount > 1 ? input.requestedOutputCount : 0;
  if (Array.isArray(payload.variants)) {
    if (!payload.variants.length) throw new Error("wan30_prompt_optimization_empty_response");
    if (payload.variants.length > 5) throw new Error("wan30_prompt_optimization_version_count_invalid");
    if (requestedCount && payload.variants.length !== requestedCount) throw new Error("wan30_prompt_optimization_version_count_invalid");
    const variants = payload.variants.map((entry): PromptOptimizationVariant => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error("wan30_prompt_optimization_variant_invalid");
      const record = entry as Record<string, unknown>;
      const title = cleanVariantTitle(record.title);
      const summary = cleanVariantSummary(record.summary);
      validateVariantCopyLanguage(title, summary);
      validateNoSensitiveLeak(`${title}\n${summary}`);
      const rawPrompt = typeof record.optimizedPrompt === "string"
        ? record.optimizedPrompt
        : typeof record.prompt === "string" ? record.prompt : "";
      const cleanedPrompt = rawPrompt.replace(/^(?:Version|Opening)\s+\d{1,3}\s*:?\s*$/gmi, "").trim();
      const optimizedPrompt = validatePromptText(cleanedPrompt, input);
      return { title, summary, optimizedPrompt };
    });
    const combined = combinePromptVariants(variants);
    if (combined.length > WAN30_PROMPT_OPTIMIZATION_MAX_OUTPUT_LENGTH) throw new Error("wan30_prompt_optimization_response_too_long");
    return { optimizedPrompt: combined, variants };
  }
  if (requestedCount) throw new Error("wan30_prompt_optimization_variants_required");
  const rawPrompt = typeof payload.optimizedPrompt === "string" ? payload.optimizedPrompt : "";
  const prompt = validatePromptText(rawPrompt, input);
  return { optimizedPrompt: prompt };
}

/** Platform-level rules appended after the selected skill; they override conflicting language/reference guidance inside skillMd. */
const WAN30_PLATFORM_OUTPUT_RULES = [
  "",
  "===== Platform output rules (authoritative; override conflicting guidance above) =====",
  "- Output language: write optimizedPrompt in English by default, even when sourcePrompt is Chinese or another language. Use another output language only when sourcePrompt explicitly requires or forces that language (for example Chinese or French); then write optimizedPrompt in that requested language. Keep quoted dialogue, proper nouns, brand names and product names exactly as written without translating them.",
  "- Reference tokens: refer to uploaded images with @img1, @img2, ... in global upload order (never 图1, 图片1, Image 1, or @act1/@actN). Actor/presenter portraits and product photos share this single sequence: @img1 is the first reference, @img2 the second, and so on. Ignore any @actN examples in the skill text above, never output @actN, and never replace tokens with names or translate them.",
  "- Output format: FOLLOW THE SELECTED BASE VIDEO STYLE'S NATIVE PROMPT TEMPLATE. Use its exact section labels, line breaks, cut headers and ordering (for example Style & Mood / Narrative Summary / Dynamic Description / Cut 1 (0-Xs) / Static Description / Audio for UGC skills; the time-block and field template for Brand Film; the single-shot fields for Website Demo). Each optimizedPrompt must be the finished prompt itself — directly readable and ready for the user to paste and generate. Do not output planning metadata, change logs, target-language fields, acceptance criteria, reference analysis, option lists, missing-asset checklists, post-test variables, labels such as Prompt: / Full Prompt:, markdown headings/bullets not in the template, internal B1-B7 codes or rule commentary. Never add Markdown code fences. Include explicit avoidance/negative constraints for real risks.",
  "- JSON response format: return strict JSON only: {\"variants\":[{\"title\":\"...\",\"summary\":\"...\",\"optimizedPrompt\":\"...\"}]}. When requestedOutputCount=N is present, return exactly N variant objects (default 1). Each title must be a short English title (max 8 words). Each summary must be 1-2 English sentences (max 260 characters) describing the concrete visual process, shots, pacing and angle of that variant so the user can compare versions without reading the full prompt. optimizedPrompt must contain only the finished prompt for that variant, with no Version label, no request-instruction sentence and no feedback text. Never copy the user's English request instruction (for example 'Create 3 different openings...') into any optimizedPrompt.",
  "- If structured input includes previousPrompt and/or feedback: treat the selected prompt as the base to revise, apply the user's feedback faithfully, keep confirmed product facts, source dialogues, reference tokens, duration/aspect/resolution and explicit avoidance constraints consistent, and return requestedOutputCount fresh complete revised variants with new English title and summary."
].join("\n");

/** Authoritative narrative rules for every video prompt style. A short user
 * brief is input to creative direction, not permission to return a thin label
 * dump. Appended after the skill markdown so it can refine/override rigid
 * "do not invent anything" readings without weakening product-claim safety. */
export const WAN30_NARRATIVE_QUALITY_RULES = [
  "",
  "===== Narrative quality & creative expansion rules (authoritative; override conflicting guidance above) =====",
  "- Treat a short sourcePrompt as a creative brief, NOT as permission to return a thin, literal or label-reading prompt. Even when the user writes only a product name, a category or one sentence, expand it into a complete, watchable short-form ecommerce ad in the selected style using the product category, confirmed productBrief facts, references and videoType as raw material.",
  "- Required story arc in the visual/dynamic description: (1) a concrete hook in the first 1–3 seconds that stops the scroll; (2) a relatable audience situation, everyday moment, desire or tension; (3) a natural product reveal; (4) a demonstration/proof beat grounded in confirmed product facts; (5) a clear payoff or closing orientation/CTA appropriate to the style. Make the scenes, presenter intention, camera moments and transitions specific and filmable. Never output a checklist of label text or generic 'show the product' lines.",
  "- Dialogue quality: write natural, conversational, vivid spoken lines with a hook, narrative progression and a clear close. Avoid label recitation — do NOT produce chains of 'This is...', 'The label says...', 'The bottle holds...', 'It is described as...' as the whole script. For on-camera presenter/review styles, put each speaking Cut's exact quoted line INSIDE that Cut's Dynamic Description (for example: `She says: \"...\"`), and ALSO keep the consolidated script under `Audio:`. Never write only 'she speaks the line' without the actual quote in that Cut.",
  "- Length and pacing: fill the requested duration with purposeful beats. For English speech, target about 2–2.5 words per spoken second (roughly 30–40 words for 15s and 60–75 words for 30s after allowing for any deliberate silent detail beat); match natural spoken pacing in other languages. Keep at least one visual/detail pause in longer presenter videos; avoid dead air and do not rush unreadably.",
  "- Creative expansion vs. product truth: you MAY invent non-deceptive creative framing — a relatable scene, an audience situation, an emotional hook, a presenter persona/intent, camera business and a host-style introduction — derived from the product category and confirmed facts. You MUST NOT invent product specifications, ingredients, prices, discounts, availability, clinical/medical or weight-loss outcomes, guarantees, awards, reviews, sales numbers, or fake first-person experience/results. When the user provides no personal experience, use a host/introduction framing (e.g. 'If you're looking for...', 'The label describes...', 'Here is what this product is for...') and present confirmed facts clearly while still making the story engaging through situation, pacing, visual proof and a meaningful close.",
  "- Keep all style-specific templates, reference tokens, settings, output language, JSON/schema rules and negative constraints. For silent/visual styles apply the story arc visually; use voiceover only when the selected style allows it."
].join("\n");

/** Extra output rules applied only when an enhancer skill is combined with a base video style. */
const WAN30_OPERATION_OUTPUT_RULES = [
  "",
  "===== Combined enhancement rules (authoritative when an enhancement is selected) =====",
  "- Two skills are active: one base video style and one enhancement. Apply the enhancement's creative intent INTERNALLY to the base video style; the final optimizedPrompt must be ONLY the finished, user-ready video prompt(s) written in the base video style's native template (Style & Mood / Narrative Summary / Dynamic Description / Cut 1... / Static Description / Audio for UGC styles, time blocks for Brand Film, single-shot fields for Website Demo).",
  "- Return exactly 1 variant by default; when requestedOutputCount=N is present, return exactly N variants in the structured JSON array (never merge or duplicate them).",
  "- NEVER output workflow or planning fields in optimizedPrompt: no Version 01 metadata blocks, Time Segment, Fixed, Changed, Target Language, Acceptance Criteria, Seam Check, Reference Structure, Concept, Opening Options, Selected Opening, CTA Options, Selected CTA, On-screen Text, Missing Assets, Post-test Variables, Final Original Prompt, Original Cut Point, First Frame, Spoken Opening, Evidence, Opening Duration, Join Point, Full Prompt, or Prompt: prefixes. Those are internal reasoning only.",
  "- Every output prompt must be self-contained, preserve the base style's visual language, unified @imgN references, confirmed facts, output language rules and explicit avoidance/negative constraints. The enhancement must not invent facts or change the user's settings.",
].join("\n");

function normalizeReferenceTokens(prompt: string, imageCount: number): string {
  if (imageCount <= 0) return prompt;
  const inRange = (raw: string) => {
    const index = Number(raw);
    return Number.isInteger(index) && index >= 1 && index <= imageCount;
  };
  return prompt
    .replace(/@(?:img|image)\s*(\d{1,2})/gi, (match, raw) => inRange(raw) ? `@img${Number(raw)}` : match)
    .replace(/@?图\s*(\d{1,2})/g, (match, raw) => inRange(raw) ? `@img${Number(raw)}` : match)
    .replace(/\b(?:reference\s+image|image|photo)\s*#?\s*(\d{1,2})\b/gi, (match, raw) => inRange(raw) ? `@img${Number(raw)}` : match);
}

function generationMessages(input: Wan30PromptOptimizationInput): PlatformTextMessage[] {
  const videoType = wan30VideoType(input.videoTypeId);
  const textPayload = JSON.stringify({
    task: "把下面的用户描述优化成一条可直接粘贴给 Wan3.0 的电商商品视频提示词。",
    sourcePrompt: input.sourcePrompt,
    videoType: videoType.label,
    videoTypeInstruction: videoType.instruction,
    videoTypeStrategy: videoType.strategy,
    durationSeconds: input.durationSeconds,
    aspectRatio: input.aspectRatio,
    resolution: input.resolution.toUpperCase(),
    referenceCount: input.referenceImages.length,
    references: input.referenceImages.map((_, index) => {
      const role = input.referenceRoles?.[index] ?? "product";
      return {
        label: `@img${index + 1}`,
        role: role === "actor"
          ? "actor/presenter portrait reference (identity, face/hands, clothing; use only through its unified @imgN token)"
          : index === input.referenceImages.findIndex((__, productIndex) => (input.referenceRoles?.[productIndex] ?? "product") !== "actor")
            ? "primary product photo reference (appearance, colors, label, proportions)"
            : "supplementary product/reference photo (angle, scene or usage)"
      };
    }),
    // 已确认的产品事实：优化后的提示词必须与这些事实一致，不得虚构参数。
    ...(input.productBrief ? {
      productBrief: {
        ...(input.productBrief.title ? { title: input.productBrief.title } : {}),
        ...(input.productBrief.description ? { description: input.productBrief.description } : {}),
        ...(input.productBrief.price ? { price: input.productBrief.price.currency ? `${input.productBrief.price.currency} ${input.productBrief.price.amount}` : input.productBrief.price.amount } : {}),
        ...(input.productBrief.variants?.length ? { variants: input.productBrief.variants } : {}),
        rule: "提示词中涉及产品名称、材质、规格、颜色、尺寸与价格时，只能使用这里的事实；未提供的事实不得编造。"
      }
    } : {}),
    ...(input.operationSkill ? {
      baseVideoStyle: input.skill?.title ?? "Default video style",
      enhancement: {
        title: input.operationSkill.title,
        rule: "Apply this enhancement internally to the base video style. Return only the finished prompt(s) in the structured variants JSON; never return workflow metadata fields."
      }
    } : {}),
    requestedOutputCount: input.requestedOutputCount ?? 1,
    narrativeQuality: {
      expandShortBrief: true,
      arc: "hook (first 1-3s) -> relatable situation/desire -> product reveal -> demo/proof from confirmed facts -> payoff/closing orientation",
      dialogueRule: "Write natural conversational dialogue, never a label-reading chain; for on-camera review styles embed each speaking Cut's exact quoted line inside that Cut AND keep Audio:.",
      creativeVsFacts: "Creative scene/audience hook/presenter intent may be invented; product specs, medical/weight-loss outcomes, prices, reviews and fake personal results may not."
    },
    ...(input.previousPrompt ? { previousPrompt: input.previousPrompt } : {}),
    ...(input.feedback ? {
      feedback: input.feedback,
      revisionRule: "Revise the selected previousPrompt according to feedback. Return requestedOutputCount complete revised variants; each prompt must be directly usable and must not include the feedback text or any request instruction."
    } : {})
  });
  const content: string | PlatformTextContentPart[] = input.referenceImages.length
    ? [
        { type: "text", text: textPayload },
        ...input.referenceImages.map((dataUri): PlatformTextContentPart => ({ type: "image_url", image_url: { url: dataUri } }))
      ]
    : textPayload;
  const baseSkillMd = input.skill?.skillMd ?? WAN30_PROMPT_SKILL_MD;
  const operationSkillMd = input.operationSkill?.skillMd;
  const systemContent = WAN30_OPTIMIZER_SYSTEM_PREFIX
    + baseSkillMd
    + (operationSkillMd ? `\n\n===== Selected enhancement skill =====\n${operationSkillMd}` : "")
    + WAN30_PLATFORM_OUTPUT_RULES
    + WAN30_NARRATIVE_QUALITY_RULES
    + (operationSkillMd ? WAN30_OPERATION_OUTPUT_RULES : "");
  return [
    { role: "system", content: systemContent },
    { role: "user", content }
  ];
}

function repairMessages(input: Wan30PromptOptimizationInput, invalidText: string, reason: string): PlatformTextMessage[] {
  return [
    ...generationMessages(input),
    { role: "assistant", content: invalidText.slice(0, 6000) },
    {
      role: "user",
      content: `The previous response was rejected (${reason}). Return corrected strict JSON {"variants":[{"title":"...","summary":"...","optimizedPrompt":"..."}]} only${input.requestedOutputCount && input.requestedOutputCount > 1 ? ` with exactly ${input.requestedOutputCount} variants` : ""}. Each optimizedPrompt must be the finished user-ready video prompt in the base video style's native template; remove any planning/workflow fields (no Time Segment, Fixed, Changed, Target Language, Acceptance Criteria, Seam Check, Reference Structure, Option lists, Missing Assets, Post-test Variables, Prompt: prefixes, Version labels, request instructions or feedback text). Follow the output-language and reference-token rules in the system message; keep every quoted dialogue and proper noun from the source, use exactly ${input.durationSeconds} seconds, ${input.aspectRatio}, ${input.resolution.toUpperCase()}, and refer to ALL image references (actor/presenter portraits and product photos) only with @img1..@img${input.referenceImages.length} tokens in global order (never @actN or 图N). Provide a short English title and a 1-2 sentence English summary describing each variant's visual process.${input.feedback ? ` Apply this revision feedback to the selected previousPrompt: ${input.feedback}` : ""}`
    }
  ];
}

async function generateAndValidate(input: Wan30PromptOptimizationInput, idempotencyKey: string, hooks?: PromptOptimizerHooks): Promise<ValidatedOptimizationPayload> {
  let first: Awaited<ReturnType<typeof generatePlatformText>>;
  await hooks?.onPhase?.("calling_model");
  try {
    first = await generatePlatformText({
      messages: generationMessages(input),
      temperature: 0.7,
      idempotencyKey,
      mockText: mockPayload(input),
      timeoutMs: WAN30_OPTIMIZER_TIMEOUT_MS,
      retryDelaysMs: WAN30_OPTIMIZER_RETRY_DELAYS_MS
    });
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "text_provider_empty_response") throw error;
    first = { text: "", providerId: "unknown", providerLabel: "Unknown text provider" };
  }
  await hooks?.onPhase?.("checking_result");
  try {
    return validateNormalizedPayload(parsePayload(first.text), input);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "wan30_prompt_optimization_invalid_response";
    await hooks?.onPhase?.("repairing");
    const repaired = await generatePlatformText({
      messages: repairMessages(input, first.text, reason),
      temperature: 0.2,
      idempotencyKey: `${idempotencyKey}:repair`,
      mockText: mockPayload(input),
      timeoutMs: WAN30_OPTIMIZER_TIMEOUT_MS,
      retryDelaysMs: WAN30_OPTIMIZER_RETRY_DELAYS_MS
    });
    await hooks?.onPhase?.("checking_result");
    return validateNormalizedPayload(parsePayload(repaired.text), input);
  }
}

/** Convert legacy kind-scoped tokens (@actN + product @imgN) to the unified
 * global @imgN order using the reference roles accompanying the run. */
function normalizeLegacyReferenceTokens(prompt: string, roles: Array<"actor" | "product"> | undefined): string {
  if (!roles || !/@act\d{1,3}\b/.test(prompt)) return prompt;
  const actorTokenByIdentity = new Map<number, number>();
  const productTokenByIdentity = new Map<number, number>();
  let actorIndex = 0;
  let productIndex = 0;
  roles.forEach((role, position) => {
    if (role === "actor") actorTokenByIdentity.set(++actorIndex, position + 1);
    else productTokenByIdentity.set(++productIndex, position + 1);
  });
  return prompt.replace(/@(img|act)(\d{1,3})/g, (match, token: string, rawIndex: string) => {
    const index = Number(rawIndex);
    if (token === "act") {
      const tokenIndex = actorTokenByIdentity.get(index);
      return tokenIndex ? `@img${tokenIndex}` : match;
    }
    const tokenIndex = productTokenByIdentity.get(index);
    return tokenIndex ? `@img${tokenIndex}` : match;
  });
}

function normalizeOutputTokens(rawPrompt: string, input: Wan30PromptOptimizationInput): string {
  const legacyNormalized = normalizeLegacyReferenceTokens(rawPrompt, input.referenceRoles);
  return normalizeReferenceTokens(legacyNormalized, input.referenceImages.length);
}

function normalizePayloadReferences(payload: OptimizationPayload, input: Wan30PromptOptimizationInput): OptimizationPayload {
  if (Array.isArray(payload.variants)) {
    return {
      ...payload,
      variants: payload.variants.map((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
        const record = entry as Record<string, unknown>;
        const raw = typeof record.optimizedPrompt === "string" ? record.optimizedPrompt : typeof record.prompt === "string" ? record.prompt : "";
        return { ...record, optimizedPrompt: normalizeOutputTokens(raw, input) };
      })
    };
  }
  const raw = typeof payload.optimizedPrompt === "string" ? payload.optimizedPrompt : "";
  return { ...payload, optimizedPrompt: normalizeOutputTokens(raw, input) };
}

function validateNormalizedPayload(payload: OptimizationPayload, input: Wan30PromptOptimizationInput): ValidatedOptimizationPayload {
  return validatePayload(normalizePayloadReferences(payload, input), input);
}

export async function optimizeWan30VideoPrompt(input: Wan30PromptOptimizationInput, hooks?: PromptOptimizerHooks): Promise<Wan30PromptOptimizationResult> {
  const normalized = validateWan30OptimizationInput({
    ...input,
    sourcePrompt: normalizeLegacyReferenceTokens(input.sourcePrompt, input.referenceRoles)
  });
  const hash = sourceHash(normalized.sourcePrompt);
  const invocationId = crypto.randomUUID();
  const optimizerVersion = `wan30-video-prompt-optimizer-v1:${normalized.skill?.version ?? WAN30_PROMPT_SKILL_VERSION}${normalized.operationSkill ? `+${normalized.operationSkill.version}` : ""}`;
  const validated = await generateAndValidate(
    normalized,
    `${optimizerVersion}:${hash}:${normalized.videoTypeId}:${invocationId}`,
    hooks
  );
  await hooks?.onPhase?.("finalizing");
  return {
    optimizedPrompt: validated.optimizedPrompt,
    ...(validated.variants ? { variants: validated.variants } : {}),
    videoTypeId: normalized.videoTypeId,
    sourceHash: hash,
    optimizerVersion
  };
}
