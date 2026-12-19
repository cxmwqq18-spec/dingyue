"use client";

import { useEffect, useMemo, useState } from "react";
import { GalleryVerticalEnd, UploadCloud, Users } from "lucide-react";
import { fetchAdminJson, invalidateAdminJson } from "@/components/admin/admin-api-client";
import { CustomerAdminPanel } from "@/components/admin/customer-admin-panel";
import { CustomerAssetWallPanel } from "@/components/admin/customer-asset-wall-panel";
import { ErpSection, ErpStatGrid } from "@/components/admin/erp-primitives";
import type { Album, PublicCustomer, SiteAdmin } from "@/lib/types";

const customersPageRequestTimeoutMs = 12_000;

type AlbumDeliveryPagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  query: string;
  status: Album["status"] | "";
  totalCount: number;
  readyCount: number;
  processingCount: number;
  hiddenCount: number;
};

type CustomersPagePayload = {
  customers?: PublicCustomer[];
  albums?: Album[];
  albumCustomers?: PublicCustomer[];
  albumPagination?: AlbumDeliveryPagination;
  siteAdmins?: SiteAdmin[];
  signupCreditGrant: number;
  error?: string;
};

type CustomersPageClientProps = {
  siteId: string;
  initialCustomerCount: number;
  initialAvailableCredits: number;
  initialReservedCredits: number;
  initialReadyAlbums: number;
  initialAlbumCount: number;
  initialGeneratedAssetCount: number;
  initialSignupCreditGrant: number;
};

function CustomersDetailsSkeleton() {
  return (
    <div className="grid gap-5" aria-busy="true">
      <div className="rounded-[8px] border border-[var(--admin-border-soft)] bg-white p-5">
        <div className="h-5 w-36 animate-pulse rounded bg-[#e8edf5]" />
        <div className="mt-5 grid gap-3">
          <div className="h-12 w-full animate-pulse rounded bg-[#eef2f7]" />
          <div className="h-12 w-full animate-pulse rounded bg-[#eef2f7]" />
          <div className="h-12 w-2/3 animate-pulse rounded bg-[#eef2f7]" />
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-[8px] border border-[var(--admin-border-soft)] bg-white p-5">
          <div className="h-5 w-28 animate-pulse rounded bg-[#e8edf5]" />
          <div className="mt-5 h-40 w-full animate-pulse rounded bg-[#eef2f7]" />
        </div>
        <div className="rounded-[8px] border border-[var(--admin-border-soft)] bg-white p-5">
          <div className="h-5 w-28 animate-pulse rounded bg-[#e8edf5]" />
          <div className="mt-5 h-40 w-full animate-pulse rounded bg-[#eef2f7]" />
        </div>
      </div>
    </div>
  );
}

function LoadingSection({ title }: { title: string }) {
  return (
    <div className="rounded-[8px] border border-[var(--admin-border-soft)] bg-white p-5" aria-busy="true">
      <div className="h-5 w-32 animate-pulse rounded bg-[#e8edf5]" />
      <div className="mt-2 text-[12px] text-[#98a2b3]">{title}加载中...</div>
      <div className="mt-5 grid gap-3">
        <div className="h-12 w-full animate-pulse rounded bg-[#eef2f7]" />
        <div className="h-12 w-5/6 animate-pulse rounded bg-[#eef2f7]" />
      </div>
    </div>
  );
}

function mergePayload(current: CustomersPagePayload | null, next: CustomersPagePayload): CustomersPagePayload {
  return {
    signupCreditGrant: current?.signupCreditGrant ?? next.signupCreditGrant ?? 0,
    customers: next.customers ?? current?.customers,
    albums: next.albums ?? current?.albums,
    albumCustomers: next.albumCustomers ?? current?.albumCustomers,
    albumPagination: next.albumPagination ?? current?.albumPagination,
    siteAdmins: next.siteAdmins ?? current?.siteAdmins
  };
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError"
    || error instanceof Error && (error.name === "AbortError" || error.message.toLowerCase().includes("aborted"));
}

export function CustomersPageClient({
  siteId,
  initialCustomerCount,
  initialAvailableCredits,
  initialReservedCredits,
  initialReadyAlbums,
  initialAlbumCount,
  initialGeneratedAssetCount,
  initialSignupCreditGrant
}: CustomersPageClientProps) {
  const [payload, setPayload] = useState<CustomersPagePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generatedAssetCount, setGeneratedAssetCount] = useState(initialGeneratedAssetCount);

  useEffect(() => {
    let active = true;
    const controllers = new Set<AbortController>();
    invalidateAdminJson(`/api/sites/${siteId}/`);
    function nextController() {
      const controller = new AbortController();
      controllers.add(controller);
      return controller;
    }
    async function loadDetail(detail: "customers" | "delivery") {
      const controller = nextController();
      try {
        const response = await fetchAdminJson<CustomersPagePayload>(`/api/sites/${siteId}/admin/customers-page?detail=${detail}`, {
          timeoutMs: customersPageRequestTimeoutMs,
          ttlMs: detail === "customers" ? 0 : undefined,
          init: { signal: controller.signal }
        });
        const result = response.data;
        if (!response.ok) throw new Error(result.error ?? "顾客数据加载失败。");
        if (active && !controller.signal.aborted) setPayload((current) => mergePayload(current, result));
      } finally {
        controllers.delete(controller);
      }
    }

    async function loadCustomersPage() {
      try {
        setError(null);
        await loadDetail("customers");
        window.setTimeout(() => {
          if (!active) return;
          void loadDetail("delivery").catch((error) => {
            if (!active || isAbortError(error)) return;
            // 相册交付统计失败不阻塞客户列表与素材墙使用，素材墙内部会独立加载交付数据。
          });
        }, 0);
      } catch (error) {
        if (!active || isAbortError(error)) return;
        setError(error instanceof Error ? error.message : "顾客数据加载失败。");
      }
    }
    void loadCustomersPage();
    return () => {
      active = false;
      for (const controller of controllers) controller.abort();
      controllers.clear();
    };
  }, [siteId]);

  const derived = useMemo(() => {
    const customers = payload?.customers ?? [];
    const albumTotal = payload?.albumPagination?.totalCount ?? initialAlbumCount;
    const readyAlbums = payload?.albumPagination?.readyCount ?? (payload?.albums ? payload.albums.filter((album) => album.status === "ready").length : initialReadyAlbums);
    return {
      blockedCustomers: customers.filter((customer) => customer.status === "blocked").length,
      customerCount: payload ? customers.length : initialCustomerCount,
      albumTotal,
      readyAlbums,
      pastDueCustomers: customers.filter((customer) => customer.status === "past_due").length
    };
  }, [initialAlbumCount, initialCustomerCount, initialReadyAlbums, payload]);

  return (
    <div className="grid gap-5">
      <ErpStatGrid
        columns={3}
        items={[
          { label: "顾客", value: String(derived.customerCount), detail: `${derived.pastDueCustomers} 个逾期 / ${derived.blockedCustomers} 个封禁`, icon: Users, tone: derived.blockedCustomers ? "bad" : derived.pastDueCustomers ? "warn" : "good" },
          { label: "额度", value: String(initialAvailableCredits), detail: `${initialAvailableCredits} 可用 / ${initialReservedCredits} 预扣`, icon: UploadCloud, tone: initialReservedCredits ? "warn" : "good" },
          { label: "相册", value: `${derived.readyAlbums}/${derived.albumTotal}`, detail: `${generatedAssetCount} 个生成输出（含过期历史）`, icon: GalleryVerticalEnd, tone: derived.readyAlbums ? "good" : "warn" }
        ]}
      />

      {error ? (
        <div className="rounded-[8px] border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : !payload ? (
        <CustomersDetailsSkeleton />
      ) : (
        <>
      <ErpSection
        description="这里处理本站顾客状态、余额和额度调整。邮箱相同的顾客在不同站点不会合并。"
        eyebrow="会员列表"
        title="会员运营列表"
      >
        <div className="mt-5">
          <CustomerAdminPanel
            customers={payload.customers ?? []}
            signupCreditGrant={payload.signupCreditGrant ?? initialSignupCreditGrant}
            siteAdmins={payload.siteAdmins ?? []}
            siteId={siteId}
          />
        </div>
      </ErpSection>

      <ErpSection
        description="按生成图片与生成视频分类查看；支持关键词、时间范围查询与分页浏览，过期记录仍保留历史提示词，点开可查看详情。"
        eyebrow="顾客素材"
        title="顾客素材墙"
      >
        {payload ? (
          <CustomerAssetWallPanel
            customers={payload.customers ?? []}
            onAssetCountsChange={(counts) => setGeneratedAssetCount(counts.outputImage + counts.outputVideo)}
            siteId={siteId}
          />
        ) : (
          <LoadingSection title="顾客素材" />
        )}
      </ErpSection>
        </>
      )}
    </div>
  );
}
