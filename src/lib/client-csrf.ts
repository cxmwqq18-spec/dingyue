export function csrfHeader(cookieName: string): Record<string, string> {
  if (typeof document === "undefined") return {};
  const token = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`))
    ?.split("=")
    .slice(1)
    .join("=");
  return token ? { "x-csrf-token": decodeURIComponent(token) } : {};
}

export function jsonHeaders(cookieName: string, headers: HeadersInit = {}): HeadersInit {
  return {
    "Content-Type": "application/json",
    // The live cookie wins over a caller-supplied token: a page rendered before
    // the cookie existed (or before it rotated) would otherwise send a stale
    // token and the mutation would fail with 403 "log in again".
    ...headers,
    ...csrfHeader(cookieName)
  };
}

export function platformJsonHeaders(headers: HeadersInit = {}): HeadersInit {
  return jsonHeaders("platform_csrf", headers);
}

export function siteAdminJsonHeaders(siteId: string, headers: HeadersInit = {}): HeadersInit {
  return jsonHeaders(`site_admin_csrf_${siteId}`, headers);
}

export function customerJsonHeaders(siteId: string, headers: HeadersInit = {}): HeadersInit {
  return jsonHeaders(`customer_csrf_${siteId}`, headers);
}

/**
 * Customer mutation fetch with CSRF self-healing.
 *
 * The live cookie token always wins over anything the caller spread in, and a
 * 403 csrf_* response refreshes the cookie through the runtime endpoint and
 * retries once. Pages rendered before the cookie existed (fresh browser, cookie
 * rotation in another tab, stale page after a deploy) therefore keep working
 * instead of telling a signed-in customer to log in again.
 */
let csrfRefresh: Promise<unknown> | null = null;

export async function customerFetch(
  siteId: string,
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const run = () => fetch(input, {
    ...init,
    credentials: "same-origin",
    cache: "no-store",
    headers: { ...(init.headers ?? {}), ...csrfHeader(`customer_csrf_${siteId}`) }
  });
  const first = await run();
  if (first.status !== 403) return first;
  const body = await first.clone().json().catch(() => ({} as { error?: string }));
  if (!String((body as { error?: string })?.error ?? "").startsWith("csrf_")) return first;
  csrfRefresh ??= fetch(`/api/sites/${encodeURIComponent(siteId)}/customer/runtime?profile=workspace`, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store"
  }).catch(() => undefined).finally(() => { csrfRefresh = null; });
  await csrfRefresh;
  return run();
}
