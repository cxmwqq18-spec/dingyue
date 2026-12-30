#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import createJiti from "jiti";

process.env.NODE_ENV = "test";

const originalLoad = Module._load;
Module._load = function load(request, ...args) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...args);
};

const sourceRoot = path.join(process.cwd(), "src");
const jiti = createJiti(import.meta.url, {
  alias: {
    "@": sourceRoot,
    "server-only": path.join(sourceRoot, "lib/storefront-context/types.ts"),
  },
});

const { validatePromptSkillContract } = jiti("../src/lib/prompt-skill-contract.ts");
const { loadRuntimePromptSkillFile } = jiti("../src/lib/prompt-skill-files.ts");
const { optimizeWan30VideoPrompt } = jiti("../src/lib/wan30-video-prompt-optimizer.ts");

const productSkill = await loadRuntimePromptSkillFile("higgsfield-ugc-product-local");
assert.ok(productSkill);
const fullSkill = {
  slug: "higgsfield-ugc-product-local",
  title: "Product Showcase Video",
  version: `test+runtime-${productSkill.sha256.slice(0, 12)}`,
  skillMd: productSkill.content,
};

const phenylminePrompt = fs.readFileSync("scripts/fixtures/phenylmine-product-prompt.txt", "utf8");
const baseContext = {
  skillSlug: "higgsfield-ugc-product-local",
  durationSeconds: 15,
  sourcePrompt: "15秒 9:16 Phenylmine 膳食补充剂产品展示，厨房晨光，画外音。",
};

const violations = validatePromptSkillContract(phenylminePrompt, baseContext);
const ruleIds = new Set(violations.map((item) => item.ruleId));
for (const expected of [
  "pov_hand_count_violation",
  "pov_self_reference_violation",
  "cap_lid_rule_violation",
  "action_overload",
  "prop_continuity_gap",
  "unverified_claim",
]) {
  assert.ok(ruleIds.has(expected), `Phenylmine prompt must trigger ${expected}: ${JSON.stringify(violations)}`);
}
assert.equal(ruleIds.has("static_camera_leak"), false, "ambient dust drifting in a locked-off shot is not camera motion");
assert.deepEqual(
  violations.filter((item) => item.ruleId === "pov_hand_count_violation").map((item) => item.cut),
  [2, 3],
  "both first-person demo cuts are caught",
);
assert.deepEqual(
  violations.filter((item) => item.ruleId === "action_overload").map((item) => item.cut),
  [2, 3],
  "both overloaded demo cuts are caught",
);
assert.ok(violations.filter((item) => item.ruleId === "unverified_claim").some((item) => item.excerpt?.includes("appetite")));
assert.ok(violations.filter((item) => item.ruleId === "unverified_claim").some((item) => item.excerpt?.includes("energy")));

const validPrompt = [
  "Style & Mood: UGC iPhone aesthetic — soft window light, MIXED: starts STATIC locked-off, vertical 9:16 social media format.",
  "Narrative Summary: Product introduction, cropped-hand cap reveal, label detail and clean settled closing.",
  "Dynamic Description:",
  "Cut 1 (0-2.5s) — MEDIUM-WIDE, STATIC locked-off: The product rests on a kitchen counter in natural window light with five subtle environmental beats and no hands or speaking person. Hard cut to.",
  "Cut 2 (2.5-7s) — MEDIUM, STATIC locked-off, cropped hands-only: One hand steadies the product base while the other twists the cap off and lifts it away — the cap disappears off-frame and is never seen again. Hard cut to.",
  "Cut 3 (7-11s) — MACRO, locked-off tight close-up: A fingertip tips the bottle a few degrees so a highlight crosses the front label, then it settles upright with paper grain and five subtle light beats visible. Hard cut to.",
  "Cut 4 (11-15s) — THREE-QUARTER MEDIUM-WIDE, STATIC locked-off: A hand sets the open bottle down beside a mug and withdraws; the bottle settles into a clean final hold with five small light and steam beats.",
  "Static Description: Pale kitchen counter with soft window light from the left and a single ceramic mug as atmosphere.",
  "Audio: Off-screen female voiceover with natural room tone, NO lip-sync, no on-camera dialogue: \"A simple daily bottle for the counter. Easy to reach every morning. Clear label, clean finish. Ready when you are.\"",
  "Shot on iPhone, natural ambient light, phone-sensor grain and realistic textures preserved. Avoid product appearance drift, extra hands, on-screen text and unverified claims.",
].join("\n");
assert.deepEqual(validatePromptSkillContract(validPrompt, baseContext), [], "valid product prompt passes the contract");

const opensOnFraming = validPrompt.replace(
  "The product rests on a kitchen counter in natural window light with five subtle environmental beats and no hands or speaking person.",
  "The frame opens on the product resting on a kitchen counter in natural window light with five subtle environmental beats and no hands or speaking person.",
);
assert.equal(
  validatePromptSkillContract(opensOnFraming, baseContext).some((item) => item.ruleId === "intro_cut_demo_violation"),
  false,
  "camera framing such as 'the frame opens on' is not an active product demo in Cut 1",
);
const cutOneDemo = validPrompt.replace(
  "The product rests on a kitchen counter in natural window light with five subtle environmental beats and no hands or speaking person.",
  "A hand lifts the bottle while she unscrews the cap in the first second.",
);
assert.ok(
  validatePromptSkillContract(cutOneDemo, baseContext).some((item) => item.ruleId === "intro_cut_demo_violation"),
  "actual product demonstration in Cut 1 is still rejected",
);

const brokenTimeline = validPrompt.replace("Cut 4 (11-15s)", "Cut 4 (12-15s)");
const timelineViolations = validatePromptSkillContract(brokenTimeline, baseContext);
assert.ok(timelineViolations.some((item) => item.ruleId === "timeline_gap_or_overlap"));
const shortTimeline = validPrompt.replace("Cut 4 (11-15s)", "Cut 4 (11-14s)");
assert.ok(validatePromptSkillContract(shortTimeline, baseContext).some((item) => item.ruleId === "timeline_end_violation"));

const missingCut = validPrompt.replace(/\nCut 4[\s\S]*?(?=\nStatic Description:)/, "");
assert.ok(validatePromptSkillContract(missingCut, baseContext).some((item) => item.ruleId === "cut_count_violation"));

const websiteCut = validatePromptSkillContract(
  "Style & Mood: UGC iPhone aesthetic.\nHard cut to.\nCut 1 (0-5s): host shows website.",
  { skillSlug: "higgsfield-ugc-website-local", durationSeconds: 15, sourcePrompt: "website demo" },
);
assert.ok(websiteCut.some((item) => item.ruleId === "website_single_shot_violation"));

const staticLeak = validPrompt.replace(
  "five subtle environmental beats",
  "five subtle environmental beats while the camera drifts slowly",
);
assert.ok(validatePromptSkillContract(staticLeak, baseContext).some((item) => item.ruleId === "static_camera_leak"));

const firstPersonTwoHands = validPrompt.replace(
  "Cut 2 (2.5-7s) — MEDIUM, STATIC locked-off, cropped hands-only: One hand steadies the product base while the other twists the cap off and lifts it away — the cap disappears off-frame and is never seen again.",
  "Cut 2 (2.5-7s) — MEDIUM, FIRST-PERSON-POV handheld: Her right hand holds the bottle while her left hand twists the cap off and lifts it away — the cap disappears off-frame and is never seen again.",
);
assert.ok(validatePromptSkillContract(firstPersonTwoHands, baseContext).some((item) => item.ruleId === "pov_hand_count_violation"));
const firstPersonOneHand = validPrompt.replace(
  "Cut 2 (2.5-7s) — MEDIUM, STATIC locked-off, cropped hands-only: One hand steadies the product base while the other twists the cap off and lifts it away — the cap disappears off-frame and is never seen again.",
  "Cut 2 (2.5-7s) — MEDIUM, FIRST-PERSON-POV handheld: Her right hand twists the cap off and lifts it away — the cap disappears off-frame and is never seen again; the other hand stays off-frame on the phone.",
);
assert.equal(validatePromptSkillContract(firstPersonOneHand, baseContext).some((item) => item.ruleId === "pov_hand_count_violation"), false);

const capReturn = validPrompt.replace(
  "the cap disappears off-frame and is never seen again",
  "she sets the cap down on the counter where it rocks once",
);
assert.ok(validatePromptSkillContract(capReturn, baseContext).some((item) => item.ruleId === "cap_lid_rule_violation"));

const sealedIntroState = validPrompt.replace(
  "The product rests on a kitchen counter in natural window light with five subtle environmental beats and no hands or speaking person.",
  "Product state: Cap on, sealed, upright, label side toward the lens; exactly one bottle in view. The scene holds in natural window light with subtle environmental beats and no hands or speaking person.",
);
assert.equal(
  validatePromptSkillContract(sealedIntroState, baseContext).some((item) => item.ruleId === "cap_lid_rule_violation"),
  false,
  "a sealed cap in the Cut 1 starting state is valid",
);
const capReappearsLater = validPrompt.replace(
  "A hand sets the open bottle down beside a mug and withdraws;",
  "Product state: Cap back on, sealed, upright. A hand sets the bottle down beside a mug and withdraws;",
);
assert.ok(
  validatePromptSkillContract(capReappearsLater, baseContext).some((item) => item.ruleId === "cap_lid_rule_violation"),
  "a cap that returns in a later Cut is still rejected",
);
const passivePropGlass = validPrompt.replace(
  "A hand sets the open bottle down beside a mug and withdraws;",
  "A hand sets the open bottle down beside a mug and withdraws;",
).replace(
  "One hand steadies the product base while the other twists the cap off and lifts it away — the cap disappears off-frame and is never seen again.",
  "One hand steadies the product base while the other twists the cap off and lifts it away — the cap disappears off-frame and is never seen again. One tablet drops into the open palm. Props: glass of water.",
);
assert.equal(
  validatePromptSkillContract(passivePropGlass, baseContext).some((item) => item.ruleId === "action_overload"),
  false,
  "a passive props list mentioning a glass of water is not counted as a third product action",
);
const ambientMovement = validPrompt.replace(
  "five subtle environmental beats",
  "five subtle environmental beats and gentle natural movement of steam",
);
assert.equal(
  validatePromptSkillContract(ambientMovement, baseContext).some((item) => item.ruleId === "static_camera_leak"),
  false,
  "environment motion inside a locked-off shot is not camera movement",
);

const overloaded = validPrompt.replace(
  "One hand steadies the product base while the other twists the cap off and lifts it away — the cap disappears off-frame and is never seen again.",
  "One hand steadies the product base while the other twists the cap off and lifts it away — the cap disappears off-frame. The other hand tilts the bottle so a tablet slides out into an open palm, rotates the tablet between the thumb and fingers, then taps beside the label.",
);
assert.ok(validatePromptSkillContract(overloaded, baseContext).some((item) => item.ruleId === "action_overload"));

assert.equal(
  validatePromptSkillContract(validPrompt, {
    ...baseContext,
    sourcePrompt: "Bottle for daily use.",
    productBrief: { title: "Daily bottle", description: "Supports appetite and everyday energy." },
  }).some((item) => item.ruleId === "unverified_claim"),
  false,
  "claims present in the confirmed product brief are allowed",
);
assert.ok(
  validatePromptSkillContract(validPrompt.replace("Ready when you are.", "Supports appetite and everyday energy."), baseContext)
    .some((item) => item.ruleId === "unverified_claim"),
  "new health claims are rejected when absent from the source/brief",
);
assert.equal(
  validatePromptSkillContract(validPrompt.replace("Ready when you are.", "Supports appetite and everyday energy."), {
    ...baseContext,
    sourcePrompt: "Supports appetite and everyday energy.",
  }).some((item) => item.ruleId === "unverified_claim"),
  false,
  "claims already present in the source prompt without a product brief are preserved",
);
assert.ok(
  validatePromptSkillContract(validPrompt.replace("Ready when you are.", "Free shipping today."), baseContext)
    .some((item) => item.ruleId === "unverified_claim"),
  "new offer claims are rejected",
);
assert.equal(
  validatePromptSkillContract(validPrompt.replace("Avoid product appearance drift", "Do not mention free shipping or price; avoid product appearance drift"), baseContext)
    .some((item) => item.ruleId === "unverified_claim"),
  false,
  "negated claims in the negative tail are not false positives",
);

// Exact reference-card layout: no presenter PIP over the card; the card stays full and readable.
const badExactCardPrompt = [
  "Style & Mood: UGC iPhone aesthetic — static picture-in-picture card composites with the creator in the bottom-right corner (Cuts 5–7).",
  "Dynamic Description:",
  "Cut 5 (8-10s) — STATIC picture-in-picture composite POV: the uploaded @img3 image is shown whole and uncropped as a static card across the upper frame while the same creator (@img1) settles live into the bottom-right corner. She says: \"Block cravings, feel full.\"",
  "Avoid: cropping the @img3 card; on-screen text.",
].join("\n");
const badExactCardViolations = validatePromptSkillContract(badExactCardPrompt, {
  skillSlug: "higgsfield-ugc-review-local",
  durationSeconds: 15,
  sourcePrompt: "Show the exact reference cards while the creator explains.",
  referenceDisplay: "show-exact-cards",
});
assert.ok(badExactCardViolations.some((item) => item.ruleId === "reference_card_occluded"), "picture-in-picture presenter over an exact card must be rejected");

const goodExactCardPrompt = [
  "Style & Mood: UGC iPhone aesthetic — full-frame exact-card canvas with a small bottom-right presenter inset in a reserved clear area; social media vertical format.",
  "Dynamic Description:",
  "Cut 5 (8-10s) — STATIC full-frame exact-card layout with a small bottom-right presenter inset in a clearly reserved clear safe area: the uploaded @img3 card is shown full-screen/edge-to-edge at its original aspect ratio, whole and uncropped, with all four corners, every text line and bottom disclaimer fully visible; preserve its exact original background color and white/teal palette with no tint, recolor, color grade, grain, blur or relight, and extend only the card's own original background color to the frame edges. No part of the creator, face, hair, shoulders, hands, captions or any overlay may overlap or cover any part of the card; the presenter inset sits in the bottom-right corner of the empty lower margin below the card with zero overlap, maximum 24% of frame width and maximum 28% of frame height, with 4% margin and at least 8% of frame height clear gap below the card. She says: \"Block cravings, feel full.\"",
  "Avoid: picture-in-picture overlay over the card; cropping, covering, recoloring or tinting the card; on-screen text.",
].join("\n");
const goodExactCardViolations = validatePromptSkillContract(goodExactCardPrompt, {
  skillSlug: "higgsfield-ugc-review-local",
  durationSeconds: 15,
  sourcePrompt: "Show the exact reference cards while the creator explains.",
  referenceDisplay: "show-exact-cards",
});
assert.equal(goodExactCardViolations.some((item) => item.ruleId === "reference_card_occluded"), false, "full-frame card with a reserved no-overlap presenter inset is accepted");
assert.equal(goodExactCardViolations.some((item) => item.ruleId === "reference_card_presenter_scale"), false, "quantified presenter safe area is accepted");
assert.equal(goodExactCardViolations.some((item) => item.ruleId === "reference_card_appearance"), false, "explicit original-card background/color lock is accepted");

const incompleteExactCardPrompt = [
  "Style & Mood: UGC iPhone aesthetic — full-frame exact-card layout with a small bottom-right presenter inset for the three ingredient Cuts; 9:16 vertical format.",
  "Dynamic Description:",
  "Cut 4 (5.3-8s) — STATIC full-frame exact-card layout with a small bottom-right presenter inset in a clearly reserved clear area: the original @img3 image is shown as an unmodified exact static card full-width at its original aspect ratio, whole and uncropped, all four corners, every text line, icon and bottom disclaimer visible; no part of the creator, face, hair or hands may overlap or cover any part of the card. She says: \"L-Phenylalanine.\"",
].join("\n");
const incompleteViolations = validatePromptSkillContract(incompleteExactCardPrompt, {
  skillSlug: "higgsfield-ugc-review-local",
  durationSeconds: 15,
  sourcePrompt: "Show the exact reference cards while the creator explains.",
  referenceDisplay: "show-exact-cards",
});
assert.ok(incompleteViolations.some((item) => item.ruleId === "reference_card_presenter_scale"), "unquantified presenter inset size must be rejected");
assert.ok(incompleteViolations.some((item) => item.ruleId === "reference_card_appearance"), "missing card background/color lock must be rejected");

const reviewContractSource = fs.readFileSync("skills/higgsfield-ugc-review-local/references/output-contract.md", "utf8");
assert.match(reviewContractSource, /Exact-card layout \(mandatory with `show-exact-cards`\)/);
assert.match(reviewContractSource, /never use a bottom-right picture-in-picture overlay over the card/i);
assert.match(reviewContractSource, /same full-frame exact-card zero-overlap layout/);
assert.match(reviewContractSource, /maximum 24% of frame width, maximum 28% of frame height/);
assert.match(reviewContractSource, /no recolor, tint, color grade, grain, blur, relight/);
const reviewBriefSource = fs.readFileSync("src/lib/prompt-review-brief.ts", "utf8");
assert.match(reviewBriefSource, /unmodified exact card/);
assert.match(reviewBriefSource, /with zero overlap/);
assert.match(reviewBriefSource, /maximum 24% frame width, maximum 28% frame height/);
const optimizerSource = fs.readFileSync("src/lib/wan30-video-prompt-optimizer.ts", "utf8");
assert.match(optimizerSource, /Exact reference-card layout:/);
assert.match(optimizerSource, /never use bottom-right picture-in-picture over it/i);

// Integration: single structured skill call returns the model-authored prompt
// directly. Code parses and checks hard reference constraints only; it never
// rewrites prompt text and never performs a repair/critic model call.
let captured = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  return {
    text: JSON.stringify({
      referenceRoles: {},
      optimizedPrompt: [` ${validPrompt} `].join(""),
      suggestions: [{ label: "Strengthen closing line", feedback: "Make the closing line shorter and more natural." }]
    }),
    providerId: "hook",
    providerLabel: "Hook"
  };
};
const singleCallResult = await optimizeWan30VideoPrompt({
  sourcePrompt: baseContext.sourcePrompt,
  videoTypeId: "ugc_review",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [],
  skill: fullSkill,
});
assert.equal(captured.length, 1, "structured skill optimization must call the model exactly once");
assert.equal(singleCallResult.optimizedPrompt, validPrompt.trim(), "model prompt must be returned unchanged");
assert.ok(singleCallResult.suggestions && singleCallResult.suggestions.length >= 1);
assert.ok(captured[0].messages[0].content.includes("Single-call final prompt output rules"));
assert.ok(captured[0].messages[0].content.includes("Authoritative final output contract"));

// Invalid final output rejects without a repair call.
captured = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  return {
    text: JSON.stringify({ optimizedPrompt: "Style & Mood: @act1 appears in this invalid output." }),
    providerId: "hook",
    providerLabel: "Hook"
  };
};
await assert.rejects(
  () => optimizeWan30VideoPrompt({
    sourcePrompt: baseContext.sourcePrompt,
    videoTypeId: "ugc_review",
    durationSeconds: 15,
    aspectRatio: "9:16",
    resolution: "1080p",
    referenceImages: [],
    skill: fullSkill,
  }),
  /legacy_reference_token/u
);
assert.equal(captured.length, 1, "invalid structured output must not trigger a second model call");

delete globalThis.__dingyuePromptCriticTestHook;
delete globalThis.__dingyuePlatformTextProviderTestHook;
delete process.env.WAN30_PROMPT_SEMANTIC_REVIEW;
console.log("smoke-prompt-skill-contract: all assertions passed");
