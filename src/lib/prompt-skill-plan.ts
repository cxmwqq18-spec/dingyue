import "server-only";

import type { PromptSkillTemplate } from "@/lib/prompt-skill-files";

export type PromptPlanPov = "STATIC" | "SELFIE" | "FIRST_PERSON_POV" | "MACRO";
export type PromptPlanDialogueMode = "on_camera" | "voiceover" | "silent";
export type PromptPlanRegister = "NATURAL" | "HYPED" | "CALM";

export type PromptPlanCut = {
  framing: string;
  pov: PromptPlanPov;
  action: string;
  microBeats: string[];
  hands?: { left?: string; right?: string };
  productState?: string;
  props?: string[];
  spokenLine?: string;
  dialogueMode?: PromptPlanDialogueMode;
  expression?: string;
  stepNumber?: number;
  stepHeading?: string;
  wardrobeState?: "pre_wear" | "wearing";
  bagState?: "present" | "gone";
  macroDetail?: boolean;
  boxState?: "sealed" | "opening" | "open" | "gone";
  productVisible?: boolean;
};

export type PromptPlanAudio = {
  speaker: "she" | "he";
  delivery?: string;
  script: string;
  foley?: string[];
  music?: string | null;
};

export type PromptPlanReferenceRole =
  | "actor"
  | "product-hero"
  | "product-label"
  | "product-detail"
  | "product-scene"
  | "facts-only"
  | "supporting-product";
export type PromptPlanReferenceRoles = Record<string, PromptPlanReferenceRole>;

const PROMPT_PLAN_REFERENCE_ROLES = new Set<PromptPlanReferenceRole>([
  "actor",
  "product-hero",
  "product-label",
  "product-detail",
  "product-scene",
  "facts-only",
  "supporting-product"
]);

const PROMPT_PLAN_REFERENCE_ROLE_ALIASES: Record<string, PromptPlanReferenceRole> = {
  actor: "actor",
  presenter: "actor",
  "product-hero": "product-hero",
  hero: "product-hero",
  primary: "product-hero",
  "primary-product": "product-hero",
  "product-label": "product-label",
  label: "product-label",
  packaging: "product-label",
  "product-detail": "product-detail",
  detail: "product-detail",
  tablet: "product-detail",
  "product-scene": "product-scene",
  scene: "product-scene",
  usage: "product-scene",
  "facts-only": "facts-only",
  facts: "facts-only",
  infographic: "facts-only",
  "supporting-product": "supporting-product",
  supporting: "supporting-product",
  other: "supporting-product"
};

export type PromptPlan = {
  skillSlug: string;
  subject?: string;
  light: string;
  register?: PromptPlanRegister;
  captionStyle?: string;
  summary: string;
  cuts: PromptPlanCut[];
  staticDescription: string;
  audio: PromptPlanAudio;
  /** Per-image purpose map produced in the same structured model response. */
  referenceRoles?: PromptPlanReferenceRoles;
  negative?: string[];
};

export type PromptPlanValidationContext = {
  skillSlug: string;
  template: PromptSkillTemplate;
  durationSeconds: number;
  sourcePrompt: string;
  productBrief?: {
    title?: string;
    description?: string;
    price?: { amount: string; currency?: string };
    variants?: string[];
  };
  previousPrompt?: string;
  referenceCount: number;
  referenceRoles?: Array<"actor" | "product">;
  requiredDialogues?: string[];
};

export class PromptSkillPlanError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(`prompt_plan_invalid: ${issues.join("; ")}`);
    this.name = "PromptSkillPlanError";
    this.issues = issues;
  }
}

const MAX_ACTION_CHARS = 520;
const MAX_MICRO_BEAT_CHARS = 180;
const MAX_MICRO_BEATS = 3;

const NEGATION_PATTERN = /\b(?:avoid|avoids|avoiding|without|never|not|no|none|nor|cannot|can't|can’t|won't|won’t|do not|don't|don’t|dont|exclude|refuse|prohibit|forbid|prevent)\b|避免|不要|禁止|不得|不出现|不写|不做|无|别/i;
const PLAN_CAMERA_LANGUAGE = /\b(?:frozen frame|frozen[- ]frame|camera (?:moves?|moving|pushes?|zooms?|pans?|tilts?|drifts?|pulls?|tracks?|dollies?|orbits?|follows?)|push(?:es)? in|pull(?:s)? back|zoom(?:s)? (?:in|out)|dolly (?:in|out)|handheld|micro[- ]?shake|breathing wobble|wobble|shak(?:e|es|ing)|drift(?:s|ing)?)\b/i;

const NUMBER_WORDS: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  eleven: "11", twelve: "12", twenty: "20", thirty: "30", forty: "40", fifty: "50", sixty: "60", seventy: "70", eighty: "80", ninety: "90"
};
const FACT_QUANTITY_PATTERN = /(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\s*(cm|mm|inches?|inch|ml|fl\.?\s*oz|oz|grams?|gram|mg|g|tablets?|pills?|capsules?|days?|weeks?|months?|percent|%)(?![A-Za-z])/gi;
const PRODUCT_NOUN = "(?:label|lettering|print|wordmark|logo|packaging|tablet|pill|capsule)";
const COLOR_WORD = "(?:red|blue|green|teal|yellow|pink|purple|orange|black|white|gold|silver|beige|brown|navy|gray|grey)";
const CHINESE_COLOR_WORDS: Array<[string, string]> = [
  ["蓝绿色", "teal"], ["青绿色", "teal"], ["深蓝色", "navy"],
  ["白色", "white"], ["黑色", "black"], ["蓝色", "blue"], ["绿色", "green"], ["红色", "red"], ["黄色", "yellow"],
  ["粉色", "pink"], ["紫色", "purple"], ["橙色", "orange"], ["金色", "gold"], ["银色", "silver"],
  ["米色", "beige"], ["棕色", "brown"], ["褐色", "brown"], ["灰色", "gray"], ["青色", "teal"]
];
const PLAN_COLOR_FACT_PATTERN = new RegExp(`\\b${COLOR_WORD}\\b(?:\\s+[a-z-]+){0,4}\\s+${PRODUCT_NOUN}\\b|\\b${PRODUCT_NOUN}\\b(?:\\s+[a-z-]+){0,4}\\s+${COLOR_WORD}\\b`, "gi");

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function sourceQuotedLines(text: string): string[] {
  return Array.from(
    text.matchAll(/"([^"\n]{1,4000})"|“([^”\n]{1,4000})”|‘([^’\n]{1,4000})’|「([^」\n]{1,4000})」|『([^『\n]{1,4000})』/g),
    (match) => (match[1] ?? match[2] ?? match[3] ?? match[4] ?? match[5] ?? "").trim()
  ).filter(Boolean);
}

function isNegatedAt(text: string, index: number): boolean {
  const prefix = text.slice(0, index);
  const clause = prefix.split(/[.!?;。\n]/).pop() ?? prefix;
  return NEGATION_PATTERN.test(clause);
}

function hasPositivePattern(text: string, pattern: RegExp): string | null {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const globalPattern = new RegExp(pattern.source, flags);
  for (const match of text.matchAll(globalPattern)) {
    if (!isNegatedAt(text, match.index ?? 0)) return match[0];
  }
  return null;
}

function normalizePov(value: unknown): PromptPlanPov | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase().replace(/[-\s]+/g, "_");
  if (normalized === "STATIC" || normalized === "LOCKED_OFF") return "STATIC";
  if (normalized === "SELFIE") return "SELFIE";
  if (normalized === "FIRST_PERSON_POV" || normalized === "FIRST_PERSON" || normalized === "POV") return "FIRST_PERSON_POV";
  if (normalized === "MACRO" || normalized === "STATIC_MACRO") return "MACRO";
  return null;
}

function normalizeDialogueMode(value: unknown): PromptPlanDialogueMode | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toLowerCase().replace(/[-\s]+/g, "_");
  if (normalized === "on_camera" || normalized === "on_camera_dialogue" || normalized === "oncamera") return "on_camera";
  if (normalized === "voiceover" || normalized === "voice_over" || normalized === "off_camera" || normalized === "offcamera") return "voiceover";
  if (normalized === "silent" || normalized === "none") return "silent";
  return undefined;
}

function normalizeSpeaker(value: unknown): "she" | "he" | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "she" || normalized === "female" || normalized === "woman") return "she";
  if (normalized === "he" || normalized === "male" || normalized === "man") return "he";
  return null;
}

function normalizeRegister(value: unknown): PromptPlanRegister | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toUpperCase();
  if (normalized === "NATURAL" || normalized === "HYPED" || normalized === "CALM") return normalized;
  return undefined;
}

function normalizeHands(raw: unknown, path: string, issues: string[]): { left?: string; right?: string } | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    issues.push(`${path} must be an object with optional left/right strings`);
    return undefined;
  }
  const record = raw as Record<string, unknown>;
  const left = cleanText(record.left, 201);
  const right = cleanText(record.right, 201);
  if (left.length > 200) issues.push(`${path}.left must be <= 200 characters`);
  if (right.length > 200) issues.push(`${path}.right must be <= 200 characters`);
  if (record.left !== undefined && typeof record.left !== "string") issues.push(`${path}.left must be a string`);
  if (record.right !== undefined && typeof record.right !== "string") issues.push(`${path}.right must be a string`);
  return left || right ? { ...(left ? { left } : {}), ...(right ? { right } : {}) } : undefined;
}

function normalizeCut(raw: unknown, index: number, skillSlug: string, issues: string[]): PromptPlanCut {
  const path = `plan.cuts[${index}]`;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    issues.push(`${path} must be an object`);
    return { framing: "", pov: "STATIC", action: "", microBeats: [] };
  }
  const record = raw as Record<string, unknown>;
  const framingRaw = cleanText(record.framing, 300);
  if (!framingRaw) issues.push(`${path}.framing is required`);
  if (skillSlug !== "higgsfield-ugc-website-local" && framingRaw.length > 80) issues.push(`${path}.framing must be <= 80 characters; use a short framing label`);
  const framing = framingRaw.slice(0, 80).toUpperCase();
  const pov = normalizePov(record.pov);
  if (!pov) issues.push(`${path}.pov must be STATIC, SELFIE, FIRST_PERSON_POV, or MACRO`);
  const action = cleanText(record.action, MAX_ACTION_CHARS + 1);
  if (!action) issues.push(`${path}.action is required`);
  if (action.length > MAX_ACTION_CHARS) issues.push(`${path}.action must be <= ${MAX_ACTION_CHARS} characters`);
  if (/\b(?:Hard cut to|Cut\s+\d+)\b/i.test(action)) issues.push(`${path}.action must not contain Cut headers or Hard cut markers`);
  const cameraLanguage = hasPositivePattern(action, PLAN_CAMERA_LANGUAGE);
  if (cameraLanguage) issues.push(`${path}.action must not contain camera-mode language "${cameraLanguage}" (the renderer emits canonical camera wording)`);

  const rawBeats = record.microBeats;
  const microBeats: string[] = [];
  if (rawBeats !== undefined && !Array.isArray(rawBeats)) issues.push(`${path}.microBeats must be an array`);
  if (Array.isArray(rawBeats)) {
    if (rawBeats.length > MAX_MICRO_BEATS) issues.push(`${path}.microBeats may contain at most ${MAX_MICRO_BEATS} items`);
    for (const [beatIndex, beat] of rawBeats.slice(0, MAX_MICRO_BEATS).entries()) {
      const clean = cleanText(beat, MAX_MICRO_BEAT_CHARS + 1);
      if (!clean) continue;
      if (clean.length > MAX_MICRO_BEAT_CHARS) issues.push(`${path}.microBeats[${beatIndex}] must be <= ${MAX_MICRO_BEAT_CHARS} characters`);
      const beatCamera = hasPositivePattern(clean, PLAN_CAMERA_LANGUAGE);
      if (beatCamera) issues.push(`${path}.microBeats[${beatIndex}] must not contain camera-mode language "${beatCamera}"`);
      microBeats.push(clean);
    }
  }

  const hands = normalizeHands(record.hands, `${path}.hands`, issues);
  if (hands) {
    for (const [role, value] of Object.entries(hands)) {
      const cameraLanguage = hasPositivePattern(value, PLAN_CAMERA_LANGUAGE);
      if (cameraLanguage) issues.push(`${path}.hands.${role} must not contain camera-mode language "${cameraLanguage}"`);
    }
  }
  const handsText = `${hands?.left ?? ""} ${hands?.right ?? ""} ${action} ${microBeats.join(" ")}`;
  const mentionsLeftHand = /\bleft\s+(?:hand|palm|thumb|index|fingertip)/i.test(handsText);
  const mentionsRightHand = /\bright\s+(?:hand|palm|thumb|index|fingertip)/i.test(handsText);
  const mentionsBothHands = /\b(?:both hands|two hands|two-handed)\b/i.test(handsText);
  const twoHandRoles = Boolean(hands?.left && hands?.right) || mentionsBothHands || (mentionsLeftHand && mentionsRightHand);
  const twoActiveHandsInFirstPerson = pov === "FIRST_PERSON_POV" && twoHandRoles && !/\bphone\b/i.test(handsText);
  const productTwoHandsInFirstPerson = pov === "FIRST_PERSON_POV" && twoHandRoles;
  const normalizedPov: PromptPlanPov = productTwoHandsInFirstPerson && skillSlug === "higgsfield-ugc-product-local" ? "STATIC" : (pov ?? "STATIC");
  if (twoActiveHandsInFirstPerson && skillSlug !== "higgsfield-ugc-product-local") {
    issues.push(`${path} is FIRST_PERSON_POV and cannot assign both hands to product actions; one hand holds the off-frame phone`);
  }

  const productState = cleanText(record.productState, 241);
  if (productState.length > 240) issues.push(`${path}.productState must be <= 240 characters`);
  const props = Array.isArray(record.props)
    ? record.props.map((item) => cleanText(item, 121)).filter(Boolean).slice(0, 6)
    : [];
  for (const [propIndex, prop] of props.entries()) {
    if (prop.length > 120) issues.push(`${path}.props[${propIndex}] must be <= 120 characters`);
  }
  let spokenLineRaw = typeof record.spokenLine === "string" ? record.spokenLine.trim().slice(0, 801) : "";
  for (let strip = 0; strip < 2; strip += 1) {
    const wrapped = /^(["“”'‘’])([\s\S]*)\1$/u.exec(spokenLineRaw);
    if (!wrapped) break;
    spokenLineRaw = wrapped[2].trim();
  }
  if (spokenLineRaw.length > 800) issues.push(`${path}.spokenLine must be <= 800 characters`);
  let dialogueMode = normalizeDialogueMode(record.dialogueMode);
  if (spokenLineRaw && !dialogueMode) {
    if (skillSlug === "higgsfield-ugc-review-local") dialogueMode = "on_camera";
    else if (skillSlug === "higgsfield-ugc-try-on-local") dialogueMode = index === 3 || index === 5 ? "voiceover" : "on_camera";
    else if (skillSlug === "higgsfield-ugc-tutorial-local" || skillSlug === "higgsfield-ugc-unboxing-local") dialogueMode = "on_camera";
  }
  if (spokenLineRaw && dialogueMode === "silent") issues.push(`${path}.spokenLine cannot be combined with dialogueMode "silent"`);
  const expression = cleanText(record.expression, 261);
  if (expression.length > 260) issues.push(`${path}.expression must be <= 260 characters`);

  const stepNumberRaw = Number(record.stepNumber);
  const stepNumber = Number.isInteger(stepNumberRaw) && stepNumberRaw > 0 ? stepNumberRaw : undefined;
  const stepHeading = cleanText(record.stepHeading, 101);
  if (stepHeading.length > 100) issues.push(`${path}.stepHeading must be <= 100 characters`);
  const wardrobeRaw = typeof record.wardrobeState === "string" ? record.wardrobeState.trim().toLowerCase() : "";
  const wardrobeState = wardrobeRaw === "pre_wear" || wardrobeRaw === "pre-wear" ? "pre_wear" : wardrobeRaw === "wearing" ? "wearing" : undefined;
  const bagRaw = typeof record.bagState === "string" ? record.bagState.trim().toLowerCase() : "";
  const bagState = bagRaw === "present" ? "present" : bagRaw === "gone" ? "gone" : undefined;
  const macroDetail = record.macroDetail === true;
  const boxRaw = typeof record.boxState === "string" ? record.boxState.trim().toLowerCase() : "";
  const boxState = boxRaw === "sealed" || boxRaw === "opening" || boxRaw === "open" || boxRaw === "gone" ? boxRaw as "sealed" | "opening" | "open" | "gone" : undefined;
  const productVisible = typeof record.productVisible === "boolean" ? record.productVisible : undefined;

  return {
    framing,
    pov: normalizedPov,
    action,
    microBeats,
    ...(hands ? { hands } : {}),
    ...(productState ? { productState } : {}),
    ...(props.length ? { props } : {}),
    ...(spokenLineRaw ? { spokenLine: spokenLineRaw } : {}),
    ...(dialogueMode ? { dialogueMode } : {}),
    ...(expression ? { expression } : {}),
    ...(stepNumber ? { stepNumber } : {}),
    ...(stepHeading ? { stepHeading } : {}),
    ...(wardrobeState ? { wardrobeState } : {}),
    ...(bagState ? { bagState } : {}),
    ...(macroDetail ? { macroDetail } : {}),
    ...(boxState ? { boxState } : {}),
    ...(productVisible !== undefined ? { productVisible } : {}),
  };
}

const CHINESE_DIGITS: Record<string, number> = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9
};
const CHINESE_FACT_UNITS: Array<[string, string]> = [
  ["片剂", "tablet"], ["药片", "tablet"], ["胶囊", "tablet"], ["片", "tablet"], ["粒", "tablet"], ["颗", "tablet"],
  ["个月", "month"], ["星期", "week"], ["礼拜", "week"], ["周", "week"], ["月", "month"],
  ["天", "day"], ["日", "day"],
  ["厘米", "cm"], ["毫米", "mm"], ["毫升", "ml"], ["毫克", "mg"], ["克", "g"], ["英寸", "inch"], ["百分之", "percent"]
];

function chineseNumberToArabic(value: string): string | undefined {
  if (/^\d+(?:\.\d+)?$/.test(value)) return value;
  if (!/^[零〇一二两三四五六七八九十]+$/.test(value)) return undefined;
  if (value === "十") return "10";
  const tenIndex = value.indexOf("十");
  if (tenIndex >= 0) {
    const tensRaw = value.slice(0, tenIndex);
    const onesRaw = value.slice(tenIndex + 1);
    const tens = tensRaw ? CHINESE_DIGITS[tensRaw] : 1;
    const ones = onesRaw ? CHINESE_DIGITS[onesRaw] : 0;
    if (tens === undefined || ones === undefined) return undefined;
    return String(tens * 10 + ones);
  }
  const digits = Array.from(value, (char) => CHINESE_DIGITS[char]);
  if (digits.some((digit) => digit === undefined)) return undefined;
  return digits.join("");
}

function normalizeChineseFactTokens(text: string): string {
  const unitsPattern = CHINESE_FACT_UNITS.map(([unit]) => unit).join("|");
  const pattern = new RegExp(`(\\d+(?:\\.\\d+)?|[零〇一二两三四五六七八九十]+)\\s*(${unitsPattern})`, "g");
  return text.replace(pattern, (match, rawNumber: string, rawUnit: string) => {
    const number = chineseNumberToArabic(rawNumber);
    if (number === undefined) return match;
    const unit = CHINESE_FACT_UNITS.find(([zh]) => zh === rawUnit)?.[1];
    return unit ? `${number} ${unit}` : match;
  });
}

function normalizeFactTokens(text: string): string {
  return normalizeChineseFactTokens(text)
    .replace(new RegExp(CHINESE_COLOR_WORDS.map(([zh]) => zh).join("|"), "g"), (word) => CHINESE_COLOR_WORDS.find(([zh]) => zh === word)?.[1] ?? word)
    .toLowerCase()
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/g, (word) => NUMBER_WORDS[word] ?? word)
    .replace(/\b(tablets?|pills?|capsules?|days?|weeks?|months?|inches?|inch|grams?|gram)\b/g, (word) => {
      // Count/dose units are synonyms here: a source "2 pills" or "两片"
      // authorizes a plan's "2 tablets", and vice versa.
      if (word.startsWith("tablet") || word.startsWith("pill") || word.startsWith("capsule")) return "tablet";
      if (word.startsWith("day")) return "day";
      if (word.startsWith("week")) return "week";
      if (word.startsWith("month")) return "month";
      if (word.startsWith("inch")) return "inch";
      if (word.startsWith("gram")) return "g";
      return word;
    })
    .replace(/fl\.?\s*oz/g, "floz");
}

function canonicalFactQuantity(match: RegExpMatchArray): string {
  const amount = String(Number(match[1]));
  const unit = normalizeFactTokens(match[2]);
  return `${amount} ${unit}`;
}

function validatePlanFactLanguage(plan: PromptPlan, context: PromptPlanValidationContext, issues: string[]): void {
  const allowed = normalizeFactTokens([
    context.sourcePrompt,
    context.previousPrompt ?? "",
    context.productBrief?.title ?? "",
    context.productBrief?.description ?? "",
    ...(context.productBrief?.variants ?? []),
    context.productBrief?.price ? `${context.productBrief.price.amount} ${context.productBrief.price.currency ?? ""}` : ""
  ].join("\n"));
  const allowedQuantities = new Set(Array.from(allowed.matchAll(FACT_QUANTITY_PATTERN), (match) => canonicalFactQuantity(match)));
  const planText = [
    plan.summary,
    plan.staticDescription,
    plan.audio.script,
    ...(plan.audio.foley ?? []),
    ...plan.cuts.flatMap((cut) => [
      cut.action,
      ...cut.microBeats,
      cut.productState ?? "",
      cut.expression ?? "",
      cut.spokenLine ?? "",
      ...(cut.props ?? [])
    ])
  ].join("\n");
  const normalizedPlanText = normalizeFactTokens(planText);
  for (const match of normalizedPlanText.matchAll(FACT_QUANTITY_PATTERN)) {
    const token = match[0].replace(/\s+/g, " ").trim().toLowerCase();
    const canonical = canonicalFactQuantity(match);
    if (allowedQuantities.has(canonical)) continue;
    issues.push(`unconfirmed product quantity/measurement "${token}"; only use facts from sourcePrompt or productBrief (omit unknown facts)`);
  }
  const allowedColors = new Set(Array.from(allowed.matchAll(new RegExp(`\\b${COLOR_WORD}\\b`, "gi")), (match) => match[0].toLowerCase()));
  for (const match of planText.matchAll(PLAN_COLOR_FACT_PATTERN)) {
    const colorMatch = new RegExp(`\\b${COLOR_WORD}\\b`, "i").exec(match[0]);
    if (!colorMatch) continue;
    const color = colorMatch[0].toLowerCase();
    if (!allowedColors.has(color)) {
      issues.push(`unconfirmed product color "${match[0].trim()}"; do not invent label/product colors, refer to the product as shown in @imgN or use confirmed facts`);
    }
  }
}

function normalizeComparison(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]+/g, " ").trim();
}

function validatePlanQuotedProse(plan: PromptPlan, issues: string[]): void {
  const quoted = /["“”][^"“”\n]{2,400}["“”]/;
  const check = (label: string, value: string | undefined) => {
    if (value && quoted.test(value)) issues.push(`${label} must not contain quoted dialogue or quoted strings; put spoken dialogue only in spokenLine and keep visual fields unquoted`);
  };
  check("plan.summary", plan.summary);
  check("plan.staticDescription", plan.staticDescription);
  for (const [index, cut] of plan.cuts.entries()) {
    check(`plan.cuts[${index}].action`, cut.action);
    for (const [beatIndex, beat] of cut.microBeats.entries()) check(`plan.cuts[${index}].microBeats[${beatIndex}]`, beat);
    check(`plan.cuts[${index}].hands.left`, cut.hands?.left);
    check(`plan.cuts[${index}].hands.right`, cut.hands?.right);
    check(`plan.cuts[${index}].productState`, cut.productState);
    check(`plan.cuts[${index}].expression`, cut.expression);
    for (const [propIndex, prop] of (cut.props ?? []).entries()) check(`plan.cuts[${index}].props[${propIndex}]`, prop);
  }
}

function validatePlanRepetition(plan: PromptPlan, issues: string[]): void {
  const seenActions = new Map<string, number>();
  const seenLines = new Map<string, number>();
  const seenBeats = new Map<string, number>();
  const seenExpressions = new Map<string, number>();
  for (const [index, cut] of plan.cuts.entries()) {
    const actionKey = normalizeComparison(cut.action);
    if (actionKey.length >= 20) {
      const previous = seenActions.get(actionKey);
      if (previous !== undefined) issues.push(`plan.cuts[${index}].action repeats plan.cuts[${previous}].action; every cut needs a distinct visual beat`);
      else seenActions.set(actionKey, index);
    }
    if (cut.expression) {
      const expressionKey = normalizeComparison(cut.expression);
      if (expressionKey.length >= 45) {
        const previous = seenExpressions.get(expressionKey);
        if (previous !== undefined) issues.push(`plan.cuts[${index}].expression repeats a long sentence from plan.cuts[${previous}]; vary the performance beat`);
        else seenExpressions.set(expressionKey, index);
      }
    }
    if (cut.spokenLine) {
      const lineKey = normalizeComparison(cut.spokenLine);
      if (lineKey.length >= 8) {
        const previous = seenLines.get(lineKey);
        if (previous !== undefined) issues.push(`plan.cuts[${index}].spokenLine repeats plan.cuts[${previous}].spokenLine; every spoken line must be unique`);
        else seenLines.set(lineKey, index);
      }
    }
    for (const beat of cut.microBeats) {
      const beatKey = normalizeComparison(beat);
      if (beatKey.length < 45) continue;
      const previous = seenBeats.get(beatKey);
      if (previous !== undefined) issues.push(`plan.cuts[${index}].microBeats repeats a long sentence from plan.cuts[${previous}]; vary the micro-beats`);
      else seenBeats.set(beatKey, index);
    }
  }
}

function normalizeReferenceRoles(
  raw: unknown,
  context: PromptPlanValidationContext,
  issues: string[]
): PromptPlanReferenceRoles | undefined {
  if (raw === undefined || raw === null) {
    if (context.referenceCount > 1) {
      issues.push("plan.referenceRoles is required when multiple reference images are attached; map every @imgN token to its role (actor | product-hero | product-label | product-detail | product-scene | facts-only | supporting-product)");
    }
    return undefined;
  }
  if (typeof raw !== "object" || Array.isArray(raw)) {
    issues.push("plan.referenceRoles must be an object mapping each @imgN token to its role");
    return undefined;
  }
  const roles: PromptPlanReferenceRoles = {};
  for (const [rawToken, rawRole] of Object.entries(raw as Record<string, unknown>)) {
    const tokenMatch = /^@img(\d{1,2})$/i.exec(rawToken.trim());
    if (!tokenMatch) {
      issues.push(`plan.referenceRoles key "${rawToken}" must be a unified @imgN token`);
      continue;
    }
    const index = Number(tokenMatch[1]);
    if (!Number.isInteger(index) || index < 1 || index > context.referenceCount) {
      issues.push(`plan.referenceRoles ${rawToken} is out of range (only ${context.referenceCount} reference image(s) are attached)`);
      continue;
    }
    const rawRoleText = typeof rawRole === "string" ? rawRole.trim().toLowerCase().replace(/[\s_]+/g, "-") : "";
    const role = PROMPT_PLAN_REFERENCE_ROLE_ALIASES[rawRoleText];
    if (!role || !PROMPT_PLAN_REFERENCE_ROLES.has(role)) {
      issues.push(`plan.referenceRoles ${rawToken} has invalid role "${String(rawRole)}"; use actor | product-hero | product-label | product-detail | product-scene | facts-only | supporting-product`);
      continue;
    }
    const inputRole = context.referenceRoles?.[index - 1];
    if (inputRole === "actor" && role !== "actor") {
      issues.push(`plan.referenceRoles @img${index} must be actor because that uploaded reference is the actor/presenter portrait`);
      continue;
    }
    if (inputRole === "product" && role === "actor") {
      issues.push(`plan.referenceRoles @img${index} cannot be actor because that uploaded reference is a product image`);
      continue;
    }
    roles[`@img${index}`] = role;
  }
  if (context.referenceCount > 1) {
    for (let index = 1; index <= context.referenceCount; index += 1) {
      const token = `@img${index}`;
      if (!roles[token]) {
        issues.push(`plan.referenceRoles is missing ${token}; declare the role of every attached reference image (actor | product-hero | product-label | product-detail | product-scene | facts-only | supporting-product)`);
      }
    }
  }
  return Object.keys(roles).length ? roles : undefined;
}

function validatePlanReferences(plan: PromptPlan, context: PromptPlanValidationContext, issues: string[]): void {
  const planText = [
    plan.summary,
    plan.staticDescription,
    plan.audio.script,
    ...(plan.audio.foley ?? []),
    ...plan.cuts.flatMap((cut) => [
      cut.action,
      ...cut.microBeats,
      cut.productState ?? "",
      cut.expression ?? "",
      cut.spokenLine ?? "",
      ...(cut.props ?? []),
      cut.hands?.left ?? "",
      cut.hands?.right ?? ""
    ])
  ].join("\n");
  if (/@act\d{1,3}\b/i.test(planText)) issues.push("legacy @actN reference tokens are not allowed; use unified @imgN tokens");
  const usedIndexes = new Set<number>();
  for (const match of planText.matchAll(/@img(\d{1,2})\b/gi)) {
    const index = Number(match[1]);
    if (!Number.isInteger(index) || index < 1 || index > context.referenceCount) {
      issues.push(`reference ${match[0]} is out of range (only ${context.referenceCount} reference image(s) are attached)`);
    } else {
      usedIndexes.add(index);
    }
  }
  const productIndexes = Array.from({ length: context.referenceCount }, (_, index) => index + 1)
    .filter((index) => (context.referenceRoles?.[index - 1] ?? "product") !== "actor");
  if (productIndexes.length > 1) {
    for (const index of productIndexes) {
      if (!usedIndexes.has(index)) {
        issues.push(`product reference @img${index} is attached but never referenced in the plan; use every uploaded product photo token at least once (primary product as hero, supplementary photos for details, label/tablet/package appearance or confirmed facts)`);
      }
    }
  }
}

function validateSkillSpecificPlan(plan: PromptPlan, context: PromptPlanValidationContext, issues: string[]): void {
  const slug = context.skillSlug;
  const cuts = plan.cuts;
  const cutCountText = `${cuts.length}`;
  const expected = context.template.cutCount;
  if (expected !== null && cuts.length !== expected) {
    issues.push(`plan.cuts must have exactly ${expected} cuts for ${slug}; found ${cutCountText}`);
  }
  if (expected === null) {
    const min = context.template.minCuts ?? 1;
    const max = context.template.maxCuts ?? 99;
    if (cuts.length < min || cuts.length > max) issues.push(`plan.cuts must have ${min}-${max} blocks for ${slug}; found ${cutCountText}`);
  }
  for (const [index, cut] of cuts.entries()) {
    if (!context.template.cameraPovs.includes(cut.pov)) {
      issues.push(`plan.cuts[${index}].pov "${cut.pov}" is not valid for ${slug}; allowed: ${context.template.cameraPovs.join(", ")}`);
    }
  }

  if (slug === "higgsfield-ugc-product-local") {
    if (cuts[0] && cuts[0].pov !== "STATIC") issues.push("Cut 1 of Product is the locked-off PRODUCT-INTRO and must use pov STATIC");
    if (cuts[0]?.hands) issues.push("Cut 1 of Product must not show hands or active product interaction");
    if (cuts[3] && cuts[3].pov !== "STATIC") issues.push("Cut 4 of Product is the settled PRODUCT-RESULT and must use pov STATIC");
    if (!plan.audio.script.trim()) issues.push("Product plan requires audio.script (off-screen voiceover) or spoken lines on the cuts");
  }

  if (slug === "higgsfield-ugc-review-local") {
    for (const [index, cut] of cuts.entries()) {
      if (cut.spokenLine && !cut.dialogueMode) issues.push(`plan.cuts[${index}].dialogueMode is required when spokenLine is present`);
      if (cut.dialogueMode === "on_camera" && !cut.spokenLine) issues.push(`plan.cuts[${index}].spokenLine is required for on_camera dialogue`);
    }
    const speakingCuts = cuts.filter((cut) => cut.spokenLine).length;
    const minSpeaking = Math.min(cuts.length - 1, context.durationSeconds >= 25 ? 5 : 4);
    if (speakingCuts < minSpeaking) issues.push(`Review requires at least ${minSpeaking} speaking cuts; found ${speakingCuts}`);
    if (cuts.some((cut) => cut.dialogueMode === "silent" && cut.spokenLine)) issues.push("Review cut cannot have spokenLine with dialogueMode silent");
  }

  if (slug === "higgsfield-ugc-try-on-local") {
    if (cuts[0]?.wardrobeState !== "pre_wear" || cuts[0]?.bagState !== "present") {
      issues.push("Try-on Cut 1 must be wardrobeState=pre_wear with bagState=present (pre-wear outfit + plain kraft bag, product not worn)");
    }
    for (const [index, cut] of cuts.entries()) {
      if (index >= 1) {
        if (cut.wardrobeState !== "wearing") issues.push(`Try-on Cut ${index + 1} must be wardrobeState=wearing`);
        if (cut.bagState !== "gone") issues.push(`Try-on Cut ${index + 1} must be bagState=gone`);
      }
      const isMacro = index === 3 || index === 5;
      if (isMacro) {
        if (!cut.macroDetail) issues.push(`Try-on Cut ${index + 1} must set macroDetail=true (hand-free garment macro)`);
        if (cut.hands) issues.push(`Try-on Cut ${index + 1} is a hand-free macro and must not assign hands`);
        if (cut.dialogueMode !== "voiceover" || !cut.spokenLine) issues.push(`Try-on Cut ${index + 1} must use dialogueMode=voiceover with spokenLine`);
      } else {
        if (cut.macroDetail) issues.push(`Try-on Cut ${index + 1} is not a macro cut; macroDetail must be false`);
        if (cut.dialogueMode !== "on_camera" || !cut.spokenLine) issues.push(`Try-on Cut ${index + 1} must use dialogueMode=on_camera with spokenLine`);
      }
    }
    if (plan.register && !["NATURAL", "HYPED", "CALM"].includes(plan.register)) issues.push("plan.register must be NATURAL, HYPED, or CALM");
  }

  if (slug === "higgsfield-ugc-tutorial-local") {
    if (!plan.captionStyle?.trim()) issues.push("Tutorial plan requires captionStyle for the baked Step captions");
    for (const [index, cut] of cuts.entries()) {
      if (cut.stepNumber !== index + 1) issues.push(`Tutorial plan.cuts[${index}].stepNumber must be ${index + 1}`);
      if (!cut.stepHeading) issues.push(`Tutorial plan.cuts[${index}].stepHeading is required`);
    }
    if (!plan.audio.script.trim()) issues.push("Tutorial plan requires audio.script");
  }

  if (slug === "higgsfield-ugc-unboxing-local") {
    if (cuts[0] && (cuts[0].boxState !== "sealed" || cuts[0].productVisible !== false)) {
      issues.push("Unboxing Cut 1 must have boxState=sealed and productVisible=false");
    }
    if (cuts[1] && (cuts[1].productVisible !== true || (cuts[1].boxState !== "opening" && cuts[1].boxState !== "open"))) {
      issues.push("Unboxing Cut 2 must reveal the product with boxState=opening or open and productVisible=true");
    }
    for (const index of [2, 3]) {
      const cut = cuts[index];
      if (cut && (cut.boxState !== "gone" || cut.productVisible !== true)) {
        issues.push(`Unboxing Cut ${index + 1} must have boxState=gone and productVisible=true`);
      }
    }
    if (!plan.audio.script.trim()) issues.push("Unboxing plan requires audio.script");
  }

  if (slug === "higgsfield-ugc-website-local") {
    if (!plan.subject?.trim()) issues.push("Website plan requires subject (creator identity/wardrobe)");
    if (!cuts[0] || !cuts[0].action.trim()) issues.push("Website plan requires cuts[0].action");
    if (!plan.staticDescription.trim()) issues.push("Website plan requires staticDescription (setting)");
    if (!plan.audio.script.trim()) issues.push("Website plan requires audio.script (spoken line)");
    const forbidden = [plan.summary, plan.staticDescription, ...cuts.flatMap((cut) => [cut.action, ...cut.microBeats, cut.spokenLine ?? ""])].join("\n");
    if (/\b(?:Hard cut to|Cut\s+\d+)\b/i.test(forbidden)) issues.push("Website plan must be a single continuous shot without Cut headers or Hard cut markers");
  }

  if (slug === "higgsfield-brand-film-local") {
    if (!plan.light.trim()) issues.push("Brand-film plan requires light (primary light source/direction)");
    if (!cuts.length) issues.push("Brand-film plan requires time blocks");
    for (const [index, cut] of cuts.entries()) {
      if (!cut.action.trim()) issues.push(`Brand-film block ${index + 1} requires action`);
    }
    if (!plan.audio.script.trim() && !plan.audio.foley?.length) {
      issues.push("Brand-film plan requires audio.script or audio.foley for ambience");
    }
  }
}

export function validatePromptSkillPlan(raw: unknown, context: PromptPlanValidationContext): PromptPlan {
  const issues: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new PromptSkillPlanError(["plan must be a JSON object"]);
  }
  const record = raw as Record<string, unknown>;
  const skillSlug = cleanText(record.skillSlug, 100) || context.skillSlug;
  if (skillSlug !== context.skillSlug) issues.push(`plan.skillSlug must be "${context.skillSlug}"`);
  const subject = cleanText(record.subject, 501);
  const light = cleanText(record.light, 501);
  const summary = cleanText(record.summary, 801);
  const staticDescription = cleanText(record.staticDescription, 1401);
  const captionStyle = cleanText(record.captionStyle, 161);
  if (subject.length > 500) issues.push("plan.subject must be <= 500 characters");
  if (light.length > 500) issues.push("plan.light must be <= 500 characters");
  if (summary.length > 800) issues.push("plan.summary must be <= 800 characters");
  if (staticDescription.length > 1400) issues.push("plan.staticDescription must be <= 1400 characters");
  if (captionStyle.length > 160) issues.push("plan.captionStyle must be <= 160 characters");
  const register = normalizeRegister(record.register);
  if (!summary) issues.push("plan.summary is required");
  if (!light) issues.push("plan.light is required");
  if (!staticDescription) issues.push("plan.staticDescription is required");

  const rawCuts = record.cuts;
  const cuts: PromptPlanCut[] = [];
  if (!Array.isArray(rawCuts) || !rawCuts.length) {
    issues.push("plan.cuts must be a non-empty array");
  } else {
    const maxCutCount = context.template.cutCount ?? (context.template.maxCuts ?? 12);
    for (const [index, cut] of rawCuts.slice(0, maxCutCount + 2).entries()) {
      cuts.push(normalizeCut(cut, index, context.skillSlug, issues));
    }
  }

  const rawAudio = record.audio;
  if (!rawAudio || typeof rawAudio !== "object" || Array.isArray(rawAudio)) {
    issues.push("plan.audio must be an object");
  }
  const audioRecord = rawAudio && typeof rawAudio === "object" && !Array.isArray(rawAudio) ? rawAudio as Record<string, unknown> : {};
  const speaker = normalizeSpeaker(audioRecord.speaker) ?? (context.skillSlug === "higgsfield-ugc-website-local" ? "she" : null);
  if (!speaker && context.skillSlug !== "higgsfield-brand-film-local") issues.push("plan.audio.speaker must be she or he");
  let script = typeof audioRecord.script === "string" ? audioRecord.script.trim().slice(0, 4001) : "";
  if (script.length > 4000) issues.push("plan.audio.script must be <= 4000 characters");
  const delivery = cleanText(audioRecord.delivery, 501);
  if (delivery.length > 500) issues.push("plan.audio.delivery must be <= 500 characters");
  const foley = Array.isArray(audioRecord.foley) ? audioRecord.foley.map((item) => cleanText(item, 241)).filter(Boolean).slice(0, 8) : [];
  for (const [foleyIndex, item] of foley.entries()) {
    if (item.length > 240) issues.push(`plan.audio.foley[${foleyIndex}] must be <= 240 characters`);
  }
  const music = typeof audioRecord.music === "string" ? cleanText(audioRecord.music, 241) : null;
  if (music && music.length > 240) issues.push("plan.audio.music must be <= 240 characters");
  const normalizedMusic = music && !/^(?:none|no music|off)$/i.test(music) ? music : null;
  if (!script && context.skillSlug === "higgsfield-ugc-product-local") {
    script = cuts.map((cut) => cut.spokenLine?.trim()).filter(Boolean).join(" ").slice(0, 4000);
  }
  const scriptRequired = ["higgsfield-ugc-product-local", "higgsfield-ugc-tutorial-local", "higgsfield-ugc-unboxing-local", "higgsfield-ugc-website-local"].includes(context.skillSlug);
  if (scriptRequired && !script) issues.push(`plan.audio.script is required for ${context.skillSlug}`);

  const negative = Array.isArray(record.negative)
    ? record.negative.map((item) => cleanText(item, 301)).filter(Boolean).slice(0, 8)
    : [];
  for (const [negativeIndex, item] of negative.entries()) {
    if (item.length > 300) issues.push(`plan.negative[${negativeIndex}] must be <= 300 characters`);
  }
  const referenceRoles = normalizeReferenceRoles(record.referenceRoles, context, issues);

  const plan: PromptPlan = {
    skillSlug,
    ...(subject ? { subject } : {}),
    light,
    ...(register ? { register } : {}),
    ...(captionStyle ? { captionStyle } : {}),
    summary,
    cuts,
    staticDescription,
    audio: {
      speaker: speaker ?? "she",
      ...(delivery ? { delivery } : {}),
      script,
      ...(foley.length ? { foley } : {}),
      music: normalizedMusic,
    },
    ...(referenceRoles ? { referenceRoles } : {}),
    ...(negative.length ? { negative } : {}),
  };

  validateSkillSpecificPlan(plan, context, issues);
  validatePlanRepetition(plan, issues);
  validatePlanQuotedProse(plan, issues);
  validatePlanReferences(plan, context, issues);
  validatePlanFactLanguage(plan, context, issues);
  const dialogueText = (
    context.template.usesPerCutDialogue
      ? plan.cuts.map((cut) => cut.spokenLine ?? "")
      : [plan.audio.script, ...plan.cuts.map((cut) => cut.spokenLine ?? "")]
  ).join("\n");
  const requiredDialogues = context.requiredDialogues ?? sourceQuotedLines(context.sourcePrompt);
  for (const required of requiredDialogues) {
    if (!required.trim() || dialogueText.includes(required.trim())) continue;
    issues.push(`missing quoted source dialogue (must appear verbatim): "${required.trim().slice(0, 220)}"`);
  }
  if (issues.length) throw new PromptSkillPlanError(Array.from(new Set(issues)).slice(0, 20));
  return plan;
}

/** Compact machine-readable plan schema shown to the model in the user payload. */
export function buildStructuredPlanFormat(template: PromptSkillTemplate): Record<string, unknown> {
  const baseCutFields = [
    "framing (string, e.g. MEDIUM-WIDE / MEDIUM / MACRO / FULL-BODY)",
    "pov (STATIC | SELFIE | FIRST_PERSON_POV | MACRO)",
    "action (one primary beat, <= 520 chars)",
    "microBeats (array of 0-3 short concrete ambient/kinetic details, <= 180 chars each)",
    "hands ({left?: string, right?: string})",
    "productState (string, optional)",
    "props (string[], optional)",
    "expression (string, optional)"
  ];
  const skillSpecificCutFields: Record<string, string[]> = {
    "higgsfield-ugc-product-local": ["Do not add spokenLine to Product cuts; voiceover belongs in audio.script."],
    "higgsfield-ugc-review-local": ["dialogueMode: on_camera | voiceover | silent", "spokenLine: exact quoted line for every speaking cut (required; 7 spoken + 1 silent recommended for 15s)"],
    "higgsfield-ugc-try-on-local": ["wardrobeState: pre_wear | wearing", "bagState: present | gone", "macroDetail: boolean", "dialogueMode: on_camera | voiceover", "spokenLine: exact quoted line (required for every cut; Cuts 4 & 6 are macroDetail=true + voiceover)"],
    "higgsfield-ugc-tutorial-local": ["stepNumber: 1-4", "stepHeading: short caption heading", "spokenLine optional; put the full spoken script in audio.script"],
    "higgsfield-ugc-unboxing-local": ["boxState: sealed | opening | open | gone", "productVisible: boolean"],
    "higgsfield-ugc-website-local": ["single cut only; no Cut/Hard cut language; audio.script is the verbatim spoken line"],
    "higgsfield-brand-film-local": ["2-8 time blocks; each block has action/microBeats/hands; no Cut headers or Hard cut markers"]
  };
  return {
    task: "Return strict JSON only: {\"plan\": PLAN, \"suggestions\": [{\"label\":\"...\",\"feedback\":\"...\"}]}. Do NOT return optimizedPrompt, variants, titles or summaries; the platform renders the final prompt from PLAN using this skill's native template.",
    skillSlug: template.skillSlug,
    renderer: template.renderer,
    cuts: template.cutCount === null ? `${template.minCuts ?? 1}-${template.maxCuts ?? 99} blocks` : template.cutCount,
    allowedPovs: template.cameraPovs,
    timelinePolicy: template.timeline === "preflight" ? "Do NOT output start/end times or Hard cut markers; the platform inserts this skill's native cut timeline and markers." : template.timeline === "single" ? "Single continuous shot; do NOT output Cut headers or Hard cut markers." : "Ordered time blocks only; the platform divides the requested duration across them and renders time codes.",
    planShape: {
      skillSlug: "must equal the selected skill slug",
      subject: "string (website only; optional elsewhere)",
      light: "string (light source and direction)",
      register: "NATURAL | HYPED | CALM (optional; review/try-on/unboxing)",
      captionStyle: "string (tutorial only)",
      summary: "one-sentence native Narrative Summary",
      referenceRoles: "REQUIRED when reference images are attached: object mapping every @imgN token to its actual image purpose from inspecting the attached images — actor | product-hero | product-label | product-detail | product-scene | facts-only | supporting-product. product-hero = primary front product/hero photo; product-label = label/packaging/print detail; product-detail = tablet/part/close-up detail; product-scene = usage environment; facts-only = infographic/marketing facts image (use facts only, never copy its layout); actor = person portrait (only when the style allows an on-camera presenter); ambiguous = supporting-product.",
      cuts: [{ fields: [...baseCutFields, ...(skillSpecificCutFields[template.skillSlug] ?? [])] }],
      staticDescription: "string (setting, props, light direction; for brand-film, setting/lighting context)",
      audio: {
        speaker: "she | he",
        delivery: "string (optional tone/voice description)",
        script: "string (voiceover/spoken script; required for Product, Tutorial, Unboxing and Website; Review/Try-on use per-cut spokenLine and may repeat the full script here; Brand Film may leave empty when using ambience)",
        foley: "string[] (optional subtle natural sounds)",
        music: "string | null (null = no music)"
      },
      negative: "string[] (optional extra risk-specific negatives; keep short)"
    },
    hardRules: [
      "Camera wording is rendered canonically from cuts[].pov: never write camera movement, handheld, shake, wobble, drift, or 'frozen frame' inside action/microBeats/hands.",
      "Each cut has one primary action and at most 3 short microBeats; never write '5+ micro-beats' boilerplate.",
      "Use only product facts from sourcePrompt/productBrief. Never invent label colors, packaging colors, tablet/pill colors, counts, measurements, sizes, dosage, timeframe or prices; if unknown, say 'as shown in @imgN' or omit.",
      "Inspect every attached reference image once and declare its purpose in referenceRoles. Use each @imgN consistently with that declared purpose across all cuts, props and staticDescription: never describe a label-reference token as tablet appearance or a tablet-detail token as the bottle hero. Every uploaded product photo token must appear at least once.",
      "Treat facts-only / infographic references as factual and product-appearance reference only: never copy their infographic layouts, icons, checkmarks, badges or promotional copy into the video frame.",
      "Never invent phone/glass/tablet/box/cap states beyond the plan fields; removed caps/packaging stay gone unless explicitly tracked in a structured field.",
      "Copy every quoted source dialogue verbatim, word-for-word, without splitting, translating or rephrasing it unless feedback explicitly asks to change it; keep @imgN tokens synchronized with references.",
      ...(template.usesPerCutDialogue ? ["Every review/try-on speaking cut needs spokenLine and dialogueMode; the renderer repeats the exact quoted line inline and in Audio."] : [])
    ]
  };
}
