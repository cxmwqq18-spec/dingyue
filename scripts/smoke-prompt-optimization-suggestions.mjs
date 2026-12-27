#!/usr/bin/env node

// Context-aware suggestion fallback: saved history from before AI suggestions
// (or a model response that omits them) must still show 2–3 useful options.

import assert from "node:assert/strict";
import path from "node:path";
import createJiti from "jiti";

const root = process.cwd();
const jiti = createJiti(import.meta.url, { alias: { "@": path.join(root, "src") } });
const {
  fallbackPromptOptimizationSuggestions,
  ensurePromptOptimizationSuggestions,
  isPromptOptimizationSuggestionAllowed
} = jiti("../src/lib/prompt-optimization-suggestions.ts");

const legacyPrompt = [
  "Style & Mood: UGC iPhone aesthetic, waterfront daylight, 9:16 vertical.",
  "Narrative Summary: A creator shows the label on a morning walk.",
  "Dynamic Description:",
  'Cut 1 (0-4s) — Handheld selfie POV: She lifts the bottle. She says: "This is Phenylmine from Performacal, a weight management supplement." Hard cut to.',
  'Cut 2 (4-8s) — Static bench POV: The label turns to camera. She says: "The bottle holds 60 speckled tablets." Hard cut to.',
  'Cut 3 (8-12s) — Product close-up: She says: "The front label calls it a maximum strength formula." Hard cut to.',
  "Cut 4 (12-16s) — Macro detail: A silent close-up of the tablets and open bottle cap, no spoken line. Hard cut to.",
  'Cut 5 (16-20s) — Handheld selfie POV: She says: "The title describes it as an appetite, energy and focus activator." Hard cut to.',
  'Cut 6 (20-24s) — Static bench POV: She says: "The bottle is labeled as a dietary supplement." Hard cut to.',
  'Cut 7 (24-28s) — Wide promenade POV: She says: "It’s described as a complete daily formula for men and women." Hard cut to.',
  'Cut 8 (28-30s) — Product close-up: She says: "Phenylmine is on Amazon.com."',
  "Static Description: Sunny waterfront promenade with a bench and blue water.",
  "Audio: Natural outdoor ambience; no music.",
  "Avoid unsupported medical claims, discounts and label distortion."
].join("\n");

const video = fallbackPromptOptimizationSuggestions("video", legacyPrompt);
assert.equal(video.length, 3, "legacy video prompt still gets three options");
const videoLabels = video.map((item) => item.label);
assert.deepEqual(videoLabels, ["Make dialogue more natural", "Shorten the silent beat", "Improve the opening hook"]);
assert.ok(video[0].feedback.includes("label-style lines"));
assert.ok(video[1].feedback.includes("Cut 4") && video[1].feedback.includes("4 seconds"));

const image = fallbackPromptOptimizationSuggestions("image", "Premium square product photo of a ceramic mug on a wooden table with soft morning window light; avoid distorted text.");
assert.equal(image.length, 3, "legacy image prompt gets three options");
assert.ok(image.every((item) => /[A-Za-z]/.test(item.label) && /[A-Za-z]/.test(item.feedback)));

const preferredThree = [
  { label: "Model option one", feedback: "Keep this model feedback one." },
  { label: "Model option two", feedback: "Keep this model feedback two." },
  { label: "Model option three", feedback: "Keep this model feedback three." }
];
assert.deepEqual(ensurePromptOptimizationSuggestions("video", legacyPrompt, preferredThree), preferredThree, "model suggestions win when 3 are valid");

const preferredOne = [{ label: "Model option one", feedback: "Keep this model feedback one." }];
const filled = ensurePromptOptimizationSuggestions("video", legacyPrompt, preferredOne);
assert.equal(filled.length, 3, "one model suggestion is topped up from fallback");
assert.equal(filled[0].label, "Model option one", "model suggestion stays first");
assert.equal(new Set(filled.map((item) => item.label.toLowerCase())).size, 3, "fallback dedupes labels");

// Jargon, locked-setting changes, and risky claim suggestions are rejected.
assert.equal(isPromptOptimizationSuggestionAllowed("Confirm dosage line", "Confirm the dosage line from the label."), false);
assert.equal(isPromptOptimizationSuggestionAllowed("Sharpen first-second hook", "Rewrite the first hook and second hook."), false);
assert.equal(isPromptOptimizationSuggestionAllowed("Cut a 15s version", "Make a 15-second version of the video."), false);
assert.equal(isPromptOptimizationSuggestionAllowed("Add dosage info", "Mention dosage details in the script."), false);
assert.equal(isPromptOptimizationSuggestionAllowed("Add shipping claim", "Mention free shipping in the closing line."), false);
assert.equal(isPromptOptimizationSuggestionAllowed("Improve opening hook", "Open with a clearer, more natural hook in the first two seconds."), true);
assert.equal(isPromptOptimizationSuggestionAllowed("Refine lighting", "Add a soft rim light to separate the mug from the table."), true);
const rejected = [
  { label: "Confirm dosage line", feedback: "Confirm the dosage line from the label." },
  { label: "Sharpen first-second hook", feedback: "Rewrite the first hook and second hook." },
  { label: "Cut a 15s version", feedback: "Make a 15-second version of the video." }
];
const repaired = ensurePromptOptimizationSuggestions("video", legacyPrompt, rejected);
assert.equal(repaired.length, 3, "rejected suggestions are replaced by safe fallback options");
assert.deepEqual(repaired.map((item) => item.label), ["Make dialogue more natural", "Shorten the silent beat", "Improve the opening hook"]);

console.log("smoke-prompt-optimization-suggestions: all assertions passed");
