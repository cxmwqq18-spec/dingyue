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
  alias: {
    "@": sourceRoot,
    "server-only": path.join(sourceRoot, "lib/storefront-context/types.ts")
  }
});
const { modelFamilyFor, groupProvidersByFamily } = jiti("../src/lib/ai-model-family.ts");

const expected = [
  ["seedance-2.6-flash", "seedance-2.6-flash", "Seedance 2.6 Flash", undefined],
  ["seedance-2.6-flash-sl", "seedance-2.6-flash", "Seedance 2.6 Flash", "sl"],
  ["seedance-2.6-flash-sl-fixed720", "seedance-2.6-flash", "Seedance 2.6 Flash", "sl · fixed720"],
  ["seedance-2.6-flash-sl-qc", "seedance-2.6-flash", "Seedance 2.6 Flash", "sl · qc"],
  ["seedance-2.6-flash-sl-welfare", "seedance-2.6-flash", "Seedance 2.6 Flash", "sl · welfare"],
  ["seedance-2.6-flash-720p", "seedance-2.6-flash", "Seedance 2.6 Flash", "720p"],
  ["seedance-2-6-promo", "seedance-2.6", "Seedance 2.6", "promo"],
  ["seedance-2.0-promo", "seedance-2.0", "Seedance 2.0", "promo"],
  ["seedance-2.5-promo", "seedance-2.5", "Seedance 2.5", "promo"],
  ["seedance-2.6-pro", "seedance-2.6", "Seedance 2.6", "pro"],
  ["seedance-2.0-fast", "seedance-2.0-fast", "Seedance 2.0 Fast", undefined]
];
for (const [modelType, key, displayName, variantLabel] of expected) {
  const family = modelFamilyFor({ modelType });
  assert.equal(family.key, key, `${modelType} key`);
  assert.equal(family.displayName, displayName, `${modelType} displayName`);
  assert.equal(family.variantLabel, variantLabel, `${modelType} variantLabel`);
}

const families = groupProvidersByFamily(expected
  .filter(([modelType]) => modelType.startsWith("seedance-2.6-flash"))
  .map(([modelType]) => ({ id: `channel-${modelType}`, modelType, providerType: "video", enabled: true, preferred: false })));
assert.equal(families.length, 1, "All Seedance 2.6 Flash delivery lanes belong to one public family");
assert.equal(families[0].key, "seedance-2.6-flash");
assert.equal(families[0].channels.length, 6);

console.log(JSON.stringify({
  ok: true,
  checked: expected.length,
  mergedSeedance26FlashChannels: families[0].channels.length
}));
