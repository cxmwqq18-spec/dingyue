#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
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
  alias: { "@": sourceRoot, "server-only": path.join(sourceRoot, "lib/storefront-context/types.ts") }
});
const { compactMentionLabel, isUrlImportedProductImage, MENTION_LABEL_MAX_CHARS } = jiti("../src/lib/mention-label.ts");

assert.equal(MENTION_LABEL_MAX_CHARS, 32);
const longTitle = "Phenylmine Weight Management Supplement – Appetite, Energy & Focus Activator – Complete Daily Formula for Men & Women – 60 Tablets";
const compact = compactMentionLabel(longTitle);
assert.ok(Array.from(compact).length <= 32, "long product title must stay within the chip budget");
assert.ok(compact.startsWith("Phenylmine Weight Management"), "compact label should keep the readable product subject");
assert.ok(compact.endsWith("…"), "truncated label must end with an ellipsis");
assert.ok(!compact.includes("Appetite"), "marketing tagline must be cut from the chip");
assert.equal(compactMentionLabel("Ari"), "Ari", "short labels stay unchanged");
assert.equal(compactMentionLabel("  Front   product   photo  "), "Front product photo", "labels collapse whitespace");

const duplicate = compactMentionLabel(`${longTitle}-2`);
assert.ok(Array.from(duplicate).length <= 32, "deduped label must also stay compact");
assert.ok(duplicate.endsWith("…-2"), "dedupe suffix must stay visible after truncation");

const chinese = compactMentionLabel("这是一个非常长的中文商品名称用于测试提示词中的引用标签是否能够正确截断显示");
assert.ok(Array.from(chinese).length <= 32, "CJK labels must respect the character budget");
assert.ok(chinese.endsWith("…"), "truncated CJK label ends with ellipsis");
assert.equal(compactMentionLabel("", "img4"), "img4", "fallback token is used when label is empty");

const source = fs.readFileSync("src/components/aidreamcapes-workspace/mention-prompt.tsx", "utf8");
assert.match(source, /import \{ compactMentionLabel \} from "@\/lib\/mention-label"/);
assert.match(source, /const displayLabel = compactMentionLabel\(fullLabel, fallbackToken\)/, "mention menu must show compact label");
assert.match(source, /chip\.title = fullLabel/, "chip hover title keeps the full asset label");
assert.match(source, /label\.textContent = `@\$\{compactMentionLabel\(fullLabel, fallbackLabel\)\}`/, "chip text must use the compact label");
assert.match(source, /reference\.label\.toLowerCase\(\)\.includes\(needle\)/, "mention search must still match the full label");

const productLinkUrl = "/api/local-assets/sites/site_aidreamcapes/customers/cust_aidreamcapes_mqq9gas9_i1vjal/assets/8ef41990-827a-4453-9bf7-042d997be8e7-product-link.jpg";
assert.equal(isUrlImportedProductImage(productLinkUrl), true, "product URL import storage filenames are detected");
assert.equal(isUrlImportedProductImage(`${productLinkUrl}?preview=1`), true, "query strings do not hide URL imports");
assert.equal(isUrlImportedProductImage("/api/local-assets/sites/site_aidreamcapes/customers/c1/assets/uploaded-front.png"), false, "ordinary uploaded filenames stay labeled");
assert.equal(isUrlImportedProductImage("https://cdn.example.com/assets/0000-product-link.webp"), true, "full CDN URLs are supported");

const composer = fs.readFileSync("src/components/aidreamcapes-workspace/home-composer.tsx", "utf8");
assert.match(composer, /import \{ isUrlImportedProductImage \} from "@\/lib\/mention-label"/);
assert.match(composer, /const named = \(url: string, fallback: string, useTokenLabel = false\) => \{/, "mention naming helper accepts token-only mode");
assert.match(composer, /useTokenLabel \? fallback : referenceNames\[url\] \|\| referenceName\(url, fallback\)/, "URL-imported product photos resolve to the unified imgN token");
assert.match(composer, /named\(url, fallback, isUrlImportedProductImage\(url\)\)/, "image mention labels opt into @imgN for product URL imports");
const exportMatch = /\.\.\.images,/.test(composer) && /return \[\.\.\.actors, \.\.\.images/.test(composer);
assert.equal(exportMatch, true, "image labels continue to follow the unified token order");

console.log(JSON.stringify({ ok: true, maxChars: MENTION_LABEL_MAX_CHARS, sample: compact, productLinkUrl: "@imgN" }));
