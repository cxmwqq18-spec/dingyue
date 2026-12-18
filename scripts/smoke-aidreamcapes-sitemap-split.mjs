#!/usr/bin/env node
// Read-only smoke for the Aidreamcapes split sitemap (sitemap index + 5 child maps).
//
// Usage:
//   AIDREAMCAPES_SITEMAP_ORIGIN=http://127.0.0.1:3013 \
//     node scripts/smoke-aidreamcapes-sitemap-split.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import Module from "node:module";
import ts from "typescript";

const root = process.cwd();
const origin = String(process.env.AIDREAMCAPES_SITEMAP_ORIGIN || "http://127.0.0.1:3013").replace(/\/$/, "");
const forwardedHeaders = {
  "x-forwarded-host": process.env.AIDREAMCAPES_SITEMAP_PUBLIC_HOST || "www.aivideosugc.com",
  "x-forwarded-proto": "https",
  accept: "application/xml,text/xml"
};
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "aidreamcapes-sitemap-split-"));
const originalLoad = Module._load;

const compile = (sourcePath, outName) => {
  const result = ts.transpileModule(fs.readFileSync(sourcePath, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  });
  const target = path.join(temp, outName);
  fs.writeFileSync(target, result.outputText);
  return target;
};

let sitemapXmlModule;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request === "@/lib/sitemap-xml") return sitemapXmlModule;
  return originalLoad.call(this, request, parent, isMain);
};

async function get(pathname) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`${origin}${pathname}`, { headers: forwardedHeaders, signal: AbortSignal.timeout(60_000) });
      return { status: response.status, contentType: response.headers.get("content-type") || "", body: await response.text() };
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
    }
  }
  throw lastError;
}

function urlEntries(xml) {
  return [...xml.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)].map((block) => {
    const loc = block[1].match(/<loc>\s*([^<]+?)\s*<\/loc>/i)?.[1]?.trim() ?? "";
    return { loc, block: block[1] };
  });
}

try {
  compile(path.join(root, "src/lib/sitemap-xml.ts"), "sitemap-xml.js");
  compile(path.join(root, "src/lib/aidreamcapes-sitemap.ts"), "aidreamcapes-sitemap.js");
  const require = createRequire(path.join(temp, "entry.cjs"));
  sitemapXmlModule = require("./sitemap-xml.js");
  const splitModule = require("./aidreamcapes-sitemap.js");

  const expectedChildren = splitModule.AIDREAMCAPES_SITEMAP_CHILDREN.map((child) => ({ key: child.key, path: child.path }));
  const index = await get("/sitemap.xml");
  assert.equal(index.status, 200, `/sitemap.xml status ${index.status}`);
  assert.match(index.contentType, /application\/xml/i, "sitemap index content type");
  assert.match(index.body, /<sitemapindex[\s>]/i, "/sitemap.xml must be a sitemap index");
  assert.doesNotMatch(index.body, /<changefreq\b|<priority\b/i, "sitemap index must not publish changefreq/priority");
  const childLocs = [...index.body.matchAll(/<sitemap\b[\s\S]*?<loc>\s*([^<]+?)\s*<\/loc>[\s\S]*?<\/sitemap>/gi)]
    .map((match) => match[1].trim());
  const childPaths = childLocs.map((loc) => {
    const parsed = new URL(loc);
    assert.equal(parsed.origin, "https://www.aivideosugc.com", `child sitemap origin: ${loc}`);
    return parsed.pathname;
  });
  assert.deepEqual(childPaths, expectedChildren.map((child) => child.path), "sitemap index children");

  const childResults = [];
  const allPaths = new Set();
  for (const child of expectedChildren) {
    const response = await get(child.path);
    assert.equal(response.status, 200, `${child.path} status ${response.status}`);
    assert.match(response.contentType, /application\/xml/i, `${child.path} content type`);
    assert.match(response.body, /<urlset[\s>]/i, `${child.path} must be a urlset`);
    assert.doesNotMatch(response.body, /<changefreq\b|<priority\b/i, `${child.path} must not publish changefreq/priority`);
    const entries = urlEntries(response.body);
    for (const entry of entries) {
      const parsed = new URL(entry.loc);
      assert.equal(parsed.origin, "https://www.aivideosugc.com", `${child.path}: loc origin ${entry.loc}`);
      assert(!allPaths.has(parsed.pathname), `duplicate URL across sitemaps: ${parsed.pathname}`);
      allPaths.add(parsed.pathname);
      const classified = splitModule.classifyAidreamcapesSitemapPath(parsed.pathname);
      assert.equal(classified, child.key, `${parsed.pathname} classified as ${classified}, submitted in ${child.path}`);
    }
    if (child.key === "watch") {
      for (const entry of entries) {
        assert.match(entry.loc, /^https:\/\/www\.aivideosugc\.com\/watch\//, `watch map only has /watch URLs: ${entry.loc}`);
        assert.match(entry.block, /<video:video>/, `watch entry must keep video:video: ${entry.loc}`);
      }
    } else {
      assert.ok(!/<video:video>/.test(response.body), `${child.path} must not publish video:video entries`);
    }
    childResults.push({ path: child.path, key: child.key, urls: entries.length });
  }

  const fixedLinks = splitModule.aidreamcapesFixedCategoryLinks();
  const missingFixed = fixedLinks.filter(({ path: fixedPath }) => !allPaths.has(fixedPath));
  assert.deepEqual(missingFixed, [], `fixed category links missing from sitemap: ${missingFixed.map((item) => item.path).join(", ")}`);

  console.log(JSON.stringify({
    ok: true,
    origin,
    totalUrls: allPaths.size,
    children: childResults,
    fixedCategoryLinks: fixedLinks.length
  }, null, 2));
} finally {
  Module._load = originalLoad;
  fs.rmSync(temp, { recursive: true, force: true });
}
