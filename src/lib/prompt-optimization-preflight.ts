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
  "higgsfield-ugc-review-local": [1, 1, 1, 1, 1, 1, 1, 1],
  "higgsfield-ugc-try-on-local": [1.9, 2.3, 1.9, 1.4, 1.9, 1.4, 2.3, 1.9],
  "higgsfield-ugc-tutorial-local": [3.5, 4, 4, 3.5],
  "higgsfield-ugc-unboxing-local": [3.5, 4.5, 3, 4],
};

const COMMON_CONTINUITY: string[] = [
  "Use exactly ONE product instance in every Cut; never duplicate the bottle/garment/shoe/packaging.",
  "Each Cut has ONE primary product interaction at most. Name both hands' roles; park the idle hand. Total simultaneous visible hand roles never exceed 2; SELFIE cuts have only one free hand (the other is the off-frame camera grip).",
  "Track every handheld prop across all Cuts. Never switch a tablet/accessory from left to right hand without an explicit pick-up/place, and never let an introduced prop vanish; put it down or keep it visible before the final Cut.",
  "Once a cap/lid is removed, it disappears for the rest of the clip; never place it down, re-attach or re-introduce it.",
  "Use only label, packaging, color, size and material facts explicitly present in sourcePrompt/productBrief. Never invent or change a label color (for example, do not call a white/teal label 'blue').",
  "Match description detail to framing: a tight close-up or MACRO may include only what that frame can actually see; do not require eyes/shoulders/body reaction inside a product-only tight frame.",
  "Keep every Cut time span contiguous, ordered, >= 0.5s, and totaling exactly durationSeconds; place 'Hard cut to.' between every adjacent Cut and never after the final Cut.",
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
export function buildPromptOptimizationPreflight(skillSlug: string | undefined, durationSeconds: number): PromptOptimizationPreflight | null {
  if (!skillSlug?.startsWith("higgsfield-")) return null;

  const ratios = CUT_RATIOS[skillSlug];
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
      "One fixed on-camera creator from the reference: same face, hair, clothing, hands and voice in every Cut.",
      "Write 2-3 concrete micro-behaviors and one changing expression per Cut; never repeat the same expression and never settle for generic 'smiles/looks at the camera'.",
      "Include at least ONE natural unguarded micro-beat (self-correction, recovered eye-flick, post-laugh settle or quick re-found composure) and ONE brief playful/improv beat.",
      "Every Cut opens with motion in its first clause; Cut 1 frame one is already mid-action (0.1s hook law).",
      "Keep the creator's hands/tablet/product state continuous across hard cuts; do not show an unexplained hand swap or a product/tablet disappearing.",
    );
    dialogueRules.push(
      "Each speaking Cut puts its exact quoted line inside Dynamic Description and repeats the same line in the Audio line; leave one 1-2s silent/detail beat (for 15s Review: 7 spoken Cuts + 1 silent macro/label beat).",
      "15s English total about 30-40 words. Per speaking Cut, keep roughly 1.5-2.8 words/second; Cut 1 (about 1.9s) gets a short hook line of about 5-6 words, never a long sentence plus two bracket sounds.",
      "First spoken word is the hook; no greetings or warm-up words. Put 1-3 bracketed non-verbal sounds only at the Audio start.",
      "No repeated sentence, claim, label fact or selling point across Cuts; do not recite label text; no AI-tell phrases or generic praise.",
      "End with a natural CTA that fits the last Cut's word budget and a mid-motion/loop-ready final frame.",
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
