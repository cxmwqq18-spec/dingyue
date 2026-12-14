#!/usr/bin/env node
/**
 * Browser check for the AI Image tab: model / ratio / resolution / quality
 * controls, the quick-start chips above the prompt, and the estimate following
 * the resolution tier.
 *
 * Uses a real customer session cookie and an owned reference photo (seeded into
 * the composer draft) so the live `/images/quote` estimate is rendered.
 *
 * Usage: node scripts/verify-image-tab-browser.mjs
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { chromium } from "playwright";
import "./load-runtime-env.mjs";

const BASE = (process.env.AI_ADMIN_ORIGIN || "http://127.0.0.1:3002").replace(/\/$/, "");
const SITE_ID = "site_aidreamcapes";
const VIEWPORT = { width: 1600, height: 1000 };
const OUT_DIR = path.join("tmp", "image-tab-browser");
const db = new PrismaClient();
const report = { checks: [], problems: [] };

function csrfSecret() {
  const file = path.join(process.cwd(), ".env.local");
  const raw = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  return raw.match(/^CSRF_SECRET=(.*)$/m)?.[1]?.trim().replace(/^"|"$/g, "")
    || process.env.CSRF_SECRET || process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || "dev-csrf-secret-change-me";
}

function check(name, ok, detail) {
  report.checks.push({ name, ok, ...(detail ? { detail } : {}) });
  if (!ok) report.problems.push(name);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${JSON.stringify(detail)}` : ""}`);
}

const customer = await db.customer.findFirst({
  where: { siteId: SITE_ID, uploads: { some: { deletedAt: null, mimeType: { startsWith: "image/" } } } },
  select: { id: true },
  orderBy: { createdAt: "asc" }
});
const asset = await db.assetUpload.findFirst({
  where: { siteId: SITE_ID, customerId: customer.id, deletedAt: null, mimeType: { startsWith: "image/" } },
  orderBy: { createdAt: "desc" },
  select: { id: true }
});
const referenceUrl = `/api/sites/${SITE_ID}/customers/${customer.id}/assets/${asset.id}/download?preview=1`;
const sessionId = crypto.randomBytes(32).toString("hex");
await db.customerSession.create({ data: { id: sessionId, siteId: SITE_ID, customerId: customer.id, expiresAt: new Date(Date.now() + 20 * 60_000) } });
const nonce = crypto.randomBytes(24).toString("base64url");
const csrf = `${nonce}.${crypto.createHmac("sha256", csrfSecret()).update(`customer:${SITE_ID}:${sessionId}:${nonce}`).digest("base64url")}`;
const draftKey = `aidreamcapes:image-draft:${encodeURIComponent(SITE_ID)}:${encodeURIComponent(customer.id)}`;
fs.mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch({ headless: true, channel: "chrome" }).catch(() => chromium.launch({ headless: true }));
try {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    extraHTTPHeaders: { "x-forwarded-host": "www.aivideosugc.com", "x-forwarded-proto": "https" }
  });
  await context.addCookies([
    { name: `customer_session_${SITE_ID}`, value: sessionId, url: BASE, httpOnly: true, sameSite: "Lax" },
    { name: `customer_csrf_${SITE_ID}`, value: csrf, url: BASE, sameSite: "Lax" }
  ]);
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error("pageerror:", error.message.slice(0, 300)));
  await page.addInitScript(({ key, reference, customerId }) => {
    sessionStorage.setItem(key, JSON.stringify({
      version: 1,
      savedAt: Date.now(),
      input: {
        prompt: "Place the product on a marble counter with soft daylight.",
        assetUrls: [reference],
        aspect: "1:1",
        toolId: "custom",
        modelId: "gpt-image-2.6-flare"
      }
    }));
    sessionStorage.setItem("verify:customer", customerId);
  }, { key: draftKey, reference: referenceUrl, customerId: customer.id });

  await page.goto(`${BASE}/site/aidreamcapes/app`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  // Let the client composer hydrate before clicking: an SSR-only tab has no
  // click handler yet and the first click would be dropped.
  await page.waitForFunction(() => document.body.innerText.includes("Add photos"), undefined, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  const modelSelect = page.getByRole("combobox", { name: "Image model" });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await page.getByRole("tab", { name: "AI Image" }).click({ timeout: 60_000 });
    if (await modelSelect.isVisible().catch(() => false)) break;
    await page.waitForTimeout(1000);
  }
  await modelSelect.waitFor({ state: "visible", timeout: 60_000 });

  for (const label of ["Image model", "Image aspect ratio", "Image resolution", "Image quality"]) {
    check(`control: ${label}`, await page.getByRole("combobox", { name: label }).isVisible());
  }
  check("no Style dropdown", await page.getByRole("combobox", { name: "Image style" }).count() === 0);
  check("no Custom image preset", (await page.getByText("Custom image", { exact: true }).count()) === 0);
  for (const chip of ["White background", "Change background", "Lifestyle photo", "Model photo"]) {
    check(`chip: ${chip}`, await page.getByRole("button", { name: chip, exact: true }).isVisible());
  }

  const prompt = page.getByRole("textbox", { name: "Describe your image idea" });
  const estimate = page.locator('[role="status"]', { hasText: "Estimated cost" });
  await page.waitForFunction(() => document.body.innerText.includes("Estimated cost"), undefined, { timeout: 60_000 }).catch(async (error) => {
    console.error("footer at timeout:", (await page.locator("#home-composer-panel").innerText().catch(() => "")).slice(-500));
    throw error;
  });
  const estimate1k = (await estimate.first().textContent())?.trim() ?? "";
  const resolutionText1k = (await page.getByRole("combobox", { name: "Image resolution" }).textContent())?.trim() ?? "";
  await page.screenshot({ path: path.join(OUT_DIR, "01-image-tab-1600.png"), fullPage: false });

  // Quick-start chip fills the prompt with the editable instruction.
  await page.getByRole("button", { name: "White background", exact: true }).click();
  const filledPrompt = await prompt.innerText();
  const instruction = "Isolate the product from the uploaded reference on a clean, uniform pure-white background";
  check("chip fills the prompt", filledPrompt.startsWith(instruction), { prompt: filledPrompt.slice(0, 90) });
  check("chip is active", (await page.getByRole("button", { name: "White background", exact: true }).getAttribute("aria-pressed")) === "true");
  await page.screenshot({ path: path.join(OUT_DIR, "02-chip-filled-1600.png"), fullPage: false });

  // Estimate follows the resolution tier: 1K → 4K.
  await page.getByRole("combobox", { name: "Image resolution" }).click();
  await page.getByRole("option", { name: "4K", exact: true }).click();
  await page.waitForFunction(() => document.body.innerText.includes("Estimated cost"), undefined, { timeout: 60_000 });
  await page.waitForTimeout(1200);
  const estimate4k = (await estimate.first().textContent())?.trim() ?? "";
  const resolutionText4k = (await page.getByRole("combobox", { name: "Image resolution" }).textContent())?.trim() ?? "";
  check("resolution control shows 4K", resolutionText4k.includes("4K"), { before: resolutionText1k, after: resolutionText4k });
  check("estimate follows resolution", estimate1k !== estimate4k && /Estimated cost: 3 credits/.test(estimate4k), { before: estimate1k, after: estimate4k });
  await page.screenshot({ path: path.join(OUT_DIR, "03-resolution-4k-1600.png"), fullPage: false });

  // Quality select only when the family publishes quality tiers.
  await page.getByRole("combobox", { name: "Image quality" }).click();
  const qualityOptions = await page.getByRole("option").allTextContents();
  check("quality options from upstream", qualityOptions.some((value) => value.includes("xhigh")), { options: qualityOptions.slice(0, 8) });
  await page.keyboard.press("Escape");

  report.screenshots = fs.readdirSync(OUT_DIR).map((name) => path.join(OUT_DIR, name));
  console.log(JSON.stringify({ estimate1k, estimate4k, title: await page.title() }, null, 1));
} finally {
  await browser.close();
  await db.customerSession.deleteMany({ where: { id: sessionId } });
  await db.$disconnect();
}

fs.writeFileSync(path.join(OUT_DIR, "report.json"), JSON.stringify(report, null, 2));
console.log(`\n${report.problems.length ? `PROBLEMS: ${JSON.stringify(report.problems)}` : "ALL CHECKS PASSED"}`);
process.exit(report.problems.length ? 1 : 0);
