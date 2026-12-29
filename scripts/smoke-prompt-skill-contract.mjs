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
const { loadFullPromptSkillFile } = jiti("../src/lib/prompt-skill-files.ts");
const { optimizeWan30VideoPrompt } = jiti("../src/lib/wan30-video-prompt-optimizer.ts");

const productSkill = await loadFullPromptSkillFile("higgsfield-ugc-product-local");
assert.ok(productSkill);
const fullSkill = {
  slug: "higgsfield-ugc-product-local",
  title: "Product Showcase Video",
  version: `test+full-${productSkill.sha256.slice(0, 12)}`,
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

// Integration: first response is the failing Phenylmine prompt; validator emits
// structured violations and the repair request receives them; second response
// is the repaired prompt and succeeds.
const captured = [];
const responses = [phenylminePrompt, validPrompt];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  return { text: JSON.stringify({ optimizedPrompt: responses.shift() }), providerId: "hook", providerLabel: "Hook" };
};
const repairedResult = await optimizeWan30VideoPrompt({
  sourcePrompt: baseContext.sourcePrompt,
  videoTypeId: "ugc_review",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [],
  skill: fullSkill,
});
assert.equal(repairedResult.optimizedPrompt, validPrompt.trim());
assert.equal(captured.length, 2, "one contract repair call follows the failing first response");
const repairMessage = captured[1].messages.at(-1).content;
for (const ruleId of ["pov_hand_count_violation", "pov_self_reference_violation", "cap_lid_rule_violation", "action_overload", "prop_continuity_gap", "unverified_claim"]) {
  assert.ok(repairMessage.includes(`[${ruleId}]`), `repair request must include ${ruleId}`);
}
assert.match(repairedResult.optimizerVersion, /\+full-[a-f0-9]{12}$/);

// If repair still fails after two attempts, the job rejects rather than returning the bad prompt.
captured.length = 0;
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  return { text: JSON.stringify({ optimizedPrompt: phenylminePrompt }), providerId: "hook", providerLabel: "Hook" };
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
  /skill_contract/u,
);
assert.equal(captured.length, 3, "initial call + two bounded repair attempts");

// 1b) Default production path is one generation pass with no separate semantic
// critic call; optional suggestions remain in the same response.
let platformCalls = [];
let criticCalls = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  platformCalls.push(input);
  return {
    text: JSON.stringify({
      optimizedPrompt: validPrompt,
      suggestions: [{ label: "Strengthen closing line", feedback: "Make the closing line shorter and more natural." }],
    }),
    providerId: "hook",
    providerLabel: "Hook",
  };
};
globalThis.__dingyuePromptCriticTestHook = async (input) => {
  criticCalls.push(input);
  return {
    text: JSON.stringify({ violations: [{ ruleId: "semantic_physical_impossible", severity: "high", candidate: 1 }] }),
    providerId: "critic",
    providerLabel: "Critic",
  };
};
delete process.env.WAN30_PROMPT_SEMANTIC_REVIEW;
const onePassResult = await optimizeWan30VideoPrompt({
  sourcePrompt: baseContext.sourcePrompt,
  videoTypeId: "ugc_review",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [],
  skill: fullSkill,
});
assert.equal(platformCalls.length, 1, "default path generates the prompt once");
assert.equal(criticCalls.length, 0, "default path skips the independent semantic critic");
assert.equal(onePassResult.optimizedPrompt, validPrompt.trim());
assert.ok((onePassResult.suggestions?.length ?? 0) >= 1, "right-side follow-up suggestions still come from the same generation");
assert.equal(onePassResult.suggestions?.[0]?.label, "Strengthen closing line");

// 2) Optional independent semantic critic: when explicitly enabled, a
// high-confidence semantic violation triggers a targeted repair request that
// names the ruleId and candidate; a clean critic pass on the repaired output
// completes the job.
process.env.WAN30_PROMPT_SEMANTIC_REVIEW = "1";
platformCalls = [];
criticCalls = [];
const criticPayloads = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  platformCalls.push(input);
  return { text: JSON.stringify({ optimizedPrompt: validPrompt }), providerId: "hook", providerLabel: "Hook" };
};
globalThis.__dingyuePromptCriticTestHook = async (input) => {
  criticCalls.push(input);
  criticPayloads.push(JSON.parse(input.messages[1].content));
  return {
    text: JSON.stringify(criticCalls.length === 1
      ? {
          violations: [{
            ruleId: "semantic_prop_continuity",
            severity: "high",
            candidate: 1,
            cut: 4,
            evidence: "hand sets the open bottle down",
            message: "The cap state and the hand action do not match the preceding cut.",
            fix: "Keep the same hand and cap state described in Cut 3.",
          }],
        }
      : { violations: [] }),
    providerId: "critic",
    providerLabel: "Critic",
  };
};
const semanticRepairedResult = await optimizeWan30VideoPrompt({
  sourcePrompt: baseContext.sourcePrompt,
  videoTypeId: "ugc_review",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [],
  skill: fullSkill,
});
assert.equal(platformCalls.length, 2, "semantic critic failure triggers one repair generation");
assert.equal(criticCalls.length, 2, "repaired output is audited again before returning");
assert.equal(criticCalls[0].temperature, 0.1);
const semanticRepairRequest = platformCalls[1].messages.at(-1).content;
assert.ok(semanticRepairRequest.includes("[semantic_prop_continuity]"), "semantic ruleId reaches repair prompt");
assert.ok(semanticRepairRequest.includes("Candidate 1"), "candidate number reaches repair prompt");
assert.ok(semanticRepairRequest.includes("Cut 4"), "cut number reaches repair prompt");
assert.ok(criticPayloads[0].rubric.some((item) => item.startsWith("semantic_pov_hand_conflict")));
assert.ok(criticPayloads[0].rubric.some((item) => item.startsWith("semantic_cap_lid_conflict")));
assert.equal(criticPayloads[0].candidates.length, 1);
assert.ok(criticPayloads[0].candidates[0].optimizedPrompt.includes("Cut 4 (11-15s)"));
assert.equal(semanticRepairedResult.optimizedPrompt, validPrompt.trim());

// 3) A malformed critic response is retried once and a clean second response
// passes without triggering a prompt repair.
platformCalls = [];
criticCalls = [];
let malformedAttempt = 0;
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  platformCalls.push(input);
  return { text: JSON.stringify({ optimizedPrompt: validPrompt }), providerId: "hook", providerLabel: "Hook" };
};
globalThis.__dingyuePromptCriticTestHook = async (input) => {
  criticCalls.push(input);
  return {
    text: malformedAttempt++ === 0 ? "not-json" : JSON.stringify({ violations: [] }),
    providerId: "critic",
    providerLabel: "Critic",
  };
};
const criticRetryResult = await optimizeWan30VideoPrompt({
  sourcePrompt: baseContext.sourcePrompt,
  videoTypeId: "ugc_review",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [],
  skill: fullSkill,
});
assert.equal(platformCalls.length, 1, "malformed critic JSON does not regenerate the prompt");
assert.equal(criticCalls.length, 2, "malformed critic JSON is retried once");
assert.equal(criticRetryResult.optimizedPrompt, validPrompt.trim());

// 4) Advisory scale/template observations are non-blocking; only hard
// contradiction categories trigger repair/failure.
platformCalls = [];
criticCalls = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  platformCalls.push(input);
  return { text: JSON.stringify({ optimizedPrompt: validPrompt }), providerId: "hook", providerLabel: "Hook" };
};
globalThis.__dingyuePromptCriticTestHook = async (input) => {
  criticCalls.push(input);
  return {
    text: JSON.stringify({
      violations: [{
        ruleId: "semantic_framing_scale_conflict",
        severity: "high",
        candidate: 1,
        cut: 3,
        evidence: "MACRO ...",
        message: "Advisory framing-tension observation.",
        fix: "Advisory only.",
      }],
    }),
    providerId: "critic",
    providerLabel: "Critic",
  };
};
const advisoryResult = await optimizeWan30VideoPrompt({
  sourcePrompt: baseContext.sourcePrompt,
  videoTypeId: "ugc_review",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [],
  skill: fullSkill,
});
assert.equal(platformCalls.length, 1, "advisory semantic observation must not trigger repair");
assert.equal(criticCalls.length, 1);
assert.equal(advisoryResult.optimizedPrompt, validPrompt.trim());

// 5) Persistent semantic observation after one guided repair returns the
// deterministic-valid repaired prompt instead of looping to a 6-minute failure.
platformCalls = [];
criticCalls = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  platformCalls.push(input);
  return { text: JSON.stringify({ optimizedPrompt: validPrompt }), providerId: "hook", providerLabel: "Hook" };
};
globalThis.__dingyuePromptCriticTestHook = async (input) => {
  criticCalls.push(input);
  return {
    text: JSON.stringify({
      violations: [{
        ruleId: "semantic_prop_continuity",
        severity: "high",
        candidate: 1,
        cut: 4,
        evidence: "advisory persistence",
        message: "Persistent semantic observation.",
        fix: "Keep prop state continuous.",
      }],
    }),
    providerId: "critic",
    providerLabel: "Critic",
  };
};
const persistentResult = await optimizeWan30VideoPrompt({
  sourcePrompt: baseContext.sourcePrompt,
  videoTypeId: "ugc_review",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [],
  skill: fullSkill,
});
assert.equal(platformCalls.length, 2, "one semantic-guided repair is allowed");
assert.equal(criticCalls.length, 2, "semantic review is not allowed to loop indefinitely");
assert.equal(persistentResult.optimizedPrompt, validPrompt.trim(), "deterministic-valid repaired prompt is returned after one semantic repair");

delete globalThis.__dingyuePromptCriticTestHook;
delete globalThis.__dingyuePlatformTextProviderTestHook;
delete process.env.WAN30_PROMPT_SEMANTIC_REVIEW;
console.log("smoke-prompt-skill-contract: all assertions passed");
