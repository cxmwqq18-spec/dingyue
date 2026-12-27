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
  clearPromptSkillFileCache,
  PROMPT_SKILL_FILES_VERSION,
  PROMPT_SKILL_FULL_MAX_CHARS,
} = jiti("../src/lib/prompt-skill-files.ts");
const { validateWan30OptimizationInput, optimizeWan30VideoPrompt } = jiti("../src/lib/wan30-video-prompt-optimizer.ts");

const skillsRoot = path.join(process.cwd(), "skills");
const manifest = JSON.parse(fs.readFileSync(path.join(skillsRoot, "manifest.json"), "utf8"));
const activePackManifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), "docs/skills/packs/manifest.json"), "utf8"));
const activeSlugs = new Set(activePackManifest.skills.map((entry) => entry.slug));

assert.equal(PROMPT_SKILL_FILES_VERSION, "full-skills-2026-12-28-v1");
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
assert.ok(product.content.includes("FIRST-PERSON-POV = ONE visible hand"), "full craft hand-count law must reach the optimizer");
assert.ok(product.content.includes("Cap / lid rules"), "full craft cap/lid rules must reach the optimizer");
assert.ok(product.content.includes("Single action per Cut"), "full craft action budget must reach the optimizer");
assert.ok(product.content.includes("MIXED: starts STATIC locked-off"), "full craft POV cadence must reach the optimizer");
assert.equal(product.hasCraftReference, true);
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
    version: `test+full-${product.sha256.slice(0, 12)}`,
    skillMd: product.content,
  },
});
assert.equal(validated.skill?.skillMd.length, product.content.length, "optimizer accepts full skill > old 60k cap");

let captured = null;
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured = input;
  return {
    text: JSON.stringify({
      optimizedPrompt: [
        "Style & Mood: UGC iPhone aesthetic — soft window light, vertical 9:16, 15 seconds.",
        "Narrative Summary: Product introduction then clean closing.",
        "Dynamic Description:",
        "Cut 1 (0-15s) — STATIC locked-off: The product rests on a kitchen counter in natural light with five subtle environmental beats and no speaking person.",
        "Static Description: Pale kitchen counter with soft window light from the left.",
        "Audio: Off-screen female voiceover with natural room tone, no on-camera dialogue.",
        "Shot on iPhone, natural ambient light. Avoid product appearance drift, extra hands, on-screen text and unsubscribed claims.",
      ].join("\n"),
    }),
    providerId: "hook",
    providerLabel: "Hook",
  };
};
const result = await optimizeWan30VideoPrompt(validated);
assert.ok(captured.messages[0].content.startsWith("You are the e-commerce video prompt optimizer for this platform.\nFollow the complete selected local skill package below exactly."));
assert.ok(captured.messages[0].content.includes("ONE visible hand"));
assert.ok(captured.messages[0].content.includes("Cap / lid rules"));
assert.match(result.optimizerVersion, /\+full-[a-f0-9]{12}$/u);
delete globalThis.__dingyuePlatformTextProviderTestHook;

const deployScript = fs.readFileSync("scripts/deploy-aidreamcapes-release.mjs", "utf8");
assert.match(deployScript, /sourcePaths = \[[^\]]*"skills"/u, "release archive must include the skills directory");
const promptSkillsSource = fs.readFileSync("src/lib/prompt-skills.ts", "utf8");
assert.match(promptSkillsSource, /loadFullPromptSkillFile/u, "resolver must load the full file package");

clearPromptSkillFileCache();
console.log("smoke-prompt-skill-full-files: all assertions passed");
