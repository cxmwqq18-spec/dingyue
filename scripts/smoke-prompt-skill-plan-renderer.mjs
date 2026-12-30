#!/usr/bin/env node
// Single-call skill optimization regression: model authors final prompt directly.
// Code only parses JSON and checks hard protocol/reference constraints; it never
// renders, concatenates or rewrites prompt text.
import assert from "node:assert/strict";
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
  alias: { "@": sourceRoot, "server-only": path.join(sourceRoot, "lib/storefront-context/types.ts") }
});

const { loadRuntimePromptSkillFile, clearPromptSkillFileCache } = jiti("../src/lib/prompt-skill-files.ts");
const { buildReviewBriefPayload, normalizeReviewBriefPayload, reviewBriefConflictNotes } = jiti("../src/lib/prompt-review-brief.ts");
const { buildPromptOptimizationPreflight } = jiti("../src/lib/prompt-optimization-preflight.ts");
const { optimizeWan30VideoPrompt } = jiti("../src/lib/wan30-video-prompt-optimizer.ts");
const optimizerSource = await (await import("node:fs/promises")).readFile("src/lib/wan30-video-prompt-optimizer.ts", "utf8");
assert.doesNotMatch(optimizerSource, /renderPromptFromPlan/, "production optimizer must not use a template renderer");
assert.doesNotMatch(optimizerSource, /prompt-skill-plan/, "production optimizer must not use plan rendering");

const SOURCE = "15秒 9:16 1080p 产品展示，台面放在窗边，英文画外音 \"Keep the morning simple and steady.\"";
const PNG_DATA_URI = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const productSkillFile = await loadRuntimePromptSkillFile("higgsfield-ugc-product-local");
assert.ok(productSkillFile);
const productSkill = {
  slug: "higgsfield-ugc-product-local",
  title: "Product Showcase Video",
  version: `test+runtime-${productSkillFile.sha256.slice(0, 12)}`,
  skillMd: productSkillFile.content
};

const finalPrompt = [
  "Style & Mood: UGC iPhone aesthetic — soft window daylight, STATIC locked-off, social media vertical format.",
  "Narrative Summary: A four-cut product showcase introduces the bottle, demonstrates the cap, reveals one tablet and settles into a clean result.",
  "Dynamic Description:",
  "Cut 1 (0-2.5s) — MEDIUM-WIDE, STATIC locked-off: @img2 rests on a clean counter in soft neutral light with no hands and no face in frame. Hard cut to.",
  "Cut 2 (2.5-7s) — MEDIUM, STATIC locked-off: Only the same adult woman's two hands enter frame; one steadies @img2 while the other twists and lifts the cap away; the cap never returns. Hard cut to.",
  "Cut 3 (7-11s) — MACRO, locked-off: A tight view of @img4 shows a single tablet as one clean action, with label/print consistent with @img3 and no extra tablets. Hard cut to.",
  "Cut 4 (11-15s) — THREE-QUARTER MEDIUM-WIDE, STATIC locked-off: The open @img2 stands beside a glass of water while one hand presents the tablet as shown in @img5 and rests; no extra person.",
  "Static Description: Pale kitchen counter, soft window light from the left, clear glass and folded towel; @img2 is the primary product reference.",
  "Reference roles: @img1 = actor; @img2 = product-hero; @img3 = product-label; @img4 = product-detail; @img5 = facts-only.",
  'Audio: Off-screen female UGC creator voiceover, natural room tone, NOT on-camera dialogue, NO lip-sync: "Twist the cap and it opens in an easy turn. A tablet drops into your palm. Keep the bottle on the counter. Start your daily routine today."',
  "Avoid: product or label drift, extra hands or faces, a reappearing cap, on-screen text, impossible grip and unverified claims."
].join("\n");

const productSkillWithRole = {
  ...productSkill,
  skillMd: productSkillFile.content
};
let captured = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  return {
    text: JSON.stringify({
      referenceRoles: {
        "@img1": "actor",
        "@img2": "product-hero",
        "@img3": "product-label",
        "@img4": "product-detail",
        "@img5": "facts-only"
      },
      optimizedPrompt: finalPrompt,
      suggestions: [{ label: "Tighten pacing", feedback: "Trim one beat from Cut 2 while keeping all product facts." }]
    }),
    providerId: "hook",
    providerLabel: "Hook"
  };
};
const productResult = await optimizeWan30VideoPrompt({
  sourcePrompt: SOURCE,
  videoTypeId: "general_product",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [PNG_DATA_URI, PNG_DATA_URI, PNG_DATA_URI, PNG_DATA_URI, PNG_DATA_URI],
  referenceRoles: ["actor", "product", "product", "product", "product"],
  skill: productSkillWithRole
});
assert.equal(captured.length, 1, "structured skill optimization must call the model exactly once");
assert.equal(productResult.optimizedPrompt, finalPrompt.trim(), "model-written prompt must be returned with no code rewrite");
assert.ok(productResult.suggestions?.length >= 1);
assert.ok(captured[0].messages[0].content.includes("Single-call final prompt output rules"));
assert.ok(captured[0].messages[0].content.includes("Authoritative final output contract"));
assert.ok(captured[0].messages[0].content.length < 35_000, "runtime skill package must stay compact");
assert.ok(!captured[0].messages[0].content.includes("Structured prompt-plan output rules"));
assert.ok(captured[0].messages[0].content.includes("skills/higgsfield-ugc-product-local/references/output-contract.md"));
const productPayload = JSON.parse(captured[0].messages[1].content[0].text);
assert.equal(productPayload.outputContract.includes("authoritative final output contract"), true);
assert.equal(productPayload.planFormat, undefined, "no structured-plan schema should be sent anymore");
assert.equal(productPayload.preflight.lockedTimeline.length, 4);
assert.ok(productPayload.requiredDialogues.some((line) => line.includes("Keep the morning simple and steady")));

// Missing reference roles / malformed output reject in one call, with no repair generation.
captured = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  return { text: JSON.stringify({ optimizedPrompt: finalPrompt }), providerId: "hook", providerLabel: "Hook" };
};
await assert.rejects(
  () => optimizeWan30VideoPrompt({
    sourcePrompt: SOURCE,
    videoTypeId: "general_product",
    durationSeconds: 15,
    aspectRatio: "9:16",
    resolution: "1080p",
    referenceImages: [PNG_DATA_URI, PNG_DATA_URI, PNG_DATA_URI, PNG_DATA_URI, PNG_DATA_URI],
    referenceRoles: ["actor", "product", "product", "product", "product"],
    skill: productSkill
  }),
  /reference_roles_required/u
);
assert.equal(captured.length, 1, "invalid structured output must not trigger a repair call");

captured = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  return { text: JSON.stringify({ plan: { cuts: [] } }), providerId: "hook", providerLabel: "Hook" };
};
await assert.rejects(
  () => optimizeWan30VideoPrompt({
    sourcePrompt: SOURCE,
    videoTypeId: "general_product",
    durationSeconds: 15,
    aspectRatio: "9:16",
    resolution: "1080p",
    referenceImages: [],
    skill: productSkill
  }),
  /prompt_required|invalid_json/u
);
assert.equal(captured.length, 1, "plan-only response must fail without a second model call");

// Every remaining style loads its contract and uses the same one-call direct-output path.
for (const slug of [
  "higgsfield-ugc-review-local",
  "higgsfield-ugc-try-on-local",
  "higgsfield-ugc-tutorial-local",
  "higgsfield-ugc-unboxing-local",
  "higgsfield-ugc-website-local",
  "higgsfield-brand-film-local"
]) {
  const skillFile = await loadRuntimePromptSkillFile(slug);
  assert.ok(skillFile, `${slug} full skill loads`);
  assert.equal(skillFile.hasOutputContract, true, `${slug} must include its authoritative output contract`);
  const styleCaptured = [];
  globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
    styleCaptured.push(input);
    return {
      text: JSON.stringify({
        referenceRoles: {},
        optimizedPrompt: `Style & Mood: natural phone-camera look for ${slug}.\nAvoid: product drift, extra people, on-screen text and unverified claims.`,
        suggestions: [{ label: "Tighten pacing", feedback: "Tighten the pacing without changing settings." }]
      }),
      providerId: "hook",
      providerLabel: "Hook"
    };
  };
  const styleResult = await optimizeWan30VideoPrompt({
    sourcePrompt: SOURCE,
    videoTypeId: "general_product",
    durationSeconds: 15,
    aspectRatio: "9:16",
    resolution: "1080p",
    referenceImages: [],
    skill: { slug, title: slug, version: `test+full-${skillFile.sha256.slice(0, 12)}`, skillMd: skillFile.content }
  });
  assert.equal(styleCaptured.length, 1, `${slug} must call the model once`);
  assert.ok(styleResult.optimizedPrompt.includes(slug), `${slug} model output must be returned unchanged`);
  assert.ok(styleResult.suggestions?.length >= 1);
}

// Review skill runtime contract supports requested use/consumption, result and before/after comparisons.
const reviewRuntime = await loadRuntimePromptSkillFile("higgsfield-ugc-review-local");
assert.ok(reviewRuntime, "review runtime skill loads");
assert.match(reviewRuntime.content, /USE \/ CONSUMPTION/);
assert.match(reviewRuntime.content, /Physical action completion & common-sense continuity/);
assert.match(reviewRuntime.content, /hand visibly empty/);
assert.match(reviewRuntime.content, /not just medicine/);
assert.match(reviewRuntime.content, /BEFORE\/AFTER COMPARISON/);
assert.match(reviewRuntime.content, /split-screen/);
assert.match(reviewRuntime.content, /Do not automatically ban consumption/);
assert.match(reviewRuntime.content, /Anti-AI-flavor \/ real UGC authenticity/);
assert.match(reviewRuntime.content, /mock-exasperated eye-roll/);
assert.match(reviewRuntime.content, /normal lived-in home space/);
assert.match(optimizerSource, /Physical action completion \/ common-sense continuity rule/);
assert.match(optimizerSource, /never stop halfway or leave an object stuck in the hand/);
assert.match(optimizerSource, /not just medicine/);
assert.match(optimizerSource, /Anti-AI-flavor \/ real UGC authenticity/);
assert.match(optimizerSource, /continuity anchor/);
assert.ok(reviewRuntime.content.length < 16_000, "review runtime package stays compact for faster optimization");
assert.ok(!reviewRuntime.content.includes("Full skill reference:"), "review runtime excludes offline craft.md");
assert.ok(reviewRuntime.content.includes("Runtime note: the offline references/craft.md is intentionally omitted"));

// Structured Review brief helpers + global invariants + all UGC runtime contracts carry anti-AI flavor rules.
assert.equal(buildReviewBriefPayload({
  usageMode: "not-shown", usageDetails: "", usageSource: "from-bottle", usagePace: "natural",
  beforeAfterMode: "none", beforeAfterDetails: "", referenceDisplay: "facts-only", claimMode: "confirmed-facts", claimDetails: ""
}), undefined);
const briefPayload = buildReviewBriefPayload({
  usageMode: "shown",
  usageDetails: "open the cap, take one tablet with water",
  usageSource: "from-bottle",
  usagePace: "extra-time",
  beforeAfterMode: "split-screen",
  beforeAfterDetails: "same person, slimmer waist after four weeks",
  referenceDisplay: "show-exact-cards",
  claimMode: "personal-feeling",
  claimDetails: "I feel steady"
});
assert.deepEqual(briefPayload, {
  authenticity: "natural-ugc",
  usage: { mode: "shown", source: "from-bottle", pace: "extra-time", details: "open the cap, take one tablet with water" },
  beforeAfter: { mode: "split-screen", details: "same person, slimmer waist after four weeks" },
  referenceDisplay: "show-exact-cards",
  claims: { mode: "personal-feeling", details: "I feel steady" }
});
assert.deepEqual(normalizeReviewBriefPayload({ usage: { mode: "shown", details: "one tablet with water" }, beforeAfter: { mode: "sequential", details: "before then after" }, authenticity: "natural-ugc" }), {
  usage: { mode: "shown", source: "from-bottle", pace: "natural", details: "one tablet with water" },
  beforeAfter: { mode: "sequential", details: "before then after" },
  authenticity: "natural-ugc"
});
assert.throws(() => normalizeReviewBriefPayload({ usage: { mode: "bad" } }), /review_brief_invalid/);
assert.throws(() => normalizeReviewBriefPayload({ usage: { mode: "shown", source: "bad" } }), /review_brief_invalid/);
assert.match(reviewBriefConflictNotes({ usage: { mode: "shown", source: "from-bottle" } }, "Do not open the bottle, keep it closed.", 15).join(" "), /do not open.*wins|structured usage\.source=from-bottle wins/i);
assert.match(reviewBriefConflictNotes({ usage: { mode: "shown", source: "from-bottle" } }, "no restriction", 15).join(" "), /assign the consumption Cut at least ~4 seconds/i);
assert.match(reviewBriefConflictNotes({ usage: { mode: "shown", source: "pre-placed" } }, "open the bottle", 15).join(" "), /pre-placed|keep the bottle closed/i);
assert.match(reviewBriefConflictNotes({ referenceDisplay: "show-exact-cards" }, "x", 15).join(" "), /unmodified static cards/i);
const reviewDefaultPreflight = buildPromptOptimizationPreflight("higgsfield-ugc-review-local", 15);
const reviewUsePreflight = buildPromptOptimizationPreflight("higgsfield-ugc-review-local", 15, { usage: { mode: "shown", source: "from-bottle", pace: "extra-time" } });
assert.ok(reviewDefaultPreflight && reviewUsePreflight);
assert.ok(reviewUsePreflight.lockedTimeline[3].seconds > reviewDefaultPreflight.lockedTimeline[3].seconds, "use/eating review Cut 4 must receive extra time");
assert.match(reviewUsePreflight.continuityRules.join(" "), /Object source path/);
for (const slug of ["higgsfield-ugc-product-local","higgsfield-ugc-review-local","higgsfield-ugc-try-on-local","higgsfield-ugc-tutorial-local","higgsfield-ugc-unboxing-local","higgsfield-ugc-website-local"]) {
  const runtimeFile = await loadRuntimePromptSkillFile(slug);
  assert.ok(runtimeFile?.content.includes("Anti-AI-flavor / real UGC authenticity"), `${slug} must include anti-AI flavor rules`);
}
delete globalThis.__dingyuePlatformTextProviderTestHook;
clearPromptSkillFileCache();
console.log("smoke-prompt-skill-plan-renderer: single-call direct-output assertions passed");
