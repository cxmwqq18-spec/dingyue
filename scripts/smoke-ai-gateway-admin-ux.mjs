#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const panel = read("src/components/platform/platform-ai-provider-panel.tsx");
const route = read("src/app/api/platform/ai-providers/route.ts");
const store = read("src/lib/stores/platform-store.ts");
const selectionSettings = read("src/lib/stores/ai-selection-settings.ts");

for (const marker of [
  "function ProviderDetailDrawer(",
  "gw_detail",
  "dragHandle?:",
  "onDragStart: (event: ReactDragEvent<HTMLElement>) => void",
  "action: \"reorder_group\"",
  "activateManual: true",
  "拖拽调整模型执行顺序，松手自动保存",
  "基础信息",
  "接入与鉴权",
  "能力与规格",
  "计费与价格",
  "健康与统计",
  "展示信息",
  "排序与价格",
  "客户可见状态",
  "w-full max-w-[1040px]",
  "items-center justify-center bg-slate-950/45 p-3"
]) {
  assert.ok(panel.includes(marker), `provider panel missing: ${marker}`);
}
assert.ok(!panel.includes("detailsOpen"), "inline sparse details expansion should be replaced by the detail drawer");
assert.ok(panel.includes("setOrDelete(\"gw_detail\", detailProviderId, \"\")"), "detail drawer must sync gw_detail URL state");

const reorderBlock = route.indexOf('body.action === "reorder_group"');
const providerRequiredCheck = route.indexOf('if (!body.providerId) return NextResponse.json({ error: "missing_ai_provider" }');
assert.ok(reorderBlock >= 0, "route must handle reorder_group");
assert.ok(providerRequiredCheck > reorderBlock, "reorder_group must be handled before the providerId guard");
assert.ok(route.includes("reorderPlatformAiProviderPrioritiesRelational"), "route must call the reorder store");
assert.ok(route.includes("savedAt: new Date().toISOString()"), "reorder route must return the lightweight fast response");
assert.ok(!route.slice(reorderBlock, route.indexOf('if (!body.providerId)')).includes("await payload()"), "reorder route must not rebuild the full provider payload");

for (const marker of [
  "export async function reorderPlatformAiProviderPrioritiesRelational(",
  "ai_provider_not_in_group",
  "too_many_providers_to_reorder",
  "platform_ai_model_group_channels_reordered",
  "SET \"priority\" = CASE \"id\""
]) {
  assert.ok(store.includes(marker), `platform store missing: ${marker}`);
}

assert.ok(selectionSettings.includes("platform_ai_selection_strategy_updated"), "selection strategy audit should remain");
assert.ok(selectionSettings.includes("syncPlatformState: false"), "strategy/policy audit must not rewrite the legacy platform document on drag-save");
for (const action of ["platform_ai_provider_enabled", "platform_ai_provider_priority_updated", "platform_ai_provider_deleted"]) {
  const index = store.indexOf(`action: params.enabled ? "platform_ai_provider_enabled" : "platform_ai_provider_disabled"`) >= 0 && action === "platform_ai_provider_enabled" ? store.indexOf("platform_ai_provider_enabled") : store.indexOf(`action: "${action}"`);
  assert.ok(index >= 0, `missing audit action ${action}`);
  const tail = store.slice(index, index + 900);
  assert.ok(tail.includes("syncPlatformState: false"), `${action} audit must not rewrite the 25MB legacy platform document`);
}
console.log("smoke-ai-gateway-admin-ux: all assertions passed");
