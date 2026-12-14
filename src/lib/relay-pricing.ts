import "server-only";

import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { deriveRelayBillingMode, type RelayBillingMode } from "@/lib/relay-billing-mode";

/**
 * 中转平台（New API 兼容）的只读计费元数据。
 *
 * `/api/pricing` 需要平台管理员把「访问令牌」保存在中转记录里（数据库），
 * 因为它跟模型调用用的 API Key 不是同一个凭据：调用仍走 PlatformAiRelay.apiKey。
 * 这里只做两件事：读回上游的计费形态（按次 / 按秒）与表达式原文，供后台展示与
 * 同步写回通道元数据；客户价格始终按平台自己的积分规则计算，不采用上游美元值。
 */

export type { RelayBillingMode };

export type RelayPricingRow = {
  modelName: string;
  /** Upstream `billing_mode` verbatim (e.g. tiered_expr); empty when the row is ratio priced. */
  upstreamBillingMode: string;
  billingExpr: string;
  /** Derived from billingExpr, see deriveRelayBillingMode. */
  billingMode: RelayBillingMode;
  /**
   * Upstream `video_settings` verbatim (duration/resolution/aspect options and
   * reference limits). Many legacy rows omit it; the sync must then keep the
   * channel's current capability values.
   */
  videoSettings?: unknown;
  /**
   * Upstream `image_settings` verbatim (resolution/quality/aspect options and
   * reference limits). Image rows only; missing on legacy rows, in which case
   * the sync keeps the channel's current values.
   */
  imageSettings?: unknown;
  pricingVersion?: string;
};

export type RelayPricingResult = {
  ok: boolean;
  rows: RelayPricingRow[];
  byModel: Map<string, RelayPricingRow>;
  total: number;
  message: string;
};

const relayPricingTimeoutMs = Math.max(2_000, Number(process.env.AI_RELAY_PRICING_TIMEOUT_MS ?? "15000") || 15_000);

function relayPricingUrl(baseUrl: string) {
  const normalized = baseUrl.trim().replace(/\/+$/, "").replace(/\/v1$/, "");
  return `${normalized}/api/pricing`;
}

function extractPricingItems(payload: unknown): unknown[] {
  const record = payload as { data?: unknown; models?: unknown } | null;
  if (Array.isArray(record?.data)) return record.data;
  if (Array.isArray(record?.models)) return record.models;
  if (Array.isArray(payload)) return payload;
  return [];
}

function toPricingRow(item: unknown): RelayPricingRow | null {
  const record = item as {
    model_name?: unknown;
    model?: unknown;
    billing_mode?: unknown;
    billing_expr?: unknown;
    video_settings?: unknown;
    videoSettings?: unknown;
    image_settings?: unknown;
    imageSettings?: unknown;
    pricing_version?: unknown;
  } | null;
  const modelName = [record?.model_name, record?.model].find((value): value is string => typeof value === "string" && Boolean(value.trim()));
  if (!modelName) return null;
  const billingExpr = typeof record?.billing_expr === "string" ? record.billing_expr : "";
  const videoSettings = record?.video_settings ?? record?.videoSettings;
  const imageSettings = record?.image_settings ?? record?.imageSettings;
  return {
    modelName: modelName.trim(),
    upstreamBillingMode: typeof record?.billing_mode === "string" ? record.billing_mode : "",
    billingExpr,
    billingMode: deriveRelayBillingMode(billingExpr),
    videoSettings: videoSettings ?? undefined,
    imageSettings: imageSettings ?? undefined,
    pricingVersion: typeof record?.pricing_version === "string" ? record.pricing_version : undefined
  };
}

function upstreamErrorMessage(payload: unknown, status: number): string {
  const record = payload as { message?: unknown; error?: { message?: unknown } } | null;
  const message = typeof record?.error?.message === "string" ? record.error.message : typeof record?.message === "string" ? record.message : "";
  /* New API 已停用旧式访问令牌：调用 Key 读不了计费元数据，需要单独创建访问令牌。 */
  if (status === 401) return message || "上游拒绝访问令牌（401），请确认保存的是访问令牌而不是调用 Key。";
  if (status === 403) return message || "上游未开放计费元数据接口（403）。";
  return message || `HTTP ${status}`;
}

/**
 * 读取上游计费元数据。失败一律返回 ok:false + 说明，绝不抛出：
 * 同步主流程（模型目录）必须照旧完成。
 */
export async function fetchRelayPricing(params: { baseUrl: string; pricingApiToken?: string }): Promise<RelayPricingResult> {
  const baseUrl = params.baseUrl.trim();
  const token = params.pricingApiToken?.trim();
  const empty = { rows: [] as RelayPricingRow[], byModel: new Map<string, RelayPricingRow>(), total: 0 };
  if (!baseUrl) return { ok: false, ...empty, message: "缺少中转平台地址，已跳过计费元数据。" };
  if (!token) return { ok: false, ...empty, message: "未保存计费访问令牌，已跳过计费元数据。" };

  try {
    const response = await fetchWithTimeout(relayPricingUrl(baseUrl), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        /* New API 需要显式声明用户身份，否则按匿名请求处理。 */
        "New-Api-User": "1",
        Accept: "application/json"
      },
      cache: "no-store",
      timeoutMs: relayPricingTimeoutMs
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, ...empty, message: `读取上游计费元数据失败：${upstreamErrorMessage(payload, response.status)}` };
    }
    const rows: RelayPricingRow[] = [];
    for (const item of extractPricingItems(payload)) {
      const row = toPricingRow(item);
      if (row) rows.push(row);
    }
    const byModel = new Map<string, RelayPricingRow>();
    for (const row of rows) if (!byModel.has(row.modelName)) byModel.set(row.modelName, row);
    return {
      ok: rows.length > 0,
      rows,
      byModel,
      total: rows.length,
      message: rows.length ? `已读取 ${rows.length} 条上游计费元数据` : "上游未返回计费元数据"
    };
  } catch (error) {
    const message = error instanceof Error && error.name === "FetchTimeoutError"
      ? "读取上游计费元数据超时，已跳过"
      : `读取上游计费元数据失败：${error instanceof Error ? error.message : "unknown error"}`;
    return { ok: false, ...empty, message };
  }
}
