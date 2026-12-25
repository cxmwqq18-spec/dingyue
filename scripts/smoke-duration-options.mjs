import assert from "node:assert/strict";
import createJiti from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": "./src" } });
const { durationChoiceSeconds } = await jiti.import("../src/lib/aidreamcapes-workspace/duration-options.ts");

// Tier families keep only their published seconds.
assert.deepEqual(durationChoiceSeconds({ min: 5, max: 30, tiers: [15, 5, 10, 5] }), [5, 10, 15]);
assert.deepEqual(durationChoiceSeconds({ min: 15, max: 15, tiers: [15] }), [15]);
// Per-second families list every whole second in their allowed window.
assert.deepEqual(durationChoiceSeconds({ min: 5, max: 30 }), Array.from({ length: 26 }, (_item, index) => 5 + index));
assert.equal(durationChoiceSeconds({ min: 5, max: 30 }).length, 26);
assert.equal(durationChoiceSeconds({ min: 5, max: 30 })[0], 5);
assert.equal(durationChoiceSeconds({ min: 5, max: 30 }).at(-1), 30);
assert.deepEqual(durationChoiceSeconds({ min: 1.2, max: 4.8 }), [2, 3, 4]);
assert.deepEqual(durationChoiceSeconds({ min: 5, max: 4 }), []);

console.log(JSON.stringify({
  ok: true,
  tierOptions: durationChoiceSeconds({ min: 5, max: 30, tiers: [5, 6, 8, 10, 15, 30] }),
  rangeOptionCount: durationChoiceSeconds({ min: 5, max: 30 }).length
}, null, 2));
