#!/usr/bin/env node
import assert from "node:assert/strict";
import Module from "node:module";
import path from "node:path";
import createJiti from "jiti";

const sourceRoot = path.join(process.cwd(), "src");
const originalLoad = Module._load;
Module._load = function load(request, ...args) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...args);
};
const jiti = createJiti(import.meta.url, {
  alias: { "@": sourceRoot, "server-only": path.join(sourceRoot, "lib/storefront-context/types.ts") }
});
const { splitLegacyCombinedOptimizerPrompt } = jiti("../src/lib/prompt-optimizer-history-cleanup.ts");

const versioned = [
  "Version 1",
  "Style & Mood: one\n\nNarrative Summary: first",
  "Version 2",
  "Style & Mood: two\n\nNarrative Summary: second",
  "Version 3",
  "Style & Mood: three\n\nNarrative Summary: third"
].join("\n");
const parts = splitLegacyCombinedOptimizerPrompt(versioned);
assert.equal(parts.length, 3, "combined Version 1/2/3 history must split into three prompts");
assert.ok(parts.every((part) => part.startsWith("Style & Mood:")), "split blocks must start at the prompt template");
assert.ok(parts.every((part) => !/^Version /im.test(part)), "split blocks must drop Version headers");
assert.deepEqual(parts.map((part) => part.split("\n")[0]), ["Style & Mood: one", "Style & Mood: two", "Style & Mood: three"]);

const repeatedSections = "Style & Mood: first\n\nAudio: one\n\nStyle & Mood: second\n\nAudio: two";
assert.equal(splitLegacyCombinedOptimizerPrompt(repeatedSections).length, 2, "repeated Style & Mood blocks must split without Version headers");

const valid = 'Style & Mood: one\n\nDynamic Description:\nCut 1: She says: "Version 1" now. Hard cut to.';
assert.deepEqual(splitLegacyCombinedOptimizerPrompt(valid), [valid], "a valid single prompt with Version 1 in dialogue must stay intact");
assert.deepEqual(splitLegacyCombinedOptimizerPrompt("   "), [], "blank history prompt must be ignored");

console.log(JSON.stringify({ ok: true, splitVersioned: parts.length, splitRepeatedSections: 2 }));
