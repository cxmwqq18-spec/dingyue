import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import Module from "node:module";
import { Readable } from "node:stream";
import ts from "typescript";

// Contract smoke for product-page image import:
//   - WebP/AVIF product photos (including AIVideosUGC's own og:image) must be
//     accepted and normalized to JPEG by importImageFromUrl;
//   - a 404 product page must surface product_page_not_found instead of being
//     reported as a generic fetch failure.
// Network access is stubbed so the test is deterministic.
process.env.PRODUCT_IMPORT_ALLOW_NON_PUBLIC = "1";

const root = process.cwd();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "aidreamcapes-product-image-import-"));
const originalLoad = Module._load;

const compile = (sourcePath, outName) => {
  const result = ts.transpileModule(fs.readFileSync(sourcePath, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  });
  const target = path.join(temp, outName);
  fs.writeFileSync(target, result.outputText);
  return target;
};

const sharpModule = (await import("sharp")).default;
const sharp = sharpModule;

const webp = await sharp({
  create: { width: 400, height: 400, channels: 3, background: { r: 210, g: 120, b: 60 } }
}).webp().toBuffer();
const jpeg = await sharp({
  create: { width: 400, height: 400, channels: 3, background: { r: 20, g: 120, b: 200 } }
}).jpeg().toBuffer();

const pageHtml = `<!doctype html><html><head>
  <title>Fallback title</title>
  <meta property="og:title" content="Coffee Maker"/>
  <meta property="og:image" content="https://shop.example/images/photo.webp"/>
</head><body></body></html>`;

const imageTagHtml = `<!doctype html><html><head>
  <title>Image Tag Product</title>
</head><body>
  <img src="/images/logo.png" width="600" height="600" alt="Logo">
  <img src="/images/icon.png" width="16" height="16" alt="Icon">
  <img src="/images/photo.webp" width="600" height="600" alt="Product">
</body></html>`;

const shopifyJson = JSON.stringify({
  title: "Shopify Widget",
  description: "A widget from the Shopify product endpoint.",
  images: ["https://shop.example/images/photo.webp"],
  price: 1999,
  variants: [{ title: "Default", price: 1999 }]
});

const amazonHtml = `<!doctype html><html><head>
  <title>Amazon.com: Echo Dot</title>
</head><body>
  <img src="https://images-na.ssl-images-amazon.com/images/G/01/omaha/images/yoda/flyout_72dpi._V270255989_.png" alt="">
  <span id="productTitle" class="a-size-large">  Amazon Echo Dot (5th gen)  </span>
  <img id="landingImage" width="549" height="879"
    src="https://m.media-amazon.com/images/I/61V0QJrxh7L._AC_SX300_.jpg"
    data-old-hires="https://m.media-amazon.com/images/I/61V0QJrxh7L._AC_SL1500_.jpg"
    data-a-dynamic-image="{&quot;https://m.media-amazon.com/images/I/61V0QJrxh7L._AC_SY355_.jpg&quot;:[355,222],&quot;https://m.media-amazon.com/images/I/61V0QJrxh7L._AC_SY879_.jpg&quot;:[879,549]}">
</body></html>`;

const httpsMock = {
  request(url, _options, callback) {
    const href = String(url);
    const request = {
      on() {
        return request;
      },
      end() {
        let status = 200;
        let headers = {};
        let body = Buffer.alloc(0);
        if (href.endsWith("/missing")) {
          status = 404;
          headers = { "content-type": "text/html" };
        } else if (href.endsWith("/blocked")) {
          status = 429;
          headers = { "content-type": "text/html", "x-vercel-mitigated": "challenge" };
        } else if (href.endsWith("/images/photo.webp")) {
          headers = { "content-type": "image/webp" };
          body = webp;
        } else if (href.endsWith("/images/photo.jpg")) {
          headers = { "content-type": "image/jpeg" };
          body = jpeg;
        } else if (href.endsWith("/images/I/61V0QJrxh7L._AC_SL1500_.jpg")) {
          headers = { "content-type": "image/jpeg" };
          body = jpeg;
        } else if (href.endsWith("/dp/B09TEST0")) {
          headers = { "content-type": "text/html; charset=utf-8" };
          body = Buffer.from(amazonHtml);
        } else if (href.endsWith("/products/widget.js")) {
          status = 301;
          headers = { location: "/products/widget-2.js", "content-type": "text/html" };
        } else if (href.endsWith("/products/widget-2.js")) {
          headers = { "content-type": "application/json" };
          body = Buffer.from(shopifyJson);
        } else if (href.endsWith("/product")) {
          headers = { "content-type": "text/html; charset=utf-8" };
          body = Buffer.from(pageHtml);
        } else if (href.endsWith("/img-only")) {
          headers = { "content-type": "text/html; charset=utf-8" };
          body = Buffer.from(imageTagHtml);
        } else {
          status = 404;
          headers = { "content-type": "text/html" };
        }
        const response = Readable.from(body.length ? [body] : []);
        response.statusCode = status;
        response.headers = headers;
        callback(response);
      },
      destroy() {}
    };
    return request;
  }
};

let productUrlModule;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request === "node:https") return httpsMock;
  if (request === "sharp") return sharp;
  if (request === "@/lib/aidreamcapes-create-intent") return { cleanProductUrl: (value) => value };
  if (request === "@/lib/product-url-import") return productUrlModule;
  return originalLoad.call(this, request, parent, isMain);
};

try {
  compile(path.join(root, "src/lib/product-url-import.ts"), "product-url-import.js");
  compile(path.join(root, "src/lib/aidreamcapes-workspace/product-brief.ts"), "product-brief.js");
  const require = createRequire(path.join(temp, "entry.cjs"));
  productUrlModule = require("./product-url-import.js");
  const brief = require("./product-brief.js");

  const prepared = await productUrlModule.importImageFromUrl("https://shop.example/images/photo.webp");
  assert.equal(prepared.mimeType, "image/jpeg", "WebP product photos must be normalized to JPEG");
  assert.equal(prepared.bytes[0], 0xff);
  assert.equal(prepared.bytes[1], 0xd8);
  assert.equal(prepared.bytes[2], 0xff);
  const metadata = await sharp(prepared.bytes).metadata();
  assert.equal(metadata.format, "jpeg");
  assert.equal(metadata.width, 400);

  const jpegResult = await productUrlModule.importImageFromUrl("https://shop.example/images/photo.jpg");
  assert.equal(jpegResult.mimeType, "image/jpeg");
  assert.equal(jpegResult.bytes[0], 0xff);

  const preview = await brief.previewProductBrief("https://shop.example/product");
  assert.equal(preview.draft.title?.value, "Coffee Maker");
  assert.deepEqual(
    preview.draft.detectedImages.map((image) => image.value),
    ["https://shop.example/images/photo.webp"],
    "the preview must keep the WebP candidate so the import step can normalize it"
  );

  await assert.rejects(
    () => brief.previewProductBrief("https://shop.example/missing"),
    (error) => error?.code === "product_page_not_found",
    "a 404 product page must report product_page_not_found in the preview"
  );
  await assert.rejects(
    () => productUrlModule.importProductFromUrl("https://shop.example/missing"),
    (error) => error?.code === "product_page_not_found",
    "a 404 product page must report product_page_not_found in the single-photo import"
  );

  await assert.rejects(
    () => brief.previewProductBrief("https://shop.example/blocked"),
    (error) => error?.code === "product_page_blocked",
    "a bot-challenge response must report product_page_blocked"
  );
  await assert.rejects(
    () => productUrlModule.importProductFromUrl("https://shop.example/blocked"),
    (error) => error?.code === "product_page_blocked",
    "the single-photo import must also report product_page_blocked"
  );

  const imageTagPreview = await brief.previewProductBrief("https://shop.example/img-only");
  assert.equal(imageTagPreview.draft.title?.value, "Image Tag Product");
  assert.deepEqual(
    imageTagPreview.draft.detectedImages.map((image) => image.value),
    ["https://shop.example/images/photo.webp"],
    "a page without product metadata falls back to large body <img> tags and skips logos/icons"
  );

  const shopifyPreview = await brief.previewProductBrief("https://shop.example/en-us/products/widget");
  assert.equal(shopifyPreview.draft.title?.value, "Shopify Widget", "localized Shopify URLs use the product JSON endpoint");
  assert.deepEqual(
    shopifyPreview.draft.detectedImages.map((image) => image.value),
    ["https://shop.example/images/photo.webp"],
    "Shopify JSON redirects and images are followed"
  );

  const amazonPreview = await brief.previewProductBrief("https://www.amazon.com/dp/B09TEST0");
  assert.equal(amazonPreview.draft.title?.value, "Amazon Echo Dot (5th gen)", "Amazon productTitle wins over the generic page title");
  const amazonImages = amazonPreview.draft.detectedImages.map((image) => image.value);
  assert.equal(amazonImages[0], "https://m.media-amazon.com/images/I/61V0QJrxh7L._AC_SL1500_.jpg", "Amazon data-old-hires is the main product photo");
  assert.equal(amazonImages.length, 1, "multiple renditions of the same Amazon landing photo must collapse into one product photo");
  assert.ok(amazonImages.every((url) => !url.includes("flyout") && !url.includes("/images/G/")), "Amazon page chrome images are skipped");
  const amazonPhoto = await productUrlModule.importImageFromUrl(amazonImages[0]);
  assert.equal(amazonPhoto.mimeType, "image/jpeg");
  assert.equal(amazonPhoto.bytes[0], 0xff);

  console.log("PASS: product image import accepts WebP, img fallback, Shopify JSON, Amazon landing photos and blocked/missing pages");
} finally {
  Module._load = originalLoad;
  fs.rmSync(temp, { recursive: true, force: true });
}
