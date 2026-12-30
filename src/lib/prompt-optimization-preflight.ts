import type { ReviewBriefPayload } from "@/lib/prompt-review-brief";

/**
 * Compact, deterministic preflight plan injected into the optimizer's user
 * payload. It gives the model a concrete Cut skeleton and the performance /
 * dialogue / continuity rules that are hardest to recover after a one-pass
 * generation (especially for Review/Try-on/Tutorial/Unboxing styles).
 *
 * This is deliberately a plain data contract: no extra model call, no change
 * to the selected full skill file.
 */

export type PromptOptimizationPreflight = {
  skillSlug: string;
  durationSeconds: number;
  expectedCutCount: number;
  expectedHardCuts: number;
  lockedTimeline: Array<{ cut: number; start: number; end: number; seconds: number }>;
  performanceRules: string[];
  dialogueRules: string[];
  continuityRules: string[];
};

const CUT_RATIOS: Record<string, number[]> = {
  "higgsfield-ugc-product-local": [2.5, 4.5, 4, 4],
  "higgsfield-ugc-review-local": [0.9, 0.85, 1.1, 1.4, 1.0, 0.9, 0.9, 0.95],
  "higgsfield-ugc-try-on-local": [1.9, 2.3, 1.9, 1.4, 1.9, 1.4, 2.3, 1.9],
  "higgsfield-ugc-tutorial-local": [3.5, 4, 4, 3.5],
  "higgsfield-ugc-unboxing-local": [3.5, 4.5, 3, 4],
};

// Review Cuts with an explicit on-camera use/eating beat: give Cut 4 enough
// time for tablet->mouth->water->swallow instead of squeezing it into ~2.7s.
const REVIEW_CONSUMPTION_RATIOS = [0.8, 0.75, 1.15, 2.15, 0.9, 0.7, 0.75, 0.8];

const COMMON_CONTINUITY: string[] = [
  "Use exactly ONE product instance in every Cut; never duplicate the bottle/garment/shoe/packaging.",
  "Each Cut has ONE primary product interaction at most. Name both hands' roles; park the idle hand. Total simultaneous visible hand roles never exceed 2; SELFIE cuts have only one free hand (the other is the off-frame camera grip).",
  "Track every handheld prop across all Cuts. Never switch a tablet/accessory from left to right hand without an explicit pick-up/place, and never let an introduced prop vanish; put it down or keep it visible before the final Cut.",
  "Once a cap/lid is removed, it disappears for the rest of the clip; never place it down, re-attach or re-introduce it.",
  "Use only label, packaging, color, size and material facts explicitly present in sourcePrompt/productBrief. Never invent or change a label color (for example, do not call a white/teal label 'blue').",
  "Match description detail to framing: a tight close-up or MACRO may include only what that frame can actually see; do not require eyes/shoulders/body reaction inside a product-only tight frame.",
  "Keep every Cut time span contiguous, ordered, >= 0.5s, and totaling exactly durationSeconds; place 'Hard cut to.' between every adjacent Cut and never after the final Cut.",
  "Physical action completion & common-sense continuity: every shown action must visibly reach its normal real-world result within the Cuts — eating/drinking/tablet must leave the hand, enter the mouth, close the mouth, swallow/sip and leave the hand empty; applying must transfer to the target; pouring must change source and target levels; opening/closing, cutting, wiping, placing, throwing away and body actions must show their real result. Never stop at a half-action like 'lifts the tablet to her mouth' or leave an item stuck in hand; if time is short, split the action across adjacent Cuts or simplify. A later appearance of a consumed/applied/placed item needs an explicit new dispensing/serving/applying action. Static Description must match the final state and object count.",
  "Object source path: never let an item appear from a sealed/closed container without a visible opening/dispensing action. If a tablet/food/item is pre-placed, state clearly it was already out before recording and keep the container closed; if taken from the container, show the opening/dispensing action and keep the removed cap/lid out of frame afterward.",
];

const PRODUCT_FACTS_DIALOGUE: string[] = [
  "Do not add efficacy, dosage, weight-loss, medical, price, discount, shipping, ranking, review or guarantee claims that are not confirmed facts.",
  "Do not repeatedly recite label text or use generic AI-tell praise; keep claims and label wording grounded in the product reference.",
];

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function buildTimeline(ratios: number[], durationSeconds: number) {
  const total = ratios.reduce((sum, value) => sum + value, 0);
  const boundaries: number[] = [0];
  let cumulative = 0;
  for (let index = 0; index < ratios.length - 1; index += 1) {
    cumulative += ratios[index];
    const boundary = Math.min(durationSeconds, round1((durationSeconds * cumulative) / total));
    const previous = boundaries[boundaries.length - 1] ?? 0;
    boundaries.push(boundary > previous ? boundary : Math.min(durationSeconds, round1(previous + 0.1)));
  }
  boundaries.push(durationSeconds);
  // Ensure strict monotonicity if a very short duration was supplied.
  for (let index = 1; index < boundaries.length; index += 1) {
    if (boundaries[index] <= boundaries[index - 1]) boundaries[index] = round1(boundaries[index - 1] + 0.1);
  }
  boundaries[boundaries.length - 1] = durationSeconds;
  return ratios.map((_, index) => ({
    cut: index + 1,
    start: boundaries[index],
    end: boundaries[index + 1],
    seconds: round1(boundaries[index + 1] - boundaries[index]),
  }));
}

/**
 * Build the preflight contract for the selected full skill. Returns null for
 * built-in / unknown styles where no native local cut skeleton applies.
 */
export function buildPromptOptimizationPreflight(skillSlug: string | undefined, durationSeconds: number, reviewBrief?: ReviewBriefPayload): PromptOptimizationPreflight | null {
  if (!skillSlug?.startsWith("higgsfield-")) return null;

  const ratios = skillSlug === "higgsfield-ugc-review-local" && reviewBrief?.usage?.mode === "shown"
    ? REVIEW_CONSUMPTION_RATIOS
    : CUT_RATIOS[skillSlug];
  const timeline = ratios ? buildTimeline(ratios, durationSeconds) : [];
  const performanceRules: string[] = [];
  const dialogueRules: string[] = [];
  const continuityRules = [...COMMON_CONTINUITY];
  const expectedCutCount = timeline.length;
  const expectedHardCuts = Math.max(0, expectedCutCount - 1);

  if (skillSlug === "higgsfield-ugc-product-local") {
    performanceRules.push(
      "Product is the hero in every Cut. Cut 1 is a still product introduction with no active demo or hands; Cut 2/3 are two clearly different active demonstrations; Cut 4 is a visibly different result/hero composition.",
      "Auxiliary person is cropped/hands-only or background partial; mouth closed and no on-camera dialogue. Use 2-5 concrete micro-beats per Cut (light, steam, texture, weight, small hand movement).",
      "Voiceover is off-screen; keep one clear narrative arc across the four Cuts and a clean final product hold.",
    );
    dialogueRules.push(
      "15s English voiceover about 30-35 words across four short sentences (28-35 per the full Product skill); natural spoken pace, no label-reading list.",
      "Match each spoken sentence to its Cut duration; do not cram long lines into the 2.5s intro.",
      ...PRODUCT_FACTS_DIALOGUE,
    );
  } else if (skillSlug === "higgsfield-ugc-review-local") {
    performanceRules.push(
      "One fixed on-camera creator from @img1: same face, hair, hands and ordinary clothing; body/appearance state changes only when the brief explicitly requests a before/after result.",
      "Natural, restrained performance: at most ONE small purposeful gesture or expression per Cut; allow neutral/relaxed faces, pauses and looking at the product or slightly away. Never choreograph every Cut with laughs, eyebrow flashes, eye-rolls, head tilts, shrugs, nose wrinkles, conspiratorial grins or 'recovered/re-found composure'.",
      "Do not force a playful/improv beat or a changing expression in every Cut. Real UGC can be ordinary, unpolished and calm.",
      "Every Cut opens with motion in its first clause; Cut 1 frame one is already mid-action (0.1s hook law).",
      "Keep hands/tablet/product/glass state continuous across hard cuts; every physical action must finish with its observable result (consumption: item enters mouth, mouth closes, swallow/sip, empty hand; applying/pouring/opening/placing/cleaning: visible transfer or state change). If an action cannot fit, split it across adjacent Cuts.",
      "Avoid AI-ad staging: no beige showroom apartment, no perfect symmetry or spotless counter, no constant perfect smile/eye contact, no influencer glam or glossy lighting; use lived-in everyday spaces, ordinary props, available window light, natural skin texture and phone-camera framing.",
    );
    dialogueRules.push(
      "Each speaking Cut puts its exact quoted line inside Dynamic Description and repeats the same line in the Audio line; leave one 1-2s silent/detail beat when appropriate.",
      "15s English total about 30-40 words and 30s about 60-75 words. Per speaking Cut keep roughly 1.5-2.5 words/second; Cut 1 gets a short hook of about 5-8 words; never cram a long sentence into a short Cut.",
      "First spoken word is the hook; no greetings or warm-up words. Use natural contractions, short/varied sentences and plain conversational phrasing — not an ad script. No symmetrical punchline in every Cut; avoid AI-ad phrases such as 'Then watch this simple routine', 'It's built around...', 'game-changer', 'elevate', 'unlock', 'transform', 'Tap the link below and check...' and repeated label recitation.",
      "Allow ordinary spoken imperfections: a brief aside, self-correction, natural pause or plain CTA like 'link's below' when it fits.",
      "No repeated sentence, claim, label fact or selling point across Cuts; no AI-tell phrases or generic praise.",
      "End with a natural, brief CTA that fits the last Cut's word budget.",
      ...PRODUCT_FACTS_DIALOGUE,
    );
  } else if (skillSlug === "higgsfield-ugc-try-on-local") {
    performanceRules.push(
      "Same creator and product outfit continuity across all 8 Cuts. Cut 1 shows the pre-wear outfit with a plain kraft bag and the product NOT worn; Cut 2 onward is already wearing the product with the bag gone.",
      "Never describe changing clothes on camera; change is implied by the Cut 1→2 hard cut. Cuts 4 and 6 are hand-free fabric/detail macros and must not touch or stretch the garment.",
      "Use 2-3 concrete micro-behaviors per Cut and changing expressions; match on-camera performance to the selected register.",
    );
    dialogueRules.push(
      "On-camera dialogue/lip-sync on Cuts 1,2,3,5,7,8; Cuts 4/6 are silent on camera with layered voiceover; keep one unique line per speaking Cut and no repeated phrases.",
      "Match each line to its Cut duration (roughly 1.5-2.8 words/sec); Cut 1 opens mid-motion with a hook, no greeting.",
      ...PRODUCT_FACTS_DIALOGUE,
    );
  } else if (skillSlug === "higgsfield-ugc-tutorial-local") {
    performanceRules.push(
      "Four chronological steps: Cut 1 setup/start, Cut 2 first key action, Cut 3 continue/complete action, Cut 4 visible result and clean close.",
      "Each Cut contains ONE completable primary action with continuous product/hand state; no step reordering or invented extra steps.",
      "Keep the baked step caption \"Step N — Heading\" visible and stable in every Cut; use 2-3 micro-behaviors and evolving expressions.",
    );
    dialogueRules.push(
      "One spoken instruction per step (about 15s total 30-40 English words, natural pace); if this is the final board, keep any CTA brief and inside Cut 4's time.",
      ...PRODUCT_FACTS_DIALOGUE,
    );
  } else if (skillSlug === "higgsfield-ugc-unboxing-local") {
    performanceRules.push(
      "Cut 1 sealed package is the focus and the product stays hidden; Cut 2 reveal; Cut 3 product focus with packaging gone; Cut 4 only person + product, packaging never returns.",
      "Use 2-3 concrete micro-behaviors per Cut and evolving expressions; first frame and first word are already in motion.",
    );
    dialogueRules.push(
      "One unique conversational line per Cut; Cut 1 first word is already a hook, no greeting; 15s total about 30-40 words at natural pace.",
      ...PRODUCT_FACTS_DIALOGUE,
    );
  } else if (skillSlug === "higgsfield-ugc-website-local") {
    dialogueRules.push(
      "Single-shot host presentation: no Cut headers, no 'Hard cut to.' language. Host speaks to camera; only real uploaded screenshots may appear via post-production and no UI is invented.",
      "Keep the host's performance and screen references consistent; use confirmed product facts only.",
    );
    performanceRules.push("Single continuous host shot; no cut markers or multi-Cut skeleton.");
  } else if (skillSlug === "higgsfield-brand-film-local") {
    performanceRules.push(
      "Use the Brand Film time-block template rather than UGC Cut headers; cover the full requested duration with explicit subject/action/camera/prop/lighting/physics/audio fields.",
      "Keep product, light direction, camera logic and prop state continuous between blocks; every transition must have a reason.",
    );
  } else {
    performanceRules.push("Follow the selected full operation skill internally while preserving the base style's flow, facts, duration, aspect ratio and voice rules.");
  }

  return {
    skillSlug,
    durationSeconds,
    expectedCutCount,
    expectedHardCuts,
    lockedTimeline: timeline,
    performanceRules,
    dialogueRules,
    continuityRules,
  };
}
