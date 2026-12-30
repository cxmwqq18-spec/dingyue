/**
 * Deterministic hard-rule checks for the complete local Higgsfield skills.
 *
 * The optimizer now injects the full SKILL.md + references/craft.md, but model
 * output is still probabilistic. These checks enforce the highest-risk hard
 * rules that can be verified from text without a second model call. The
 * semantic critic remains a separate layer.
 */

export type PromptSkillViolation = {
  ruleId: string;
  severity: "high" | "medium";
  candidate?: number;
  cut?: number;
  excerpt?: string;
  message: string;
  fix: string;
};

export type PromptSkillContractContext = {
  skillSlug?: string;
  durationSeconds: number;
  sourcePrompt: string;
  previousPrompt?: string;
  referenceDisplay?: "facts-only" | "show-exact-cards";
  productBrief?: {
    title?: string;
    description?: string;
    price?: { amount: string; currency?: string };
    variants?: string[];
  };
};

type ParsedCut = {
  number: number;
  start: number;
  end: number;
  text: string;
};

const CUT_HEADER_PATTERN = /^\s*Cut\s+(\d+)\s*\(\s*(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)\s*s\s*\)/gim;

const SKILL_CUT_RULES: Record<string, { min: number; max: number; hardCutMode: "exact" | "optional-one" }> = {
  "higgsfield-ugc-product-local": { min: 4, max: 4, hardCutMode: "exact" },
  "higgsfield-ugc-review-local": { min: 8, max: 8, hardCutMode: "exact" },
  "higgsfield-ugc-try-on-local": { min: 8, max: 8, hardCutMode: "optional-one" },
  "higgsfield-ugc-tutorial-local": { min: 4, max: 4, hardCutMode: "optional-one" },
  "higgsfield-ugc-unboxing-local": { min: 4, max: 4, hardCutMode: "exact" },
};

const STATIC_CAMERA_FORBIDDEN = /\b(?:handheld|micro[- ]?shake|shake|shakes|shaking|wobble|wobbles|wobbling|breathing wobble)\b|\b(?:camera|frame)\b[^.]{0,30}\b(?:drift|drifts|drifting|sway|sways|swaying|wobble|wobbles|wobbling|shake|shakes|shaking|move|moves|moving|movement)\b/i;

const NEGATION_PATTERN = /\b(?:avoid|avoids|avoiding|without|never|not|no|none|nor|cannot|can't|can’t|won't|won’t|do not|don't|don’t|dont|exclude|refuse|prohibit|forbid|prevent)\b|避免|不要|禁止|不得|不出现|不写|不做|无|别/i;

const CLAIM_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /\b(?:clinically proven|doctor[- ]approved|fda[- ]approved|guarantee|guarantees|guaranteed|certified|award[- ]winning|best[- ]selling|waterproof|cures?|cured|treats?|treatment|detox(?:es|ing)?|weight[- ]loss|melt(?:s|ing)? fat|burn(?:s|ing)? fat|slimming|appetite|energy|immune(?:ty)? boost|anti[- ]?aging|wrinkle[- ]?free|pain relief|recommended by|endorsed by|dosage|dose|milligrams?|\b\d+\s*mg\b)\b/i,
    label: "health/efficacy claim",
  },
  { pattern: /\b(?:price|costs?)\b/i, label: "price claim" },
  { pattern: /\b(?:discount|sale price|limited[- ]time offer|free[- ]shipping|buy now|#1|number one)\b/i, label: "offer/ranking claim" },
  { pattern: /临床(?:验证|证明)|包治|根治|治愈|保证|获奖|最低价|免费送|买一送一|限时优惠|剂量|减肥|燃脂|排毒|治疗|食欲|能量|增强免疫/i, label: "健康/功效声明" },
];

function extractDynamicDescription(prompt: string): string {
  const match = /Dynamic Description\s*:([\s\S]*?)(?=\n\s*Static Description\s*:|$)/i.exec(prompt);
  return match?.[1] ?? prompt;
}

function parseCuts(dynamic: string): ParsedCut[] {
  const headers = Array.from(dynamic.matchAll(CUT_HEADER_PATTERN));
  return headers.map((match, index) => {
    const startIndex = match.index ?? 0;
    const endIndex = headers[index + 1]?.index ?? dynamic.length;
    return {
      number: Number(match[1]),
      start: Number(match[2]),
      end: Number(match[3]),
      text: dynamic.slice(startIndex, endIndex).trim(),
    };
  });
}

function clauseBefore(text: string, index: number): string {
  const prefix = text.slice(0, index);
  return prefix.split(/[.!?;。\n]/).pop() ?? prefix;
}

function isNegatedAt(text: string, index: number): boolean {
  return NEGATION_PATTERN.test(clauseBefore(text, index));
}

function positiveMatches(text: string, pattern: RegExp): RegExpExecArray[] {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const globalPattern = new RegExp(pattern.source, flags);
  return Array.from(text.matchAll(globalPattern)).filter((match) => !isNegatedAt(text, match.index ?? 0)) as RegExpExecArray[];
}

function excerpt(value: string, index = 0, radius = 90): string {
  const start = Math.max(0, index - 25);
  return value.slice(start, Math.min(value.length, index + radius)).replace(/\s+/g, " ").trim();
}

function validateCutContract(prompt: string, context: PromptSkillContractContext, violations: PromptSkillViolation[]): ParsedCut[] {
  const slug = context.skillSlug ?? "";
  const rule = SKILL_CUT_RULES[slug];
  if (!rule) return [];

  const dynamic = extractDynamicDescription(prompt);
  const cuts = parseCuts(dynamic);
  if (cuts.length === 0) {
    violations.push({
      ruleId: "cut_structure_missing",
      severity: "high",
      message: `${slug} requires ${rule.min} explicitly time-coded Cut headers.`,
      fix: `Rewrite Dynamic Description with ${rule.min} sequential Cut headers in the skill's native format.`,
    });
    return cuts;
  }
  const maxCuts = slug === "higgsfield-ugc-product-local" && context.durationSeconds > 15 ? 8 : rule.max;
  if (cuts.length < rule.min || cuts.length > maxCuts) {
    violations.push({
      ruleId: "cut_count_violation",
      severity: "high",
      cut: cuts.length,
      message: `${slug} requires ${rule.min}${maxCuts > rule.min ? `-${maxCuts}` : ""} Cuts; found ${cuts.length}.`,
      fix: `Use exactly ${rule.min} Cuts with the skill's required beat roles and timing${maxCuts > rule.min ? ` (or up to ${maxCuts} for a longer clip)` : ""}.`,
    });
  }
  const first = cuts[0];
  if (first.start > 0.05) {
    violations.push({
      ruleId: "timeline_start_violation",
      severity: "high",
      cut: first.number,
      excerpt: first.text.slice(0, 100),
      message: `Timeline starts at ${first.start}s instead of 0s.`,
      fix: "Start Cut 1 at 0s and make all Cut spans contiguous.",
    });
  }
  for (let i = 0; i < cuts.length; i += 1) {
    const cut = cuts[i];
    if (cut.end <= cut.start || cut.end - cut.start < 0.45) {
      violations.push({
        ruleId: "cut_too_short",
        severity: "high",
        cut: cut.number,
        excerpt: `Cut ${cut.number} (${cut.start}-${cut.end}s)`,
        message: `Cut ${cut.number} is shorter than the 0.5s minimum.`,
        fix: "Give every Cut at least 0.5 seconds and keep the total equal to the requested duration.",
      });
    }
    if (i > 0) {
      const previous = cuts[i - 1];
      if (Math.abs(cut.start - previous.end) > 0.15) {
        violations.push({
          ruleId: "timeline_gap_or_overlap",
          severity: "high",
          cut: cut.number,
          excerpt: `Cut ${previous.number} ends ${previous.end}s; Cut ${cut.number} starts ${cut.start}s`,
          message: `Timeline is not contiguous between Cut ${previous.number} and Cut ${cut.number}.`,
          fix: "Make each Cut's start equal the previous Cut's end with no gaps or overlaps.",
        });
      }
    }
  }
  const last = cuts[cuts.length - 1];
  if (Math.abs(last.end - context.durationSeconds) > 0.25) {
    violations.push({
      ruleId: "timeline_end_violation",
      severity: "high",
      cut: last.number,
      excerpt: `Last Cut ends at ${last.end}s`,
      message: `Timeline ends at ${last.end}s instead of the requested ${context.durationSeconds}s.`,
      fix: `Make the final Cut end at exactly ${context.durationSeconds}s and keep earlier spans contiguous.`,
    });
  }
  const hardCuts = (dynamic.match(/\bHard cut to\./gi) ?? []).length;
  const expectedHardCuts = Math.max(0, cuts.length - 1);
  const validHardCuts = rule.hardCutMode === "optional-one"
    ? hardCuts === expectedHardCuts || hardCuts === expectedHardCuts - 1
    : hardCuts === expectedHardCuts;
  if (!validHardCuts) {
    violations.push({
      ruleId: "hard_cut_marker_violation",
      severity: "high",
      message: `${slug} expects ${expectedHardCuts} "Hard cut to." markers between Cuts; found ${hardCuts}.`,
      fix: `Place "Hard cut to." after every Cut except the last (${expectedHardCuts} markers${rule.hardCutMode === "optional-one" ? ", or one fewer when the skill permits a set-down/pick-up transition" : ""}).`,
    });
  }
  return cuts;
}

function validateWebsiteSingleShot(prompt: string, context: PromptSkillContractContext, violations: PromptSkillViolation[]): void {
  if (context.skillSlug !== "higgsfield-ugc-website-local") return;
  if (positiveMatches(prompt, /\bCut\s*\d+\b|\bHard cut to\.?/i).length) {
    violations.push({
      ruleId: "website_single_shot_violation",
      severity: "high",
      message: "Website Demo is a single-shot template and must not contain Cut headers or Hard cut markers.",
      fix: "Rewrite as the single-shot website template with its native fields and no Cut/Hard cut language.",
    });
  }
}

function countHandRoles(cutText: string): { left: boolean; right: boolean; both: boolean } {
  const left = /\b(?:her|his|the operator's|the creator's)?\s*left\s+(?:hand|palm|thumb|index|fingertip)/i.test(cutText);
  const right = /\b(?:her|his|the operator's|the creator's)?\s*right\s+(?:hand|palm|thumb|index|fingertip)/i.test(cutText);
  const both = /\b(?:both hands|two hands|two-handed)\b/i.test(cutText);
  return { left, right, both };
}

function validatePovAndHands(prompt: string, cuts: ParsedCut[], context: PromptSkillContractContext, violations: PromptSkillViolation[]): void {
  const slug = context.skillSlug ?? "";
  const isProduct = slug === "higgsfield-ugc-product-local";
  if (!isProduct) return;

  for (const cut of cuts) {
    const text = cut.text;
    const isFirstPerson = /\bFIRST-PERSON-POV\b|\bfirst-person POV\b|\bhandheld\b[^.\n]{0,45}\bPOV\b/i.test(text);
    const isStatic = /\bSTATIC\b|\blocked[- ]off\b/i.test(text) && !/\bhandheld\b/i.test(text);
    if (isFirstPerson) {
      const hands = countHandRoles(text);
      const parkedOtherHand = /\b(?:other|second)\s+hand\b[^.]{0,40}\b(?:off[- ]frame|out of frame|holds? (?:the )?phone|on (?:the )?phone)\b/i.test(text);
      if (hands.both || (hands.left && hands.right && !parkedOtherHand)) {
        violations.push({
          ruleId: "pov_hand_count_violation",
          severity: "high",
          cut: cut.number,
          excerpt: excerpt(text, Math.max(0, text.search(/left hand|right hand|both hands|two hands/i))),
          message: `Cut ${cut.number} is FIRST-PERSON-POV but shows two active hands; first-person POV has one visible hand because the other holds the phone off-frame.`,
          fix: `Rewrite Cut ${cut.number} as a STATIC cropped-hands shot if two hands are required, or keep FIRST-PERSON-POV and use only one visible hand while parking the other off-frame.`,
        });
      }
      const selfReference = /\b(?:her|his|the operator's|the creator's)\s+(?:shoulder|shoulders|hair|face|head|back|torso|chest|body)\b/i.exec(text);
      if (selfReference && !isNegatedAt(text, selfReference.index ?? 0)) {
        violations.push({
          ruleId: "pov_self_reference_violation",
          severity: "high",
          cut: cut.number,
          excerpt: excerpt(text, selfReference.index),
          message: `Cut ${cut.number} is FIRST-PERSON-POV but describes the operator's own shoulder/hair/face/body as a background subject.`,
          fix: "Remove the operator's own body/face/hair from a first-person POV shot, or change the POV to STATIC/SELFIE where the person is actually visible.",
        });
      }
    }
    if (isStatic) {
      const forbidden = STATIC_CAMERA_FORBIDDEN.exec(text);
      if (forbidden && !isNegatedAt(text, forbidden.index ?? 0)) {
        violations.push({
          ruleId: "static_camera_leak",
          severity: "high",
          cut: cut.number,
          excerpt: excerpt(text, forbidden.index),
          message: `Cut ${cut.number} is STATIC locked-off but contains camera-motion word "${forbidden[0]}".`,
          fix: "Keep STATIC/MACRO descriptions completely frozen: remove handheld/shake/drift/wobble/sway and keep only in-frame object/light motion.",
        });
      }
    }
  }
}

function validateCapLidRule(cuts: ParsedCut[], context: PromptSkillContractContext, violations: PromptSkillViolation[]): void {
  const slug = context.skillSlug ?? "";
  if (slug !== "higgsfield-ugc-product-local" && slug !== "higgsfield-ugc-tutorial-local") return;
  const capSetDownOrReturn = /\b(?:sets?|setting|lays?|placing|places?|puts?|putting|drops?)\s+(?:the\s+)?(?:cap|lid)\b|\b(?:cap|lid)\s+(?:returns?|reappears?|is back|back on)\b|\b(?:screw|screws|screwing|twist|twists|twisting|replace|replaces|reattach|reattaching|re-?cap)\b[^.]{0,35}\b(?:cap|lid)\b[^.]{0,20}\b(?:back|on|onto)\b|\b(?:cap|lid)\s+back\b/i;
  for (const cut of cuts) {
    const match = capSetDownOrReturn.exec(cut.text);
    if (!match) continue;
    if (isNegatedAt(cut.text, match.index ?? 0)) continue;
    violations.push({
      ruleId: "cap_lid_rule_violation",
      severity: "high",
      cut: cut.number,
      excerpt: excerpt(cut.text, match.index),
      message: `Cut ${cut.number} describes placing, retaining or reattaching a cap/lid; the skill requires the cap to disappear after removal and allows only one opening + one usage action per Cut.`,
      fix: `Remove the cap set-down/re-attachment from Cut ${cut.number}; after removal the cap ceases to exist, and each Cut may contain only one opening + one usage action.`,
    });
  }
}

function actionGroups(text: string): string[] {
  // Props are staging context, not actions: "Props: glass of water" must not
  // count as a water-pouring interaction and push a two-action Cut over budget.
  const actionText = text.replace(/\bProps:[^.\n]*\.?/gi, " ");
  const groups: Array<[string, RegExp]> = [
    ["opening", /\b(?:unscrew|uncap|twist[^.]{0,25}(?:cap|lid)|remove[^.]{0,20}(?:cap|lid)|lift[^.]{0,20}(?:cap|lid)|open(?:s|ing)? the (?:bottle|cap|jar|tube|container)|cap (?:comes|twists|lifts) off)\b/i],
    ["dispensing", /\b(?:tablet|pill|capsule|powder|liquid|cream|serum|product|contents?)\b[^.]{0,35}\b(?:slides?|pours?|drops?|dispenses?|comes? out|sprays?|squeezes?)\b|\b(?:tilt|tilts|tip|tips|pour|pours|squeeze|squeezes|press|presses|pump|pumps|spray|sprays)\b[^.]{0,30}\b(?:tablet|pill|liquid|cream|serum|container|bottle)\b/i],
    ["recap", /\b(?:screw|screws|screwing|twist|twists|put|puts|replace|replaces)\b[^.]{0,25}\b(?:cap|lid)\b[^.]{0,15}\b(?:back|on|onto)\b|\b(?:cap|lid)\b[^.]{0,15}\b(?:back on)\b/i],
    ["label_pointer", /\b(?:tap|taps|point|points|trace|traces)\b[^.]{0,30}\b(?:label|wordmark|line|text|logo)\b/i],
    ["tablet_manipulation", /\b(?:rotate|rotates|turn|turns|roll|rolls|nudge|nudges)\b[^.]{0,30}\b(?:tablet|pill|capsule)\b|\b(?:tablet|pill|capsule)\b[^.]{0,30}\b(?:rotate|rotates|turn|turns|roll|rolls|nudge|nudges)\b/i],
    ["glass_water", /\b(?:lift|lifts|raise|raises|pick|picks|set|sets|put|puts|nudge|nudges)\b[^.]{0,25}\b(?:glass|water)\b/i],
    ["cap_tap", /\b(?:tap|taps|double[- ]tap|double[- ]taps)\b[^.]{0,20}\b(?:cap|lid)\b/i],
  ];
  return groups.filter(([, pattern]) => {
    const match = pattern.exec(actionText);
    return Boolean(match && !isNegatedAt(actionText, match.index ?? 0));
  }).map(([name]) => name);
}

function validateActionBudget(cuts: ParsedCut[], context: PromptSkillContractContext, violations: PromptSkillViolation[]): void {
  const slug = context.skillSlug ?? "";
  if (slug !== "higgsfield-ugc-product-local" && slug !== "higgsfield-ugc-tutorial-local") return;
  for (const cut of cuts) {
    const groups = actionGroups(cut.text);
    if (groups.length >= 3) {
      violations.push({
        ruleId: "action_overload",
        severity: "high",
        cut: cut.number,
        excerpt: groups.join(", "),
        message: `Cut ${cut.number} piles ${groups.length} distinct product action groups (${groups.join(", ")}) into one short Cut.`,
        fix: `Reduce Cut ${cut.number} to one primary product action plus light micro-beats; move other actions to another Cut or remove them.`,
      });
    }
  }
}

function validatePropContinuity(cuts: ParsedCut[], context: PromptSkillContractContext, violations: PromptSkillViolation[]): void {
  if (context.skillSlug !== "higgsfield-ugc-product-local") return;
  const activeTablet = /\b(?:tablet|pill|capsule)\b/i;
  const heldTablet = /\b(?:holds?|holding|held|in (?:her|his)?\s*(?:left|right)?\s*palm|between (?:her|his)?\s*thumb|slides? out|open palm|palm)\b/i;
  for (let i = 0; i < cuts.length - 1; i += 1) {
    const current = cuts[i];
    const currentObjectText = current.text.replace(/\btablet\s+graphic\b/gi, "");
    if (!activeTablet.test(currentObjectText) || !heldTablet.test(currentObjectText)) continue;
    const next = cuts[i + 1];
    const nextObjectText = next.text.replace(/\btablet\s+graphic\b/gi, "");
    if (!activeTablet.test(nextObjectText)) {
      violations.push({
        ruleId: "prop_continuity_gap",
        severity: "high",
        cut: current.number,
        excerpt: excerpt(current.text, current.text.search(activeTablet)),
        message: `Cut ${current.number} leaves a tablet/pill held in hand, but the next Cut never accounts for where it went.`,
        fix: `Show the tablet being placed/returned/removed before the end of Cut ${current.number}, or explicitly carry it into Cut ${next.number}.`,
      });
    }
  }
}

const EXACT_CARD_DISPLAY_PATTERN = /\b(?:@img\d+[^.\n]{0,120}\b(?:card|image|overlay)\b|\b(?:static|exact|unmodified|uploaded|reference|infographic)\s+(?:card|image|overlay)s?\b)/i;
const EXACT_CARD_FULL_VISIBILITY = /\b(?:full[- ]screen|full[- ]frame|full[- ]width|edge[- ]to[- ]edge|all four corners|four corners|whole and uncropped|fully visible|entire card|complete card|unobstructed|unoccluded)\b/i;
const EXACT_CARD_NO_OVERLAP = /\b(?:zero|no|without|never|not)\b[^.!?\n]{0,180}\b(?:overlap(?:s|ping)?|occlud\w*|cover(?:s|ing|ed)?|obstruct\w*)\b|\b(?:non[- ]?overlapping|overlap[- ]free|unobstructed)\b/i;
const CARD_PIP_PATTERN = /\bpicture[- ]in[- ]picture\b|\bPIP\b/i;
const CARD_PRESENTER_CORNER_PATTERN = /\b(?:creator|presenter|host|actor|speaker|she|he|her|his)\b[^.!?\n]{0,160}\b(?:bottom[- ]right|lower[- ]right)\b|\b(?:bottom[- ]right|lower[- ]right)\b[^.!?\n]{0,160}\b(?:creator|presenter|host|actor|inset|panel)\b/i;
const CARD_PRESENTER_INSET_PATTERN = /\b(?:presenter|creator|host|actor)\b[^.!?\n]{0,100}\binset\b|\binset\b[^.!?\n]{0,100}\b(?:presenter|creator|host|actor)\b/i;
const CARD_PRESENTER_SCALE_GUARD = /\b\d{1,2}\s*%\s*(?:of\s+)?(?:the\s+)?(?:frame\s*)?(?:width|height)\b|\b(?:max(?:imum)?|at most|no (?:wider|taller|more) than)\b[^.!?\n]{0,100}\b\d{1,2}\s*%/i;
const CARD_APPEARANCE_GUARD = /\b(?:original\s+(?:background|color|colour|palette)|preserve[^.!?\n]{0,80}(?:background|color|colour|palette)|no\s+(?:recolor|re-colour|tint|color grade|colour grade|grade|grain|blur|relight)|flat\s+(?:digital\s+)?(?:colors?|colours?|background))\b/i;

/**
 * Exact/reference cards must be readable, not hidden under a presenter PIP.
 * The preferred layout is a full-screen/full-frame card with any bottom-right
 * presenter inset confined to a clearly reserved clear area below the card;
 * if there is no such area, use a stacked split-screen or voiceover only.
 */
function validateReferenceCardLayout(prompt: string, cuts: ParsedCut[], context: PromptSkillContractContext, violations: PromptSkillViolation[]): void {
  const explicitExactCards = context.referenceDisplay === "show-exact-cards";
  const mentionsCard = explicitExactCards || EXACT_CARD_DISPLAY_PATTERN.test(prompt);
  if (!mentionsCard) return;
  const cardDisplay = explicitExactCards || /\b(?:@img\d+[^.\n]{0,120}\b(?:static card|card|image shown|shown whole|uncropped)|(?:static|exact|unmodified|uploaded|reference|infographic)\s+(?:static\s+)?card)/i.test(prompt);
  if (!cardDisplay) return;
  const pip = positiveMatches(prompt, CARD_PIP_PATTERN)[0];
  const presenterCorner = positiveMatches(prompt, CARD_PRESENTER_CORNER_PATTERN)[0];
  const presenterInset = positiveMatches(prompt, CARD_PRESENTER_INSET_PATTERN)[0];
  const fullVisibility = EXACT_CARD_FULL_VISIBILITY.test(prompt);
  const noOverlap = EXACT_CARD_NO_OVERLAP.test(prompt);
  const hasProblem = Boolean(pip) || Boolean(presenterCorner && !noOverlap) || !fullVisibility;
  if (hasProblem) {
    const offendingCut = cuts.find((cut) => positiveMatches(cut.text, CARD_PIP_PATTERN).length > 0 || positiveMatches(cut.text, CARD_PRESENTER_CORNER_PATTERN).length > 0);
    const evidenceText = offendingCut?.text ?? prompt;
    const evidenceMatch = positiveMatches(evidenceText, CARD_PIP_PATTERN)[0] ?? positiveMatches(evidenceText, CARD_PRESENTER_CORNER_PATTERN)[0];
    violations.push({
      ruleId: "reference_card_occluded",
      severity: "high",
      ...(offendingCut ? { cut: offendingCut.number } : {}),
      excerpt: evidenceMatch ? excerpt(evidenceText, evidenceMatch.index) : excerpt(prompt, 0),
      message: "Exact/reference card layout is unsafe: the card must be fully visible, but picture-in-picture overlay, a bottom-right presenter without a no-overlap guard, or missing full-frame visibility wording can cover its text and corners.",
      fix: "Build a full-frame exact-card canvas: maximize the card with its original aspect ratio, whole and uncropped, all four corners, every text line and bottom disclaimer fully visible; use full-frame display when no presenter is shown. Never use bottom-right picture-in-picture over the card and never let the presenter, face, hair, shoulders, hands, captions or UI cover any part of it. A bottom-right presenter inset is allowed only below the card's actual bottom edge in a reserved clear safe area with zero overlap, maximum 24% frame width, maximum 28% frame height, 4% margin, at least 8% frame-height gap; if no clear safe area exists, use stacked split-screen or full-frame card with voiceover only. State the full layout once in the first card Cut, use a short 'same full-frame exact-card zero-overlap layout' phrase later, and keep prohibitions once in Avoid.",
    });
  }
  if (presenterInset && !CARD_PRESENTER_SCALE_GUARD.test(prompt)) {
    violations.push({
      ruleId: "reference_card_presenter_scale",
      severity: "high",
      excerpt: excerpt(prompt, presenterInset.index),
      message: "Exact/reference card prompt places a presenter inset but does not quantify its maximum size/safe area, so the presenter can still become too large or crowd the card.",
      fix: "Constrain the presenter inset inside the reserved bottom-right safe area below the card: maximum 24% frame width, maximum 28% frame height, anchored bottom-right with 4% margin, at least 8% frame-height clear gap below the card, zero overlap, fixed size/position across card Cuts.",
    });
  }
  if (!CARD_APPEARANCE_GUARD.test(prompt)) {
    violations.push({
      ruleId: "reference_card_appearance",
      severity: "high",
      excerpt: excerpt(prompt, 0),
      message: "Exact/reference card prompt does not explicitly protect the card's original background/colors from tint, recolor, color grading, grain, blur or relight.",
      fix: "Preserve the exact original card background color/gradient and colors with no tint, recolor, color grade, grain, blur, relight, border or shadow; for a landscape card extend only the card's own original background to frame edges with no kitchen/live background around it. Keep the UGC iPhone natural-window-light/grain look only on live-action footage and presenter inset, exempting exact cards.",
    });
  }
}

function validateCutOneNoDemo(cuts: ParsedCut[], context: PromptSkillContractContext, violations: PromptSkillViolation[]): void {
  if (context.skillSlug !== "higgsfield-ugc-product-local") return;
  const first = cuts.find((cut) => cut.number === 1);
  if (!first) return;
  // "Cut 1 opens on the product" / "the frame opens on..." is framing language,
  // not a product demonstration. Only flag an active open/demo action on the
  // product itself.
  const demo = /\b(?:unscrew(?:s|ing)?|uncap(?:s|ping)?|pour(?:s|ing)?|squeeze(?:s|zing)?|spray(?:s|ing)?|press(?:es|ing)?|tap(?:s|ping)?|twist(?:s|ing)?|open(?:s|ing)?\s+(?:the\s+)?(?:bottle|jar|tube|container|cap|lid|box|package|carton|product)\b|(?:bottle|jar|tube|container|cap|lid|box|package|carton|product)\s+open(?:s|ing)?\b|demonstrat(?:e|es|ing)|hands?\s+(?:enter(?:s|ing)?|wrap(?:s|ping)?|lift(?:s|ing)?|hold(?:s|ing)?)|fingers?\s+(?:wrap(?:s|ping)?|lift(?:s|ing)?|tap(?:s|ping)?))\b/i.exec(first.text);
  if (demo && !isNegatedAt(first.text, demo.index ?? 0)) {
    violations.push({
      ruleId: "intro_cut_demo_violation",
      severity: "high",
      cut: 1,
      excerpt: excerpt(first.text, demo.index),
      message: "Cut 1 (PRODUCT-INTRO) must be a static introduction and must not contain active product demonstration.",
      fix: "Remove active product actions/hands from Cut 1; keep only product placement and ambient light/environment micro-beats.",
    });
  }
}

function confirmedFactText(context: PromptSkillContractContext): string {
  if (context.productBrief) {
    return [
      context.productBrief.title,
      context.productBrief.description,
      ...(context.productBrief.variants ?? []),
      context.productBrief.price ? `${context.productBrief.price.currency ?? ""} ${context.productBrief.price.amount}` : "",
    ].filter(Boolean).join("\n").toLowerCase();
  }
  return [context.sourcePrompt, context.previousPrompt].filter(Boolean).join("\n").toLowerCase();
}

function validateClaimLedger(prompt: string, context: PromptSkillContractContext, violations: PromptSkillViolation[]): void {
  const facts = confirmedFactText(context);
  const previous = context.previousPrompt?.toLowerCase() ?? "";
  const seenTokens = new Set<string>();
  for (const { pattern, label } of CLAIM_PATTERNS) {
    for (const match of positiveMatches(prompt, pattern)) {
      const token = match[0].toLowerCase();
      if (seenTokens.has(token)) continue;
      seenTokens.add(token);
      const inFacts = facts.includes(token);
      const inPrevious = previous.includes(token);
      const priceAllowed = label === "price claim" && context.productBrief?.price;
      if (inFacts || inPrevious || priceAllowed) continue;
      violations.push({
        ruleId: "unverified_claim",
        severity: "high",
        excerpt: excerpt(prompt, match.index),
        message: `Unconfirmed ${label} "${match[0]}" is not present in ${context.productBrief ? "the confirmed product brief" : "the user's source prompt"} or previous validated prompt.`,
        fix: `Remove "${match[0]}" or replace it with neutral confirmed wording; never add a new ${label} without confirmed product facts.`,
      });
    }
  }
}

export function validatePromptSkillContract(prompt: string, context: PromptSkillContractContext): PromptSkillViolation[] {
  const violations: PromptSkillViolation[] = [];
  if (!context.skillSlug?.startsWith("higgsfield-")) return violations;

  const cuts = validateCutContract(prompt, context, violations);
  validateWebsiteSingleShot(prompt, context, violations);
  validatePovAndHands(prompt, cuts, context, violations);
  validateCapLidRule(cuts, context, violations);
  validateActionBudget(cuts, context, violations);
  validatePropContinuity(cuts, context, violations);
  validateReferenceCardLayout(prompt, cuts, context, violations);
  validateCutOneNoDemo(cuts, context, violations);
  validateClaimLedger(prompt, context, violations);
  return violations;
}

export function formatSkillContractViolations(violations: PromptSkillViolation[]): string {
  const high = violations.filter((violation) => violation.severity === "high");
  return high.map((violation, index) => {
    const candidate = violation.candidate ? ` Candidate ${violation.candidate}` : "";
    const location = violation.cut ? ` Cut ${violation.cut}` : "";
    const quote = violation.excerpt ? ` Evidence: "${violation.excerpt}".` : "";
    return `${index + 1}. [${violation.ruleId}]${candidate}${location}: ${violation.message}${quote} Fix: ${violation.fix}`;
  }).join("\n");
}
