#!/usr/bin/env node

// Offline smoke for the shared non-streaming text provider adapter:
// transient upstream 5xx/network failures retry with the same request payload
// and idempotency key; permanent failures and caller aborts do not retry.

import assert from "node:assert/strict";
import Module from "node:module";
import path from "node:path";
import createJiti from "jiti";

process.env.NODE_ENV = "test";
process.env.PLATFORM_TEXT_PROVIDER_RETRY_DELAY_MS = "0";

const originalLoad = Module._load;
Module._load = function load(request, ...args) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...args);
};
const sourceRoot = path.join(process.cwd(), "src");
const jiti = createJiti(import.meta.url, {
  alias: {
    "@": sourceRoot,
    "server-only": path.join(sourceRoot, "lib/storefront-context/types.ts"),
  },
});

const { callPlatformTextProvider } = jiti("../src/lib/platform-text-provider.ts");
const provider = {
  id: "aiprov_test",
  label: "Test provider",
  aiUrl: "https://api.example.com/v1",
  apiKey: "test-key",
  modelType: "deepseek-v4.1-flash",
};
const messages = [{
  role: "user",
  content: [
    { type: "text", text: "Optimize this product video prompt." },
    { type: "image_url", image_url: { url: "data:image/webp;base64,AAAA" } },
  ],
}];
const jsonOk = () => new Response(JSON.stringify({ choices: [{ message: { content: "optimized prompt" } }] }), { status: 200, headers: { "Content-Type": "application/json" } });

// 1) 502 then success: retry once, preserving exact payload/headers.
{
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url: String(url), init });
    return calls.length === 1 ? new Response("bad gateway", { status: 502 }) : jsonOk();
  };
  const text = await callPlatformTextProvider({ provider, messages, temperature: 0.7, idempotencyKey: "same-key", timeoutMs: 5000, fetcher });
  assert.equal(text, "optimized prompt");
  assert.equal(calls.length, 2);
  assert.equal(String(calls[0].url), String(calls[1].url));
  assert.equal(String(calls[0].init.body), String(calls[1].init.body));
  assert.equal(new Headers(calls[0].init.headers).get("Idempotency-Key"), "same-key");
  assert.equal(new Headers(calls[1].init.headers).get("Idempotency-Key"), "same-key");
}

// 2) Two transient failures then success: all three default attempts are allowed.
{
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    if (calls === 1) return new Response("bad gateway", { status: 502 });
    if (calls === 2) return new Response("service unavailable", { status: 503 });
    return jsonOk();
  };
  const text = await callPlatformTextProvider({ provider, messages, temperature: 0.7, idempotencyKey: "retry-twice", fetcher });
  assert.equal(text, "optimized prompt");
  assert.equal(calls, 3);
}

// 3) Three transient failures surface the upstream status code (default 2 retries = 3 attempts).
{
  let calls = 0;
  const fetcher = async () => { calls += 1; return new Response("bad gateway", { status: 502 }); };
  await assert.rejects(
    () => callPlatformTextProvider({ provider, messages, temperature: 0.7, idempotencyKey: "all-fail", fetcher }),
    /text_provider_http_502/
  );
  assert.equal(calls, 3);
}

// 3b) Custom retry schedule allows more attempts for long-running async jobs.
{
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    if (calls <= 3) return new Response("busy", { status: 503 });
    return jsonOk();
  };
  const text = await callPlatformTextProvider({
    provider, messages, temperature: 0.7, idempotencyKey: "long-retry", fetcher,
    retryDelaysMs: [0, 0, 0, 0]
  });
  assert.equal(text, "optimized prompt");
  assert.equal(calls, 4);
}

// 4) Permanent 4xx is not retried.
{
  let calls = 0;
  const fetcher = async () => { calls += 1; return new Response("bad request", { status: 400 }); };
  await assert.rejects(
    () => callPlatformTextProvider({ provider, messages, temperature: 0.7, idempotencyKey: "bad-request", fetcher }),
    /text_provider_http_400/
  );
  assert.equal(calls, 1);
}

// 5) Transient network failure is retried.
{
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    if (calls === 1) throw Object.assign(new TypeError("fetch failed"), { cause: { code: "UND_ERR_SOCKET" } });
    return jsonOk();
  };
  const text = await callPlatformTextProvider({ provider, messages, temperature: 0.7, idempotencyKey: "network", fetcher });
  assert.equal(text, "optimized prompt");
  assert.equal(calls, 2);
}

// 6) Caller abort is never retried.
{
  let calls = 0;
  const controller = new AbortController();
  const fetcher = async () => {
    calls += 1;
    controller.abort();
    throw Object.assign(new Error("This operation was aborted"), { name: "AbortError" });
  };
  await assert.rejects(
    () => callPlatformTextProvider({ provider, messages, temperature: 0.7, idempotencyKey: "abort", signal: controller.signal, fetcher }),
    (error) => error.name === "AbortError"
  );
  assert.equal(calls, 1);
}

delete process.env.PLATFORM_TEXT_PROVIDER_RETRY_DELAY_MS;
Module._load = originalLoad;
console.log("smoke-platform-text-provider-retry: all assertions passed");
