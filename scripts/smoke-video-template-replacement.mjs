#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";

const picker = fs.readFileSync("src/components/aidreamcapes-workspace/video-template-picker.tsx", "utf8");
const composer = fs.readFileSync("src/components/aidreamcapes-workspace/home-composer.tsx", "utf8");
const pickerCss = fs.readFileSync("src/components/aidreamcapes-workspace/video-template-picker.module.css", "utf8");

assert.match(picker, /currentPrompt: string;/, "picker must receive the live current prompt");
assert.match(picker, /const selected = promptMatchesTemplate\(template\);/, "Selected must reflect the actual template prompt, not only videoTypeId");
assert.doesNotMatch(picker, /selectedId/, "legacy style-based selection prop must be removed");
assert.match(picker, /if \(currentPrompt\.trim\(\) && !promptMatchesTemplate\(template\)\)/, "non-empty edited prompts must ask before replacing");
assert.match(picker, /setConfirmTemplate\(template\)/, "template choice must open the in-modal confirmation");
assert.match(picker, /Replace your current prompt\?/, "confirmation must clearly ask before replacing");
assert.match(picker, /Keep current prompt/, "confirmation must offer keeping the current prompt");
assert.match(picker, /Replace prompt/, "confirmation must offer explicit replacement");
assert.match(picker, /onSelect\(template\)/, "confirmed replacement must call onSelect");

assert.match(composer, /currentPrompt=\{promptValue\}/, "composer must pass its live prompt into the picker");
assert.match(composer, /onSelect=\{\(template\) => \{ applyVideoTemplateNow\(template\); setTemplatePickerOpen\(false\); \}\}/, "picker selection must apply the template and close");
assert.doesNotMatch(composer, /pendingTemplate/, "old hidden post-modal confirmation state must be removed");
assert.doesNotMatch(composer, /templateConfirm/, "old post-modal confirmation bar must be removed");
assert.doesNotMatch(composer, /const applyVideoTemplate =/, "duplicate prompt-replacement gate must be removed");

assert.match(pickerCss, /\.confirmOverlay/, "confirmation overlay styles must exist");
assert.match(pickerCss, /\.confirmDialog/, "confirmation dialog styles must exist");
assert.match(pickerCss, /\.confirmActions/, "confirmation action styles must exist");

console.log(JSON.stringify({ ok: true, checks: 15 }));
