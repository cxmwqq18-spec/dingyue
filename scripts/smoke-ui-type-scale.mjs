#!/usr/bin/env node
/**
 * Guards the workspace control type scale: interactive copy (buttons, chips,
 * tabs, selects, counters) must stay at 10–13px. Body copy may use 14px; 15–16px
 * is reserved for titles, so control selectors are checked for 15/16px only.
 *
 * Run: node scripts/smoke-ui-type-scale.mjs
 */
import fs from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "src/components/aidreamcapes-workspace");
const files = fs.readdirSync(dir).filter((name) => name.endsWith(".css"));
const controlSelector = /(button|btn|control|upload|tab|chip|pill|setting|select|option|footerNote|referenceCount|modeButton|modeChip|action|remove)/i;
const offenders = [];

for (const file of files) {
  const source = fs.readFileSync(path.join(dir, file), "utf8");
  for (const block of source.split("}")) {
    const selector = block.split("{")[0]?.trim() ?? "";
    if (!selector || !controlSelector.test(selector)) continue;
    const match = block.match(/font-size:\s*(15|16)px/);
    if (match) offenders.push(`${file}: ${selector} → ${match[1]}px`);
  }
}

if (offenders.length) {
  console.error("Control type-scale offenders (expected 10–13px):");
  for (const line of offenders) console.error(`- ${line}`);
  process.exit(1);
}
console.log(`Type scale OK (${files.length} stylesheets scanned).`);
