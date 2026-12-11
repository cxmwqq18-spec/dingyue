/**
 * 上游计费形态的纯函数推导（无依赖，便于单独验证）。
 *
 * 中转平台的计费表达式把计费单位写在 `u("...")` 里：
 * - `u("request_count") * 3.5` → 按次；
 * - `u("seconds") * 0.02` → 按秒；
 * - `u("seconds") * 0` → 忽略时长，仍按次；
 * - `tier("image", fixed(0.1)) * image_count` → 按次（按张）。
 */

export type RelayBillingMode = "per_request" | "per_second";

function numeric(literal: string): number {
  const value = Number(literal);
  return Number.isFinite(value) ? value : 0;
}

export function deriveRelayBillingMode(expr: string | null | undefined): RelayBillingMode {
  const value = (expr ?? "").replace(/\s+/g, " ");
  if (!value) return "per_request";
  for (const pattern of [
    /u\(\s*"seconds"\s*\)\s*\*\s*(\d+(?:\.\d+)?)/g,
    /(\d+(?:\.\d+)?)\s*\*\s*u\(\s*"seconds"\s*\)/g
  ]) {
    for (const match of value.matchAll(pattern)) {
      if (numeric(match[1]) > 0) return "per_second";
    }
  }
  // u("seconds") * (u("resolution") == "1080p" ? 0.4 : 0.2)：系数是条件表达式，
  // 只要不是明确的 0 就必须按秒，否则会把按时长计费的模型当成按次。
  if (/u\(\s*"seconds"\s*\)\s*\*\s*\(/.test(value)) return "per_second";
  return "per_request";
}
