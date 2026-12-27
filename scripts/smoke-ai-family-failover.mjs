#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import createJiti from "jiti";

const root = process.cwd();
const jiti = createJiti(import.meta.url, { alias: { "@": path.join(root, "src") } });
const selection = jiti("../src/lib/provider-selection-strategy.ts");

assert.equal(selection.providerSelectionStrategy({}), "price", "default strategy must be price");
assert.equal(selection.isProviderSelectionStrategy("speed"), true);
assert.equal(selection.isProviderSelectionStrategy("price"), true);

const providers = [
  { id: "expensive-p0", label: "Expensive P0", priority: 0, preferred: true, priceEnabled: true, priceCredits: 30 },
  { id: "cheap-p5", label: "Cheap P5", priority: 5, preferred: false, priceEnabled: true, priceCredits: 10 },
  { id: "cheap-p2", label: "Cheap P2", priority: 2, preferred: false, priceEnabled: true, priceCredits: 10 },
  { id: "unpriced", label: "Unpriced", priority: 1, preferred: false, priceEnabled: false, priceCredits: 0 }
];
assert.deepEqual(selection.sortProvidersForSelection(providers, "price").map((p) => p.id), ["cheap-p2", "cheap-p5", "expensive-p0", "unpriced"], "price: cheapest first, priced by priority");
assert.deepEqual(selection.sortProvidersForSelection(providers, "price", { creditsOf: (p) => p.id === "expensive-p0" ? 1 : p.priceCredits }).map((p) => p.id)[0], "expensive-p0", "price: request-specific creditsOf wins");
assert.deepEqual(selection.sortProvidersForSelection(providers, "priority").map((p) => p.id), ["expensive-p0", "unpriced", "cheap-p2", "cheap-p5"], "manual priority: P0→P99 first");

const speedProviders = [
  { id: "slow", label: "Slow", priority: 0, priceEnabled: true, priceCredits: 10 },
  { id: "fast", label: "Fast", priority: 9, priceEnabled: true, priceCredits: 20 },
  { id: "untested", label: "Untested", priority: 1, priceEnabled: true, priceCredits: 1 }
];
const stats = {
  slow: { all: { samples: 10, ok: 10, failed: 0, fallbackIn: 0, successRate: 1, p50Ms: 90_000 } },
  fast: { all: { samples: 10, ok: 10, failed: 0, fallbackIn: 0, successRate: 1, p50Ms: 20_000 } }
};
assert.deepEqual(selection.sortProvidersForSelection(speedProviders, "speed", { stats }).map((p) => p.id), ["fast", "slow", "untested"], "speed: fastest tested first, untested last");

const checkSource = (file, patterns, label) => {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  for (const pattern of patterns) assert.ok(source.includes(pattern), `${label}: missing ${pattern}`);
};
checkSource("src/lib/aidreamcapes-workspace/provider.ts", [
  "export function resolveWorkspaceFamilyAttempts(",
  "providerIds: familyAttempts.map((item) => item.id)",
  "fallbackEnabled: familyAttempts.length > 1"
], "workspace family fallback");
checkSource("src/app/api/internal/ai-worker/dispatch/route.ts", [
  "explicitProviderIds",
  "const familyFallback = Array.isArray(familySelection.providerIds)",
  "if (familyFallback) {",
  "const explicitImageFamily"
], "worker family fallback");
checkSource("src/lib/aidreamcapes-workspace/image-models.ts", [
  "export function resolveImageFamilyAttempts("
], "image family fallback");
checkSource("src/app/api/platform/ai-providers/route.ts", [
  'body.action === "set_priority"',
  "priority > 99"
], "priority API range");
checkSource("src/components/platform/platform-ai-provider-panel.tsx", [
  '["price", "价格优先"]',
  '["speed", "速度优先"]',
  '["priority", "手动排序 P0–P99"]',
  '执行顺序 P0–P99'
], "admin UI strategy + priority controls");

console.log("smoke-ai-family-failover: all assertions passed");
