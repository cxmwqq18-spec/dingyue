"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudDownload, Eye, EyeOff, Link2, ReceiptText, RefreshCw, Save, Trash2 } from "lucide-react";
import { WorkbenchActionButton, WorkbenchTableHeader, WorkbenchTableRow, WorkbenchTableShell } from "@/components/admin/design-workbench";
import { ErpCheckboxRow, ErpField, ErpFormGrid, ErpInput, ErpSection, ErpToolbar, ErpToolbarField } from "@/components/admin/erp-primitives";
import { StatusPill } from "@/components/ui";
import { PlatformListPager, usePlatformListPagination } from "@/components/platform/platform-list-pagination";
import { platformJsonHeaders } from "@/lib/client-csrf";
import { platformAiProviderTypeLabel } from "@/lib/ai-provider-type";

type RelayRow = {
  id: string;
  label: string;
  baseUrl: string;
  apiKeyPreview: string;
  apiKeyConfigured: boolean;
  pricingTokenPreview?: string;
  pricingTokenConfigured?: boolean;
  protocol: string;
  enabled: boolean;
  lastSyncedAt?: string;
  lastSyncStatus?: "succeeded" | "failed";
  lastSyncError?: string;
  lastSyncModelCount: number;
  createdAt: string;
  updatedAt: string;
};

type RelayProviderRow = {
  id: string;
  label: string;
  modelType: string;
  providerType: "image" | "video" | "text" | "audio";
  apiProtocol?: string;
  priority: number;
  preferred: boolean;
  enabled: boolean;
  priceEnabled?: boolean;
  priceCredits?: number;
  videoModelFamily?: string;
  syncState?: "manual" | "synced" | "upstream_removed";
  upstreamModelId?: string;
};

type RelayPayload = {
  ok: boolean;
  relays: RelayRow[];
  providers: Record<string, RelayProviderRow[]>;
};

type RelayPlanEntry = {
  upstreamModelId: string;
  label: string;
  providerType: "image" | "video" | "audio" | "text";
  apiProtocol: string;
  videoModelFamily: "auto" | "grok" | "gemini";
  action: "create" | "update" | "unchanged" | "remove";
  needsReview: boolean;
  reason: string;
  providerId?: string;
  billingMode?: "per_request" | "per_second";
  billingExpr?: string;
  capabilityChanges?: string[];
  imageCapabilityChanges?: string[];
};

type RelayPlan = {
  relayId: string;
  entries: RelayPlanEntry[];
  created: number;
  updated: number;
  unchanged: number;
  removed: number;
  preservedNonGeneration?: number;
  outOfScope?: number;
  pricing?: { ok: boolean; matched: number; total: number; message: string };
};

type RelayHiddenEntry = {
  modelId: string;
  capability?: string;
  reason?: string;
  hiddenReason: string;
};

type RelayAppliedCounts = {
  created: number;
  updated: number;
  removed: number;
  renamed?: number;
  unchanged: number;
  capabilityUpdated?: number;
  imageCapabilityUpdated?: number;
  autoProvisioned?: number;
};

type RelaySyncResult = {
  relayLabel: string;
  syncedAt: string;
  plan: RelayPlan;
  hidden: RelayHiddenEntry[];
  applied: RelayAppliedCounts;
};

type PricingPreview = {
  ok: boolean;
  total: number;
  matched: number;
  catalogueSize: number;
  message: string;
  samples: Array<{ modelName: string; billingMode: "per_request" | "per_second"; billingExpr: string; upstreamBillingMode: string }>;
};

const actionLabel: Record<RelayPlanEntry["action"], string> = {
  create: "新增",
  update: "更新",
  unchanged: "未变",
  remove: "下架"
};

function relayErrorLabel(code?: string, message?: string) {
  if (message) return message;
  return {
    platform_login_required: "平台登录已失效，请重新登录后再保存。",
    platform_forbidden: "当前平台账号没有权限修改中转平台配置。",
    csrf_token_required: "安全令牌缺失，请刷新页面后重试。",
    csrf_token_mismatch: "安全令牌不匹配，请刷新页面后重试。",
    rate_limited: "操作太频繁，请稍等后重试。",
    missing_ai_relay_label: "请输入中转平台名称。",
    missing_ai_relay_url: "请输入中转平台地址。",
    invalid_ai_relay_url: "请输入有效的 http/https 中转平台地址。",
    missing_ai_relay_api_key: "请输入中转平台 API Key。",
    missing_ai_relay: "请选择中转平台。",
    ai_relay_not_found: "中转平台不存在。",
    ai_relay_model_list_failed: "读取中转平台模型目录失败。"
  }[code ?? ""] ?? code ?? "unknown error";
}

export function PlatformAiRelayPanel({ initialPayload }: { initialPayload?: RelayPayload }) {
  const router = useRouter();
  const [payload, setPayload] = useState<RelayPayload>(initialPayload ?? { ok: true, relays: [], providers: {} });
  const [message, setMessage] = useState("配置中转平台后，可一键读取上游模型目录并同步为平台通道。API Key 只保存在服务端。");
  const [editing, setEditing] = useState<RelayRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ label: "", baseUrl: "", apiKey: "", pricingApiToken: "", enabled: true });
  const [saving, setSaving] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [plan, setPlan] = useState<RelayPlan | null>(null);
  const [syncResult, setSyncResult] = useState<RelaySyncResult | null>(null);
  const [pricing, setPricing] = useState<PricingPreview | null>(null);
  const [keyVisible, setKeyVisible] = useState(false);
  const [pricingTokenVisible, setPricingTokenVisible] = useState(false);
  const [revealingKey, setRevealingKey] = useState(false);
  const [readingPricingId, setReadingPricingId] = useState<string | null>(null);
  // SSR 已注入首屏数据时跳过挂载请求；手动「刷新」与变更后的加载仍然可用。
  const [hasInitialPayload] = useState(Boolean(initialPayload));

  const load = useCallback(async () => {
    const response = await fetch("/api/platform/ai-relays", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) return;
    const result = (await response.json().catch(() => ({}))) as RelayPayload;
    if (result?.ok) setPayload(result);
  }, []);

  useEffect(() => {
    if (hasInitialPayload) return;
    void load();
  }, [hasInitialPayload, load]);

  async function request(endpoint: string, init: RequestInit) {
    const response = await fetch(endpoint, { ...init, credentials: "same-origin", headers: platformJsonHeaders(init.headers) });
    const result = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string; message?: string; plan?: RelayPlan; hidden?: RelayHiddenEntry[]; applied?: RelayAppliedCounts; apiKey?: string; pricingApiToken?: string; pricing?: PricingPreview; relay?: RelayRow; relays?: RelayRow[]; providers?: Record<string, RelayProviderRow[]> };
    if (!response.ok) {
      if (response.status === 401 && result.error === "platform_login_required") router.push("/platform/login");
      throw new Error(relayErrorLabel(result.error, result.message));
    }
    return result;
  }

  function startCreate() {
    setCreating(true);
    setEditing(null);
    setForm({ label: "", baseUrl: "", apiKey: "", pricingApiToken: "", enabled: true });
    setKeyVisible(false);
    setPricingTokenVisible(false);
    setPricing(null);
    setMessage("填写中转平台地址与 API Key，保存后即可读取上游模型目录。");
  }

  function startEdit(relay: RelayRow) {
    setCreating(false);
    setEditing(relay);
    setForm({ label: relay.label, baseUrl: relay.baseUrl, apiKey: "", pricingApiToken: "", enabled: relay.enabled });
    setKeyVisible(false);
    setPricingTokenVisible(false);
    setPricing(null);
    setMessage("API Key 留空表示保留已保存的密钥。");
  }

  function closeEditor() {
    setCreating(false);
    setEditing(null);
    setKeyVisible(false);
    setPricingTokenVisible(false);
  }

  async function revealApiKey() {
    if (keyVisible) { setKeyVisible(false); return; }
    if (form.apiKey.trim()) { setKeyVisible(true); return; }
    if (!editing) { setMessage("新增时请直接粘贴 API Key。"); return; }
    setRevealingKey(true);
    setMessage("正在读取当前保存的 API Key…");
    try {
      const result = await request("/api/platform/ai-relays", { method: "POST", body: JSON.stringify({ action: "reveal", relayId: editing.id }) });
      if (!result.apiKey) { setMessage("该中转平台尚未保存 API Key。"); return; }
      setForm((current) => ({ ...current, apiKey: result.apiKey ?? "" }));
      setKeyVisible(true);
      setMessage("已显示当前保存的密钥；如需更换，把新的 key 完整粘贴进来再保存。");
    } catch (error) {
      setMessage(`读取失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setRevealingKey(false);
    }
  }

  async function revealPricingToken() {
    if (pricingTokenVisible) { setPricingTokenVisible(false); return; }
    if (form.pricingApiToken.trim()) { setPricingTokenVisible(true); return; }
    if (!editing) { setMessage("新增时请直接粘贴计费访问令牌。"); return; }
    setRevealingKey(true);
    setMessage("正在读取已保存的计费访问令牌…");
    try {
      const result = await request("/api/platform/ai-relays", { method: "POST", body: JSON.stringify({ action: "reveal_pricing", relayId: editing.id }) });
      const token = result.pricingApiToken;
      if (!token) { setMessage("该中转平台尚未保存计费访问令牌。"); return; }
      setForm((current) => ({ ...current, pricingApiToken: token }));
      setPricingTokenVisible(true);
      setMessage("已显示当前保存的计费访问令牌；如需更换，把新的令牌完整粘贴进来再保存。");
    } catch (error) {
      setMessage(`读取失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setRevealingKey(false);
    }
  }

  async function readPricing(relay: RelayRow) {
    setReadingPricingId(relay.id);
    setPricing(null);
    try {
      const result = await request("/api/platform/ai-relays", {
        method: "POST",
        body: JSON.stringify({ action: "pricing_preview", relayId: relay.id })
      });
      const preview = result.pricing ?? null;
      setPricing(preview);
      if (!preview) { setMessage("上游未返回计费元数据。"); return; }
      setMessage(preview.ok
        ? `${preview.message}；目录 ${preview.catalogueSize} 个模型，命中 ${preview.matched} 个计费元数据。`
        : `${preview.message}${relay.pricingTokenConfigured ? "" : "请先在上方保存计费访问令牌。"}`);
    } catch (error) {
      setMessage(`读取计费元数据失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setReadingPricingId(null);
    }
  }

  async function save() {
    if (!form.label.trim()) { setMessage("请输入中转平台名称。"); return; }
    if (!form.baseUrl.trim()) { setMessage("请输入中转平台地址。"); return; }
    if (!editing && !form.apiKey.trim()) { setMessage("请输入中转平台 API Key。"); return; }
    setSaving(true);
    try {
      const result = await request("/api/platform/ai-relays", {
        method: "PUT",
        body: JSON.stringify({
          id: editing?.id,
          label: form.label.trim(),
          baseUrl: form.baseUrl.trim(),
          apiKey: form.apiKey.trim() || undefined,
          pricingApiToken: form.pricingApiToken.trim() || undefined,
          enabled: form.enabled
        })
      });
      if (editing) {
        const preview = result.relay?.apiKeyPreview || editing.apiKeyPreview;
        setMessage(!form.apiKey.trim()
          ? `中转平台配置已保存。API Key 未填写，保留原值 ${preview}。`
          : preview === editing.apiKeyPreview
            ? `中转平台配置已保存。注意：本次提交的 API Key 与原 key 相同（${preview}），不是新的 key。`
            : `中转平台配置已保存。API Key 已更新为 ${preview}。`);
      } else {
        setMessage("中转平台已创建，可读取模型目录。");
      }
      closeEditor();
      await load();
    } catch (error) {
      setMessage(`保存失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setSaving(false);
    }
  }

  async function preview(relay: RelayRow) {
    setSyncingId(relay.id);
    setPlan(null);
    setSyncResult(null);
    try {
      const result = await request("/api/platform/ai-relays", {
        method: "POST",
        body: JSON.stringify({ action: "preview", relayId: relay.id })
      });
      setPlan(result.plan ?? null);
      setMessage(`已读取上游模型目录，新增 ${result.plan?.created ?? 0}、更新 ${result.plan?.updated ?? 0}、停用 ${result.plan?.removed ?? 0}。确认后再写入。`);
    } catch (error) {
      setMessage(`读取失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setSyncingId(null);
    }
  }

  async function sync(relay: RelayRow) {
    setSyncingId(relay.id);
    setPlan(null);
    setSyncResult(null);
    try {
      const result = await request("/api/platform/ai-relays", {
        method: "POST",
        body: JSON.stringify({ action: "sync", relayId: relay.id })
      });
      if (result.plan) {
        setSyncResult({
          relayLabel: relay.label,
          syncedAt: new Date().toISOString(),
          plan: result.plan,
          hidden: result.hidden ?? [],
          applied: result.applied ?? {
            created: result.plan.created ?? 0,
            updated: result.plan.updated ?? 0,
            removed: result.plan.removed ?? 0,
            unchanged: result.plan.unchanged ?? 0
          }
        });
      }
      let syncMessage = result.message ?? "同步完成。";
      // New channels arrive without prices (the relay only returns model ids).
      // Point the operator at the one-click standard price instead of leaving
      // the model silently unpriced in the customer composer.
      try {
        const providersResponse = await fetch("/api/platform/ai-providers", { credentials: "same-origin" });
        if (providersResponse.ok) {
          const providerPayload = (await providersResponse.json().catch(() => ({}))) as { providers?: Array<{ providerType?: string; enabled?: boolean; priceEnabled?: boolean; priceCredits?: number }> };
          const unpriced = (providerPayload.providers ?? []).filter((provider) => provider.providerType === "video" && provider.enabled && (!provider.priceEnabled || !provider.priceCredits)).length;
          if (unpriced > 0) {
            syncMessage += ` ${unpriced} 条视频通道未定价。`;
            if (window.confirm(`检测到 ${unpriced} 条启用中的视频通道尚未定价。现在套用标准价（15 秒 = 20 积分，30 秒 = 40 积分）？`)) {
              const applyResponse = await fetch("/api/platform/ai-providers", {
                method: "POST",
                credentials: "same-origin",
                headers: platformJsonHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify({ action: "apply_standard_price" })
              });
              if (applyResponse.ok) {
                const applied = (await applyResponse.json().catch(() => ({}))) as { standardPriceUpdated?: number };
                syncMessage += ` 已为 ${applied.standardPriceUpdated ?? 0} 条通道套用标准价。`;
              } else {
                syncMessage += " 自动套用标准价失败，请到 AI 网关手动执行。";
              }
            }
          }
        }
      } catch {
        // The hint is supplementary; the sync result already stands.
      }
      setMessage(`${syncMessage} 本次同步明细见下方「本次同步结果」。`);
      // 同步响应已带回最新总览，直接落地；旧服务端没有这两个字段时再退回完整拉取。
      if (result.relays && result.providers) setPayload({ ok: true, relays: result.relays, providers: result.providers });
      else await load();
    } catch (error) {
      setMessage(`同步失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setSyncingId(null);
    }
  }

  async function remove(relay: RelayRow) {
    if (!window.confirm(`确定删除中转平台「${relay.label}」吗？已同步的通道会保留但不再归属该中转。`)) return;
    setSyncingId(relay.id);
    try {
      await request("/api/platform/ai-relays", { method: "DELETE", body: JSON.stringify({ relayId: relay.id }) });
      setMessage("中转平台已删除。");
      await load();
    } catch (error) {
      setMessage(`删除失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setSyncingId(null);
    }
  }

  const relayRows = useMemo(() => payload.relays ?? [], [payload.relays]);
  const syncedTotal = useMemo(
    () => relayRows.reduce((total, relay) => total + (payload.providers?.[relay.id]?.length ?? 0), 0),
    [payload.providers, relayRows]
  );
  const relayPager = usePlatformListPagination(relayRows, `${relayRows.length}`);
  const planEntries = useMemo(() => plan?.entries ?? [], [plan]);
  const planPager = usePlatformListPagination(planEntries, plan ? `${plan.relayId}|${plan.entries.length}` : "");
  const pricingSamples = useMemo(() => pricing?.samples ?? [], [pricing]);
  const pricingPager = usePlatformListPagination(pricingSamples, pricing ? `${pricing.total}|${pricing.matched}|${pricing.samples.length}` : "");

  return (
    <ErpSection
      description="中转平台连接只保存地址与密钥；模型目录按需从中转平台实时读取，同步时按模型 ID 幂等写入通道，优先与能力参数仍由人工维护。"
      eyebrow="relay"
      title="中转平台与模型同步"
      action={<WorkbenchActionButton label="新增中转平台" onClick={startCreate} primary />}
    >
      <ErpToolbar>
        <div className="flex flex-wrap gap-2">
          <ErpToolbarField label="中转平台" value={String(relayRows.length)} />
          <ErpToolbarField label="已同步通道" value={String(syncedTotal)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <WorkbenchActionButton label="刷新" onClick={() => void load()} quiet />
        </div>
      </ErpToolbar>

      {creating || editing ? (
        <div className="mt-4 rounded-[8px] border border-[#e6ebf2] bg-[#fbfcfe] p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-[14px] font-semibold text-[#1d2939]">{editing ? `编辑中转平台：${editing.label}` : "新增中转平台"}</h3>
            <button className="admin_btn inline-flex h-[32px] items-center px-3 text-[12px]" onClick={closeEditor} type="button">取消</button>
          </div>
          <ErpFormGrid>
            <ErpField label="平台名称"><ErpInput autoComplete="off" onChange={(event) => setForm((current) => ({ ...current, label: event.target.value }))} placeholder="例如：影灵中转" value={form.label} /></ErpField>
            <ErpField label="平台地址" hint="填写中转平台根地址，模型目录按 /v1/models 读取。"><ErpInput autoComplete="url" className="font-mono" onChange={(event) => setForm((current) => ({ ...current, baseUrl: event.target.value }))} placeholder="https://yinglingapi.com" value={form.baseUrl} /></ErpField>
            <ErpField label="API Key" hint={editing ? "留空保留已保存的密钥；点「显示」可查看当前已保存的 key。" : "密钥仅保存于服务端。"} span="full">
              <div className="flex gap-2">
                <ErpInput autoComplete="new-password" className="min-w-0 flex-1 font-mono" onChange={(event) => setForm((current) => ({ ...current, apiKey: event.target.value }))} placeholder={editing ? "留空保留当前 key（点「显示」可查看）" : "粘贴中转平台 API Key"} type={keyVisible ? "text" : "password"} value={form.apiKey} />
                <button aria-label={keyVisible ? "隐藏 API Key" : "显示 API Key"} className="admin_btn inline-flex h-[38px] shrink-0 items-center gap-1 px-3" disabled={revealingKey} onClick={() => void revealApiKey()} type="button">{keyVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}{revealingKey ? "读取中" : keyVisible ? "隐藏" : "显示"}</button>
              </div>
            </ErpField>
            <ErpField label="计费访问令牌" hint="只读权限的访问令牌（New API 安全设置里创建），用于读取上游计费形态；与调用用的 API Key 不是同一个。" span="full">
              <div className="flex gap-2">
                <ErpInput autoComplete="new-password" className="min-w-0 flex-1 font-mono" onChange={(event) => setForm((current) => ({ ...current, pricingApiToken: event.target.value }))} placeholder={editing ? "留空保留当前令牌（点「显示」可查看）" : "粘贴计费访问令牌（可留空，之后补）"} type={pricingTokenVisible ? "text" : "password"} value={form.pricingApiToken} />
                <button aria-label={pricingTokenVisible ? "隐藏计费访问令牌" : "显示计费访问令牌"} className="admin_btn inline-flex h-[38px] shrink-0 items-center gap-1 px-3" disabled={revealingKey} onClick={() => void revealPricingToken()} type="button">{pricingTokenVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}{revealingKey ? "读取中" : pricingTokenVisible ? "隐藏" : "显示"}</button>
              </div>
            </ErpField>
          </ErpFormGrid>
          <div className="mt-4"><ErpCheckboxRow checked={form.enabled} label="启用该中转平台" onChange={(value) => setForm((current) => ({ ...current, enabled: value }))} /></div>
          <div className="mt-4 flex justify-end gap-2">
            <button className="input_btn inline-flex h-[38px] items-center gap-1.5 px-4 disabled:opacity-55" disabled={saving} onClick={() => void save()} type="button"><Save className="h-3.5 w-3.5" />{saving ? "保存中" : "保存"}</button>
          </div>
        </div>
      ) : null}

      <div className="mt-4">
        <WorkbenchTableShell>
          <WorkbenchTableHeader className="md:grid-cols-[minmax(180px,0.8fr)_minmax(200px,1fr)_minmax(150px,0.6fr)_minmax(220px,0.9fr)_minmax(280px,1.2fr)]" columns={["中转平台", "平台地址", "模型目录", "上次同步", "操作"]} />
          {relayRows.length ? relayPager.pageItems.map((relay) => {
            const synced = payload.providers?.[relay.id] ?? [];
            return (
              <WorkbenchTableRow className="md:grid-cols-[minmax(180px,0.8fr)_minmax(200px,1fr)_minmax(150px,0.6fr)_minmax(220px,0.9fr)_minmax(280px,1.2fr)]" key={relay.id}>
                <div className="min-w-0"><div className="truncate text-[14px] font-semibold text-[#18212f]">{relay.label}</div><div className="mt-1 truncate font-mono text-[11px] text-[#98a2b3]">{relay.apiKeyConfigured ? relay.apiKeyPreview : "no API key"}</div></div>
                <div className="truncate font-mono text-[12px] text-[#667085]" title={relay.baseUrl}>{relay.baseUrl}</div>
                <div className="flex flex-wrap gap-2"><StatusPill label={`${synced.length} 通道`} tone={synced.length ? "good" : "neutral"} />{relay.enabled ? <StatusPill label="启用" tone="good" /> : <StatusPill label="停用" tone="warn" />}{relay.pricingTokenConfigured ? <StatusPill label="计费令牌已存" tone="good" /> : <StatusPill label="无计费令牌" tone="neutral" />}</div>
                <div className="text-[12px] leading-5 text-[#667085]">{relay.lastSyncedAt ? <span className="font-mono text-[11px]">{new Date(relay.lastSyncedAt).toLocaleString("zh-CN")}</span> : <span className="text-[#98a2b3]">尚未同步</span>}{relay.lastSyncStatus === "failed" ? <span className="mt-1 block text-[11px] text-[#b42318]">{relay.lastSyncError ?? "同步失败"}</span> : null}</div>
                <div className="flex flex-wrap gap-2">
                  <button className="admin_btn inline-flex h-[32px] items-center gap-1 px-3 text-[12px] disabled:opacity-55" disabled={syncingId === relay.id} onClick={() => void preview(relay)} type="button"><CloudDownload className="h-3.5 w-3.5" />{syncingId === relay.id ? "读取中" : "预览差异"}</button>
                  <button className="admin_btn inline-flex h-[32px] items-center gap-1 px-3 text-[12px] disabled:opacity-55" disabled={syncingId === relay.id} onClick={() => void sync(relay)} type="button"><RefreshCw className="h-3.5 w-3.5" />{syncingId === relay.id ? "同步中" : "立即同步"}</button>
                  <button className="admin_btn inline-flex h-[32px] items-center gap-1 px-3 text-[12px] disabled:opacity-55" disabled={readingPricingId === relay.id} onClick={() => void readPricing(relay)} type="button"><ReceiptText className="h-3.5 w-3.5" />{readingPricingId === relay.id ? "读取中" : "读取计费元数据"}</button>
                  <button className="admin_btn inline-flex h-[32px] items-center gap-1 px-3 text-[12px]" onClick={() => startEdit(relay)} type="button"><Link2 className="h-3.5 w-3.5" />编辑</button>
                  <button className="admin_btn inline-flex h-[32px] items-center gap-1 px-3 text-[12px] text-[#b42318] disabled:opacity-55" disabled={syncingId === relay.id} onClick={() => void remove(relay)} type="button"><Trash2 className="h-3.5 w-3.5" />删除</button>
                </div>
              </WorkbenchTableRow>
            );
          }) : (
            <div className="px-5 py-12 text-center text-[13px] text-[#98a2b3]">还没有中转平台连接。新增中转平台后即可读取上游模型目录并同步为平台通道。</div>
          )}
        </WorkbenchTableShell>
        <PlatformListPager onPageChange={relayPager.setPage} onPageSizeChange={relayPager.setPageSize} page={relayPager.page} pageCount={relayPager.pageCount} pageSize={relayPager.pageSize} total={relayPager.total} unit="个中转平台" />
      </div>

      {plan ? (
        <div className="mt-4 rounded-[8px] border border-[#e6ebf2] bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-[14px] font-semibold text-[#1d2939]">同步预览（新增 {plan.created} / 更新 {plan.updated} / 停用 {plan.removed} / 未变 {plan.unchanged}）</h3>
            <button className="admin_btn inline-flex h-[32px] items-center px-3 text-[12px]" onClick={() => setPlan(null)} type="button">关闭</button>
          </div>
          <WorkbenchTableShell>
            <WorkbenchTableHeader className="md:grid-cols-[minmax(200px,1.2fr)_minmax(110px,0.6fr)_minmax(150px,0.8fr)_minmax(120px,0.7fr)_minmax(90px,0.5fr)_minmax(200px,1fr)]" columns={["上游模型 ID", "能力类型", "适配协议", "上游计费", "动作", "说明"]} />
            {planPager.pageItems.map((entry) => (
              <WorkbenchTableRow className="md:grid-cols-[minmax(200px,1.2fr)_minmax(110px,0.6fr)_minmax(150px,0.8fr)_minmax(120px,0.7fr)_minmax(90px,0.5fr)_minmax(200px,1fr)]" key={`${entry.action}:${entry.upstreamModelId}`}>
                <div className="truncate font-mono text-[12px] text-[#18212f]">{entry.upstreamModelId || "(未知)"}</div>
                <div><StatusPill label={platformAiProviderTypeLabel(entry.providerType)} tone={entry.providerType === "video" ? "neutral" : "good"} /></div>
                <div className="truncate font-mono text-[11px] text-[#667085]">{entry.apiProtocol}</div>
                <div className="min-w-0 text-[11px] leading-5">{entry.billingMode ? <><span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10px] font-medium text-[#245bd3]" title={entry.billingExpr}>{entry.billingMode === "per_second" ? "Per second" : "Per request"}</span>{entry.billingExpr ? <div className="mt-0.5 break-all font-mono text-[10px] text-[#98a2b3]">{entry.billingExpr}</div> : null}</> : <span className="text-[#98a2b3]">—</span>}</div>
                <div><StatusPill label={actionLabel[entry.action]} tone={entry.action === "create" ? "good" : entry.action === "remove" ? "warn" : "neutral"} /></div>
                <div className="text-[12px] leading-5 text-[#8a94a6]">{entry.needsReview ? "需人工确认能力：" : ""}{entry.reason}</div>
              </WorkbenchTableRow>
            ))}
          </WorkbenchTableShell>
          <PlatformListPager onPageChange={planPager.setPage} onPageSizeChange={planPager.setPageSize} page={planPager.page} pageCount={planPager.pageCount} pageSize={planPager.pageSize} total={planPager.total} unit="条差异" />
          {plan.pricing ? <p className="mt-2 text-[11px] leading-5 text-[#667085]">{plan.pricing.ok ? `上游计费元数据：读取 ${plan.pricing.total} 条，命中本次目录 ${plan.pricing.matched} 个模型。` : `上游计费元数据未同步：${plan.pricing.message}`}</p> : null}
        </div>
      ) : null}

      {syncResult ? <SyncResultCard onClose={() => setSyncResult(null)} result={syncResult} /> : null}

      {pricing ? (
        <div className="mt-4 rounded-[8px] border border-[#e6ebf2] bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-[14px] font-semibold text-[#1d2939]">{`上游计费元数据（共 ${pricing.total} 条 · 目录命中 ${pricing.matched}/${pricing.catalogueSize}）`}</h3>
            <button className="admin_btn inline-flex h-[32px] items-center px-3 text-[12px]" onClick={() => setPricing(null)} type="button">关闭</button>
          </div>
          <p className="mb-3 text-[11px] leading-5 text-[#667085]">{pricing.message}。这里只用于判断模型是按次还是按秒计费；客户价格仍按平台积分规则计算。</p>
          <WorkbenchTableShell>
            <WorkbenchTableHeader className="md:grid-cols-[minmax(200px,1.2fr)_minmax(120px,0.6fr)_minmax(260px,1.6fr)]" columns={["上游模型 ID", "计费形态", "上游表达式"]} />
            {pricingPager.pageItems.map((sample) => (
              <WorkbenchTableRow className="md:grid-cols-[minmax(200px,1.2fr)_minmax(120px,0.6fr)_minmax(260px,1.6fr)]" key={`pricing:${sample.modelName}`}>
                <div className="truncate font-mono text-[12px] text-[#18212f]">{sample.modelName}</div>
                <div><StatusPill label={sample.billingMode === "per_second" ? "Per second" : "Per request"} tone={sample.billingMode === "per_second" ? "warn" : "neutral"} /></div>
                <div className="break-all font-mono text-[11px] text-[#667085]">{sample.billingExpr || "—"}</div>
              </WorkbenchTableRow>
            ))}
          </WorkbenchTableShell>
          <PlatformListPager onPageChange={pricingPager.setPage} onPageSizeChange={pricingPager.setPageSize} page={pricingPager.page} pageCount={pricingPager.pageCount} pageSize={pricingPager.pageSize} total={pricingPager.total} unit="条计费样例" />
        </div>
      ) : null}

      <div aria-live="polite" className="mt-3 rounded-md bg-[#f8fafc] px-3 py-2 text-[12px] leading-5 text-[#667085]">{message}</div>
    </ErpSection>
  );
}

type SyncResultListItem = {
  key: string;
  modelId: string;
  type?: string;
  note?: string;
};

function syncResultTypeLabel(type?: string) {
  if (type === "video") return "视频";
  if (type === "image") return "生图";
  if (type === "text") return "文本";
  if (type === "audio") return "音频";
  return type || "未知";
}

function SyncResultRow({ item }: { item: SyncResultListItem }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-[#eef2f6] px-3 py-2 text-[12px] first:border-t-0">
      <span className="font-mono text-[12px] text-[#18212f]">{item.modelId}</span>
      <StatusPill label={syncResultTypeLabel(item.type)} tone={item.type === "video" ? "neutral" : "good"} />
      {item.note ? <span className="min-w-0 flex-1 truncate text-[11px] text-[#667085]" title={item.note}>{item.note}</span> : null}
    </div>
  );
}

function SyncResultGroup({
  title,
  items,
  emptyText,
  collapsible = false,
  filtering,
  resetKey
}: {
  title: string;
  items: SyncResultListItem[];
  emptyText: string;
  collapsible?: boolean;
  filtering: boolean;
  resetKey: string;
}) {
  const pager = usePlatformListPagination(items, resetKey);
  const content = pager.total ? (
    <>
      <div className="max-h-[320px] overflow-y-auto">
        {pager.pageItems.map((item) => <SyncResultRow item={item} key={item.key} />)}
      </div>
      <div className="border-t border-[#eef2f6] px-3 pb-2">
        <PlatformListPager compact onPageChange={pager.setPage} onPageSizeChange={pager.setPageSize} page={pager.page} pageCount={pager.pageCount} pageSize={pager.pageSize} total={pager.total} unit="条" />
      </div>
    </>
  ) : (
    <p className="border-t border-[#eef2f6] px-3 py-2 text-[11px] text-[#98a2b3]">{emptyText}</p>
  );

  if (collapsible) {
    return (
      <details className="rounded-[8px] border border-[#e6ebf2] bg-white" open={filtering || undefined}>
        <summary className="cursor-pointer bg-[#fbfcfe] px-3 py-2 text-[12px] font-semibold text-[#1d2939]">{title}<span className="ml-1.5 text-[#98a2b3]">({items.length})</span></summary>
        {content}
      </details>
    );
  }

  return (
    <div className="rounded-[8px] border border-[#e6ebf2] bg-white">
      <div className="flex items-center justify-between gap-2 bg-[#fbfcfe] px-3 py-2">
        <span className="text-[12px] font-semibold text-[#1d2939]">{title}<span className="ml-1.5 text-[#98a2b3]">({items.length})</span></span>
      </div>
      {content}
    </div>
  );
}

function SyncResultCard({ result, onClose }: { result: RelaySyncResult; onClose: () => void }) {
  const [filter, setFilter] = useState("");
  const { plan, hidden, applied } = result;
  const query = filter.trim().toLowerCase();
  const matches = (...parts: Array<string | undefined | null>) => !query || parts.some((part) => (part ?? "").toLowerCase().includes(query));
  const entriesOf = (action: RelayPlanEntry["action"]) => plan.entries.filter((entry) => (
    entry.action === action && matches(entry.upstreamModelId, entry.label, entry.providerType, entry.reason)
  ));
  const created = entriesOf("create");
  const updated = entriesOf("update");
  const removed = entriesOf("remove");
  const unchanged = entriesOf("unchanged");
  const hiddenMatched = hidden.filter((item) => matches(item.modelId, item.capability, item.hiddenReason, item.reason));
  const filtering = Boolean(query);
  const anyMatch = created.length + updated.length + removed.length + unchanged.length + hiddenMatched.length > 0;

  const createdItems: SyncResultListItem[] = created.map((entry) => ({
    key: `c:${entry.upstreamModelId}`,
    modelId: entry.upstreamModelId,
    type: entry.providerType,
    note: [
      "新增 · 默认停用",
      entry.billingMode ? (entry.billingMode === "per_second" ? "按秒" : "按次") : "",
      entry.billingExpr ?? "",
      entry.reason ?? ""
    ].filter(Boolean).join(" · ")
  }));
  const updatedItems: SyncResultListItem[] = updated.map((entry) => ({
    key: `u:${entry.upstreamModelId}`,
    modelId: entry.upstreamModelId,
    type: entry.providerType,
    note: [
      "更新",
      entry.capabilityChanges?.length ? `能力项 ${entry.capabilityChanges.length} 项` : "",
      entry.imageCapabilityChanges?.length ? `生图档位 ${entry.imageCapabilityChanges.length} 项` : "",
      entry.reason ?? ""
    ].filter(Boolean).join(" · ")
  }));
  const removedItems: SyncResultListItem[] = removed.map((entry) => ({
    key: `r:${entry.upstreamModelId}`,
    modelId: entry.upstreamModelId,
    type: entry.providerType,
    note: `下架/移除 · ${entry.reason || "上游已下线"}`
  }));
  const hiddenItems: SyncResultListItem[] = hiddenMatched.map((item) => ({
    key: `h:${item.modelId}`,
    modelId: item.modelId,
    type: item.capability,
    note: `跳过（隐藏模型）· ${item.hiddenReason || item.reason || ""}`
  }));
  const unchangedItems: SyncResultListItem[] = unchanged.map((entry) => ({
    key: `n:${entry.upstreamModelId}`,
    modelId: entry.upstreamModelId,
    type: entry.providerType,
    note: entry.reason || "无变化"
  }));
  const filterKey = `${query}|${filtering ? "1" : "0"}`;

  return (
    <div className="mt-4 rounded-[8px] border border-[#e6ebf2] bg-white p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[14px] font-semibold text-[#1d2939]">本次同步结果 · {result.relayLabel}</h3>
          <p className="mt-1 text-[11px] leading-5 text-[#667085]">同步时间 {new Date(result.syncedAt).toLocaleString("zh-CN")}。新增 {applied.created} 条、更新 {applied.updated} 条、下架/移除 {applied.removed} 条、未变 {applied.unchanged} 条、自动定价启用 {applied.autoProvisioned ?? 0} 条、隐藏跳过 {hidden.length} 条{plan.outOfScope ? `、视频范围外跳过 ${plan.outOfScope} 条` : ""}。</p>
        </div>
        <button className="admin_btn inline-flex h-[32px] items-center px-3 text-[12px]" onClick={onClose} type="button">关闭</button>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <StatusPill label={`新增 ${applied.created}`} tone={applied.created ? "good" : "neutral"} />
        <StatusPill label={`更新 ${applied.updated}`} tone={applied.updated ? "good" : "neutral"} />
        <StatusPill label={`下架 ${applied.removed}`} tone={applied.removed ? "warn" : "neutral"} />
        <StatusPill label={`未变 ${applied.unchanged}`} tone="neutral" />
        <StatusPill label={`隐藏跳过 ${hidden.length}`} tone={hidden.length ? "warn" : "neutral"} />
        {plan.outOfScope ? <StatusPill label={`视频范围外跳过 ${plan.outOfScope}`} tone="neutral" /> : null}
        {applied.autoProvisioned ? <StatusPill label={`自动定价启用 ${applied.autoProvisioned}`} tone="good" /> : null}
        {applied.capabilityUpdated ? <StatusPill label={`能力更新 ${applied.capabilityUpdated}`} tone="good" /> : null}
        {applied.imageCapabilityUpdated ? <StatusPill label={`生图档位更新 ${applied.imageCapabilityUpdated}`} tone="good" /> : null}
        {plan.preservedNonGeneration ? <StatusPill label={`保留非生成通道 ${plan.preservedNonGeneration}`} tone="neutral" /> : null}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <input
          aria-label="筛选本次同步的模型"
          className="h-[34px] w-full max-w-[340px] rounded-[6px] border border-[#d5dbe5] px-3 text-[12px] text-[#18212f]"
          onChange={(event) => setFilter(event.target.value)}
          placeholder="按模型名筛选本次结果（例如 happywan）"
          value={filter}
        />
        {filtering ? <button className="admin_btn inline-flex h-[32px] items-center px-3 text-[12px]" onClick={() => setFilter("")} type="button">清空筛选</button> : null}
      </div>
      {applied.created > 0 || applied.autoProvisioned ? <p className="mb-3 text-[11px] leading-5 text-[#667085]">新增/未定价通道已自动套用标准价并启用，会进入客户模型目录；如需调整价格或停用，到上方「AI 配置面板 / 模型与供应商」编辑。</p> : null}
      {filtering && !anyMatch ? <p className="mb-3 rounded-[6px] bg-[#fff7f8] px-3 py-2 text-[12px] text-[#b42318]">本次同步的新增、更新、下架、隐藏跳过和未变列表中都没有匹配「{filter.trim()}」的模型。</p> : null}
      <div className="space-y-3">
        <SyncResultGroup emptyText="本次没有新增模型。" filtering={filtering} items={createdItems} resetKey={`c:${filterKey}:${createdItems.length}`} title="新增模型（本次同步）" />
        <SyncResultGroup emptyText="本次没有更新模型。" filtering={filtering} items={updatedItems} resetKey={`u:${filterKey}:${updatedItems.length}`} title="更新模型（本次同步）" />
        <SyncResultGroup emptyText="本次没有下架/移除模型。" filtering={filtering} items={removedItems} resetKey={`r:${filterKey}:${removedItems.length}`} title="下架 / 移除模型（本次同步）" />
        {hidden.length ? (
          <SyncResultGroup collapsible emptyText="没有匹配的隐藏模型。" filtering={filtering} items={hiddenItems} resetKey={`h:${filterKey}:${hiddenItems.length}`} title="隐藏跳过模型（上游隐藏/内部变体，未同步）" />
        ) : null}
        {unchangedItems.length ? (
          <SyncResultGroup collapsible emptyText="没有匹配的未变模型。" filtering={filtering} items={unchangedItems} resetKey={`n:${filterKey}:${unchangedItems.length}`} title="未变模型（本次无变化）" />
        ) : null}
      </div>
    </div>
  );
}
