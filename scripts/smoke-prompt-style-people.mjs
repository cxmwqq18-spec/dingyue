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
  promptPeopleLabel,
  promptStyleKind,
  isPromptStyleOperation
} = jiti("../src/lib/prompt-style-aliases.ts");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "docs/skills/packs/manifest.json"), "utf8"));

assert.equal(UNIFIED_PROMPT_STYLES.length, 10, "expected 10 prompt styles");
assert.equal(manifest.skills.length, 10, "expected 10 manifest skills");
for (const entry of manifest.skills) {
  const style = UNIFIED_PROMPT_STYLES.find((item) => item.slug === entry.slug);
  assert.ok(style, `${entry.slug}: missing from UNIFIED_PROMPT_STYLES`);
  assert.ok(style.title.trim(), `${entry.slug}: missing title`);
  assert.ok(style.peopleHint.trim(), `${entry.slug}: missing peopleHint`);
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

assert.equal(promptPeopleLabel("higgsfield-ugc-product-local"), "People: No presenter needed; hands optional");
assert.equal(promptPeopleLabel("higgsfield-ugc-review-local"), "People: Creator speaks on camera");
assert.equal(promptPeopleLabel("higgsfield-ugc-tutorial-local"), "People: Hands-on demo with presenter");
assert.equal(promptPeopleLabel("higgsfield-ugc-unboxing-local"), "People: Creator speaks on camera");
assert.equal(promptPeopleLabel("higgsfield-ugc-try-on-local"), "People: Creator wears product on camera");
assert.equal(promptPeopleLabel("higgsfield-ugc-website-local"), "People: Presenter speaks on camera");
assert.equal(promptPeopleLabel("higgsfield-brand-film-local"), "People: Presenter optional");
assert.equal(
  promptPeopleLabel("higgsfield-ugc-product-local", "higgsfield-ad-multiplier-local"),
  "People: No presenter needed; hands optional (same as base style)"
);
assert.equal(
  promptPeopleLabel("higgsfield-ugc-review-local", "higgsfield-marketing-adapt-video-local"),
  "People: Creator speaks on camera (same as base style)"
);
assert.equal(
  promptPeopleLabel("higgsfield-ugc-try-on-local", "higgsfield-marketing-hook-variants-local"),
  "People: Creator wears product on camera (same as base style)"
);

Module._load = originalLoad;
console.log("smoke-prompt-style-people: all assertions passed");
