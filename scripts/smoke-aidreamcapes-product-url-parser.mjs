import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import Module from "node:module";
import ts from "typescript";

// Contract smoke for the URL-to-Video page extractor. It covers the parsing
// half of the product brief preview (JSON-LD and Open Graph extraction) with
// an inline fixture, because real storefront fetches cannot run from every
// development workstation.
const root = process.cwd();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "aidreamcapes-product-parse-"));
const originalLoad = Module._load;

const compile = (sourcePath) => {
  const result = ts.transpileModule(fs.readFileSync(sourcePath, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  });
  const target = path.join(temp, `${path.basename(sourcePath, ".ts")}.js`);
  fs.writeFileSync(target, result.outputText);
  return target;
};

Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request === "@/lib/aidreamcapes-create-intent") {
    return { cleanProductUrl: (value) => value };
  }
  return originalLoad.call(this, request, parent, isMain);
};

try {
  compile(path.join(root, "src/lib/product-url-import.ts"));
  compile(path.join(root, "src/lib/aidreamcapes-workspace/product-import-prompt.ts"));
  const require = createRequire(path.join(temp, "entry.cjs"));
  const { productDetailsFromHtml } = require(path.join(temp, "product-url-import.js"));
  const { importedProductPromptText, mergeImportedProductPrompt } = require(path.join(temp, "product-import-prompt.js"));

  const pageUrl = new URL("https://shop.example/products/item");
  const html = `<!doctype html><html><head>
    <title>Wrong generic title</title>
    <meta property="og:title" content="Sample Item"/>
    <meta property="og:image" content="https://cdn.shop.example/images/item_small.jpg"/>
    <script type="application/ld+json">{"@type":"Product","name":"Sample Item JSON-LD","image":["https://cdn.shop.example/images/item_main.jpg"],"offers":{"price":"49.95","priceCurrency":"USD"}}</script>
    </head><body></body></html>`;

  const details = productDetailsFromHtml(html, pageUrl);
  assert.equal(details.title, "Sample Item JSON-LD", "JSON-LD product name should win over Open Graph and generic titles");
  assert.deepEqual(
    details.imageUrls.map((url) => url.toString()),
    ["https://cdn.shop.example/images/item_main.jpg", "https://cdn.shop.example/images/item_small.jpg"],
    "JSON-LD images should lead and Open Graph images should follow, relative to the page URL"
  );

  const ogOnly = productDetailsFromHtml(
    '<html><head><title>Fallback Title</title><meta property="og:title" content="OG Title"/><meta property="og:image:secure_url" content="/images/fallback.jpg"/></head></html>',
    pageUrl
  );
  assert.equal(ogOnly.title, "OG Title", "Open Graph title should be extracted when JSON-LD is absent");
  assert.deepEqual(
    ogOnly.imageUrls.map((url) => url.toString()),
    ["https://shop.example/images/fallback.jpg"],
    "relative Open Graph images should resolve against the page URL"
  );

  const empty = productDetailsFromHtml("<html><head></head></html>", pageUrl);
  assert.equal(empty.title, undefined, "a page without product markers should not invent a title");
  assert.deepEqual(empty.imageUrls, [], "a page without product markers should not invent images");

  const amazonHtml = `<!doctype html><html><head><title>Amazon.com: Sample</title></head><body>
    <img id="landingImage" src="https://m.media-amazon.com/images/I/61MAIN._AC_SX300_.jpg"
      data-old-hires="https://m.media-amazon.com/images/I/61MAIN._AC_SL1500_.jpg"
      data-a-dynamic-image="{&quot;https://m.media-amazon.com/images/I/61MAIN._AC_SY355_.jpg&quot;:[355,355],&quot;https://m.media-amazon.com/images/I/61MAIN._AC_SY679_.jpg&quot;:[679,679]}">
    <script>var data = {'colorImages': { 'initial': A.$.parseJSON('[{"hiRes":"https://m.media-amazon.com/images/I/61MAIN._AC_SL1500_.jpg","large":"https://m.media-amazon.com/images/I/61MAIN._AC_.jpg","variant":"MAIN"},{"hiRes":"https://m.media-amazon.com/images/I/71SECOND._AC_SL1254_.jpg","large":"https://m.media-amazon.com/images/I/71SECOND._AC_.jpg","variant":"PT01"},{"hiRes":"https://m.media-amazon.com/images/I/71THIRD._AC_SL1254_.jpg","large":"https://m.media-amazon.com/images/I/71THIRD._AC_.jpg","variant":"PT02"}]') } };</script>
  </body></html>`;
  const amazon = productDetailsFromHtml(amazonHtml, new URL("https://www.amazon.com/-/zh/dp/B0HBFCWCQY/"));
  assert.deepEqual(
    amazon.imageUrls.map((url) => url.toString()),
    [
      "https://m.media-amazon.com/images/I/61MAIN._AC_SL1500_.jpg",
      "https://m.media-amazon.com/images/I/71SECOND._AC_SL1254_.jpg",
      "https://m.media-amazon.com/images/I/71THIRD._AC_SL1254_.jpg"
    ],
    "Amazon gallery uses colorImages.initial and deduplicates landingImage renditions of the same photo"
  );
  const workspaceCss = fs.readFileSync(path.join(root, "src/components/aidreamcapes-workspace/workspace.module.css"), "utf8");
  assert.match(workspaceCss, /\.notice \{[^}]*overflow-wrap:\s*anywhere/s, "long imported product URLs must wrap inside the decoded-brief notice");
  assert.match(workspaceCss, /\.notice p, \.notice a \{[^}]*overflow-wrap:\s*anywhere/s, "source links inside the notice must wrap without widening the page");

  const importedBrief = {
    title: { value: "Sample Product" },
    description: { value: "Buy Sample Product at https://www.amazon.com/dp/B0TEST?tag=abc today." }
  };
  const importedText = importedProductPromptText(importedBrief);
  assert.ok(importedText.includes("Sample Product"), "imported prompt keeps the product name");
  assert.ok(!/https?:\/\//i.test(importedText), "imported prompt must never contain the source URL");
  assert.equal(mergeImportedProductPrompt("", importedText), importedText, "an empty prompt is prefilled with product facts");
  assert.equal(mergeImportedProductPrompt("Keep the scene bright.", importedText), `Keep the scene bright.\n\n${importedText}`, "existing user prompt is preserved and product facts are appended");
  assert.equal(mergeImportedProductPrompt(`Keep the scene bright.\n\n${importedText}`, importedText), `Keep the scene bright.\n\n${importedText}`, "re-importing the same product does not duplicate prompt facts");
  assert.equal(importedProductPromptText({ title: { value: "Sample Product" }, description: { value: "Buy Sample Product today" } }), "Buy Sample Product today", "description already containing the product name avoids a duplicate title line");
  console.log("PASS: product page parsing extracts sourced titles and images from JSON-LD, Open Graph and Amazon gallery fixtures");
} finally {
  Module._load = originalLoad;
}
