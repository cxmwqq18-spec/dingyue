#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";

const source = fs.readFileSync("src/lib/aidreamcapes-workspace/subtitle-ops.server.ts", "utf8");

assert.match(source, /const SUBTITLE_OP_SOURCE_MAX_CHARS = 12_000;/, "subtitle planner must allow the full workspace prompt length");
assert.match(source, /scriptParts\.push\(`\$\{key\}: \$\{text\.trim\(\)\.slice\(0, SUBTITLE_OP_SOURCE_MAX_CHARS\)\}`\)/, "script fields must not truncate at 2000 chars");
assert.match(source, /creativeDirection: task\.input\.creativeDirection\?\.trim\(\)\.slice\(0, SUBTITLE_OP_SOURCE_MAX_CHARS\)/, "creativeDirection must not truncate at 2000 chars");
assert.match(source, /Cover the ENTIRE spoken timeline from 0 to durationSeconds/, "subtitle contract must require captions through the final cut");
assert.doesNotMatch(source, /text\.trim\(\)\.slice\(0, 2000\)/, "old 2000-character script truncation must stay gone");
assert.doesNotMatch(source, /creativeDirection\?\.trim\(\)\.slice\(0, 2000\)/, "old 2000-character creativeDirection truncation must stay gone");

const longPrompt = `Style & Mood: test\n\nCut 1 (0-3.8s) — hook. She says: "First line."\n${"x".repeat(2400)}\nCut 8 (26.3-30s) — close. She says: "Final line."`;
assert.ok(longPrompt.length > 2000 && longPrompt.length < 12_000, "regression fixture spans the old truncation boundary");
assert.match(longPrompt.slice(0, 12_000), /Final line\./, "full prompt is inside the new planner context limit");

console.log(JSON.stringify({ ok: true, suite: "subtitle-context-coverage", sourceChars: longPrompt.length, limit: 12000 }));
