#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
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
const {
  findOptimizerPromptMatch,
  normalizeOptimizerPromptForMatch,
  optimizerContextsMatch,
  parseOptimizerHistoryContext
} = jiti("../src/lib/prompt-optimizer-history.ts");

assert.equal(normalizeOptimizerPromptForMatch("  A\r\nB  "), "A\nB");
assert.equal(optimizerContextsMatch(undefined, { medium: "video", skillSlug: "x" }), true, "legacy history remains matchable");
const videoContext = parseOptimizerHistoryContext({
  medium: "video",
  videoTypeId: "ugc_review",
  skillSlug: "higgsfield-ugc-review-local",
  operationSlug: "",
  durationSeconds: 30,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceUrls: ["/a.png", "/b.png"]
});
assert.ok(videoContext);
assert.equal(optimizerContextsMatch(videoContext, { ...videoContext }), true);
assert.equal(optimizerContextsMatch(videoContext, { ...videoContext, referenceUrls: ["/b.png", "/a.png"] }), false, "reordered references must not reuse an old result");
assert.equal(optimizerContextsMatch(videoContext, { ...videoContext, durationSeconds: 15 }), false, "changed duration must start a fresh optimization");
assert.equal(optimizerContextsMatch(videoContext, { ...videoContext, skillSlug: "other" }), false, "changed style must start a fresh optimization");
assert.equal(optimizerContextsMatch(parseOptimizerHistoryContext({ medium: "video", skillSlug: "legacy-shape" }), { medium: "video", skillSlug: "new-style" }), false);

const batches = [
  { variants: [{ prompt: "First optimized prompt" }], context: parseOptimizerHistoryContext({ medium: "video", durationSeconds: 15 }) },
  { variants: [{ prompt: "Second optimized prompt" }], context: parseOptimizerHistoryContext({ medium: "video", durationSeconds: 30 }) }
];
assert.deepEqual(findOptimizerPromptMatch(batches, "  Second optimized prompt\n", { medium: "video", durationSeconds: 30 }), { batchIndex: 1, variantIndex: 0 });
assert.equal(findOptimizerPromptMatch(batches, "Second optimized prompt", { medium: "video", durationSeconds: 15 }), undefined);
assert.equal(findOptimizerPromptMatch(batches, "Unrelated prompt", { medium: "video", durationSeconds: 30 }), undefined);

const workspace = fs.readFileSync("src/components/aidreamcapes-workspace/workspace.tsx", "utf8");
assert.match(workspace, /findOptimizerResultMatch/);
assert.match(workspace, /openExistingOptimizerResult\("video", source\)/, "direct video optimize click must reopen a matching result");
assert.match(workspace, /openExistingOptimizerResult\("image", imageSource\)/, "direct image optimize click must reopen a matching result");
assert.match(workspace, /onViewLastOptimization: \(\) => openLatestOptimizerResult/, "composer receives the history-view action");
assert.match(workspace, /optimizationResultMatchesPrompt/);
assert.doesNotMatch(workspace, /setPromptBeforeOptimize\(null\);\n    setOptimizerFeedback\(""\);\n    setOptimizerVariantIndex\(0\);\n    setCopiedOptimizedPrompt\(false\);\n    setPromptOptimizer\(\{\n      status: "succeeded",\n      sourcePrompt: conversation\.sourcePrompt/, "opening an existing result must preserve Undo original");
assert.match(workspace, /async function writeTextToClipboard/, "earlier prompt copy must support clipboard fallback");
assert.match(workspace, /Copy earlier prompt/, "earlier prompt cards must expose a copy control");
assert.match(workspace, /optimizerHistoryCopyDone/, "copy control must show copied feedback");
const optimizerCss = fs.readFileSync("src/components/aidreamcapes-workspace/workspace.module.css", "utf8");
assert.match(optimizerCss, /\.optimizerHistoryCopy\s*\{/);
assert.match(optimizerCss, /\.optimizerHistoryOpen\s*\{/);

const composer = fs.readFileSync("src/components/aidreamcapes-workspace/home-composer.tsx", "utf8");
assert.match(composer, /optimizerHistoryButton/);
assert.match(composer, /View optimized prompt/);
assert.match(composer, /View last result/);
assert.match(composer, /onViewLastOptimization/);
assert.match(composer, /Open the optimized prompt for this text without running it again/);

const css = fs.readFileSync("src/components/aidreamcapes-workspace/home-composer.module.css", "utf8");
assert.match(css, /\.optimizerHistoryButton\s*\{/);
assert.match(css, /\.optimizerHistoryButtonCurrent\s*\{/);
assert.match(css, /\.optimizerHistoryCount\s*\{/);

console.log(JSON.stringify({ ok: true, suite: "prompt-optimizer-history-view", checks: 21 }));
