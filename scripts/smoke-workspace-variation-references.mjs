#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";

const source = fs.readFileSync("src/components/aidreamcapes-workspace/workspace.tsx", "utf8");
const variationStart = source.indexOf("function startTaskVariation(");
const variationEnd = source.indexOf("function renderImageResultCards(", variationStart);
assert.ok(variationStart > 0 && variationEnd > variationStart, "startTaskVariation must exist");
const variationBody = source.slice(variationStart, variationEnd);

assert.doesNotMatch(variationBody, /\.slice\(0, 4\)/, "variation/openings restore must not truncate references at the legacy 4-photo cap");
assert.match(variationBody, /Object\.values\(item\.input\.images\)/, "variation restore must read every saved reference image");
assert.match(variationBody, /Array\.from\(new Set\(/, "variation restore must dedupe saved reference images");
assert.match(variationBody, /variationModel\?\.referenceImageMax \?\? 12/, "variation restore must use the selected model reference limit with a 12-image fallback");
assert.match(variationBody, /setVideoReferenceUrls\(variationProductImages\.slice\(0, variationReferenceLimit\)\)/, "variation restore must keep all saved references up to the model limit");
assert.match(variationBody, /variationActorImages/, "variation restore must exclude actor portraits from product reference slots");
assert.match(source, /validArray\(draft\.videoReferenceUrls, 12\)/, "draft restore must allow up to 12 references");
assert.match(source, /videoReferenceUrls: videoReferenceUrls\.slice\(0, 12\)/, "draft persistence must keep up to 12 references");

console.log(JSON.stringify({ ok: true, suite: "workspace-variation-references", checks: 8 }));
