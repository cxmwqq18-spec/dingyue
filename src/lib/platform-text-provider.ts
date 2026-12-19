import "server-only";

import type { PlatformAiProvider } from "@/lib/types";

export type PlatformTextContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export type PlatformTextMessage = {
  role: "system" | "user" | "assistant";
  /** Plain text, or multimodal parts for vision-capable providers. */
  content: string | PlatformTextContentPart[];
};

export type PlatformTextGenerationResult = {
  text: string;
  providerId: string;
  providerLabel: string;
};

type PlatformTextGenerationParams = {
  messages: PlatformTextMessage[];
  temperature: number;
  idempotencyKey: string;
  mockText: string;
  /** Overrides the provider call's default 30s budget (long skill-driven generations need more). */
  timeoutMs?: number;
  /** Per-call override for transient retry backoff; the array length sets max retries. */
  retryDelaysMs?: readonly number[];
};

export function platformTextChatCompletionsUrl(aiUrl: string): string {
  const url = new URL(aiUrl);
  let path = url.pathname.replace(/\/+$/, "");
  if (path.endsWith("/chat/completions")) return url.toString();
  if (path.endsWith("/models")) path = path.slice(0, -"/models".length);
  url.pathname = path.endsWith("/v1") ? `${path}/chat/completions` : `${path || "/v1"}/chat/completions`;
  return url.toString();
}

function contentFromResponse(payload: unknown): string {
  const content = (payload as { choices?: Array<{ message?: { content?: unknown }; text?: unknown }> })?.choices?.[0]?.message?.content
    ?? (payload as { choices?: Array<{ text?: unknown }> })?.choices?.[0]?.text;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((item) => typeof item === "string" ? item : (item as { text?: string })?.text ?? "")
      .join("\n")
      .trim();
  }
  return "";
}

const RETRYABLE_TEXT_PROVIDER_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
const DEFAULT_TEXT_PROVIDER_RETRY_DELAYS_MS = [600, 1800];

function textProviderRetryDelayMs(retryDelaysMs: readonly number[], attempt: number): number {
  const configured = process.env.PLATFORM_TEXT_PROVIDER_RETRY_DELAY_MS;
  if (configured !== undefined && configured.trim() !== "") {
    const value = Number(configured);
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return retryDelaysMs[attempt] ?? retryDelaysMs[retryDelaysMs.length - 1] ?? 0;
}

function isRetryableProviderNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === "AbortError" || error.name === "TimeoutError") return false;
  const cause = (error as Error & { cause?: { code?: unknown; message?: unknown } }).cause;
  const detail = [error.name, error.message, cause?.code, cause?.message].filter(Boolean).join(" ").toLowerCase();
  return /fetch failed|network|socket|econnreset|econnrefused|etimedout|enotfound|eai_again|und_err/.test(detail);
}

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? Object.assign(new Error("This operation was aborted"), { name: "AbortError" });
}

function waitForProviderRetry(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return signal?.aborted ? Promise.reject(abortReason(signal)) : Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortReason(signal));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal ? abortReason(signal) : Object.assign(new Error("This operation was aborted"), { name: "AbortError" }));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function callPlatformTextProvider(params: {
  provider: PlatformAiProvider;
  messages: PlatformTextMessage[];
  temperature: number;
  idempotencyKey: string;
  fetcher?: typeof fetch;
  /** Defaults to 30s; long-form generation needs a longer budget. */
  timeoutMs?: number;
  /** Combined with the timeout so callers can propagate client aborts. */
  signal?: AbortSignal;
  /** Per-call override for transient retry backoff; the array length sets max retries. */
  retryDelaysMs?: readonly number[];
}): Promise<string> {
  const url = platformTextChatCompletionsUrl(params.provider.aiUrl);
  const body = JSON.stringify({
    model: params.provider.modelType,
    temperature: params.temperature,
    messages: params.messages
  });
  const retryDelaysMs = params.retryDelaysMs ?? DEFAULT_TEXT_PROVIDER_RETRY_DELAYS_MS;
  const maxAttempts = retryDelaysMs.length + 1;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const timedSignal = AbortSignal.any([AbortSignal.timeout(params.timeoutMs ?? 30_000), ...(params.signal ? [params.signal] : [])]);
    let response: Response;
    try {
      response = await (params.fetcher ?? fetch)(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.provider.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": params.idempotencyKey
        },
        body,
        cache: "no-store",
        signal: timedSignal
      });
    } catch (error) {
      const canRetry = attempt < maxAttempts - 1 && !params.signal?.aborted && isRetryableProviderNetworkError(error);
      if (!canRetry) throw error;
      await waitForProviderRetry(textProviderRetryDelayMs(retryDelaysMs, attempt), params.signal);
      continue;
    }
    if (!response.ok) {
      const canRetry = attempt < maxAttempts - 1 && RETRYABLE_TEXT_PROVIDER_STATUSES.has(response.status);
      if (!canRetry) throw new Error(`text_provider_http_${response.status}`);
      await response.body?.cancel().catch(() => undefined);
      await waitForProviderRetry(textProviderRetryDelayMs(retryDelaysMs, attempt), params.signal);
      continue;
    }
    const text = contentFromResponse(await response.json().catch(() => ({})));
    if (!text) throw new Error("text_provider_empty_response");
    return text;
  }
  throw new Error("text_provider_request_failed");
}

export async function generatePlatformText(params: PlatformTextGenerationParams): Promise<PlatformTextGenerationResult> {
  const testHook = (globalThis as typeof globalThis & {
    __dingyuePlatformTextProviderTestHook?: (input: PlatformTextGenerationParams) => Promise<PlatformTextGenerationResult> | PlatformTextGenerationResult;
  }).__dingyuePlatformTextProviderTestHook;
  if (process.env.NODE_ENV === "test" && testHook) return testHook(params);
  if (process.env.SMOKE_PROVIDER_MOCK === "1" || process.env.AI_TEXT_PROVIDER_MOCK === "1") {
    return { text: params.mockText, providerId: "mock-text-provider", providerLabel: "Mock text provider" };
  }
  const [{ aiProviderStatus }, { listPlatformAiProvidersRelational }] = await Promise.all([
    import("@/lib/ai-provider-config"),
    import("@/lib/stores/platform-store")
  ]);
  const providers = await listPlatformAiProvidersRelational({ providerType: "text" });
  const provider = providers.find((candidate) => aiProviderStatus(candidate).runnable);
  if (!provider) throw new Error("text_provider_not_configured");
  const text = await callPlatformTextProvider({
    provider,
    messages: params.messages,
    temperature: params.temperature,
    idempotencyKey: params.idempotencyKey,
    timeoutMs: params.timeoutMs,
    retryDelaysMs: params.retryDelaysMs
  });
  return { text, providerId: provider.id, providerLabel: provider.label };
}

export type PlatformTextStreamEvent =
  | { type: "delta"; text: string }
  | { type: "done"; providerId: string; providerLabel: string; complete: boolean };

/**
 * Streams an OpenAI-compatible chat completion (SSE) through the given text
 * provider. Yields delta events as they arrive; the caller owns aggregation
 * and persistence. Aborts cleanly when the caller's signal aborts.
 */
export async function* streamPlatformTextProvider(params: {
  provider: PlatformAiProvider;
  messages: PlatformTextMessage[];
  temperature: number;
  signal?: AbortSignal;
}): AsyncGenerator<PlatformTextStreamEvent> {
  const response = await fetch(platformTextChatCompletionsUrl(params.provider.aiUrl), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.provider.apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: params.provider.modelType,
      temperature: params.temperature,
      stream: true,
      messages: params.messages
    }),
    cache: "no-store",
    signal: params.signal
  });
  if (!response.ok || !response.body) throw new Error(`text_provider_http_${response.status}`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  // A relay can drop the connection mid-reply, so a stream that ends without
  // the upstream's own terminator is an interruption, not a finished answer.
  let upstreamFinished = false;
  while (true) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
      throw error;
    }
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload) continue;
      if (payload === "[DONE]") { upstreamFinished = true; continue; }
      try {
        const parsed = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: unknown }; finish_reason?: unknown }> };
        const delta = parsed.choices?.[0]?.delta?.content;
        if (typeof delta === "string" && delta) yield { type: "delta", text: delta };
        if (parsed.choices?.[0]?.finish_reason) upstreamFinished = true;
      } catch { /* Ignore malformed keep-alive fragments. */ }
    }
  }
  yield { type: "done", providerId: params.provider.id, providerLabel: params.provider.label, complete: upstreamFinished };
}
