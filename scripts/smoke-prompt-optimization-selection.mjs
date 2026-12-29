#!/usr/bin/env node
// Regression coverage for keeping optimizer requests aligned with active prompt styles.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

function loadTs(relativePath, resolveDependency = () => { throw new Error("Unexpected import"); }) {
  const source = fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", output)(resolveDependency, mod, mod.exports);
  return mod.exports;
}

const aliases = loadTs("src/lib/prompt-style-aliases.ts");
const choice = loadTs("src/lib/prompt-optimization-choice.ts", (id) => {
  if (id === "./prompt-style-aliases") return aliases;
  throw new Error(`Unexpected import: ${id}`);
});

const active = [
  { slug: "higgsfield-ugc-product-local", isDefault: true, kind: "style" },
  { slug: "higgsfield-ugc-review-local", isDefault: false, kind: "style" },
  { slug: "higgsfield-ugc-tutorial-local", isDefault: false, kind: "style" },
  { slug: "higgsfield-ad-multiplier-local", isDefault: false, kind: "operation" },
  { slug: "higgsfield-marketing-adapt-video-local", isDefault: false, kind: "operation" },
  { slug: "higgsfield-marketing-hook-variants-local", isDefault: false, kind: "operation" }
];

assert.equal(choice.resolveActivePromptStyleSlug(active, ""), "higgsfield-ugc-product-local");
assert.equal(choice.resolveActivePromptStyleSlug(active, "professional"), "higgsfield-ugc-product-local", "scene style must not leak into optimizer slug");
assert.equal(choice.resolveActivePromptStyleSlug(active, "relaxed_daily"), "higgsfield-ugc-product-local");
assert.equal(choice.resolveActivePromptStyleSlug(active, "higgsfield-ugc-review-local"), "higgsfield-ugc-review-local");
assert.equal(choice.resolveActivePromptStyleSlug(active, "ugc_review"), "higgsfield-ugc-review-local", "legacy alias resolves to active style");
assert.equal(choice.resolveActivePromptStyleSlug(active, "higgsfield-ad-multiplier-local"), "higgsfield-ugc-product-local", "operation cannot be sent as base style");
assert.equal(choice.resolveActivePromptStyleSlug([], "professional"), "higgsfield-ugc-review-local", "built-in fallback uses the default review style");
assert.equal(choice.resolveActivePromptStyleSlug([{ slug: "higgsfield-brand-film-local", isDefault: true, kind: "style" }], "professional"), "higgsfield-brand-film-local", "uses the active site default");

assert.equal(choice.resolveActivePromptOperationSlug(active, "higgsfield-ad-multiplier-local"), "higgsfield-ad-multiplier-local");
assert.equal(choice.resolveActivePromptOperationSlug(active, "professional"), "");
assert.equal(choice.resolveActivePromptOperationSlug(active, "higgsfield-brand-film-local"), "");
assert.equal(choice.resolveActivePromptOperationSlug(active, "retired-operation"), "");
assert.equal(choice.resolveActivePromptOperationSlug([], "higgsfield-ad-multiplier-local"), "");

assert.equal(choice.resolvePromptStyleForTaskVariation("professional", active), "higgsfield-ugc-product-local");
assert.equal(choice.resolvePromptStyleForTaskVariation("relaxed_daily", active), "higgsfield-ugc-product-local");
assert.equal(choice.resolvePromptStyleForTaskVariation("higgsfield-ugc-review-local", active), "higgsfield-ugc-review-local");
assert.equal(choice.resolvePromptStyleForTaskVariation("higgsfield-ad-multiplier-local", active), "higgsfield-ugc-product-local");
assert.equal(choice.resolvePromptStyleForTaskVariation("ugc_review", active), "higgsfield-ugc-review-local");

console.log(JSON.stringify({ ok: true, assertions: 18, workspace: "prompt-optimization-selection" }));
