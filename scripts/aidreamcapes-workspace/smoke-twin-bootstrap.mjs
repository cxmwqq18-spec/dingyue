import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
import { chromium } from "playwright";

// Component harness for the AI Twin bootstrap path: one request supplies the
// editable form and the latest result, and the form is usable before it lands.
const require = createRequire(import.meta.url);
const compiled = require("next/dist/compiled/webpack/webpack"); compiled.init();
const root = process.cwd();
const output = fs.mkdtempSync(path.join(os.tmpdir(), "aidreamcapes-twin-bootstrap-"));
const sourceRoot = "src/components/aidreamcapes-workspace";
const transpile = (source) => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
fs.writeFileSync(path.join(output, "twin-client.js"), transpile(fs.readFileSync(`${sourceRoot}/twin-client.ts`, "utf8")));
fs.writeFileSync(path.join(output, "twin-workbench.js"), transpile(fs.readFileSync(`${sourceRoot}/twin-workbench.tsx`, "utf8").replace('"@/lib/client-csrf"', '"./csrf"').replace('"./twin-workbench.module.css"', '"./styles"')));
fs.writeFileSync(path.join(output, "workspace-select.js"), transpile(fs.readFileSync(`${sourceRoot}/workspace-select.tsx`, "utf8").replace('"./workspace-select.module.css"', '"./ws-styles"')));
fs.writeFileSync(path.join(output, "csrf.js"), transpile(fs.readFileSync("src/lib/client-csrf.ts", "utf8")));
fs.writeFileSync(path.join(output, "styles.js"), "export default new Proxy({}, {get: (_, key) => 'tw-' + String(key)});");
fs.writeFileSync(path.join(output, "ws-styles.js"), "export default new Proxy({}, {get: (_, key) => 'ws-' + String(key)});");
fs.writeFileSync(path.join(output, "entry.js"), `import React from 'react'; import {createRoot} from 'react-dom/client'; import {TwinWorkbench} from './twin-workbench'; createRoot(document.getElementById('root')).render(React.createElement(TwinWorkbench,{siteId:'site_aidreamcapes',customerId:'fixture-customer',csrfToken:'fixture-csrf',loginHref:'/login'}));`);
await new Promise((resolve, reject) => compiled.webpack({ mode: "development", devtool: false, entry: path.join(output, "entry.js"), output: { path: output, filename: "bundle.js" }, resolve: { modules: [path.join(root, "node_modules")] } }, (error, stats) => error || stats.hasErrors() ? reject(error || new Error(stats.toString())) : resolve()));
const css = [
  fs.readFileSync(`${sourceRoot}/twin-workbench.module.css`, "utf8").replace(/\.([a-zA-Z][\w-]*)/g, ".tw-$1"),
  fs.readFileSync(`${sourceRoot}/workspace-select.module.css`, "utf8").replace(/\.([a-zA-Z][\w-]*)/g, ".ws-$1")
].join("\n");
const html = `<html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:24px;background:#f3f4f6;font-family:Arial}button,input,select{font:inherit}h1,h2,h3,p{margin:0}${css}</style></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>`;
const image = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="76" height="90"><rect width="76" height="90" fill="#c7b9e8"/></svg>')}`;
const historyImage = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#444444"/></svg>')}`;
const asset = { id: "portrait-owned", label: "My portrait", mimeType: "image/jpeg", previewUrl: image, role: "input", subjectRole: "twin_portrait", previewStatus: "ready" };
const historyJob = { id: "job-history", status: "succeeded", creditsReserved: 1, createdAt: "2026-12-27T00:00:00.000Z", updatedAt: "2026-12-27T00:00:01.000Z" };
const historyAsset = { id: "asset-history", jobId: "job-history", label: "Generated portrait", mimeType: "image/png", previewUrl: historyImage, role: "output", subjectRole: "twin_portrait", previewStatus: "ready" };
const bootstrap = {
  actors: [],
  assets: [asset],
  consents: [],
  image: { jobs: [historyJob], assets: [historyAsset] }
};
const calls = [];
const unexpected = [];
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext();
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await context.route("**/*", async (route) => {
  const request = route.request(); const url = new URL(request.url());
  if (url.hostname !== "twin.fixture") return route.abort();
  if (url.pathname === "/bundle.js") return route.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(output, "bundle.js"), "utf8") });
  if (!url.pathname.startsWith("/api/")) return route.fulfill({ contentType: "text/html", body: html });
  const endpoint = url.pathname.split("/aivideosugc")[1];
  calls.push([request.method(), endpoint, url.search]);
  if (request.method() === "GET" && endpoint === "/twin/bootstrap") {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(bootstrap) });
  }
  if (request.method() === "POST" && endpoint === "/twin/register") {
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ actor: { actorId: "custom-history", name: "My presenter", imageUrl: image, voice: { voiceId: "mock:fixture" } } }) });
  }
  unexpected.push([request.method(), endpoint]);
  return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "unexpected_fixture_request" }) });
});

try {
  await page.goto("https://twin.fixture/");
  await page.getByRole("heading", { name: "AI Twin", exact: true }).waitFor({ timeout: 10000 });
  const nameInput = page.getByLabel("Actor name", { exact: true });
  assert.equal(await nameInput.isDisabled(), false, "Actor name is editable before bootstrap resolves");
  await nameInput.fill("Started immediately");
  assert.equal(await nameInput.inputValue(), "Started immediately");
  assert.equal(await page.getByRole("status").filter({ hasText: "Loading your saved media" }).count(), 1);
  await page.getByText("Ready. Saved to your assets.", { exact: true }).waitFor({ timeout: 5000 });
  assert.equal(await page.locator("img.tw-resultImage").count(), 1);
  assert.equal(await nameInput.inputValue(), "Started immediately");
  const bootstrapCalls = calls.filter(([, endpoint]) => endpoint === "/twin/bootstrap");
  assert.equal(bootstrapCalls.length, 1, `expected a single bootstrap request: ${JSON.stringify(calls)}`);
  assert.deepEqual(bootstrapCalls[0], ["GET", "/twin/bootstrap", ""]);
  assert.equal(calls.some(([, endpoint]) => ["/clones", "/actors", "/clones/assets", "/clones/consents", "/images"].includes(endpoint)), false, `unexpected initial request: ${JSON.stringify(calls)}`);
  assert.deepEqual(unexpected, []);
  assert.deepEqual(pageErrors, []);
  console.log(JSON.stringify({ ok: true, calls, formEditableBeforeBootstrap: true, restoredHistory: true }, null, 2));
} finally {
  await browser.close();
}
