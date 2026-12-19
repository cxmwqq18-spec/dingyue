"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import { Coins, KeyRound, Loader2, Search, ShieldCheck } from "lucide-react";
import { fetchAdminJson } from "@/components/admin/admin-api-client";
import { AdminPagination, clampPage, pageItems, adminPageSizeOptions } from "@/components/admin/admin-pagination";
import { downloadCsv } from "@/components/admin/export-utils";
import { siteAdminJsonHeaders } from "@/lib/client-csrf";
import type { Customer, PublicCustomer, SiteAdmin } from "@/lib/types";

const customerStatusLabels: Record<Customer["status"], string> = {
  active: "正常",
  past_due: "逾期",
  blocked: "已封禁"
};

const siteAdminRoleLabels: Record<SiteAdmin["role"], string> = {
  owner: "站点所有者",
  admin: "站点管理员",
  support: "客服支持"
};

type BusyAction = {
  key: string;
  label: string;
};

type MessageTone = "info" | "success" | "error";

const mutationTimeoutMs = 8_000;

function customerActionErrorMessage(code?: string) {
  return {
    csrf_token_required: "后台登录校验缺失，请刷新页面后重试。",
    csrf_token_mismatch: "后台登录校验已过期，请刷新页面后重试。",
    adjustment_reason_required: "额度调整原因缺失，请稍后重试。",
    adjustment_would_make_negative_balance: "调整后余额不能小于 0。",
    customer_not_found_for_site: "当前站点没有找到该顾客。",
    invalid_adjustment_amount: "额度调整必须是非 0 整数。",
    invalid_customer_status: "顾客状态无效。",
    missing_customer_status: "请选择顾客状态。",
    owner_role_requires_owner_actor: "只有站点所有者可以设置 owner 权限。",
    password_min_6_chars: "密码至少需要 6 位。",
    password_required: "请输入新密码。",
    rate_limited: "操作过于频繁，请稍后再试。",
    site_admin_forbidden: "当前后台账号没有执行该操作的权限。",
    site_admin_login_required: "后台登录已失效，请重新登录。"
  }[code ?? ""] ?? code ?? "操作失败。";
}

function messageToneClass(tone: MessageTone) {
  return {
    info: "border-[#dbe7f5] bg-[#f8fbff] text-[#667085]",
    success: "border-emerald-200 bg-emerald-50 text-emerald-700",
    error: "border-red-200 bg-red-50 text-red-700"
  }[tone];
}

function ActionOverlay({ label }: { label: string }) {
  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center rounded-[12px] border border-blue-100 bg-white/72 backdrop-blur-[2px]"
      role="status"
      aria-live="polite"
    >
      <div className="inline-flex items-center gap-2 rounded-[8px] border border-[#dbe7f5] bg-white px-4 py-2 text-[12px] font-semibold text-[#2f5f9f] shadow-sm">
        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} />
        {label}
      </div>
    </div>
  );
}

export function CustomerAdminPanel({
  siteId,
  customers,
  signupCreditGrant = 0,
  siteAdmins = []
}: {
  siteId: string;
  customers: PublicCustomer[];
  signupCreditGrant?: number;
  siteAdmins?: SiteAdmin[];
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [items, setItems] = useState(customers);
  const [adminItems, setAdminItems] = useState(siteAdmins);
  const [adjustments, setAdjustments] = useState<Record<string, string>>({});
  const [passwordDrafts, setPasswordDrafts] = useState<Record<string, string>>({});
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<Customer["status"] | "">("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(adminPageSizeOptions[0]);
  const [signupGrant, setSignupGrant] = useState(String(signupCreditGrant));
  const [busyAction, setBusyAction] = useState<BusyAction | null>(null);
  const [message, setMessage] = useState("客户变更仅作用于当前站点，并会立即保存。");
  const [messageTone, setMessageTone] = useState<MessageTone>("info");
  const isBusy = Boolean(busyAction);

  useEffect(() => {
    setItems(customers);
  }, [customers]);

  useEffect(() => {
    setAdminItems(siteAdmins);
  }, [siteAdmins]);

  useEffect(() => {
    setSignupGrant(String(signupCreditGrant));
  }, [signupCreditGrant]);

  const adminByEmail = useMemo(() => {
    return new Map(adminItems.map((admin) => [admin.email.trim().toLowerCase(), admin]));
  }, [adminItems]);

  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return items.filter((customer) => {
      if (statusFilter && customer.status !== statusFilter) return false;
      if (!normalized) return true;
      return [customer.name, customer.email, customer.id].join(" ").toLowerCase().includes(normalized);
    });
  }, [items, query, statusFilter]);
  const currentPage = clampPage(page, filteredItems.length, pageSize);
  const visibleItems = useMemo(() => pageItems(filteredItems, currentPage, pageSize), [filteredItems, currentPage, pageSize]);

  useEffect(() => {
    setPage((current) => clampPage(current, filteredItems.length, pageSize));
  }, [filteredItems.length, pageSize]);

  function refreshInBackground() {
    startTransition(() => {
      router.refresh();
    });
  }

  function showMessage(nextMessage: string, tone: MessageTone = "info") {
    setMessage(nextMessage);
    setMessageTone(tone);
  }

  async function updateStatus(customerId: string, status: Customer["status"]) {
    if (isBusy) return;
    setBusyAction({ key: `status:${customerId}`, label: "正在更新顾客状态..." });
    try {
      const response = await fetchAdminJson<{ customer?: PublicCustomer; error?: string }>(`/api/sites/${siteId}/customers/${customerId}/status`, {
        timeoutMs: mutationTimeoutMs,
        init: {
          method: "PATCH",
          headers: siteAdminJsonHeaders(siteId),
          body: JSON.stringify({ status })
        }
      });
      const result = response.data;
      if (response.ok && result.customer) {
        setItems((current) => current.map((item) => (item.id === customerId ? result.customer ?? item : item)));
        showMessage(`${result.customer.email} 已更新为${customerStatusLabels[result.customer.status]}。`, "success");
        refreshInBackground();
      } else {
        showMessage(`状态更新失败：${customerActionErrorMessage(result.error)}`, "error");
      }
    } catch (error) {
      showMessage(error instanceof Error && error.name === "AbortError" ? "状态更新超时，请稍后重试。" : "状态更新失败。", "error");
    } finally {
      setBusyAction(null);
    }
  }

  async function adjustCredits(customerId: string) {
    if (isBusy) return;
    const amount = Number(adjustments[customerId] ?? 0);
    if (!Number.isFinite(amount) || amount === 0) {
      showMessage("请输入非 0 的调整额度。", "error");
      return;
    }
    setBusyAction({ key: `credits:${customerId}`, label: "正在调整顾客额度..." });
    try {
      const response = await fetchAdminJson<{ customer?: PublicCustomer; error?: string }>(`/api/sites/${siteId}/customers/${customerId}/credits/adjust`, {
        timeoutMs: mutationTimeoutMs,
        init: {
          method: "POST",
          headers: siteAdminJsonHeaders(siteId),
          body: JSON.stringify({ amount, reason: "site admin manual adjustment", actor: "site_admin_demo" })
        }
      });
      const result = response.data;
      if (response.ok && result.customer) {
        setItems((current) => current.map((item) => (item.id === customerId ? result.customer ?? item : item)));
        setAdjustments((current) => ({ ...current, [customerId]: "" }));
        showMessage(`${result.customer.email} 已调整 ${amount} 点额度。`, "success");
        refreshInBackground();
      } else {
        showMessage(`额度调整失败：${customerActionErrorMessage(result.error)}`, "error");
      }
    } catch (error) {
      showMessage(error instanceof Error && error.name === "AbortError" ? "额度调整超时，请稍后重试。" : "额度调整失败。", "error");
    } finally {
      setBusyAction(null);
    }
  }

  function submitSearch(event?: FormEvent) {
    event?.preventDefault();
    setQuery(queryInput.trim());
    setPage(1);
  }

  function resetFilters() {
    setQueryInput("");
    setQuery("");
    setStatusFilter("");
    setPage(1);
  }

  function exportCustomers() {
    downloadCsv(
      `${siteId}-customers.csv`,
      filteredItems.map((customer) => ({
        customerId: customer.id,
        name: customer.name,
        email: customer.email,
        status: customer.status,
        availableCredits: customer.balance.available,
        reservedCredits: customer.balance.reserved
      })),
      ["customerId", "name", "email", "status", "availableCredits", "reservedCredits"]
    );
    showMessage(`已导出 ${filteredItems.length} 条顾客记录。`, "success");
  }

  async function saveSignupCreditGrant() {
    if (isBusy) return;
    const nextGrant = Math.max(0, Math.trunc(Number(signupGrant || 0)));
    setBusyAction({ key: "signup-credit-grant", label: "正在保存注册赠送额度..." });
    try {
      const response = await fetchAdminJson<{ site?: { signupCreditGrant?: number }; error?: string }>(`/api/sites/${siteId}/settings/signup-credit-grant`, {
        timeoutMs: mutationTimeoutMs,
        init: {
          method: "PUT",
          headers: siteAdminJsonHeaders(siteId),
          body: JSON.stringify({ signupCreditGrant: nextGrant })
        }
      });
      const result = response.data;
      if (response.ok) {
        const savedGrant = result.site?.signupCreditGrant ?? nextGrant;
        setSignupGrant(String(savedGrant));
        showMessage(`新用户注册赠送额度已设置为 ${savedGrant} 点。该配置只影响后续新注册客户。`, "success");
        refreshInBackground();
      } else {
        showMessage(`注册赠送额度保存失败：${customerActionErrorMessage(result.error)}`, "error");
      }
    } catch (error) {
      showMessage(error instanceof Error && error.name === "AbortError" ? "注册赠送额度保存超时，请稍后重试。" : "注册赠送额度保存失败。", "error");
    } finally {
      setBusyAction(null);
    }
  }

  async function promoteToAdmin(customer: PublicCustomer) {
    if (isBusy) return;
    setBusyAction({ key: `admin:${customer.id}`, label: "正在设置站点管理员..." });
    try {
      const response = await fetchAdminJson<{
        admin?: { email: string; role: string };
        created?: boolean;
        temporaryPassword?: string;
        error?: string;
      }>(`/api/sites/${siteId}/customers/${customer.id}/admin-role`, {
        timeoutMs: mutationTimeoutMs,
        init: {
          method: "PATCH",
          headers: siteAdminJsonHeaders(siteId),
          body: JSON.stringify({ role: "admin" })
        }
      });
      const result = response.data;
      if (response.ok && result.admin) {
        setAdminItems((current) => {
          const normalizedEmail = result.admin?.email.trim().toLowerCase();
          const exists = current.some((admin) => admin.email.trim().toLowerCase() === normalizedEmail);
          if (!result.admin || !normalizedEmail) return current;
          if (exists) {
            return current.map((admin) =>
              admin.email.trim().toLowerCase() === normalizedEmail
                ? { ...admin, role: result.admin?.role as SiteAdmin["role"] }
                : admin
            );
          }
          return [
            ...current,
            {
              id: normalizedEmail,
              siteId,
              email: result.admin.email,
              displayName: customer.name || result.admin.email,
              role: result.admin.role as SiteAdmin["role"],
              createdAt: new Date().toISOString()
            }
          ];
        });
        showMessage(
          result.created
            ? `${result.admin.email} 已设为站点管理员。临时密码：${result.temporaryPassword}`
            : `${result.admin.email} 已更新为站点管理员。`,
          "success"
        );
        refreshInBackground();
      } else {
        showMessage(`管理员类型设置失败：${customerActionErrorMessage(result.error)}`, "error");
      }
    } catch (error) {
      showMessage(error instanceof Error && error.name === "AbortError" ? "管理员类型设置超时，请稍后重试。" : "管理员类型设置失败。", "error");
    } finally {
      setBusyAction(null);
    }
  }

  async function resetCustomerPassword(customer: PublicCustomer) {
    if (isBusy) return;
    const password = passwordDrafts[customer.id]?.trim() ?? "";
    if (password.length < 6) {
      showMessage("密码至少需要 6 位。", "error");
      return;
    }
    setBusyAction({ key: `password:${customer.id}`, label: "正在修改顾客密码..." });
    try {
      const response = await fetchAdminJson<{ customer?: PublicCustomer; error?: string }>(`/api/sites/${siteId}/customers/${customer.id}/password`, {
        timeoutMs: mutationTimeoutMs,
        init: {
          method: "PATCH",
          headers: siteAdminJsonHeaders(siteId),
          body: JSON.stringify({ password })
        }
      });
      const result = response.data;
      if (response.ok && result.customer) {
        setItems((current) => current.map((item) => (item.id === customer.id ? result.customer ?? item : item)));
        setPasswordDrafts((current) => ({ ...current, [customer.id]: "" }));
        showMessage(`${result.customer.email} 的登录密码已更新，旧登录会话已失效。`, "success");
        refreshInBackground();
      } else {
        showMessage(`密码修改失败：${customerActionErrorMessage(result.error)}`, "error");
      }
    } catch (error) {
      showMessage(error instanceof Error && error.name === "AbortError" ? "密码修改超时，请稍后重试。" : "密码修改失败。", "error");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="relative" aria-busy={isBusy}>
      {busyAction ? <ActionOverlay label={busyAction.label} /> : null}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[16px] font-semibold text-[#333]">会员与顾客列表</h2>
          <p className={`mt-2 inline-flex min-h-[28px] items-center rounded-[8px] border px-3 text-[12px] font-medium ${messageToneClass(messageTone)}`}>{message}</p>
        </div>
      </div>
      <div className="mt-4 rounded-[12px] border border-[#e4edf8] bg-[#f8fbff] px-4 py-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold text-[#26364a]">新用户注册赠送额度</h3>
            <p className="mt-1 text-[12px] leading-5 text-[#667085]">
              控制新客户首次注册时自动写入的可用点数。默认 0 点，只影响之后注册的客户，已有客户余额请在列表里手动调整。
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-[10px] border border-[#dbe7f5] bg-white p-1.5">
            <label className="flex items-center gap-2 text-[12px] text-[#475467]">
              <span className="whitespace-nowrap pl-1">赠送点数</span>
              <input
                className="h-[32px] w-[92px] rounded-[7px] border border-[#d7dee8] bg-white px-2 text-center text-[13px] font-medium text-[#18212f] outline-none focus:border-[#97bfff] focus:ring-2 focus:ring-[#1b77f3]/10"
                disabled={isBusy}
                min={0}
                onChange={(event) => setSignupGrant(event.target.value)}
                type="number"
                value={signupGrant}
              />
            </label>
            <button
              className="admin_btn inline-flex h-[32px] shrink-0 items-center gap-1 whitespace-nowrap px-3 text-[12px]"
              disabled={isBusy}
              onClick={saveSignupCreditGrant}
              type="button"
            >
              {busyAction?.key === "signup-credit-grant" ? "保存中" : "保存配置"}
            </button>
          </div>
        </div>
      </div>
      <div className="mt-4 rounded-[12px] border border-[#edf2f7] bg-[#fbfcfe] px-3 py-3">
        <form className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between" onSubmit={submitSearch}>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <input
              className="h-[34px] min-w-[220px] flex-1 rounded-[8px] border border-[#d7dee8] bg-white px-3 text-[12px] text-[#18212f] outline-none placeholder:text-[#98a2b3] focus:border-[#97bfff] focus:ring-2 focus:ring-[#1b77f3]/10"
              disabled={isBusy}
              onChange={(event) => setQueryInput(event.target.value)}
              placeholder="搜索客户名、邮箱、客户 ID"
              value={queryInput}
            />
            <select
              className="h-[34px] min-w-[140px] rounded-[8px] border border-[#d7dee8] bg-white px-2.5 text-[12px] text-[#18212f] outline-none focus:border-[#97bfff] focus:ring-2 focus:ring-[#1b77f3]/10"
              disabled={isBusy}
              onChange={(event) => {
                setStatusFilter(event.target.value as Customer["status"] | "");
                setPage(1);
              }}
              value={statusFilter}
            >
              <option value="">全部状态</option>
              <option value="active">{customerStatusLabels.active}</option>
              <option value="past_due">{customerStatusLabels.past_due}</option>
              <option value="blocked">{customerStatusLabels.blocked}</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="input_btn inline-flex h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap px-4 text-[12px] disabled:opacity-55" disabled={isBusy} type="submit">
              <Search className="h-3.5 w-3.5" strokeWidth={1.8} />
              搜索
            </button>
            <button className="admin_btn inline-flex h-[34px] shrink-0 items-center gap-1 whitespace-nowrap px-3 text-[12px]" disabled={isBusy} onClick={resetFilters} type="button">
              重置
            </button>
            <button className="admin_btn inline-flex h-[34px] shrink-0 items-center gap-1 whitespace-nowrap px-3 text-[12px]" disabled={isBusy} onClick={exportCustomers} type="button">
              导出顾客
            </button>
          </div>
        </form>
      </div>
      <div className="mt-4 overflow-hidden rounded-[12px] border border-[#edf2f7] bg-white">
        <div className="hidden border-b border-[#edf2f7] bg-[#fbfcfe] px-3 py-2.5 text-[12px] font-medium text-[#667085] xl:grid xl:grid-cols-[minmax(170px,1.55fr)_118px_148px_minmax(180px,1.35fr)_106px_minmax(150px,1.1fr)] xl:items-center xl:gap-3">
          <span>客户 / 邮箱</span>
          <span>状态</span>
          <span>后台类型</span>
          <span>登录密码</span>
          <span>余额</span>
          <span>调整额度</span>
        </div>
        <div className="divide-y divide-[#edf2f7]">
          {visibleItems.map((customer) => {
            const admin = adminByEmail.get(customer.email.trim().toLowerCase());
            return (
              <div className="grid gap-3 px-3 py-3 xl:grid-cols-[minmax(170px,1.55fr)_118px_148px_minmax(180px,1.35fr)_106px_minmax(150px,1.1fr)] xl:items-center xl:gap-3" key={customer.id}>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-[#333]" title={customer.name}>{customer.name}</p>
                  <p className="mt-0.5 truncate text-[12px] text-[#667085]" title={customer.email}>{customer.email}</p>
                  <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#98a2b3]" title={customer.id}>{customer.id}</p>
                </div>
                <div className="flex min-w-0 items-center justify-between gap-2 xl:block">
                  <span className="shrink-0 text-[11px] text-[#98a2b3] xl:hidden">状态</span>
                  <select
                    className="h-[34px] w-[118px] max-w-full rounded-[8px] border border-[#d9e1eb] bg-white px-2.5 text-[12px] text-[#18212f] outline-none focus:border-[#97bfff] xl:w-full"
                    disabled={isBusy}
                    onChange={(event) => updateStatus(customer.id, event.target.value as Customer["status"])}
                    value={customer.status}
                  >
                    <option value="active">{customerStatusLabels.active}</option>
                    <option value="past_due">{customerStatusLabels.past_due}</option>
                    <option value="blocked">{customerStatusLabels.blocked}</option>
                  </select>
                </div>
                <div className="flex min-w-0 items-center justify-between gap-2 xl:block">
                  <span className="shrink-0 text-[11px] text-[#98a2b3] xl:hidden">后台类型</span>
                  {admin ? (
                    <span className="inline-flex h-[34px] w-full min-w-0 items-center justify-center gap-1 truncate rounded-[8px] border border-emerald-200 bg-emerald-50 px-2.5 text-[12px] font-semibold text-emerald-700">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
                      <span className="truncate">{siteAdminRoleLabels[admin.role]}</span>
                    </span>
                  ) : (
                    <button className="admin_btn inline-flex h-[34px] w-full min-w-0 items-center justify-center gap-1 whitespace-nowrap px-2.5 text-[12px]" disabled={isBusy} onClick={() => promoteToAdmin(customer)} type="button">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
                      设为管理员
                    </button>
                  )}
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <span className="w-[52px] shrink-0 text-[11px] text-[#98a2b3] xl:hidden">登录密码</span>
                  <input
                    autoComplete="new-password"
                    className="h-[34px] min-w-0 flex-1 rounded-[8px] border border-[#d7dee8] bg-white px-2 text-center text-[12px] text-[#18212f] outline-none placeholder:text-[#98a2b3] focus:border-[#97bfff] focus:ring-2 focus:ring-[#1b77f3]/10"
                    disabled={isBusy}
                    onChange={(event) => setPasswordDrafts((current) => ({ ...current, [customer.id]: event.target.value }))}
                    placeholder="新密码"
                    type="password"
                    value={passwordDrafts[customer.id] ?? ""}
                  />
                  <button className="admin_btn inline-flex h-[34px] shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[12px]" disabled={isBusy} onClick={() => resetCustomerPassword(customer)} type="button">
                    {busyAction?.key === `password:${customer.id}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.8} />
                    ) : (
                      <KeyRound className="h-3.5 w-3.5" strokeWidth={1.8} />
                    )}
                    {busyAction?.key === `password:${customer.id}` ? "修改中" : "修改"}
                  </button>
                </div>
                <div className="flex min-w-0 items-center justify-between gap-2 xl:block">
                  <span className="shrink-0 text-[11px] text-[#98a2b3] xl:hidden">余额</span>
                  <div className="min-w-0">
                    <p className="whitespace-nowrap font-mono text-[13px] text-[#333]">{customer.balance.available} 点</p>
                    <p className="mt-0.5 whitespace-nowrap font-mono text-[10.5px] text-[#98a2b3]">预扣 {customer.balance.reserved} 点</p>
                  </div>
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <span className="w-[52px] shrink-0 text-[11px] text-[#98a2b3] xl:hidden">调整额度</span>
                  <input
                    className="h-[34px] min-w-0 flex-1 rounded-[8px] border border-[#d7dee8] bg-white px-2 text-center text-[12px] text-[#18212f] outline-none placeholder:text-[#98a2b3] focus:border-[#97bfff] focus:ring-2 focus:ring-[#1b77f3]/10"
                    disabled={isBusy}
                    onChange={(event) => setAdjustments((current) => ({ ...current, [customer.id]: event.target.value }))}
                    placeholder="+/-"
                    type="number"
                    value={adjustments[customer.id] ?? ""}
                  />
                  <button className="admin_btn inline-flex h-[34px] shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[12px]" disabled={isBusy} onClick={() => adjustCredits(customer.id)} type="button">
                    {busyAction?.key === `credits:${customer.id}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.8} />
                    ) : (
                      <Coins className="h-3.5 w-3.5" strokeWidth={1.8} />
                    )}
                    {busyAction?.key === `credits:${customer.id}` ? "调整中" : "调整"}
                  </button>
                </div>
              </div>
            );
          })}
          {!filteredItems.length ? (
            <div className="px-4 py-8 text-center text-[13px] text-[#98a2b3]">当前筛选下没有顾客记录。</div>
          ) : null}
        </div>
      </div>
      <AdminPagination
        total={filteredItems.length}
        page={currentPage}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(nextPageSize) => {
          setPageSize(nextPageSize);
          setPage(1);
        }}
      />
    </div>
  );
}
