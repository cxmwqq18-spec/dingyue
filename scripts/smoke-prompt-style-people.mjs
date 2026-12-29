#!/usr/bin/env node

// Prompt style people hints smoke: every manifest skill must carry explicit
// people metadata; base styles never inherit, enhancement operations always
// inherit; the selected-style note resolves the base rule for combinations.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import createJiti from "jiti";

process.env.NODE_ENV = "test";
const originalLoad = Module._load;
Module._load = function load(request, ...args) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...args);
};
const root = process.cwd();
const jiti = createJiti(import.meta.url, {
  alias: {
    "@": path.join(root, "src"),
    "server-only": path.join(root, "src/lib/storefront-context/types.ts")
  }
});

const {
  UNIFIED_PROMPT_STYLES,
  promptPeopleBadge,
  promptPeopleLabel,
  promptStyleKind,
  isPromptStyleOperation
} = jiti("../src/lib/prompt-style-aliases.ts");
const { PROMPT_SKILL_GUIDES } = jiti("../src/lib/prompt-skill-guides.ts");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "docs/skills/packs/manifest.json"), "utf8"));

assert.equal(UNIFIED_PROMPT_STYLES.length, 10, "expected 10 prompt styles");
assert.equal(manifest.skills.length, 10, "expected 10 manifest skills");
for (const entry of manifest.skills) {
  const style = UNIFIED_PROMPT_STYLES.find((item) => item.slug === entry.slug);
  assert.ok(style, `${entry.slug}: missing from UNIFIED_PROMPT_STYLES`);
  assert.ok(style.title.trim(), `${entry.slug}: missing title`);
  assert.ok(style.peopleHint.trim(), `${entry.slug}: missing peopleHint`);
  assert.ok(style.summary.trim(), `${entry.slug}: missing menu summary`);
  assert.ok(style.summary.length <= 64, `${entry.slug}: menu summary should stay concise`);
  const guide = PROMPT_SKILL_GUIDES[entry.slug];
  assert.ok(guide?.description.trim(), `${entry.slug}: missing details description`);
  assert.ok(guide.bestFor.length >= 1 && guide.bestFor.every((item) => item.trim()), `${entry.slug}: missing bestFor`);
  assert.ok(guide.examples.length >= 1 && guide.examples[0].input.trim() && guide.examples[0].output.trim(), `${entry.slug}: missing example`);
  const packText = fs.readFileSync(path.join(root, "docs/skills/packs", entry.file), "utf8");
  const packTitle = /^title:\s*(.+)$/m.exec(packText)?.[1]?.trim();
  assert.equal(packTitle, style.title, `${entry.slug}: pack title must equal UI title`);
  if (style.kind === "operation") {
    assert.equal(style.people, "inherit", `${entry.slug}: operations must inherit people rules`);
    assert.equal(isPromptStyleOperation(style.slug), true);
  } else {
    assert.notEqual(style.people, "inherit", `${entry.slug}: base styles must define people rules`);
    assert.equal(isPromptStyleOperation(style.slug), false);
  }
  assert.equal(promptStyleKind(style.slug), style.kind);
}

assert.deepEqual(
  UNIFIED_PROMPT_STYLES.filter((style) => style.kind === "style").map((style) => style.slug),
  [
    "higgsfield-ugc-review-local",
    "higgsfield-ugc-tutorial-local",
    "higgsfield-ugc-unboxing-local",
    "higgsfield-ugc-try-on-local",
    "higgsfield-ugc-website-local",
    "higgsfield-brand-film-local",
    "higgsfield-ugc-product-local"
  ],
  "on-camera styles must come first; review remains the default style"
);
assert.equal(UNIFIED_PROMPT_STYLES.find((style) => style.slug === "higgsfield-ugc-review-local")?.isDefault, true, "Product Review is the default style");
assert.equal(UNIFIED_PROMPT_STYLES.find((style) => style.slug === "higgsfield-ugc-product-local")?.isDefault, false, "Product Showcase is no longer the default style");
assert.equal(promptPeopleLabel("higgsfield-ugc-product-local"), "On camera: No presenter (no face shown) · hands optional · off-screen voiceover · no on-screen text or captions");
assert.equal(promptPeopleLabel("higgsfield-ugc-review-local"), "On camera: Creator speaks to camera (face shown)");
assert.equal(promptPeopleLabel("higgsfield-ugc-tutorial-local"), "On camera: Presenter demonstrates step by step (face shown) · step captions on screen");
assert.equal(promptPeopleLabel("higgsfield-ugc-unboxing-local"), "On camera: Creator opens the package on camera (face shown)");
assert.equal(promptPeopleLabel("higgsfield-ugc-try-on-local"), "On camera: Creator wears and styles the product on camera (face shown)");
assert.equal(promptPeopleLabel("higgsfield-ugc-website-local"), "On camera: Presenter talks through the website or app (face shown)");
assert.equal(promptPeopleLabel("higgsfield-brand-film-local"), "On camera: Presenter optional (face shown when a presenter is used) · cinematic brand film");
assert.equal(promptPeopleBadge("higgsfield-ugc-review-local"), "On camera");
assert.equal(promptPeopleBadge("higgsfield-ugc-tutorial-local"), "On camera");
assert.equal(promptPeopleBadge("higgsfield-ugc-unboxing-local"), "On camera");
assert.equal(promptPeopleBadge("higgsfield-ugc-try-on-local"), "On camera");
assert.equal(promptPeopleBadge("higgsfield-ugc-website-local"), "On camera");
assert.equal(promptPeopleBadge("higgsfield-brand-film-local"), "Presenter optional");
assert.equal(promptPeopleBadge("higgsfield-ugc-product-local"), "Voiceover only");
const composerSource = fs.readFileSync(path.join(root, "src/components/aidreamcapes-workspace/home-composer.tsx"), "utf8");
assert.ok(composerSource.includes("badge: promptPeopleBadge(skill.slug)"), "style picker must pass short on-camera badges");
assert.ok(composerSource.includes("card: true"), "style picker must render roomy choice-card rows");
assert.equal(composerSource.includes("AI actor selected:"), false, "no-presenter actor warning must stay hidden");
assert.equal(composerSource.includes("optimizerPeopleWarning"), false, "no-presenter actor warning UI must stay hidden");
assert.ok(composerSource.includes("PROMPT_SKILL_GUIDES"), "video style dropdown must use full guide descriptions");
assert.ok(composerSource.includes("styleOptionHint"), "video style options must combine description and on-camera rule");
assert.ok(composerSource.includes("Style guide"), "style guide must have a visible entry in the optimizer panel");
assert.ok(composerSource.includes("skills={basePromptStyles}"), "style guide dialog must only receive base styles");
assert.equal(composerSource.includes("Enhance:"), false, "Enhance dropdown must stay hidden from the composer");
assert.equal(composerSource.includes('ariaLabel="Enhancement"'), false, "Enhancement picker must stay hidden from the composer");
assert.equal(composerSource.includes("optimizerDetailsLink"), false, "old tiny Details link must stay removed");
Module._load = originalLoad;
console.log("smoke-prompt-style-people: all assertions passed");
