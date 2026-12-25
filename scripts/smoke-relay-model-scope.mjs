import assert from "node:assert/strict";
import createJiti from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": "./src" } });
const { classifyRelayModels, splitRelayModelsForSync } = await jiti.import("../src/lib/relay-model-catalog.ts");

const upstream = [
  // Allowed families: Seedance 2.0 / 2.5 / 2.6
  ["seedance-2.0", ["openai", "openai-video"]],
  ["seedance-2.0-fast", ["openai", "openai-video"]],
  ["Seedance 2.0 Mini", ["openai", "openai-video"]],
  ["seedance-2-0-promo", ["openai", "openai-video"]],
  ["seedance-2-0-official", ["openai", "openai-video"]],
  ["seedance-2-5", ["openai", "openai-video"]],
  ["seedance-2-5-promo", ["openai", "openai-video"]],
  ["seedance-2.5-flash", ["openai", "openai-video"]],
  ["seedance-2-6", ["openai", "openai-video"]],
  ["seedance-2-6-promo", ["openai", "openai-video"]],
  ["seedance-2.6", ["openai", "openai-video"]],
  ["seedance-2.6-flash", ["openai", "openai-video"]],
  ["seedance-2.6-pro", ["openai", "openai-video"]],
  // Allowed families: Wan 3.0 / HappyWan / Kling 4.0 / 4.5
  ["wan-3.0", ["openai", "openai-video"]],
  ["wan-3-0", ["openai", "openai-video"]],
  ["wan-3", ["openai", "openai-video"]],
  ["wan-3.0-pro", ["openai", "openai-video"]],
  ["happywan", ["openai", "openai-video"]],
  ["happywan-1", ["openai", "openai-video"]],
  ["kling-omni-4.0", ["openai", "openai-video"]],
  ["kling-v4", ["openai", "openai-video"]],
  ["kling-4.5-preview", ["openai", "openai-video"]],
  ["kling-v4-5-preview", ["openai", "openai-video"]],
  // Hidden special variants inside allowed families stay hidden.
  ["seedance-2-0-special", ["openai", "openai-video"]],
  ["seedance-2-6-special", ["openai", "openai-video"]],
  ["wan-3-0-special", ["openai", "openai-video"]],
  ["happywan-special", ["openai", "openai-video"]],
  // Out-of-scope generation models.
  ["gpt-image-2", ["image-generation", "openai"]],
  ["doubao-seedream-5-5", ["image-generation", "openai"]],
  ["grok-imagine-video-1.5", ["openai", "openai-video"]],
  ["veo-4-omni", ["openai", "openai-video"]],
  ["magi-2", ["openai", "openai-video"]],
  ["magi-2-special", ["openai", "openai-video"]],
  ["MiniMax-H3", ["openai", "openai-video"]],
  ["minimax_h3-768p", ["openai", "openai-video"]],
  ["kling-3.0", ["openai", "openai-video"]],
  ["wan-2.6", ["openai", "openai-video"]],
  ["seedance-2.7", ["openai", "openai-video"]],
  // Non-generation models are ignored as before.
  ["gpt-5.5", ["openai"]],
  ["deepseek-v4.1-flash", ["openai"]]
].map(([id, endpointTypes]) => ({ id, endpointTypes }));
const models = classifyRelayModels(upstream);

const all = splitRelayModelsForSync(models, { yinglingFamilyScope: false });
assert.equal(all.restricted, false);
assert.equal(all.outOfScope, 0);
assert.equal(all.visible.length, 33);
assert.equal(all.hidden.length, 5);

const scoped = splitRelayModelsForSync(models, { yinglingFamilyScope: true });
assert.equal(scoped.restricted, true);
assert.equal(scoped.visible.length, 25);
assert.equal(scoped.hidden.length, 4);
assert.equal(scoped.outOfScope, 9);
assert.deepEqual(scoped.hidden.map((model) => model.modelId).sort(), [
  "happywan-special",
  "seedance-2-0-special",
  "seedance-2-6-special",
  "wan-3-0-special"
]);
assert.ok(scoped.visible.some((model) => model.modelId === "gpt-image-2"));
assert.ok(scoped.visible.some((model) => model.modelId === "doubao-seedream-5-5"));
for (const model of scoped.visible) {
  if (model.capability === "image") continue;
  assert.ok(!/grok|veo|magi|minimax|kling-3|wan-2|seedance-2\.7/.test(model.modelId), `unexpected video model in yingling scope: ${model.modelId}`);
}
assert.ok(scoped.visible.some((model) => model.modelId === "happywan-1"));
assert.ok(scoped.visible.some((model) => model.modelId === "kling-v4"));
assert.ok(scoped.visible.some((model) => model.modelId === "kling-v4-5-preview"));
assert.ok(scoped.visible.some((model) => model.modelId === "seedance-2.6-flash"));

console.log(JSON.stringify({
  ok: true,
  yinglingVisible: scoped.visible.length,
  yinglingHidden: scoped.hidden.length,
  yinglingOutOfScope: scoped.outOfScope
}, null, 2));
