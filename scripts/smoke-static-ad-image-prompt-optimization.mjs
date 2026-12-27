#!/usr/bin/env node

// Static ad image prompt optimizer smoke: structured variants, feedback
// regeneration, reference token normalization and legacy single-prompt support.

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
  alias: {
    "@": sourceRoot,
    "server-only": path.join(sourceRoot, "lib/storefront-context/types.ts"),
  },
});

const { optimizeStaticAdImagePrompt } = jiti("../src/lib/static-ad-image-prompt-optimizer.ts");

const PNG_DATA_URI = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const baseInput = {
  sourcePrompt: "陶瓷马克杯产品图，木桌晨光，突出杯口釉色和把手",
  workflowSlug: "static-ad-product-image",
  aspectRatio: "4:5",
  resolution: "1K",
  referenceImages: [PNG_DATA_URI]
};

const captured = [];
function hookRespond(payloadBuilder) {
  return async (input) => {
    captured.push(input);
    return { text: JSON.stringify(payloadBuilder(input)), providerId: "hook", providerLabel: "Hook" };
  };
}

function validPrompt() {
  return [
    "Premium product photography of a ceramic mug on a wooden table in soft morning window light.",
    "Use uploaded reference 图1 as the exact product appearance anchor; keep glaze color and handle shape unchanged.",
    "Clean composition with balanced negative space, crisp product focus and natural shadows.",
    "Avoid distorted text, altered packaging, extra logos, unreadable letters and invented claims."
  ].join("\n");
}

// 1) Legacy single prompt remains accepted and normalizes 图1 -> @img1.
captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({ optimizedPrompt: validPrompt() }));
const single = await optimizeStaticAdImagePrompt(baseInput);
assert.ok(single.optimizedPrompt.includes("@img1"));
assert.ok(!single.optimizedPrompt.includes("图1"));
assert.equal(single.variants, undefined);
assert.equal(single.suggestions?.length, 3, "legacy image response without suggestions receives fallback options");
assert.match(captured[0].messages[0].content, /"variants":\[\{"title"/);
assert.match(captured[0].messages[0].content, /short English title/);

// 2) Structured multi-version output returns titles, summaries and normalized prompts.
captured.length = 0;
const structuredVariants = [1, 2, 3].map((index) => ({
  title: `Option ${index}`,
  summary: `Image process summary ${index} describing composition, lighting and purpose.`,
  optimizedPrompt: validPrompt()
}));
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  variants: structuredVariants,
  suggestions: [
    { label: "Cleaner background", feedback: "Simplify the background and keep the product as the clear hero." },
    { label: "Stronger rim light", feedback: "Add a subtle rim light to separate the mug from the table." },
    { label: "Bad suggestion", feedback: "中文建议无效" }
  ]
}));
const multi = await optimizeStaticAdImagePrompt({ ...baseInput, requestedOutputCount: 3 });
assert.equal(multi.variants?.length, 3);
assert.equal(multi.suggestions?.length, 2);
assert.equal(multi.suggestions?.[0].label, "Cleaner background");
assert.deepEqual(multi.variants?.map((variant) => variant.title), ["Option 1", "Option 2", "Option 3"]);
assert.ok(multi.variants?.every((variant) => variant.summary.includes("Image process summary")));
assert.ok(multi.variants?.every((variant) => variant.optimizedPrompt.includes("@img1") && !variant.optimizedPrompt.includes("图1")));
assert.ok(multi.optimizedPrompt.includes("Version 1\n") && multi.optimizedPrompt.includes("Version 3\n"));
const multiPayload = JSON.parse(captured[0].messages[1].content[0].text);
assert.equal(multiPayload.requestedOutputCount, 3);

// 3) Missing structured variants or wrong count is rejected.
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({ optimizedPrompt: validPrompt() }));
await assert.rejects(() => optimizeStaticAdImagePrompt({ ...baseInput, requestedOutputCount: 3 }), /variants_required/u);
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({ variants: structuredVariants.slice(0, 2) }));
await assert.rejects(() => optimizeStaticAdImagePrompt({ ...baseInput, requestedOutputCount: 3 }), /version_count_invalid/u);

// 4) Feedback regeneration sends previousPrompt + feedback and returns fresh variants.
captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  variants: structuredVariants.slice(0, 2).map((variant, index) => ({
    ...variant,
    title: `Revised ${index + 1}`,
    summary: `Revised image process summary ${index + 1}.`
  }))
}));
const revised = await optimizeStaticAdImagePrompt({
  ...baseInput,
  requestedOutputCount: 2,
  previousPrompt: validPrompt().replace("图1", "@img1"),
  feedback: "Make the lighting more premium and keep the product centered."
});
assert.equal(revised.variants?.length, 2);
assert.equal(revised.variants?.[0].title, "Revised 1");
const revisedPayload = JSON.parse(captured[0].messages[1].content[0].text);
assert.equal(revisedPayload.feedback, "Make the lighting more premium and keep the product centered.");
assert.ok(revisedPayload.previousPrompt.includes("Premium product photography"));
assert.equal(revisedPayload.requestedOutputCount, 2);
await assert.rejects(() => optimizeStaticAdImagePrompt({
  ...baseInput,
  requestedOutputCount: 2,
  feedback: "Make it cleaner."
}), /previous_prompt_required/u);

delete (globalThis).__dingyuePlatformTextProviderTestHook;
console.log("smoke-static-ad-image-prompt-optimization: all assertions passed");
