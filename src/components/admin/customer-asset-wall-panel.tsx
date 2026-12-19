"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, Copy, Download, EyeOff, FileWarning, ImageOff, PlayCircle, Search, Trash2, X } from "lucide-react";
import { fetchAdminJson } from "@/components/admin/admin-api-client";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { downloadCsv } from "@/components/admin/export-utils";
import { siteAdminJsonHeaders } from "@/lib/client-csrf";
import type { Album, AssetUpload, PublicCustomer } from "@/lib/types";
import type { JobStatus } from "@/lib/types";

type Tone = "good" | "warn" | "bad" | "neutral";
type AssetKind = "all" | "output_image" | "output_video";
type AssetCounts = { all: number; outputImage: number; outputVideo: number };

type WallAsset = AssetUpload & {
  previewUrl?: string;
  downloadUrl?: string;
  prompt?: string;
  sourceAssetIds?: string[];
};

type WallAssetJob = {
  id: string;
  customerId: string;
  status: JobStatus;
  sourceAssetIds: string[];
  outputStorageKeys: string[];
  error?: string;
  createdAt: string;
  updatedAt: string;
};

type AssetPagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  query: string;
  kind: AssetKind;
  dateFrom: string;
  dateTo: string;
  counts: AssetCounts;
};

type AssetsPayload = {
  ok?: boolean;
  customerAssets?: WallAsset[];
  customerAssetJobs?: WallAssetJob[];
  assetCustomers?: PublicCustomer[];
  assetPagination?: AssetPagination;
  error?: string;
};

type AlbumDeliveryPayload = {
  albums?: Album[];
  albumPagination?: {
    totalPages: number;
  };
  error?: string;
};

type DeleteCustomerAssetResult = {
  ok?: boolean;
  deletedJobIds?: string[];
  deletedAssetIds?: string[];
  error?: string;
};

type ReviewCustomerAssetResult = {
  asset?: { reviewStatus?: AssetUpload["reviewStatus"] };
  error?: string;
};

type AlbumPersistResult = {
  album?: Album;
  error?: string;
};

/** 交付状态：从生成任务 + 相册记录推导（前台已无相册概念，这里只作为交付开关的数据载体） */
type WallDelivery = "ready" | "processing" | "hidden" | "failed" | "expired";

const deliveryMeta: Record<WallDelivery, { label: string; badge: string }> = {
  ready: { label: "已就绪", badge: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  processing: { label: "处理中", badge: "border-amber-200 bg-amber-50 text-amber-700" },
  hidden: { label: "已隐藏", badge: "border-zinc-200 bg-zinc-100 text-zinc-600" },
  failed: { label: "生成失败", badge: "border-rose-200 bg-rose-50 text-rose-700" },
  expired: { label: "已过期", badge: "border-zinc-200 bg-zinc-100 text-zinc-600" }
};

const reviewMeta: Record<AssetUpload["reviewStatus"], { label: string; tone: Tone; badge: string }> = {
  approved: { label: "已通过", tone: "good", badge: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  pending: { label: "待审核", tone: "warn", badge: "border-amber-200 bg-amber-50 text-amber-700" },
  rejected: { label: "已拒绝", tone: "bad", badge: "border-rose-200 bg-rose-50 text-rose-700" }
};

const assetTabs: Array<{ value: AssetKind; label: string; countKey: keyof AssetCounts }> = [
  { value: "all", label: "全部", countKey: "all" },
  { value: "output_image", label: "生成图片", countKey: "outputImage" },
  { value: "output_video", label: "生成视频", countKey: "outputVideo" }
];

function isExpiredAsset(asset: Pick<AssetUpload, "deletedAt">): boolean {
  return Boolean(asset.deletedAt);
}

function isVideoAsset(asset: Pick<AssetUpload, "mimeType">): boolean {
  return asset.mimeType.startsWith("video/");
}

function assetTypeLabel(asset: Pick<AssetUpload, "role" | "mimeType">): string {
  if (asset.role === "output") return isVideoAsset(asset) ? "生成视频" : "生成图片";
  if (asset.role === "training_input") return isVideoAsset(asset) ? "训练视频" : "训练图";
  return isVideoAsset(asset) ? "客户上传视频" : "客户上传图片";
}

function assetTypeBadgeClass(asset: Pick<AssetUpload, "role" | "mimeType">): string {
  if (asset.role === "output") return isVideoAsset(asset) ? "border-violet-200 bg-violet-50 text-violet-700" : "border-sky-200 bg-sky-50 text-sky-700";
  if (asset.role === "training_input") return "border-purple-200 bg-purple-50 text-purple-700";
  return "border-amber-200 bg-amber-50 text-amber-800";
}

function assetExtension(asset: Pick<AssetUpload, "mimeType">): string {
  const subtype = asset.mimeType.split("/")[1] ?? "";
  return subtype.split("+")[0].replace(/[^a-z0-9]/gi, "").toUpperCase() || "FILE";
}

function localAssetUrl(storageKeyValue: string, search = ""): string {
  const storageKey = storageKeyValue.replace(/^customer-assets\//, "").replace(/^\/+/, "");
  if (!storageKey || storageKey.includes("..") || storageKey.includes("\\")) return "";
  const encodedPath = storageKey.split("/").map((part) => encodeURIComponent(part)).join("/");
  return `/api/local-assets/${encodedPath}${search}`;
}

function assetPreviewUrl(asset: WallAsset): string {
  return asset.previewUrl || localAssetUrl(asset.storageKey);
}

function assetPosterUrl(asset: WallAsset): string {
  return localAssetUrl(asset.storageKey, "?poster=1");
}

function shortId(value: string | undefined, maxLength = 24): string {
  if (!value) return "未关联";
  return value.length > maxLength ? `${value.slice(0, 14)}...${value.slice(-6)}` : value;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", { hour12: false });
}

function formatCompactDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
}

function isVideoJob(job: WallAssetJob | undefined): boolean {
  return job?.status === "queued" || job?.status === "running";
}

function isFailedJob(job: WallAssetJob | undefined): boolean {
  return job?.status === "failed" || job?.status === "refunded";
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError"
    || error instanceof Error && (error.name === "AbortError" || error.message.toLowerCase().includes("aborted"));
}

function buildAssetQuery(params: {
  page: number;
  pageSize: number;
  kind: AssetKind;
  query: string;
  dateFrom: string;
  dateTo: string;
}): string {
  const search = new URLSearchParams({
    detail: "assets",
    assetPage: String(params.page),
    assetPageSize: String(params.pageSize),
    assetKind: params.kind
  });
  if (params.query) search.set("assetQuery", params.query);
  if (params.dateFrom) search.set("assetDateFrom", params.dateFrom);
  if (params.dateTo) search.set("assetDateTo", params.dateTo);
  return search.toString();
}

function buildAlbumIndexes(albums: Album[]) {
  const byJob = new Map<string, Album>();
  const byCover = new Map<string, Album>();
  for (const album of albums) {
    if (album.sourceJobId && !byJob.has(album.sourceJobId)) byJob.set(album.sourceJobId, album);
    if (album.coverAssetId && !byCover.has(album.coverAssetId)) byCover.set(album.coverAssetId, album);
  }
  return { byJob, byCover };
}

function albumForOutput(albums: Album[], asset: WallAsset): Album | undefined {
  const { byJob, byCover } = buildAlbumIndexes(albums);
  if (asset.jobId && byJob.has(asset.jobId)) return byJob.get(asset.jobId);
  if (byCover.has(asset.id)) return byCover.get(asset.id);
  return undefined;
}

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // 走降级路径
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/** 损坏、缺失或已过期文件时的占位：卡片和详情弹窗共用。 */
function BrokenAssetPlaceholder({
  asset,
  variant = "card",
  expired = false
}: {
  asset: Pick<WallAsset, "mimeType">;
  variant?: "card" | "detail";
  expired?: boolean;
}) {
  const video = isVideoAsset(asset);
  const detail = variant === "detail";
  const dark = video || detail;
  const Icon = video ? PlayCircle : ImageOff;
  const title = expired ? (video ? "视频已过期" : "图片已过期") : (video ? "视频文件不可用" : "图片文件不可用");
  const hint = expired ? "已超过 15 天保留期，历史提示词仍保留，点开可查看" : "文件暂不可用或已被清理";
  return (
    <span className={`flex h-full w-full flex-col items-center justify-center px-4 text-center ${dark ? "bg-[radial-gradient(circle_at_50%_24%,#2a3548_0%,#111827_58%,#0b1120_100%)] text-slate-200" : "bg-[radial-gradient(circle_at_50%_20%,#ffffff_0%,#f5f7fb_56%,#eef2f7_100%)] text-slate-500"}`}>
      <span className={`grid place-items-center rounded-2xl border ${detail ? "h-16 w-16" : "h-11 w-11"} ${dark ? "border-white/15 bg-white/10" : "border-[#dfe6ef] bg-white shadow-[0_10px_26px_-18px_rgba(15,23,42,0.38)]"}`}>
        <Icon className={detail ? "h-7 w-7" : "h-5 w-5"} strokeWidth={1.65} />
      </span>
      <p className={`${detail ? "mt-4 text-[14px]" : "mt-2.5 text-[11.5px]"} font-semibold`}>{title}</p>
      <p className={`${detail ? "mt-1 text-[12px]" : "mt-0.5 text-[10px]"} max-w-[260px] leading-[18px] opacity-75`}>{hint}</p>
      <span className={`${detail ? "mt-3 text-[11px]" : "mt-2 text-[9.5px]"} inline-flex items-center rounded-md border px-2 py-0.5 font-mono ${dark ? "border-white/15 bg-white/5 text-slate-300" : "border-[#dfe6ef] bg-white/85 text-slate-500"}`}>
        {assetExtension(asset)}
      </span>
    </span>
  );
}

function WallThumb({ asset }: { asset: WallAsset }) {
  const previewUrl = assetPreviewUrl(asset);
  const posterUrl = isVideoAsset(asset) ? assetPosterUrl(asset) : "";
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [asset.id, previewUrl, posterUrl]);
  if (isExpiredAsset(asset)) return <BrokenAssetPlaceholder asset={asset} expired />;
  const src = isVideoAsset(asset) ? posterUrl : previewUrl;
  if (!src || failed) return <BrokenAssetPlaceholder asset={asset} />;
  return (
    <span className="absolute inset-0 block bg-[#eef1f5]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt={`${assetTypeLabel(asset)}预览`} className="h-full w-full object-cover" loading="lazy" onError={() => setFailed(true)} src={src} />
      {isVideoAsset(asset) ? (
        <span className="absolute inset-0 flex items-center justify-center bg-black/20">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white shadow-sm">
            <PlayCircle className="h-5 w-5" strokeWidth={1.8} />
          </span>
        </span>
      ) : null}
    </span>
  );
}

function LightboxField({ label, value, mono = false, wide = false }: { label: string; value: string; mono?: boolean; wide?: boolean }) {
  return (
    <div className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
      <p className="text-[11px] text-zinc-500">{label}</p>
      <p className={`mt-0.5 break-words text-[13px] leading-5 text-zinc-800 ${mono ? "break-all font-mono text-[12px]" : "font-medium"}`} title={value}>{value}</p>
    </div>
  );
}

export function CustomerAssetWallPanel({
  siteId,
  customers,
  onAssetCountsChange
}: {
  siteId: string;
  customers: PublicCustomer[];
  onAssetCountsChange?: (counts: AssetCounts) => void;
}) {
  const [items, setItems] = useState<WallAsset[]>([]);
  const [assetJobs, setAssetJobs] = useState<WallAssetJob[]>([]);
  const [assetCustomers, setAssetCustomers] = useState<PublicCustomer[]>([]);
  const [pagination, setPagination] = useState<AssetPagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumsLoaded, setAlbumsLoaded] = useState(false);
  const [queryInput, setQueryInput] = useState("");
  const [dateFromInput, setDateFromInput] = useState("");
  const [dateToInput, setDateToInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [appliedDateFrom, setAppliedDateFrom] = useState("");
  const [appliedDateTo, setAppliedDateTo] = useState("");
  const [filterError, setFilterError] = useState("");
  const [kind, setKind] = useState<AssetKind>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("生成图片与生成视频分开查看；过期记录保留历史提示词，点开素材查看详情。");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const countsCallbackRef = useRef(onAssetCountsChange);

  useEffect(() => {
    countsCallbackRef.current = onAssetCountsChange;
  }, [onAssetCountsChange]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    const query = buildAssetQuery({ page, pageSize, kind, query: appliedQuery, dateFrom: appliedDateFrom, dateTo: appliedDateTo });
    void fetchAdminJson<AssetsPayload>(`/api/sites/${siteId}/admin/customers-page?${query}`, {
      ttlMs: 0,
      timeoutMs: 15_000,
      init: { signal: controller.signal }
    })
      .then((response) => {
        if (!active) return;
        if (!response.ok) throw new Error(response.data.error ?? "顾客素材加载失败。");
        const data = response.data;
        const nextPagination = data.assetPagination ?? null;
        setItems(data.customerAssets ?? []);
        setAssetJobs(data.customerAssetJobs ?? []);
        setAssetCustomers(data.assetCustomers ?? []);
        setPagination(nextPagination);
        if (nextPagination) {
          countsCallbackRef.current?.(nextPagination.counts);
        }
      })
      .catch((error) => {
        if (!active || isAbortError(error)) return;
        setLoadError(error instanceof Error ? error.message : "顾客素材加载失败。");
        setItems([]);
        setAssetJobs([]);
        setPagination(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [appliedDateFrom, appliedDateTo, appliedQuery, kind, page, pageSize, reloadKey, siteId]);

  useEffect(() => {
    let active = true;
    (async () => {
      const albumUrl = (pageNumber: number) =>
        `/api/sites/${siteId}/admin/customers-page?detail=delivery&albumPage=${pageNumber}&albumPageSize=300`;
      try {
        const first = await fetchAdminJson<AlbumDeliveryPayload>(albumUrl(1), { ttlMs: 0, timeoutMs: 15_000 });
        if (!active) return;
        if (!first.ok) throw new Error(first.data.error ?? "albums_load_failed");
        let collected = first.data.albums ?? [];
        const seen = new Set(collected.map((album) => album.id));
        const totalPages = Math.min(first.data.albumPagination?.totalPages ?? 1, 12);
        if (totalPages > 1) {
          const rest = await Promise.allSettled(
            Array.from({ length: totalPages - 1 }, (_, index) =>
              fetchAdminJson<AlbumDeliveryPayload>(albumUrl(index + 2), { ttlMs: 0, timeoutMs: 15_000 })
            )
          );
          for (const result of rest) {
            if (result.status !== "fulfilled" || !result.value.ok) continue;
            for (const album of result.value.data.albums ?? []) {
              if (seen.has(album.id)) continue;
              seen.add(album.id);
              collected = collected.concat(album);
            }
          }
        }
        if (!active) return;
        setAlbums(collected);
        setAlbumsLoaded(true);
      } catch (error) {
        if (!active) return;
        setAlbumsLoaded(true);
        setMessage(error instanceof Error ? `相册交付状态加载失败：${error.message}` : "相册交付状态加载失败。");
      }
    })();
    return () => {
      active = false;
    };
  }, [siteId]);

  useEffect(() => {
    setSelectedId(null);
  }, [appliedDateFrom, appliedDateTo, appliedQuery, kind, page, pageSize]);

  const customerById = useMemo(() => {
    const map = new Map<string, PublicCustomer>();
    for (const customer of customers) map.set(customer.id, customer);
    for (const customer of assetCustomers) map.set(customer.id, customer);
    return map;
  }, [assetCustomers, customers]);

  const jobById = useMemo(() => {
    const map = new Map<string, WallAssetJob>();
    for (const job of assetJobs) if (!map.has(job.id)) map.set(job.id, job);
    return map;
  }, [assetJobs]);

  const deliveryOf = useMemo(() => {
    const { byJob, byCover } = buildAlbumIndexes(albums);
    return (asset: WallAsset): WallDelivery | null => {
      if (asset.role !== "output") return null;
      if (isExpiredAsset(asset)) return "expired";
      const job = asset.jobId ? jobById.get(asset.jobId) : undefined;
      if (isVideoJob(job)) return "processing";
      if (isFailedJob(job)) return "failed";
      const album = (asset.jobId ? byJob.get(asset.jobId) : undefined) ?? byCover.get(asset.id);
      if (album?.status === "hidden") return "hidden";
      return "ready";
    };
  }, [albums, jobById]);

  const selected = selectedId ? items.find((item) => item.id === selectedId) : undefined;
  const counts: AssetCounts = pagination?.counts ?? { all: 0, outputImage: 0, outputVideo: 0 };

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedId(null);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = selected ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [selected]);

  useEffect(() => {
    setMediaFailed(false);
  }, [selectedId]);

  function submitSearch(event?: FormEvent) {
    event?.preventDefault();
    if (dateFromInput && dateToInput && dateFromInput > dateToInput) {
      setFilterError("开始日期不能晚于结束日期。");
      return;
    }
    setFilterError("");
    setAppliedQuery(queryInput.trim());
    setAppliedDateFrom(dateFromInput);
    setAppliedDateTo(dateToInput);
    setPage(1);
  }

  function resetFilters() {
    setQueryInput("");
    setDateFromInput("");
    setDateToInput("");
    setAppliedQuery("");
    setAppliedDateFrom("");
    setAppliedDateTo("");
    setKind("all");
    setFilterError("");
    setPage(1);
  }

  async function exportCsv() {
    if (exporting) return;
    setExporting(true);
    setMessage("正在导出当前筛选条件下的素材记录…");
    try {
      const allAssets: WallAsset[] = [];
      let currentPage = 1;
      let totalPages = 1;
      do {
        const query = buildAssetQuery({ page: currentPage, pageSize: 100, kind, query: appliedQuery, dateFrom: appliedDateFrom, dateTo: appliedDateTo });
        const response = await fetchAdminJson<AssetsPayload>(`/api/sites/${siteId}/admin/customers-page?${query}`, {
          ttlMs: 0,
          timeoutMs: 20_000
        });
        if (!response.ok) throw new Error(response.data.error ?? "导出失败");
        allAssets.push(...(response.data.customerAssets ?? []));
        totalPages = response.data.assetPagination?.totalPages ?? 1;
        currentPage += 1;
      } while (currentPage <= totalPages && currentPage <= 50);
      downloadCsv(
        `${siteId}-customer-assets.csv`,
        allAssets.map((asset) => {
          const customer = customerById.get(asset.customerId);
          const delivery = deliveryOf(asset);
          return {
            素材ID: asset.id,
            类型: assetTypeLabel(asset),
            顾客邮箱: customer?.email ?? asset.customerId,
            顾客名称: customer?.name ?? "",
            名称: asset.label,
            审核状态: reviewMeta[asset.reviewStatus].label,
            交付状态: delivery ? deliveryMeta[delivery].label : "",
            文件状态: isExpiredAsset(asset) ? "已过期" : "有效",
            过期时间: asset.deletedAt ?? "",
            任务ID: asset.jobId ?? "",
            历史提示词: asset.prompt ?? "",
            创建时间: asset.createdAt
          };
        }),
        ["素材ID", "类型", "顾客邮箱", "顾客名称", "名称", "审核状态", "交付状态", "文件状态", "过期时间", "任务ID", "历史提示词", "创建时间"]
      );
      setMessage(`已导出 ${allAssets.length} 条素材记录。`);
    } catch (error) {
      setMessage(error instanceof Error ? `导出失败：${error.message}` : "导出失败，请稍后重试。");
    } finally {
      setExporting(false);
    }
  }

  async function reviewAsset(asset: WallAsset, reviewStatus: AssetUpload["reviewStatus"]) {
    setBusyId(asset.id);
    setMessage(`正在将 ${asset.label} 标记为${reviewMeta[reviewStatus].label}...`);
    try {
      const response = await fetch(`/api/sites/${siteId}/customers/${asset.customerId}/assets/${asset.id}/review`, {
        method: "POST",
        headers: siteAdminJsonHeaders(siteId),
        body: JSON.stringify({ reviewStatus })
      });
      const result = (await response.json().catch(() => ({}))) as ReviewCustomerAssetResult;
      if (!response.ok || !result.asset?.reviewStatus) {
        throw new Error(result.error || "asset_review_failed");
      }
      const nextStatus = result.asset.reviewStatus;
      setItems((current) => current.map((item) => (item.id === asset.id ? { ...item, reviewStatus: nextStatus } : item)));
      setMessage(`${asset.label} 已标记为${reviewMeta[nextStatus].label}。`);
    } catch (error) {
      setMessage(error instanceof Error ? `审核失败：${error.message}` : "审核失败，请稍后重试。");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleDelivery(asset: WallAsset, next: "ready" | "hidden") {
    const album = albumForOutput(albums, asset);
    if (!album) {
      setMessage("该素材未关联相册交付记录，暂不支持在此切换交付状态。");
      return;
    }
    setBusyId(asset.id);
    setMessage(`正在${next === "hidden" ? "隐藏" : "恢复"} ${asset.label}...`);
    try {
      const response = await fetch(`/api/sites/${siteId}/albums/${album.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: album.title,
          status: next,
          outputCount: album.outputCount,
          coverAssetId: album.coverAssetId ?? ""
        })
      });
      const result = (await response.json().catch(() => ({}))) as AlbumPersistResult;
      if (!response.ok || !result.album) {
        throw new Error(result.error || "album_status_update_failed");
      }
      const updated = result.album;
      setAlbums((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setMessage(next === "hidden" ? `${asset.label} 已隐藏，顾客前台不可见。` : `${asset.label} 已就绪，顾客前台已更新。`);
    } catch (error) {
      setMessage(error instanceof Error ? `交付状态更新失败：${error.message}` : "交付状态更新失败，请稍后重试。");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteAsset(asset: WallAsset) {
    const isOutput = asset.role === "output";
    const confirmed = window.confirm(
      isOutput
        ? `确定删除这个 AI 输出结果吗？如果它被相册封面引用，相册会被隐藏并取消封面。素材 ID：${asset.id}`
        : `确定删除这张客户源图/训练图吗？素材 ID：${asset.id}`
    );
    if (!confirmed) return;
    setBusyId(asset.id);
    setMessage("正在删除素材...");
    try {
      const response = await fetchAdminJson<DeleteCustomerAssetResult>(`/api/sites/${siteId}/admin/customer-assets`, {
        init: {
          method: "DELETE",
          headers: siteAdminJsonHeaders(siteId),
          body: JSON.stringify({
            mode: isOutput ? "output" : "asset",
            customerId: asset.customerId,
            assetId: asset.id
          })
        },
        timeoutMs: 20_000
      });
      if (!response.ok || !response.data.ok) {
        throw new Error(response.data.error || "customer_resource_delete_failed");
      }
      const removedAssets = new Set(response.data.deletedAssetIds ?? [asset.id]);
      const remaining = items.filter((item) => !removedAssets.has(item.id));
      setItems(remaining);
      if (selectedId && removedAssets.has(selectedId)) setSelectedId(null);
      if (!remaining.length && page > 1) setPage((current) => Math.max(1, current - 1));
      setReloadKey((current) => current + 1);
      setMessage(`已删除素材 ${asset.label}。`);
    } catch (error) {
      setMessage(error instanceof Error ? `删除失败：${error.message}` : "删除失败，请稍后重试。");
    } finally {
      setBusyId(null);
    }
  }

  function statusBadge(asset: WallAsset): { label: string; className: string } {
    if (asset.role === "output") {
      const delivery = deliveryOf(asset) ?? "ready";
      if (delivery === "processing" || delivery === "failed" || delivery === "hidden" || delivery === "expired") {
        return { label: deliveryMeta[delivery].label, className: deliveryMeta[delivery].badge };
      }
      if (asset.reviewStatus === "pending") return { label: "待审核", className: reviewMeta.pending.badge };
      return { label: "已就绪", className: deliveryMeta.ready.badge };
    }
    return { label: reviewMeta[asset.reviewStatus].label, className: reviewMeta[asset.reviewStatus].badge };
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-[11px] border border-[#e5eaf1] bg-[#f7f9fc] p-1">
          {assetTabs.map((item) => (
            <button
              aria-pressed={kind === item.value}
              className={`inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-medium transition ${kind === item.value ? "bg-white text-[#245bd3] shadow-sm ring-1 ring-[#d7e3f7]" : "text-[#667085] hover:bg-white/70 hover:text-[#344054]"}`}
              key={item.value}
              onClick={() => {
                setKind(item.value);
                setPage(1);
              }}
              type="button"
            >
              {item.label}
              <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${kind === item.value ? "bg-[#eef4ff] text-[#245bd3]" : "bg-[#eef1f6] text-[#7c8798]"}`}>
                {counts[item.countKey]}
              </span>
            </button>
          ))}
        </div>
        <button
          className="admin_btn inline-flex h-[34px] items-center gap-1.5 whitespace-nowrap px-3 text-[12px] disabled:opacity-55"
          disabled={loading || exporting}
          onClick={() => void exportCsv()}
          type="button"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={1.8} />
          {exporting ? "导出中…" : "导出 CSV"}
        </button>
      </div>

      <form className="mt-3 rounded-[12px] border border-[#e7edf4] bg-[#fbfcfe] p-3" onSubmit={submitSearch}>
        <div className="flex flex-wrap items-end gap-2.5">
          <label className="grid min-w-[220px] flex-1 gap-1.5 text-[11px] font-medium text-[#667085]">
            搜索关键词
            <input
              className="h-[36px] w-full rounded-[9px] border border-[#d7dee8] bg-white px-3 text-[12.5px] text-[#18212f] outline-none placeholder:text-[#98a2b3] focus:border-[#97bfff] focus:ring-2 focus:ring-[#1b77f3]/10"
              onChange={(event) => setQueryInput(event.target.value)}
              placeholder="顾客、任务 ID、素材 ID、名称"
              value={queryInput}
            />
          </label>
          <label className="grid gap-1.5 text-[11px] font-medium text-[#667085]">
            开始日期
            <input
              className="h-[36px] rounded-[9px] border border-[#d7dee8] bg-white px-3 text-[12.5px] text-[#18212f] outline-none focus:border-[#97bfff] focus:ring-2 focus:ring-[#1b77f3]/10"
              onChange={(event) => setDateFromInput(event.target.value)}
              type="date"
              value={dateFromInput}
            />
          </label>
          <span className="pb-[10px] text-[12px] text-[#98a2b3]">至</span>
          <label className="grid gap-1.5 text-[11px] font-medium text-[#667085]">
            结束日期
            <input
              className="h-[36px] rounded-[9px] border border-[#d7dee8] bg-white px-3 text-[12.5px] text-[#18212f] outline-none focus:border-[#97bfff] focus:ring-2 focus:ring-[#1b77f3]/10"
              onChange={(event) => setDateToInput(event.target.value)}
              type="date"
              value={dateToInput}
            />
          </label>
          <button className="input_btn inline-flex h-[36px] items-center gap-1.5 px-4 text-[12px] disabled:opacity-55" disabled={loading} type="submit">
            <Search className="h-3.5 w-3.5" strokeWidth={1.8} />
            搜索
          </button>
          <button className="admin_btn inline-flex h-[36px] items-center px-3 text-[12px]" onClick={resetFilters} type="button">
            重置
          </button>
        </div>
        {filterError ? <p className="mt-2 text-[11px] text-rose-600">{filterError}</p> : null}
      </form>

      <p className="mt-2.5 text-xs leading-5 text-zinc-400">
        {message}{albumsLoaded ? "" : " · 正在加载交付状态..."}{loading ? " · 列表加载中..." : ""}
      </p>

      {loadError ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-[12px] border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] text-rose-700">
          <span>素材加载失败：{loadError}</span>
          <button className="admin_btn inline-flex h-[30px] items-center px-3 text-[12px]" onClick={() => setReloadKey((current) => current + 1)} type="button">重试</button>
        </div>
      ) : !pagination && loading ? (
        <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-x-5 gap-y-6">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index}>
              <div className="aspect-video animate-pulse rounded-[12px] bg-[#eef2f7]" />
              <div className="mt-2 h-4 w-4/5 animate-pulse rounded bg-[#eef2f7]" />
              <div className="mt-1.5 h-3 w-3/5 animate-pulse rounded bg-[#f1f4f8]" />
            </div>
          ))}
        </div>
      ) : items.length ? (
        <div className={`mt-4 grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-x-5 gap-y-6 ${loading ? "opacity-60" : ""}`}>
          {items.map((asset) => {
            const delivery = deliveryOf(asset);
            const isProcessing = delivery === "processing";
            const status = statusBadge(asset);
            const customer = customerById.get(asset.customerId);
            return (
              <figure
                className={`flex min-w-0 cursor-pointer flex-col ${delivery === "hidden" || delivery === "expired" ? "opacity-80" : ""}`}
                key={asset.id}
                onClick={() => setSelectedId(asset.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") setSelectedId(asset.id);
                }}
                role="button"
                tabIndex={0}
              >
                <div className={`relative flex aspect-video items-center justify-center overflow-hidden rounded-[12px] border border-black/[0.04] bg-[#eef1f5] transition hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(16,24,40,0.16)] ${asset.role === "output" && delivery === "processing" ? "border-dashed border-[#d5dbe4]" : ""}`}>
                  {isProcessing ? (
                    <span className="flex flex-col items-center gap-2 text-zinc-400">
                      <span className="inline-block h-4 w-4 animate-spin rounded-full border-[1.5px] border-[#c3d4f8] border-t-sky-600" />
                      <span className="text-[11px] font-medium">生成中</span>
                    </span>
                  ) : delivery === "failed" ? (
                    <span className="flex flex-col items-center gap-1 text-white/85">
                      <FileWarning className="h-5 w-5" strokeWidth={1.6} />
                      <span className="text-[11px] font-medium">生成失败</span>
                    </span>
                  ) : (
                    <WallThumb asset={asset} />
                  )}
                  <span className={`absolute left-2 top-2 inline-flex max-w-[calc(100%-84px)] items-center truncate rounded-[7px] border px-2 py-1 text-[10px] font-semibold shadow-sm ${assetTypeBadgeClass(asset)}`}>
                    {assetTypeLabel(asset)}
                  </span>
                  <span className={`absolute right-2 top-2 inline-flex items-center whitespace-nowrap rounded-[7px] border px-2 py-1 text-[10px] font-semibold shadow-sm ${status.className}`}>
                    {status.label}
                  </span>
                </div>
                <figcaption className="min-h-[82px] px-0.5 pt-2.5">
                  <p className="line-clamp-2 text-[13px] font-semibold leading-[18px] text-zinc-900" title={asset.label}>{asset.label}</p>
                  <p className="mt-1 truncate text-[11px] text-zinc-500">
                    {customer?.name ?? customer?.email ?? "未知顾客"} · {formatCompactDate(asset.createdAt)}
                  </p>
                  <div className="mt-1.5 flex min-h-[20px] flex-wrap gap-1 overflow-hidden">
                    <span className="inline-flex max-w-full items-center truncate rounded-[5px] border border-[#e5eaf1] bg-[#f8fafc] px-1.5 py-0.5 font-mono text-[9.5px] text-[#667085]" title={asset.id}>
                      ID {shortId(asset.id, 20)}
                    </span>
                    {asset.jobId ? (
                      <span className="inline-flex max-w-full items-center truncate rounded-[5px] border border-[#e5eaf1] bg-[#f8fafc] px-1.5 py-0.5 font-mono text-[9.5px] text-[#667085]" title={asset.jobId}>
                        任务 {shortId(asset.jobId, 18)}
                      </span>
                    ) : null}
                    {asset.prompt ? (
                      <span className="inline-flex items-center rounded-[5px] border border-[#cfe0fb] bg-[#f4f8ff] px-1.5 py-0.5 text-[9.5px] text-[#245bd3]">含历史提示词</span>
                    ) : null}
                    {asset.tags?.slice(0, 2).map((tag) => (
                      <span className="inline-flex items-center rounded-[5px] border border-[#dbe7ff] bg-[#f4f8ff] px-1.5 py-0.5 text-[9.5px] text-[#245bd3]" key={tag}>#{tag}</span>
                    ))}
                  </div>
                </figcaption>
              </figure>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 rounded-[12px] border border-dashed border-zinc-300 bg-zinc-50 p-8 text-center text-sm text-zinc-500">
          当前筛选下没有素材。可调整搜索词或时间范围，或切换素材分类。
        </div>
      )}

      {pagination ? (
        <AdminPagination
          onPageChange={setPage}
          onPageSizeChange={(nextPageSize) => {
            setPageSize(nextPageSize);
            setPage(1);
          }}
          page={pagination.page}
          pageSize={pageSize}
          total={pagination.total}
        />
      ) : null}

      {selected ? (() => {
        const customer = customerById.get(selected.customerId);
        const delivery = deliveryOf(selected);
        const isOutput = selected.role === "output";
        const album = isOutput ? albumForOutput(albums, selected) : undefined;
        const job = selected.jobId ? jobById.get(selected.jobId) : undefined;
        const previewUrl = assetPreviewUrl(selected);
        const posterUrl = isVideoAsset(selected) ? assetPosterUrl(selected) : "";
        const status = statusBadge(selected);
        const isExpired = isExpiredAsset(selected);
        const tags = selected.tags?.length ? selected.tags.join(" / ") : "无";
        return (
          <div
            aria-label="素材详情"
            aria-modal="true"
            className="fixed inset-0 z-[1300] flex items-center justify-center bg-zinc-950/65 p-4 backdrop-blur-[3px]"
            onClick={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}
            role="dialog"
          >
            <div className="flex max-h-[92dvh] w-[min(1180px,calc(100vw-32px))] flex-col overflow-hidden rounded-[18px] bg-white shadow-2xl sm:flex-row">
              <div className="relative flex min-h-[260px] min-w-0 flex-[1.55] items-center justify-center bg-[#0b1120] sm:min-h-[480px]">
                {isExpired ? (
                  <BrokenAssetPlaceholder asset={selected} expired variant="detail" />
                ) : mediaFailed || !previewUrl ? (
                  <BrokenAssetPlaceholder asset={selected} variant="detail" />
                ) : isVideoAsset(selected) ? (
                  <video
                    className="max-h-[82dvh] w-full bg-black object-contain"
                    controls
                    onError={() => setMediaFailed(true)}
                    poster={posterUrl || undefined}
                    preload="metadata"
                    src={previewUrl}
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt={selected.label} className="max-h-[82dvh] w-full object-contain" onError={() => setMediaFailed(true)} src={previewUrl} />
                )}
                <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
                  <span className={`inline-flex items-center rounded-[7px] border px-2 py-1 text-[10px] font-semibold shadow-sm ${assetTypeBadgeClass(selected)}`}>
                    {assetTypeLabel(selected)}
                  </span>
                  <span className={`inline-flex items-center rounded-[7px] border px-2 py-1 text-[10px] font-semibold shadow-sm ${status.className}`}>
                    {status.label}
                  </span>
                </div>
              </div>
              <div className="flex min-h-0 w-full min-w-0 flex-col overflow-y-auto p-6 sm:w-[410px] sm:shrink-0">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="min-w-0 break-words pr-2 text-[16px] font-bold leading-6 text-zinc-950">{selected.label}</h3>
                  <button aria-label="关闭" className="shrink-0 rounded-[8px] p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" onClick={() => setSelectedId(null)} type="button">
                    <X className="h-4 w-4" strokeWidth={1.8} />
                  </button>
                </div>
                <p className="mt-1.5 break-words text-[12.5px] leading-5 text-zinc-500">
                  {customer?.name ?? "未命名顾客"} · {customer?.email ?? selected.customerId}
                </p>
                {isOutput ? (
                  <p className="mt-1.5 flex items-center gap-1.5 font-mono text-[10.5px] text-zinc-400">
                    任务 {selected.jobId ?? "未关联"}
                    {selected.jobId ? (
                      <button
                        aria-label="复制任务 ID"
                        className="rounded p-0.5 hover:text-sky-600"
                        onClick={async (event) => {
                          event.stopPropagation();
                          const ok = await copyText(selected.jobId!);
                          setMessage(ok ? `已复制任务 ID ${selected.jobId}` : "复制失败，请手动复制。");
                        }}
                        type="button"
                      >
                        <Copy className="h-3 w-3" strokeWidth={1.8} />
                      </button>
                    ) : null}
                  </p>
                ) : null}
                <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-zinc-100 pt-4">
                  <LightboxField label="素材类型" value={assetTypeLabel(selected)} />
                  <LightboxField label="文件类型" mono value={selected.mimeType} />
                  <LightboxField label="创建时间" value={formatDate(selected.createdAt)} wide />
                  {selected.deletedAt ? <LightboxField label="过期时间" value={formatDate(selected.deletedAt)} wide /> : null}
                  <LightboxField label="素材 ID" mono value={selected.id} wide />
                  <LightboxField label="顾客 ID" mono value={selected.customerId} wide />
                  {selected.jobId ? <LightboxField label="任务 ID" mono value={selected.jobId} wide /> : null}
                  <LightboxField label="审核状态" value={reviewMeta[selected.reviewStatus].label} />
                  {isOutput ? <LightboxField label="交付状态" value={deliveryMeta[delivery ?? "ready"].label} /> : null}
                  <LightboxField label="素材标签" value={tags} wide={!isOutput} />
                </div>
                {isOutput ? (
                  <div className="mt-4 border-t border-zinc-100 pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11.5px] font-semibold text-zinc-500">历史提示词</p>
                      {selected.prompt ? (
                        <button
                          className="admin_btn inline-flex h-[26px] items-center gap-1 px-2 text-[11px]"
                          onClick={async () => {
                            const ok = await copyText(selected.prompt ?? "");
                            setMessage(ok ? "已复制历史提示词。" : "复制失败，请手动选择提示词复制。");
                          }}
                          type="button"
                        >
                          <Copy className="h-3 w-3" strokeWidth={1.8} />
                          复制提示词
                        </button>
                      ) : null}
                    </div>
                    {selected.prompt ? (
                      <p className="mt-2 max-h-[190px] overflow-y-auto whitespace-pre-wrap break-words rounded-[9px] border border-[#e7edf4] bg-[#f8fafc] px-3 py-2.5 text-[11.5px] leading-5 text-[#344054]">
                        {selected.prompt}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[11px] leading-5 text-zinc-400">该记录未保存历史提示词。</p>
                    )}
                  </div>
                ) : null}
                <div className="mt-4 border-t border-zinc-100 pt-3">
                  {isOutput ? (
                    delivery === "expired" ? (
                      <div className="rounded-[10px] border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-[12px] leading-5 text-zinc-600">
                        文件已超过 15 天保留期并清理；本条历史记录与提示词仍保留，可用于回溯或二次创作。
                      </div>
                    ) : delivery === "processing" ? (
                      <div className="rounded-[10px] border border-amber-200 bg-amber-50 px-3.5 py-3 text-[12.5px] leading-5 text-amber-700">
                        生成进行中，完成后自动对顾客可见；如长时间无进展请到任务进程排查。
                      </div>
                    ) : delivery === "failed" ? (
                      <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-3 text-[12.5px] leading-5 text-rose-700">
                        <p className="flex items-start gap-2">
                          <FileWarning className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
                          <span>生成失败{job?.error ? `：${job.error}` : ""}。学分已按策略处理，可调整后重新发起。</span>
                        </p>
                      </div>
                    ) : (
                      <div>
                        <p className="mb-1.5 text-[11.5px] font-semibold text-zinc-500">
                          交付状态 <span className="font-normal text-zinc-400">· 切换即时生效，顾客前台实时更新</span>
                        </p>
                        <div className="flex rounded-[9px] bg-zinc-100 p-0.5">
                          {(["ready", "hidden"] as const).map((next) => (
                            <button
                              className={`flex-1 rounded-[7px] px-2 py-1.5 text-[12px] ${delivery === next ? "bg-white font-semibold shadow-sm" : "text-zinc-500"} ${next === "ready" && delivery === next ? "text-emerald-700" : ""} ${next === "hidden" && delivery === next ? "text-zinc-700" : ""}`}
                              disabled={busyId === selected.id || !album}
                              key={next}
                              onClick={() => void toggleDelivery(selected, next)}
                              type="button"
                            >
                              {next === "ready" ? "已就绪" : "已隐藏"}
                            </button>
                          ))}
                        </div>
                        {!album ? <p className="mt-1.5 text-[11px] text-zinc-400">该素材未关联相册交付记录，暂不支持在此切换。</p> : null}
                      </div>
                    )
                  ) : null}
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 pt-3">
                  {isOutput && selected.previewUrl && !isExpired ? (
                    <a className="admin_btn inline-flex h-[30px] items-center" href={selected.previewUrl} rel="noreferrer" target="_blank">
                      打开原文件
                    </a>
                  ) : null}
                  {!isOutput && selected.reviewStatus !== "approved" ? (
                    <button
                      className="admin_btn inline-flex h-[30px] items-center gap-1 border-emerald-200 bg-emerald-50 text-emerald-700 disabled:opacity-50"
                      disabled={busyId === selected.id}
                      onClick={() => void reviewAsset(selected, "approved")}
                      type="button"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={1.8} />
                      通过审核
                    </button>
                  ) : null}
                  {!isOutput && selected.reviewStatus !== "rejected" ? (
                    <button
                      className="admin_btn inline-flex h-[30px] items-center gap-1 border-rose-200 bg-rose-50 text-rose-700 disabled:opacity-50"
                      disabled={busyId === selected.id}
                      onClick={() => void reviewAsset(selected, "rejected")}
                      type="button"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.8} />
                      拒绝
                    </button>
                  ) : null}
                  {isOutput && delivery === "hidden" && !isExpired ? (
                    <button
                      className="admin_btn inline-flex h-[30px] items-center gap-1 disabled:opacity-50"
                      disabled={busyId === selected.id || !album}
                      onClick={() => void toggleDelivery(selected, "ready")}
                      type="button"
                    >
                      <EyeOff className="h-3.5 w-3.5" strokeWidth={1.8} />
                      恢复显示
                    </button>
                  ) : null}
                  <span className="flex-1" />
                  {isExpired ? (
                    <span className="text-[11px] text-zinc-400">过期历史记录仅保留查看</span>
                  ) : (
                    <button
                      className="admin_btn inline-flex h-[30px] items-center gap-1 border-rose-200 bg-rose-50 text-rose-700 disabled:opacity-50"
                      disabled={busyId === selected.id}
                      onClick={() => void deleteAsset(selected)}
                      type="button"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                      删除
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })() : null}
    </div>
  );
}
