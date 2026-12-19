import { adminPerfJson, createAdminPerfTracker } from "@/lib/admin-perf";
import { customersPageCache } from "@/lib/admin-customers-page-cache";
import { hasSiteAdminSession } from "@/lib/api-auth";
import { runDbTasks } from "@/lib/db-concurrency";
import { prisma } from "@/lib/prisma";
import { isPostgresPlatformStateEnabled } from "@/lib/platform-state-store";
import type { Prisma } from "@prisma/client";
import {
  getSiteAlbumsFromState,
  getSiteCreativePacksFromState,
  getSiteCustomerModelsFromState,
  getSiteCustomersFromState,
  readPlatformState,
  toPublicCustomer
} from "@/lib/server-store";
import { toAlbumRelational, toAssetUploadRelational, toCreativePack, toCustomerModelRelational, toPublicCustomerRelational, toSiteAdmin } from "@/lib/stores/prisma-mappers";
import type { Album, AssetUpload, PublicCustomer } from "@/lib/types";
import type { JobStatus } from "@/lib/types";

function envInt(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

const adminCustomerListTake = envInt("SITE_ADMIN_CUSTOMER_LIST_TAKE", 50);
const adminAssetPageSizeDefault = envInt("SITE_ADMIN_ASSET_PAGE_SIZE", 20);
const adminAssetPageSizeMax = envInt("SITE_ADMIN_ASSET_PAGE_SIZE_MAX", 200);
const adminAlbumPageSizeDefault = envInt("SITE_ADMIN_ALBUM_PAGE_SIZE", 20);
const adminAlbumPageSizeMax = envInt("SITE_ADMIN_ALBUM_PAGE_SIZE_MAX", 300);
const adminPackListTake = envInt("SITE_ADMIN_PACK_LIST_TAKE", 100);
const adminSiteAdminListTake = envInt("SITE_ADMIN_SITE_ADMIN_LIST_TAKE", 50);
const siteAdminReadConcurrency = envInt("SITE_ADMIN_READ_CONCURRENCY", 2);

const albumStatuses = new Set<Album["status"]>(["processing", "ready", "hidden"]);

type CustomersPageDetail = "all" | "customers" | "models" | "delivery" | "assets";
type CustomerAssetKind = "all" | "output_image" | "output_video";
type CustomerAssetCounts = { all: number; outputImage: number; outputVideo: number };
type CustomerAssetPagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  query: string;
  kind: CustomerAssetKind;
  dateFrom: string;
  dateTo: string;
  counts: CustomerAssetCounts;
};

function normalizeDetail(value: string | null): CustomersPageDetail {
  if (value === "customers" || value === "models" || value === "delivery" || value === "assets") return value;
  return value === "all" ? "all" : "customers";
}

function includeDetail(detail: CustomersPageDetail, target: CustomersPageDetail): boolean {
  return detail === "all" || detail === target;
}

function includeCustomers(detail: CustomersPageDetail): boolean {
  return detail === "all" || detail === "customers";
}

function normalizeCustomerAssetQuery(value: string | null): string {
  return (value ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
}

function normalizeCustomerAssetKind(value: string | null): CustomerAssetKind {
  return value === "output_image" || value === "output_video" ? value : "all";
}

function normalizeAssetDateInput(value: string | null): string {
  const raw = (value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return "";
  const [year, month, day] = raw.split("-").map(Number);
  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return "";
  return raw;
}

/** Parse a local calendar day into the [from, next-day) window used by the asset query. */
function parseAssetDateBoundary(value: string, endExclusive = false): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0);
  if (Number.isNaN(date.getTime())) return undefined;
  if (endExclusive) date.setDate(date.getDate() + 1);
  return date;
}

function assetBaseWhere(siteId: string, query: string, dateFrom: string, dateTo: string): Prisma.AssetUploadWhereInput {
  const from = parseAssetDateBoundary(dateFrom);
  const toExclusive = parseAssetDateBoundary(dateTo, true);
  const search = query
    ? [
        { label: { contains: query, mode: "insensitive" as const } },
        { id: { contains: query, mode: "insensitive" as const } },
        { storageKey: { contains: query, mode: "insensitive" as const } },
        { jobId: { contains: query, mode: "insensitive" as const } },
        { customerId: { contains: query, mode: "insensitive" as const } },
        { customer: { is: { name: { contains: query, mode: "insensitive" as const } } } },
        { customer: { is: { email: { contains: query, mode: "insensitive" as const } } } }
      ]
    : [];
  return {
    siteId,
    // 后台素材墙只展示生成输出（含已过期历史），客户上传源素材不在这里展示。
    role: "output",
    ...(from || toExclusive ? { createdAt: { ...(from ? { gte: from } : {}), ...(toExclusive ? { lt: toExclusive } : {}) } } : {}),
    ...(search.length ? { OR: search } : {})
  };
}

function assetKindWhere(kind: CustomerAssetKind): Prisma.AssetUploadWhereInput {
  if (kind === "output_image") return { role: "output", mimeType: { startsWith: "image/" } };
  if (kind === "output_video") return { role: "output", mimeType: { startsWith: "video/" } };
  return { role: "output" };
}

function emptyAssetCounts(): CustomerAssetCounts {
  return { all: 0, outputImage: 0, outputVideo: 0 };
}

function assetCountForKind(counts: CustomerAssetCounts, kind: CustomerAssetKind): number {
  if (kind === "output_image") return counts.outputImage;
  if (kind === "output_video") return counts.outputVideo;
  return counts.all;
}

function assetPaginationMeta(params: {
  page: number;
  pageSize: number;
  total: number;
  query: string;
  kind: CustomerAssetKind;
  dateFrom: string;
  dateTo: string;
  counts: CustomerAssetCounts;
}): CustomerAssetPagination {
  const totalPages = Math.max(1, Math.ceil(params.total / Math.max(params.pageSize, 1)));
  return { ...params, page: Math.min(Math.max(1, params.page), totalPages), totalPages };
}

function stateAssetMatches(asset: AssetUpload, params: { siteId: string; query: string; kind: CustomerAssetKind; from?: Date; toExclusive?: Date; customers: PublicCustomer[] }): boolean {
  if (asset.siteId !== params.siteId || asset.role !== "output") return false;
  if (params.from || params.toExclusive) {
    const created = new Date(asset.createdAt).getTime();
    if (!Number.isFinite(created)) return false;
    if (params.from && created < params.from.getTime()) return false;
    if (params.toExclusive && created >= params.toExclusive.getTime()) return false;
  }
  if (params.kind === "output_image" && !asset.mimeType.startsWith("image/")) return false;
  if (params.kind === "output_video" && !asset.mimeType.startsWith("video/")) return false;
  if (!params.query) return true;
  const normalized = params.query.toLowerCase();
  const customer = params.customers.find((item) => item.id === asset.customerId);
  return [asset.label, asset.id, asset.storageKey, asset.jobId ?? "", asset.customerId, customer?.name ?? "", customer?.email ?? ""]
    .join(" ")
    .toLowerCase()
    .includes(normalized);
}

function paginateStateCustomerAssets(params: {
  siteId: string;
  assets: AssetUpload[];
  customers: PublicCustomer[];
  query: string;
  kind: CustomerAssetKind;
  dateFrom: string;
  dateTo: string;
  page: number;
  pageSize: number;
}): { assets: AssetUpload[]; assetCustomers: PublicCustomer[]; assetPagination: CustomerAssetPagination } {
  const from = parseAssetDateBoundary(params.dateFrom);
  const toExclusive = parseAssetDateBoundary(params.dateTo, true);
  const sorted = [...params.assets].sort((left, right) => {
    const byCreatedAt = new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
    return byCreatedAt || left.id.localeCompare(right.id);
  });
  const baseMatches = sorted.filter((asset) => stateAssetMatches(asset, { ...params, kind: "all", from, toExclusive }));
  const counts = emptyAssetCounts();
  for (const asset of baseMatches) {
    counts.all += 1;
    if (asset.mimeType.startsWith("image/")) counts.outputImage += 1;
    else if (asset.mimeType.startsWith("video/")) counts.outputVideo += 1;
  }
  const matched = baseMatches.filter((asset) => stateAssetMatches(asset, { ...params, from, toExclusive }));
  const pagination = assetPaginationMeta({
    page: params.page,
    pageSize: params.pageSize,
    total: assetCountForKind(counts, params.kind),
    query: params.query,
    kind: params.kind,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
    counts
  });
  const pageAssets = matched.slice((pagination.page - 1) * pagination.pageSize, pagination.page * pagination.pageSize);
  const customerIds = new Set(pageAssets.map((asset) => asset.customerId));
  return { assets: pageAssets, assetCustomers: params.customers.filter((customer) => customerIds.has(customer.id)), assetPagination: pagination };
}

type AdminCustomerAsset = AssetUpload & {
  previewUrl: string;
  downloadUrl: string;
  prompt?: string;
  sourceAssetIds?: string[];
};

type AdminCustomerAssetJob = {
  id: string;
  customerId: string;
  status: JobStatus;
  sourceAssetIds: string[];
  outputStorageKeys: string[];
  error?: string;
  createdAt: string;
  updatedAt: string;
};
type AlbumPagination = {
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

const adminAlbumSelect = {
  id: true,
  siteId: true,
  customerId: true,
  title: true,
  sourceJobId: true,
  creativePackId: true,
  status: true,
  outputCount: true,
  coverAssetId: true,
  createdAt: true,
  updatedAt: true,
  customer: {
    select: {
      id: true,
      siteId: true,
      email: true,
      name: true,
      status: true,
      balance: { select: { balance: true, reserved: true } }
    }
  }
} satisfies Prisma.AlbumSelect;

type AdminAlbumPage = {
  albums: Array<Prisma.AlbumGetPayload<{ select: typeof adminAlbumSelect }>>;
  albumCustomers: PublicCustomer[];
  pagination: AlbumPagination;
};

function requestInt(value: string | null, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function clampPageSize(value: string | null): number {
  return Math.min(adminAlbumPageSizeMax, requestInt(value, adminAlbumPageSizeDefault));
}

function normalizeAlbumQuery(value: string | null): string {
  return (value ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
}

function normalizeAlbumStatus(value: string | null): Album["status"] | "" {
  return albumStatuses.has(value as Album["status"]) ? value as Album["status"] : "";
}

function albumWhere(siteId: string, query: string, status: Album["status"] | ""): Prisma.AlbumWhereInput {
  const search: Prisma.AlbumWhereInput[] = query
    ? [
        { title: { contains: query, mode: "insensitive" } },
        { sourceJobId: { contains: query, mode: "insensitive" } },
        { customer: { email: { contains: query, mode: "insensitive" } } },
        { creativePack: { name: { contains: query, mode: "insensitive" } } }
      ]
    : [];
  return {
    siteId,
    ...(status ? { status } : {}),
    ...(search.length ? { OR: search } : {})
  };
}

function albumPaginationMeta(params: {
  page: number;
  pageSize: number;
  total: number;
  query: string;
  status: Album["status"] | "";
  totalCount: number;
  readyCount: number;
  processingCount: number;
  hiddenCount: number;
}): AlbumPagination {
  const totalPages = Math.max(1, Math.ceil(params.total / Math.max(params.pageSize, 1)));
  return {
    ...params,
    page: Math.min(Math.max(1, params.page), totalPages),
    totalPages
  };
}

function uniqueCustomers(customers: PublicCustomer[]): PublicCustomer[] {
  const seen = new Set<string>();
  return customers.filter((customer) => {
    if (seen.has(customer.id)) return false;
    seen.add(customer.id);
    return true;
  });
}

function stateAlbumMatches(album: Album, query: string, status: Album["status"] | "", customers: PublicCustomer[], packs: { id: string; name: string }[]): boolean {
  if (status && album.status !== status) return false;
  if (!query) return true;
  const customer = customers.find((item) => item.id === album.customerId);
  const pack = packs.find((item) => item.id === album.creativePackId);
  return [album.title, album.sourceJobId ?? "", customer?.email ?? "", pack?.name ?? ""]
    .join(" ")
    .toLowerCase()
    .includes(query.toLowerCase());
}

function paginateStateAlbums(params: {
  albums: Album[];
  customers: PublicCustomer[];
  packs: { id: string; name: string }[];
  query: string;
  status: Album["status"] | "";
  page: number;
  pageSize: number;
}): { albums: Album[]; pagination: AlbumPagination; albumCustomers: PublicCustomer[] } {
  const sortedAlbums = [...params.albums].sort((a, b) => {
    const byCreatedAt = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    return byCreatedAt || a.id.localeCompare(b.id);
  });
  const filtered = sortedAlbums.filter((album) => stateAlbumMatches(album, params.query, params.status, params.customers, params.packs));
  const totalCount = sortedAlbums.length;
  const readyCount = sortedAlbums.filter((album) => album.status === "ready").length;
  const processingCount = sortedAlbums.filter((album) => album.status === "processing").length;
  const hiddenCount = sortedAlbums.filter((album) => album.status === "hidden").length;
  const pagination = albumPaginationMeta({
    page: params.page,
    pageSize: params.pageSize,
    total: filtered.length,
    query: params.query,
    status: params.status,
    totalCount,
    readyCount,
    processingCount,
    hiddenCount
  });
  const albums = filtered.slice((pagination.page - 1) * params.pageSize, pagination.page * params.pageSize);
  const albumCustomers = uniqueCustomers(albums.flatMap((album) => params.customers.find((customer) => customer.id === album.customerId) ?? []));
  return { albums, pagination, albumCustomers };
}

async function listAdminAlbumPage(params: {
  siteId: string;
  query: string;
  status: Album["status"] | "";
  page: number;
  pageSize: number;
}): Promise<AdminAlbumPage> {
  const where = albumWhere(params.siteId, params.query, params.status);
  const [total, allTotal, readyCount, processingCount, hiddenCount] = await Promise.all([
    prisma.album.count({ where }),
    prisma.album.count({ where: { siteId: params.siteId } }),
    prisma.album.count({ where: { siteId: params.siteId, status: "ready" } }),
    prisma.album.count({ where: { siteId: params.siteId, status: "processing" } }),
    prisma.album.count({ where: { siteId: params.siteId, status: "hidden" } })
  ]);
  const pagination = albumPaginationMeta({
    page: params.page,
    pageSize: params.pageSize,
    total,
    query: params.query,
    status: params.status,
    totalCount: allTotal,
    readyCount,
    processingCount,
    hiddenCount
  });
  const albums = await prisma.album.findMany({
    where,
    select: adminAlbumSelect,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: (pagination.page - 1) * pagination.pageSize,
    take: pagination.pageSize
  });
  return {
    albums,
    albumCustomers: uniqueCustomers(albums.map((album) => toPublicCustomerRelational(album.customer as unknown as Record<string, unknown>))),
    pagination
  };
}

function adminCustomerAssetUrl(asset: Pick<AssetUpload, "storageKey">): string {
  const storageKey = asset.storageKey.replace(/^customer-assets\//, "").replace(/^\/+/, "");
  if (!storageKey || storageKey.includes("..") || storageKey.includes("\\")) return "";
  const encodedPath = storageKey.split("/").map((part) => encodeURIComponent(part)).join("/");
  return `/api/local-assets/${encodedPath}`;
}

function toAdminCustomerAsset(asset: AssetUpload, sourceAssetIds?: string[], prompt?: string): AdminCustomerAsset {
  return {
    ...asset,
    previewUrl: adminCustomerAssetUrl(asset),
    downloadUrl: `/api/sites/${asset.siteId}/customers/${asset.customerId}/assets/${asset.id}/download`,
    ...(prompt ? { prompt } : {}),
    ...(sourceAssetIds?.length ? { sourceAssetIds } : {})
  };
}

/** Generated outputs keep their historical prompt in GenerationJob.requestJson even after the media file expires. */
function promptFromRequestJson(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const record = value as Record<string, unknown>;
  const direct = typeof record.prompt === "string" ? record.prompt.trim() : "";
  if (direct) return direct.slice(0, 20_000);
  const fields = record.fields && typeof record.fields === "object" && !Array.isArray(record.fields)
    ? record.fields as Record<string, unknown>
    : undefined;
  for (const candidate of [fields?.userDirection, fields?.creativeDirection, fields?.promptNote]) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim().slice(0, 20_000);
  }
  return "";
}

function sourceAssetIdsFromRequestJson(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const assetIds = (value as { assetIds?: unknown }).assetIds;
  return Array.isArray(assetIds) ? assetIds.filter((item): item is string => typeof item === "string" && item.length > 0) : [];
}

function outputStorageKeysFromResultJson(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const outputs = (value as { outputs?: unknown }).outputs;
  if (!Array.isArray(outputs)) return [];
  return outputs.flatMap((output) => {
    if (!output || typeof output !== "object" || Array.isArray(output)) return [];
    const storageKey = (output as { storageKey?: unknown }).storageKey;
    return typeof storageKey === "string" && storageKey.length > 0 ? [storageKey] : [];
  });
}

function errorFromResultJson(value: unknown): string | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const error = (value as { error?: unknown }).error;
  return typeof error === "string" && error.trim().length > 0 ? error : undefined;
}

export async function GET(request: Request, { params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const url = new URL(request.url);
  const detail = normalizeDetail(url.searchParams.get("detail"));
  const albumQuery = normalizeAlbumQuery(url.searchParams.get("albumQuery"));
  const albumStatus = normalizeAlbumStatus(url.searchParams.get("albumStatus"));
  const albumPage = requestInt(url.searchParams.get("albumPage"), 1);
  const albumPageSize = clampPageSize(url.searchParams.get("albumPageSize"));
  const assetPage = requestInt(url.searchParams.get("assetPage"), 1);
  const assetPageSize = Math.min(adminAssetPageSizeMax, requestInt(url.searchParams.get("assetPageSize"), adminAssetPageSizeDefault));
  const assetQuery = normalizeCustomerAssetQuery(url.searchParams.get("assetQuery"));
  const assetKind = normalizeCustomerAssetKind(url.searchParams.get("assetKind"));
  const assetDateFrom = normalizeAssetDateInput(url.searchParams.get("assetDateFrom"));
  const assetDateTo = normalizeAssetDateInput(url.searchParams.get("assetDateTo"));
  const perf = createAdminPerfTracker("admin-customers-page", { siteId, detail });
  if (!(await perf.measure("auth", () => hasSiteAdminSession(siteId)))) {
    return adminPerfJson(perf, { error: "site_admin_login_required" }, { status: 401 });
  }

  if (!isPostgresPlatformStateEnabled()) {
    const state = perf.measureSync("context", () => readPlatformState(), { source: "state" });
    const customers = getSiteCustomersFromState(state, siteId).map(toPublicCustomer);
    const packs = getSiteCreativePacksFromState(state, siteId).slice(0, adminPackListTake);
    const albumPageResult = paginateStateAlbums({
      albums: getSiteAlbumsFromState(state, siteId),
      customers,
      packs,
      query: albumQuery,
      status: albumStatus,
      page: albumPage,
      pageSize: albumPageSize
    });
    const assetPageResult = includeDetail(detail, "assets")
      ? paginateStateCustomerAssets({
          siteId,
          assets: state.assetUploads,
          customers,
          query: assetQuery,
          kind: assetKind,
          dateFrom: assetDateFrom,
          dateTo: assetDateTo,
          page: assetPage,
          pageSize: assetPageSize
        })
      : undefined;
    return adminPerfJson(perf, {
      ok: true,
      ...(includeDetail(detail, "customers") ? { customers } : {}),
      ...(includeDetail(detail, "models") ? { customerModels: getSiteCustomerModelsFromState(state, siteId) } : {}),
      ...(includeDetail(detail, "delivery") ? {
        albums: albumPageResult.albums,
        albumCustomers: albumPageResult.albumCustomers,
        albumPagination: albumPageResult.pagination,
        packs
      } : {}),
      ...(assetPageResult ? {
        customerAssets: assetPageResult.assets.map((asset) => toAdminCustomerAsset(asset)),
        customerAssetJobs: [],
        assetCustomers: assetPageResult.assetCustomers,
        assetPagination: assetPageResult.assetPagination
      } : {}),
      ...(includeDetail(detail, "customers") ? { siteAdmins: state.siteAdmins.filter((admin) => admin.siteId === siteId).slice(0, adminSiteAdminListTake) } : {}),
      signupCreditGrant: state.sites.find((site) => site.id === siteId)?.signupCreditGrant ?? 0
    });
  }

  const loadPayload = async () => {
    const [site, customers, customerModels, albumPageResult, packs, assetResult, siteAdmins] = await perf.measure("db", () => runDbTasks([
      includeDetail(detail, "customers")
        ? () => prisma.site.findUnique({ where: { id: siteId }, select: { id: true, signupCreditGrant: true } })
        : () => Promise.resolve({ id: siteId, signupCreditGrant: 0 }),
      includeCustomers(detail)
        ? () => prisma.customer.findMany({
          where: { siteId },
          select: {
            id: true,
            siteId: true,
            email: true,
            name: true,
            status: true,
            balance: { select: { balance: true, reserved: true } }
          },
          orderBy: [{ createdAt: "asc" }, { email: "asc" }],
          take: adminCustomerListTake
        })
        : () => Promise.resolve([]),
      includeDetail(detail, "models")
        ? () => prisma.customerModel.findMany({
          where: { siteId },
          select: {
            id: true,
            siteId: true,
            customerId: true,
            label: true,
            modelType: true,
            status: true,
            inputAssetCount: true,
            minInputAssets: true,
            providerModelId: true,
            trainingJobId: true,
            failureReason: true,
            createdAt: true,
            updatedAt: true
          },
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          take: adminCustomerListTake
        })
        : () => Promise.resolve([]),
      includeDetail(detail, "delivery")
        ? () => listAdminAlbumPage({ siteId, query: albumQuery, status: albumStatus, page: albumPage, pageSize: albumPageSize })
        : () => Promise.resolve(undefined),
      includeDetail(detail, "delivery")
        ? () => prisma.creativePack.findMany({
          where: { siteId },
          select: {
            id: true,
            siteId: true,
            name: true,
            headline: true,
            description: true,
            category: true,
            aiAppSlug: true,
            status: true,
            creditCost: true,
            outputCount: true,
            trainingRequired: true,
            generationCount: true,
            conversionRate: true,
            imageUrl: true,
            createdAt: true
          },
          orderBy: [{ status: "asc" }, { createdAt: "asc" }],
          take: adminPackListTake
        })
        : () => Promise.resolve([]),
      includeDetail(detail, "assets")
        ? async () => {
          const baseWhere = assetBaseWhere(siteId, assetQuery, assetDateFrom, assetDateTo);
          const groups = await prisma.assetUpload.groupBy({
            by: ["role", "mimeType"],
            where: baseWhere,
            _count: { _all: true }
          });
          const counts = emptyAssetCounts();
          for (const group of groups) {
            const count = Number(group._count?._all ?? 0);
            if (group.role !== "output") continue;
            counts.all += count;
            if (group.mimeType.startsWith("image/")) counts.outputImage += count;
            else if (group.mimeType.startsWith("video/")) counts.outputVideo += count;
          }
          const pagination = assetPaginationMeta({
            page: assetPage,
            pageSize: assetPageSize,
            total: assetCountForKind(counts, assetKind),
            query: assetQuery,
            kind: assetKind,
            dateFrom: assetDateFrom,
            dateTo: assetDateTo,
            counts
          });
          const assets = pagination.total > 0
            ? await prisma.assetUpload.findMany({
              where: { AND: [baseWhere, assetKindWhere(assetKind)] },
              select: {
                id: true,
                siteId: true,
                customerId: true,
                customerModelId: true,
                subjectRole: true,
                jobId: true,
                label: true,
                storageKey: true,
                mimeType: true,
                role: true,
                visibility: true,
                reviewStatus: true,
                tags: true,
                validationStatus: true,
                validationReport: true,
                createdAt: true,
                deletedAt: true
              },
              orderBy: [{ createdAt: "desc" }, { id: "asc" }],
              skip: (pagination.page - 1) * pagination.pageSize,
              take: pagination.pageSize
            })
            : [];
          return { assets, pagination };
        }
        : () => Promise.resolve({ assets: [], pagination: undefined }),
      includeDetail(detail, "customers")
        ? () => prisma.siteAdmin.findMany({
          where: { siteId },
          select: { id: true, siteId: true, email: true, displayName: true, role: true, createdAt: true },
          orderBy: [{ createdAt: "asc" }, { email: "asc" }],
          take: adminSiteAdminListTake
        })
        : () => Promise.resolve([])
    ], siteAdminReadConcurrency));

    if (!site) return undefined;
    let customerAssetJobs: AdminCustomerAssetJob[] = [];
    let assetCustomers: PublicCustomer[] = [];
    const sourceAssetIdsByJobId = new Map<string, string[]>();
    const promptByJobId = new Map<string, string>();
    if (includeDetail(detail, "assets") && assetResult?.assets.length) {
      const jobIds = [...new Set(assetResult.assets.map((asset) => asset.jobId).filter((id): id is string => Boolean(id)))];
      const jobs = jobIds.length
        ? await prisma.generationJob.findMany({
          where: { siteId, id: { in: jobIds } },
          select: { id: true, customerId: true, status: true, requestJson: true, resultJson: true, createdAt: true, updatedAt: true }
        })
        : [];
      for (const job of jobs) {
        sourceAssetIdsByJobId.set(String(job.id), sourceAssetIdsFromRequestJson(job.requestJson));
        const prompt = promptFromRequestJson(job.requestJson);
        if (prompt) promptByJobId.set(String(job.id), prompt);
      }
      customerAssetJobs = jobs
        .map((job) => ({
          id: String(job.id),
          customerId: String(job.customerId),
          status: job.status as JobStatus,
          sourceAssetIds: sourceAssetIdsFromRequestJson(job.requestJson),
          outputStorageKeys: outputStorageKeysFromResultJson(job.resultJson),
          error: errorFromResultJson(job.resultJson),
          createdAt: job.createdAt instanceof Date ? job.createdAt.toISOString() : String(job.createdAt),
          updatedAt: job.updatedAt instanceof Date ? job.updatedAt.toISOString() : String(job.updatedAt)
        }))
        .filter((job) => job.sourceAssetIds.length > 0 || job.outputStorageKeys.length > 0);

      const customerIds = [...new Set(assetResult.assets.map((asset) => asset.customerId))];
      const customerRows = customerIds.length
        ? await prisma.customer.findMany({
          where: { siteId, id: { in: customerIds } },
          select: {
            id: true,
            siteId: true,
            email: true,
            name: true,
            status: true,
            balance: { select: { balance: true, reserved: true } }
          }
        })
        : [];
      assetCustomers = customerRows.map((customer) => toPublicCustomerRelational(customer as unknown as Record<string, unknown>));
    }
    return {
      ok: true,
      ...(includeCustomers(detail) ? { customers: customers.map((customer) => toPublicCustomerRelational(customer as unknown as Record<string, unknown>)) } : {}),
      ...(includeDetail(detail, "models") ? { customerModels: customerModels.map((model) => toCustomerModelRelational(model as unknown as Record<string, unknown>)) } : {}),
      ...(includeDetail(detail, "delivery") && albumPageResult ? {
        albums: albumPageResult.albums.map((album) => toAlbumRelational(album as unknown as Record<string, unknown>)),
        albumCustomers: albumPageResult.albumCustomers,
        albumPagination: albumPageResult.pagination
      } : {}),
      ...(includeDetail(detail, "delivery") ? { packs: packs.map(toCreativePack) } : {}),
      ...(includeDetail(detail, "assets") && assetResult ? {
        customerAssets: assetResult.assets.map((asset) => {
          const mapped = toAssetUploadRelational(asset as unknown as Record<string, unknown>);
          return toAdminCustomerAsset(
            mapped,
            mapped.jobId ? sourceAssetIdsByJobId.get(mapped.jobId) : undefined,
            mapped.jobId ? promptByJobId.get(mapped.jobId) : undefined
          );
        }),
        customerAssetJobs,
        assetCustomers,
        assetPagination: assetResult.pagination
      } : {}),
      ...(includeDetail(detail, "customers") ? { siteAdmins: siteAdmins.map(toSiteAdmin) } : {}),
      signupCreditGrant: site.signupCreditGrant
    };
  };

  const shouldBypassCache = includeDetail(detail, "assets") || includeDetail(detail, "delivery");
  const payload = shouldBypassCache
    ? await perf.measure("db-live", loadPayload)
    : await perf.measure("cache", () => customersPageCache.get(`${siteId}:${detail}`, loadPayload));

  if (!payload) {
    return adminPerfJson(perf, { error: "site_not_found" }, { status: 404 });
  }

  return adminPerfJson(perf, payload);
}
