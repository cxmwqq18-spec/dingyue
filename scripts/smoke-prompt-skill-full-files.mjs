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

const {
  loadFullPromptSkillFile,
  loadRuntimePromptSkillFile,
  clearPromptSkillFileCache,
  PROMPT_SKILL_FILES_VERSION,
  PROMPT_SKILL_FULL_MAX_CHARS,
} = jiti("../src/lib/prompt-skill-files.ts");
const { validateWan30OptimizationInput, optimizeWan30VideoPrompt } = jiti("../src/lib/wan30-video-prompt-optimizer.ts");
const { buildPromptOptimizationPreflight } = jiti("../src/lib/prompt-optimization-preflight.ts");

const reviewPreflight = buildPromptOptimizationPreflight("higgsfield-ugc-review-local", 15);
assert.ok(reviewPreflight);
assert.equal(reviewPreflight.expectedCutCount, 8);
assert.equal(reviewPreflight.expectedHardCuts, 7);
assert.deepEqual(
  reviewPreflight.lockedTimeline.map((slot) => [slot.start, slot.end]),
  [[0, 1.7], [1.7, 3.3], [3.3, 5.3], [5.3, 8], [8, 9.8], [9.8, 11.5], [11.5, 13.2], [13.2, 15]],
);
assert.ok(reviewPreflight.performanceRules.some((rule) => /Natural, restrained performance/i.test(rule)));
assert.ok(!reviewPreflight.performanceRules.some((rule) => /Write 2-3 concrete micro-behaviors|Include at least ONE natural unguarded/i.test(rule)), "AI-tell micro-acting must be removed from preflight");
assert.ok(reviewPreflight.performanceRules.some((rule) => /Avoid AI-ad staging/i.test(rule)));
assert.ok(reviewPreflight.dialogueRules.some((rule) => /30-40/.test(rule)));
assert.ok(reviewPreflight.dialogueRules.some((rule) => /real person talking to a friend|not an ad script|natural contractions/i.test(rule)));
assert.ok(reviewPreflight.continuityRules.some((rule) => /label color/i.test(rule)));
assert.ok(reviewPreflight.continuityRules.some((rule) => /Physical action completion/.test(rule)));
const productPreflight = buildPromptOptimizationPreflight("higgsfield-ugc-product-local", 15);
assert.ok(productPreflight);
assert.equal(productPreflight.expectedCutCount, 4);
assert.deepEqual(
  productPreflight.lockedTimeline.map((slot) => [slot.start, slot.end]),
  [[0, 2.5], [2.5, 7], [7, 11], [11, 15]],
);
assert.equal(buildPromptOptimizationPreflight("wards-build-in", 15), null);

const skillsRoot = path.join(process.cwd(), "skills");
const manifest = JSON.parse(fs.readFileSync(path.join(skillsRoot, "manifest.json"), "utf8"));
const activePackManifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), "docs/skills/packs/manifest.json"), "utf8"));
const activeSlugs = new Set(activePackManifest.skills.map((entry) => entry.slug));

assert.equal(PROMPT_SKILL_FILES_VERSION, "runtime-skills-2026-12-29-v2");
assert.ok(PROMPT_SKILL_FULL_MAX_CHARS >= 250_000);
assert.equal(manifest.skillCount, 17, "17 complete local skill directories are bundled");
assert.equal(manifest.activeSkillCount, 10, "10 of them are active workspace skills");
assert.equal(manifest.craftReferenceCount, 7, "7 active skills include references/craft.md");
assert.equal(activeSlugs.size, 10);
assert.equal(manifest.skills.filter((entry) => entry.activeInWorkspace).length, 10);
assert.equal(manifest.skills.filter((entry) => entry.hasCraftReference).length, 7);

for (const entry of manifest.skills) {
  const dir = path.join(skillsRoot, entry.slug);
  assert.ok(fs.existsSync(path.join(dir, "SKILL.md")), `${entry.slug} must have SKILL.md`);
  if (entry.hasCraftReference) {
    assert.ok(fs.existsSync(path.join(dir, "references/craft.md")), `${entry.slug} must have references/craft.md`);
  }
  assert.equal(entry.activeInWorkspace, activeSlugs.has(entry.slug), `${entry.slug} active flag matches workspace manifest`);
}

const product = await loadFullPromptSkillFile("higgsfield-ugc-product-local");
assert.ok(product, "full product skill must load");
assert.ok(product.content.includes("Full skill file: skills/higgsfield-ugc-product-local/SKILL.md"));
assert.ok(product.content.includes("Full skill reference: skills/higgsfield-ugc-product-local/references/craft.md"));
assert.ok(product.content.includes("Authoritative final output contract (overrides conflicting guidance above): skills/higgsfield-ugc-product-local/references/output-contract.md"));
assert.ok(product.content.toLowerCase().includes("authoritative final-output contract"), "runtime skill bundle must carry the authoritative final output contract");
assert.ok(product.content.includes("Reference and quality rules"), "runtime output contract must include reference/quality rules");
assert.ok(product.content.includes("FIRST-PERSON-POV = ONE visible hand"), "full craft hand-count law must reach the optimizer");
assert.ok(product.content.includes("Cap / lid rules"), "full craft cap/lid rules must reach the optimizer");
assert.ok(product.content.includes("Single action per Cut"), "full craft action budget must reach the optimizer");
assert.ok(product.content.includes("MIXED: starts STATIC locked-off"), "full craft POV cadence must reach the optimizer");
assert.equal(product.hasCraftReference, true);
assert.equal(product.hasOutputContract, true);
assert.ok(product.outputContractChars > 1000);
for (const slug of ["higgsfield-brand-film-local","higgsfield-ugc-product-local","higgsfield-ugc-review-local","higgsfield-ugc-try-on-local","higgsfield-ugc-tutorial-local","higgsfield-ugc-unboxing-local","higgsfield-ugc-website-local"]) {
  const loaded = await loadFullPromptSkillFile(slug);
  assert.ok(loaded?.hasOutputContract, `${slug} must bundle its authoritative final output contract`);
  assert.ok(loaded.content.toLowerCase().includes("authoritative final-output contract") || loaded.content.includes("Authoritative final-output contract"), `${slug} contract marker missing`);
}
assert.ok(product.content.length > 120_000, "product skill is the complete file, not the compressed pack");
assert.equal(await loadFullPromptSkillFile("higgsfield-ugc-product-local"), product, "loader caches by slug");

for (const entry of manifest.skills.filter((item) => item.activeInWorkspace)) {
  const loaded = await loadFullPromptSkillFile(entry.slug);
  assert.ok(loaded, `${entry.slug} must load from skills/`);
  assert.equal(loaded.hasCraftReference, entry.hasCraftReference);
  assert.ok(loaded.content.includes(`skills/${entry.slug}/SKILL.md`));
}

assert.equal(await loadFullPromptSkillFile("../secrets"), null, "path traversal slug is rejected");
assert.equal(await loadFullPromptSkillFile("higgsfield-does-not-exist"), null);

const productRuntime = await loadRuntimePromptSkillFile("higgsfield-ugc-product-local");
assert.ok(productRuntime, "runtime product skill must load");
assert.ok(productRuntime.content.includes("Authoritative final output contract: skills/higgsfield-ugc-product-local/references/output-contract.md"));
assert.ok(!productRuntime.content.includes("Full skill reference: skills/higgsfield-ugc-product-local/references/craft.md"), "runtime package must exclude the huge offline craft.md");
assert.ok(productRuntime.content.length < 15_000, "runtime package stays concise for faster optimization");
assert.equal(productRuntime.hasCraftReference, false);
assert.equal(productRuntime.hasOutputContract, true);
const validated = validateWan30OptimizationInput({
  sourcePrompt: "15秒 9:16 1080P 产品展示，瓶装产品放在台面。",
  videoTypeId: "ugc_review",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [],
  skill: {
    slug: "higgsfield-ugc-product-local",
    title: "Product Showcase Video",
    version: `test+runtime-${productRuntime.sha256.slice(0, 12)}`,
    skillMd: productRuntime.content,
  },
});
assert.equal(validated.skill?.skillMd.length, productRuntime.content.length, "optimizer accepts slim runtime skill package");

let captured = null;
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured = input;
  return {
    text: JSON.stringify({
      optimizedPrompt: [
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
      ].join("\n"),
    }),
    providerId: "hook",
    providerLabel: "Hook",
  };
};
const result = await optimizeWan30VideoPrompt(validated);
assert.ok(captured.messages[0].content.startsWith("You are the e-commerce video prompt optimizer for this platform.\nFollow the complete selected local skill package below exactly."));
assert.ok(captured.messages[0].content.includes("Authoritative final output contract"));
assert.ok(captured.messages[0].content.includes("Runtime skill: skills/higgsfield-ugc-product-local/SKILL.md"));
assert.ok(!captured.messages[0].content.includes("Full skill reference: skills/higgsfield-ugc-product-local/references/craft.md"), "runtime model prompt must omit full craft.md");
assert.ok(captured.messages[0].content.length < 40_000, "runtime model context must stay lean");
const capturedPayload = JSON.parse(captured.messages[1].content);
assert.equal(capturedPayload.preflight.skillSlug, "higgsfield-ugc-product-local");
assert.equal(capturedPayload.preflight.lockedTimeline.length, 4);
assert.match(result.optimizerVersion, /\+runtime-[a-f0-9]{12}$/u);
delete globalThis.__dingyuePlatformTextProviderTestHook;

const deployScript = fs.readFileSync("scripts/deploy-aidreamcapes-release.mjs", "utf8");
assert.match(deployScript, /sourcePaths = \[[^\]]*"skills"/u, "release archive must include the skills directory");
const promptSkillsSource = fs.readFileSync("src/lib/prompt-skills.ts", "utf8");
assert.match(promptSkillsSource, /loadRuntimePromptSkillFile/u, "resolver must load the slim runtime skill package");

clearPromptSkillFileCache();
console.log("smoke-prompt-skill-full-files: all assertions passed");
