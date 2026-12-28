// Regression for the Home workspace showcase: four homepage cases, unique
// media, working filters, hover playback, and template replacement.
import { chromium } from "playwright";

const BASE = process.env.WORKSPACE_BASE ?? "http://127.0.0.1:3002";
const SITE = process.env.WORKSPACE_SITE ?? "site_aidreamcapes";
const SLUG = process.env.WORKSPACE_SLUG ?? "aidreamcapes";
const EMAIL = process.env.WORKSPACE_EMAIL ?? "test@aidreamcapes.localhost";
const PASSWORD = process.env.WORKSPACE_PASSWORD ?? "test123456";

const results = [];
const pass = (name, detail = "") => results.push({ ok: true, name, detail });
const fail = (name, detail = "") => results.push({ ok: false, name, detail });

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1512, height: 950 } });
const login = await context.request.post(`${BASE}/api/sites/${SITE}/auth/login`, { data: { email: EMAIL, password: PASSWORD } });
if (!login.ok()) throw new Error(`Login failed: ${login.status()}`);
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));

await page.goto(`${BASE}/site/${SLUG}/app/create/home`, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.getByRole("button", { name: /Add media/i }).first().waitFor({ timeout: 120000 });
await page.waitForTimeout(2500);

const cards = page.locator("[class*='showcaseCard']");
await cards.first().waitFor({ timeout: 30000 });
const count = await cards.count();
count === 4 ? pass("featured cases are exactly four", String(count)) : fail("featured cases are exactly four", String(count));

const covers = await cards.locator("[class*='showcaseMedia'] > img").evaluateAll((images) => images.map((image) => image.getAttribute("src")));
new Set(covers).size === covers.length ? pass("featured covers are unique", String(covers.length)) : fail("featured covers are unique", JSON.stringify(covers));

const first = cards.first();
await first.scrollIntoViewIfNeeded();
await first.hover();
await page.waitForTimeout(1200);
const preview = await first.locator("video").evaluate((video) => ({ opacity: getComputedStyle(video).opacity, paused: video.paused }));
preview.opacity === "1" && !preview.paused ? pass("hover plays preview", JSON.stringify(preview)) : fail("hover plays preview", JSON.stringify(preview));

await page.getByRole("button", { name: /Skincare/i }).click();
await page.waitForTimeout(400);
(await cards.count()) === 1 ? pass("category filter") : fail("category filter", String(await cards.count()));
await page.getByRole("button", { name: /^All 4/i }).click().catch(() => {});

await page.getByRole("searchbox", { name: /Search featured videos/i }).fill("sneaker");
await page.waitForTimeout(400);
(await cards.count()) === 1 ? pass("case search") : fail("case search", String(await cards.count()));
await page.getByRole("searchbox", { name: /Search featured videos/i }).fill("");

await page.getByRole("button", { name: /Recreate a hit/i }).first().click();
await page.waitForTimeout(600);
const recreateCount = await page.locator("[class*='modalShowcaseGrid'] [class*='showcaseCard']").count();
recreateCount === 4 ? pass("recreate modal has four cases") : fail("recreate modal has four cases", String(recreateCount));
await page.keyboard.press("Escape");

await page.getByRole("button", { name: /Product video/i }).filter({ visible: true }).first().click();
await page.waitForTimeout(1500);
const dialog = page.getByRole("dialog", { name: /Choose a video template/i });
await dialog.locator("[class*='title']").first().waitFor({ timeout: 30000 });
const templateCount = await dialog.locator("[class*='title']").count();
templateCount === 4 ? pass("template picker has four themes") : fail("template picker has four themes", String(templateCount));
await dialog.getByRole("button", { name: /Use this template/i }).first().click();
await page.waitForTimeout(300);
const replaceConfirm = page.getByRole("alertdialog", { name: /Replace your current prompt/i }).getByRole("button", { name: /Replace prompt/i });
if (await replaceConfirm.isVisible().catch(() => false)) await replaceConfirm.click();
await page.waitForTimeout(600);
const prompt = page.locator("[role=textbox][contenteditable='true']").first();
const promptText = await prompt.innerText();
promptText.length > 0 && promptText.length < 400 && !promptText.includes("A Serum Ad That Sells the Glow")
  ? pass("template replaces prompt", `${promptText.length} chars`)
  : fail("template replaces prompt", `${promptText.length} chars`);
(await dialog.count()) === 0 ? pass("template picker closes after apply") : fail("template picker closes after apply");

errors.length === 0 ? pass("no page errors") : fail("no page errors", errors.slice(0, 2).join(" | "));

await browser.close();
for (const result of results) console.log(`${result.ok ? "PASS" : "FAIL"}  ${result.name}${result.detail ? ` — ${result.detail}` : ""}`);
const failed = results.filter((result) => !result.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exitCode = failed ? 1 : 0;
