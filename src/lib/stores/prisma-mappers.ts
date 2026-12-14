import crypto from "crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  AiApp,
  Album,
  AssetUpload,
  CreditLedgerEntry,
  CreativePack,
  CreativePackCategory,
  Customer,
  CustomerModel,
  CustomerSession,
  GenerationJob,
  LedgerType,
  PaymentEvent,
  PartnerApplication,
  Price,
  Product,
  PublicCustomer,
  PublicPlatformAdmin,
  PublicSiteAdmin,
  SiteAiApp,
  SiteApiKey,
  ToolCategory,
  ToolMenuItem,
  VideoTheme,
  VideoThemeCategory,
  VideoThemeExample
} from "@/lib/types";
import { StoreError } from "@/lib/server-store";
import { inferPlatformAiProviderType, normalizePlatformAiProviderType } from "@/lib/ai-provider-type";
import { normalizeAiProviderProtocol } from "@/lib/video-provider-family";
import {
  normalizeAiProviderReferenceLimit,
  normalizeAiProviderVideoAspectRatios,
  normalizeAiProviderVideoDurations,
  normalizeAiProviderVideoResolutions
} from "@/lib/ai-provider-video-options";
import { storefrontGalleryMediaPairs } from "@/lib/storefront-media-alt";
import { normalizeVideoFrameLimit, normalizeVideoModelPricing } from "@/lib/video-frame-config";
import { normalizeImageProviderAspectRatio, normalizeImageProviderOutputFormat, normalizeImageProviderQuality, normalizeImageProviderResolution } from "@/lib/tokengo-image";

type ProductWithPrices = Prisma.ProductGetPayload<{ include: { prices: true } }>;
type CustomerWithBalance = Prisma.CustomerGetPayload<{ include: { balance: true } }>;
type SiteAiAppWithAiApp = Prisma.SiteAiAppGetPayload<{ include: { aiApp: true } }>;

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

/** Relay-published string lists (`imageResolutions` & co) keep order, drop empties. */
function normalizeRelayStringList(value: readonly string[] | null | undefined): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of value) {
    const text = typeof entry === "string" ? entry.trim() : "";
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(text);
  }
  return result;
}

function jsonRecord(value: Prisma.JsonValue | null | undefined): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

function primitiveRecord(value: Prisma.JsonValue | null | undefined): Record<string, string | number | boolean> | undefined {
  const record = jsonRecord(value);
  if (!record) return undefined;
  return Object.fromEntries(
    Object.entries(record).filter((entry): entry is [string, string | number | boolean] =>
      typeof entry[1] === "string" || typeof entry[1] === "number" || typeof entry[1] === "boolean"
    )
  );
}

function jsonObject<T>(value: Prisma.JsonValue | null | undefined): T | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return cloneJson(value) as T;
}

function jsonArray<T>(value: Prisma.JsonValue | null | undefined): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function mapPrice(row: Prisma.PriceGetPayload<object>, fallback?: Partial<Price>): Price {
  const record = row as Prisma.PriceGetPayload<object> & {
    label?: string;
    metadata?: Prisma.JsonValue | null;
    status?: string;
    effectiveFrom?: Date | null;
    effectiveTo?: Date | null;
    replacesPriceId?: string | null;
    providerVerifiedAt?: Date | null;
    providerFingerprint?: string | null;
  };
  const interval: Price["interval"] =
    row.interval === "year" || row.interval === "quarter" || row.interval === "half_year" || row.interval === "one_time"
      ? row.interval
      : "month";
  return {
    id: row.id,
    siteId: row.siteId,
    productId: row.productId,
    label: fallback?.label ?? record.label ?? row.id,
    amountCents: row.amountCents,
    currency: row.currency,
    interval,
    creditsGranted: row.creditsGranted,
    stripePriceId: row.stripePriceId ?? fallback?.stripePriceId ?? `manual_${row.id}`,
    metadata: fallback?.metadata ?? (jsonRecord(record.metadata) as Price["metadata"] | undefined),
    status: record.status === "archived" ? "archived" : record.status === "draft" ? "draft" : "active",
    effectiveFrom: toIsoString(record.effectiveFrom),
    effectiveTo: toIsoString(record.effectiveTo),
    replacesPriceId: record.replacesPriceId ?? undefined,
    providerVerifiedAt: toIsoString(record.providerVerifiedAt),
    providerFingerprint: record.providerFingerprint ?? undefined
  };
}

export function mapProduct(row: ProductWithPrices): Product {
  const record = row as ProductWithPrices & { metadata?: Prisma.JsonValue | null };
  return {
    id: row.id,
    siteId: row.siteId,
    name: row.name,
    type: row.type === "credit_pack" ? "credit_pack" : "subscription",
    status: row.status === "draft" ? "draft" : "active",
    metadata: jsonObject<Product["metadata"]>(record.metadata),
    prices: row.prices.map((price) => mapPrice(price))
  };
}

export function mapCustomer(row: CustomerWithBalance): Customer {
  return {
    id: row.id,
    siteId: row.siteId,
    email: row.email,
    name: row.name,
    status: row.status === "past_due" || row.status === "blocked" ? row.status : "active",
    balance: {
      available: row.balance?.balance ?? 0,
      reserved: row.balance?.reserved ?? 0
    }
  };
}

export function mapCreditLedger(row: Prisma.CreditLedgerGetPayload<object>): CreditLedgerEntry {
  return {
    id: row.id,
    siteId: row.siteId,
    customerId: row.customerId,
    amount: row.amount,
    type: row.type as LedgerType,
    sourceType: row.sourceType,
    sourceId: row.sourceId,
    createdAt: iso(row.createdAt)
  };
}

export function mapPaymentEvent(row: Prisma.PaymentEventGetPayload<object>): PaymentEvent {
  return {
    id: row.id,
    siteId: row.siteId,
    provider: row.provider === "stripe" ? "stripe" : "stripe",
    providerEventId: row.providerEventId,
    eventType: row.eventType,
    processedAt: toIsoString(row.processedAt) ?? new Date().toISOString(),
    payload: cloneJson(row.payload) as Record<string, unknown>
  };
}

export function mapAiApp(row: Prisma.AiAppGetPayload<object>): AiApp {
  const appType = row.appType === "copy" || row.appType === "avatar" || row.appType === "video" ? row.appType : "image";
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    appType,
    parameterSchema: jsonArray(row.parameterSchema)
  };
}

export function mapSiteAiApp(row: SiteAiAppWithAiApp): SiteAiApp {
  const record = row as SiteAiAppWithAiApp & {
    providerConfig?: Prisma.JsonValue | null;
    workflowConfig?: Prisma.JsonValue | null;
  };
  return {
    id: row.id,
    siteId: row.siteId,
    aiApp: mapAiApp(row.aiApp),
    enabled: row.enabled,
    creditCost: row.creditCost,
    routeKey: row.routeKey,
    workflowConfig: jsonObject<SiteAiApp["workflowConfig"]>(record.workflowConfig),
    providerConfig: jsonObject<SiteAiApp["providerConfig"]>(record.providerConfig)
  };
}

export function mapGenerationJob(row: Prisma.GenerationJobGetPayload<object>): GenerationJob {
  const record = row as Prisma.GenerationJobGetPayload<object> & {
    entryPoint?: string | null;
    idempotencyKey?: string | null;
    requestHash?: string | null;
  };
  return {
    id: row.id,
    siteId: row.siteId,
    customerId: row.customerId,
    aiAppId: row.aiAppId,
    status: row.status as GenerationJob["status"],
    creditsReserved: row.creditsReserved,
    entryPoint: (record.entryPoint ?? "customer_workspace") as GenerationJob["entryPoint"],
    idempotencyKey: record.idempotencyKey ?? undefined,
    requestHash: record.requestHash ?? undefined,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
    requestJson: jsonRecord(row.requestJson) ?? {},
    resultJson: jsonRecord(row.resultJson)
  };
}

export function mapAlbum(row: Prisma.AlbumGetPayload<object>): Album {
  return {
    id: row.id,
    siteId: row.siteId,
    customerId: row.customerId,
    title: row.title,
    sourceJobId: row.sourceJobId ?? undefined,
    creativePackId: row.creativePackId ?? undefined,
    status: row.status === "hidden" || row.status === "processing" ? row.status : "ready",
    outputCount: row.outputCount,
    coverAssetId: row.coverAssetId ?? undefined,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt)
  };
}

export function mapAssetUpload(row: Prisma.AssetUploadGetPayload<object>): AssetUpload {
  const validationReport = primitiveRecord(row.validationReport);
  const favoriteAt = typeof validationReport?.favoriteAt === "string" ? validationReport.favoriteAt : undefined;
  const isFavorite = validationReport?.isFavorite === true || Boolean(favoriteAt);
  return {
    id: row.id,
    siteId: row.siteId,
    customerId: row.customerId,
    customerModelId: row.customerModelId ?? undefined,
    subjectRole: row.subjectRole ?? undefined,
    jobId: row.jobId ?? undefined,
    label: row.label,
    storageKey: row.storageKey,
    mimeType: row.mimeType,
    role: row.role as AssetUpload["role"],
    visibility: "private",
    reviewStatus: row.reviewStatus === "pending" || row.reviewStatus === "rejected" ? row.reviewStatus : "approved",
    validationStatus: row.validationStatus as AssetUpload["validationStatus"],
    validationReport,
    isFavorite,
    favoriteAt,
    deletedAt: row.deletedAt ? iso(row.deletedAt) : undefined,
    createdAt: iso(row.createdAt)
  };
}

export function mapSiteApiKey(row: Prisma.SiteApiKeyGetPayload<object>): SiteApiKey {
  return {
    id: row.id,
    siteId: row.siteId,
    label: row.label,
    keyPreview: row.keyPreview,
    scopes: row.scopes,
    enabled: row.enabled,
    lastUsedAt: row.lastUsedAt ? iso(row.lastUsedAt) : undefined,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt)
  };
}

export const relationalSessionTtlMs = 1000 * 60 * 60 * 24 * 30;
const relationalPasswordScryptCost = 32_768;
const relationalPasswordScryptBlockSize = 8;
const relationalPasswordScryptParallelism = 1;
const relationalPasswordKeyLength = 64;
const relationalPasswordSaltLength = 16;

export function relationalUid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function hashRelationalPassword(password: string): string {
  const salt = crypto.randomBytes(relationalPasswordSaltLength);
  const derived = crypto.scryptSync(password, salt, relationalPasswordKeyLength, {
    N: relationalPasswordScryptCost,
    r: relationalPasswordScryptBlockSize,
    p: relationalPasswordScryptParallelism,
    maxmem: 64 * 1024 * 1024
  });
  return `scrypt:v1:${relationalPasswordScryptCost}:${relationalPasswordScryptBlockSize}:${relationalPasswordScryptParallelism}:${salt.toString("base64url")}:${derived.toString("base64url")}`;
}

export function isLegacyRelationalPasswordHash(passwordHash?: string | null): boolean {
  return typeof passwordHash === "string" && /^sha256:[\da-f]{64}$/i.test(passwordHash);
}

export function verifyRelationalPassword(password: string, passwordHash?: string | null): boolean {
  if (!passwordHash) return false;
  if (isLegacyRelationalPasswordHash(passwordHash)) {
    const expected = Buffer.from(passwordHash.slice("sha256:".length), "hex");
    const actual = crypto.createHash("sha256").update(password).digest();
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  }
  const match = /^scrypt:v1:32768:8:1:([A-Za-z0-9_-]{22}):([A-Za-z0-9_-]{86})$/.exec(passwordHash);
  if (!match) return false;
  const salt = Buffer.from(match[1], "base64url");
  const expected = Buffer.from(match[2], "base64url");
  if (salt.length !== relationalPasswordSaltLength || expected.length !== relationalPasswordKeyLength) return false;
  const actual = crypto.scryptSync(password, salt, relationalPasswordKeyLength, {
    N: relationalPasswordScryptCost,
    r: relationalPasswordScryptBlockSize,
    p: relationalPasswordScryptParallelism,
    maxmem: 64 * 1024 * 1024
  });
  return crypto.timingSafeEqual(expected, actual);
}

export function toIsoString(value: Date | string | null | undefined): string | undefined {
  if (!value) return undefined;
  return value instanceof Date ? value.toISOString() : value;
}

function publicCustomerProfileRuntime(customer: Record<string, unknown>): PublicCustomer["profile"] {
  const profile = customer.profile && typeof customer.profile === "object" && !Array.isArray(customer.profile)
    ? customer.profile as Record<string, unknown>
    : undefined;
  if (!profile) return undefined;
  const avatarAsset = profile.avatarAsset && typeof profile.avatarAsset === "object" && !Array.isArray(profile.avatarAsset)
    ? profile.avatarAsset as Record<string, unknown>
    : undefined;
  const storageKey = optionalString(avatarAsset?.storageKey)?.replace(/^customer-assets\//, "");
  return {
    avatarAssetId: optionalString(profile.avatarAssetId),
    avatarUrl: storageKey ? `/api/local-assets/${storageKey}` : undefined,
    updatedAt: toIsoString(profile.updatedAt as Date | string | undefined)
  };
}

export function toPublicCustomerRelational(customer: Record<string, unknown>): PublicCustomer {
  return {
    id: String(customer.id),
    siteId: String(customer.siteId),
    email: String(customer.email),
    name: String(customer.name),
    status: customer.status as Customer["status"],
    balance: {
      available: numberFromUnknown((customer.balance as { balance?: unknown } | null | undefined)?.balance, 0),
      reserved: numberFromUnknown((customer.balance as { reserved?: unknown } | null | undefined)?.reserved, 0)
    },
    profile: publicCustomerProfileRuntime(customer)
  };
}

export function toPublicPlatformAdminRelational(admin: Record<string, unknown>): PublicPlatformAdmin {
  return {
    id: String(admin.id),
    email: String(admin.email),
    displayName: String(admin.displayName),
    role: admin.role as PublicPlatformAdmin["role"],
    createdAt: toIsoString(admin.createdAt as Date | string | undefined) ?? new Date(0).toISOString()
  };
}

export function toPlatformSessionRelational(session: Record<string, unknown>) {
  const createdAt = toIsoString(session.createdAt as Date | string | undefined) ?? new Date().toISOString();
  const expiresAt = toIsoString(session.expiresAt as Date | string | undefined) ?? createdAt;
  return {
    id: String(session.id),
    platformAdminId: String(session.platformAdminId),
    createdAt,
    expiresAt
  };
}

export function toPublicSiteAdminRelational(admin: Record<string, unknown>): PublicSiteAdmin {
  return {
    id: String(admin.id),
    siteId: String(admin.siteId),
    email: String(admin.email),
    displayName: String(admin.displayName),
    role: admin.role as PublicSiteAdmin["role"],
    createdAt: toIsoString(admin.createdAt as Date | string | undefined) ?? new Date(0).toISOString()
  };
}

export function toSiteAdminSessionRelational(session: Record<string, unknown>) {
  const createdAt = toIsoString(session.createdAt as Date | string | undefined) ?? new Date().toISOString();
  const expiresAt = toIsoString(session.expiresAt as Date | string | undefined) ?? createdAt;
  return {
    id: String(session.id),
    siteId: String(session.siteId),
    siteAdminId: String(session.siteAdminId),
    createdAt,
    expiresAt
  };
}

export function toCustomerSessionRelational(session: Record<string, unknown>): CustomerSession {
  const createdAt = toIsoString(session.createdAt as Date | string | undefined) ?? new Date().toISOString();
  const expiresAt = toIsoString(session.expiresAt as Date | string | undefined) ?? createdAt;
  return {
    id: String(session.id),
    siteId: String(session.siteId),
    customerId: String(session.customerId),
    createdAt,
    expiresAt
  };
}

export function toAssetUploadRelational(asset: Record<string, unknown>): AssetUpload {
  const createdAt = toIsoString(asset.createdAt as Date | string | undefined) ?? new Date(0).toISOString();
  const deletedAt = toIsoString(asset.deletedAt as Date | string | undefined);
  const validationReport = objectRecord(asset.validationReport);
  const favoriteAt = typeof validationReport?.favoriteAt === "string" ? validationReport.favoriteAt : undefined;
  const isFavorite = validationReport?.isFavorite === true || Boolean(favoriteAt);
  return {
    id: String(asset.id),
    siteId: String(asset.siteId),
    customerId: String(asset.customerId),
    customerModelId: optionalString(asset.customerModelId),
    subjectRole: optionalString(asset.subjectRole),
    jobId: optionalString(asset.jobId),
    label: optionalString(asset.label) ?? String(asset.id),
    storageKey: String(asset.storageKey),
    mimeType: optionalString(asset.mimeType) ?? "application/octet-stream",
    role: (optionalString(asset.role) ?? "input") as AssetUpload["role"],
    visibility: (optionalString(asset.visibility) ?? "private") as AssetUpload["visibility"],
    reviewStatus: (optionalString(asset.reviewStatus) ?? "approved") as AssetUpload["reviewStatus"],
    validationStatus: optionalString(asset.validationStatus) as AssetUpload["validationStatus"],
    validationReport,
    isFavorite,
    favoriteAt,
    tags: Array.isArray(asset.tags) ? asset.tags.map((tag) => String(tag)).filter(Boolean) : [],
    createdAt,
    deletedAt
  };
}

export function toPartnerApplicationRelational(application: Record<string, unknown>): PartnerApplication {
  const socialLinks = Array.isArray(application.socialLinks)
    ? application.socialLinks.map((item) => String(item).trim()).filter(Boolean)
    : [];
  const status = optionalString(application.status);
  return {
    id: String(application.id),
    siteId: String(application.siteId),
    email: String(application.email),
    name: String(application.name),
    company: optionalString(application.company),
    website: optionalString(application.website),
    socialLinks,
    audience: optionalString(application.audience),
    cadence: optionalString(application.cadence),
    campaignIdeas: optionalString(application.campaignIdeas),
    message: optionalString(application.message),
    status: (status === "approved" || status === "rejected" || status === "archived" ? status : "pending") as PartnerApplication["status"],
    source: optionalString(application.source),
    reviewedBy: optionalString(application.reviewedBy),
    reviewedAt: toIsoString(application.reviewedAt as Date | string | undefined),
    reviewNote: optionalString(application.reviewNote),
    metadata: objectRecord(application.metadata),
    createdAt: toIsoString(application.createdAt as Date | string | undefined) ?? new Date(0).toISOString(),
    updatedAt: toIsoString(application.updatedAt as Date | string | undefined) ?? new Date(0).toISOString()
  };
}

export function toCustomerModelRelational(model: Record<string, unknown>): CustomerModel {
  return {
    id: String(model.id),
    siteId: String(model.siteId),
    customerId: String(model.customerId),
    label: String(model.label),
    modelType: model.modelType as CustomerModel["modelType"],
    status: model.status as CustomerModel["status"],
    inputAssetCount: numberFromUnknown(model.inputAssetCount, 0),
    minInputAssets: numberFromUnknown(model.minInputAssets, 0),
    providerModelId: optionalString(model.providerModelId),
    trainingJobId: optionalString(model.trainingJobId),
    failureReason: optionalString(model.failureReason),
    createdAt: toIsoString(model.createdAt as Date | string | undefined) ?? new Date(0).toISOString(),
    updatedAt: toIsoString(model.updatedAt as Date | string | undefined) ?? new Date(0).toISOString()
  };
}

export function toAlbumRelational(album: Record<string, unknown>): Album {
  return {
    id: String(album.id),
    siteId: String(album.siteId),
    customerId: String(album.customerId),
    title: String(album.title),
    sourceJobId: optionalString(album.sourceJobId),
    creativePackId: optionalString(album.creativePackId),
    status: album.status as Album["status"],
    outputCount: numberFromUnknown(album.outputCount, 0),
    coverAssetId: optionalString(album.coverAssetId),
    createdAt: toIsoString(album.createdAt as Date | string | undefined) ?? new Date(0).toISOString(),
    updatedAt: toIsoString(album.updatedAt as Date | string | undefined) ?? new Date(0).toISOString()
  };
}

export async function getModelFields(client: PrismaClient, modelName: string): Promise<Set<string>> {
  const dmmf = (client as unknown as { _runtimeDataModel: { models: Record<string, { fields: Array<{ name: string }> }> } })
    ._runtimeDataModel;
  const model = dmmf.models[modelName];
  return new Set(model?.fields.map((field) => field.name) ?? []);
}

export async function requireModelFields(client: PrismaClient, modelName: string, fields: string[]): Promise<void> {
  const available = await getModelFields(client, modelName);
  const missing = fields.filter((field) => !available.has(field));
  if (missing.length) {
    throw new StoreError(`relational_schema_missing_${modelName}_${missing.join("_")}`, 500);
  }
}

export async function requireDelegate(client: PrismaClient, delegateName: string): Promise<void> {
  if (!(delegateName in client)) {
    throw new StoreError(`relational_schema_missing_${delegateName}`, 500);
  }
}

export function compactObject<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;
}

export function prismaJsonObject(value: Record<string, unknown> | undefined): Prisma.InputJsonObject | undefined {
  return value ? (value as Prisma.InputJsonObject) : undefined;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function numberFromUnknown(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function objectRecord(value: unknown): Record<string, string | number | boolean> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter((entry): entry is [string, string | number | boolean] => {
    return ["string", "number", "boolean"].includes(typeof entry[1]);
  });
  return entries.length ? Object.fromEntries(entries) : undefined;
}

export type PrismaLike = PrismaClient | Prisma.TransactionClient;

export const PLATFORM_DOCUMENT_ID = "platform";

export const RelationalStoreError = StoreError;

export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export const uid = relationalUid;

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function normalizeThemeDraftMeta(value: unknown, fallbackRevision = 1): import("@/lib/types").ThemeDraftMeta {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Partial<import("@/lib/types").ThemeDraftMeta>;
    if (typeof record.revision === "number" && Number.isFinite(record.revision) && typeof record.updatedAt === "string" && typeof record.etag === "string") {
      return {
        revision: record.revision,
        updatedAt: record.updatedAt,
        etag: record.etag
      };
    }
  }
  const revision = Math.max(1, Math.trunc(fallbackRevision || 1));
  return {
    revision,
    updatedAt: "1970-01-01T00:00:00.000Z",
    etag: `W/"${revision}-legacy"`
  };
}

function normalizeThemePageJson(value: unknown): import("@/lib/types").ThemePageJson {
  const page = cloneJson(value ?? {}) as Partial<import("@/lib/types").ThemePageJson> & {
    order?: unknown;
    draftMeta?: unknown;
  };
  const sections = page.sections && typeof page.sections === "object" && !Array.isArray(page.sections)
    ? page.sections as import("@/lib/types").ThemePageJson["sections"]
    : {};
  const rawOrder = Array.isArray(page.sectionsOrder)
    ? page.sectionsOrder
    : Array.isArray(page.order)
      ? page.order
      : Object.keys(sections);
  const sectionsOrder = rawOrder.filter((sectionId): sectionId is string =>
    typeof sectionId === "string" && Boolean(sections[sectionId])
  );
  return {
    ...page,
    pageType: typeof page.pageType === "string" && page.pageType.trim() ? page.pageType : "page",
    version: typeof page.version === "number" && Number.isFinite(page.version) ? page.version : 1,
    sections,
    sectionsOrder
  };
}

export function makeThemeDraftMeta(record: {
  draftJson?: object & { version?: number };
  draftMeta?: import("@/lib/types").ThemeDraftMeta;
}): import("@/lib/types").ThemeDraftMeta {
  const revision = (record.draftMeta?.revision ?? record.draftJson?.version ?? 0) + 1;
  const updatedAt = new Date().toISOString();
  return {
    revision,
    updatedAt,
    etag: `W/"${revision}-${Date.parse(updatedAt).toString(36)}"`
  };
}

export function assertThemeDraftVersion(
  page: Pick<import("@/lib/types").ThemePage, "draftMeta">,
  expected?: { expectedRevision?: number; expectedEtag?: string }
) {
  if (!expected || (expected.expectedRevision === undefined && expected.expectedEtag === undefined)) return;
  if (expected.expectedRevision !== undefined && page.draftMeta?.revision !== expected.expectedRevision) {
    throw new StoreError("theme_draft_conflict", 409);
  }
  if (expected.expectedEtag !== undefined && page.draftMeta?.etag !== expected.expectedEtag) {
    throw new StoreError("theme_draft_conflict", 409);
  }
}

export function toThemePage(record: {
  id: string;
  siteId: string;
  pageType: string;
  slug: string;
  title: string;
  draftJson: unknown;
  publishedJson: unknown;
  draftMeta?: unknown;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}): import("@/lib/types").ThemePage {
  const draftJson = normalizeThemePageJson(record.draftJson) as import("@/lib/types").ThemePageJson & {
    draftMeta?: import("@/lib/types").ThemeDraftMeta;
  };
  const draftMeta = normalizeThemeDraftMeta(draftJson.draftMeta ?? record.draftMeta, draftJson.version ?? 1);
  if (draftMeta) delete draftJson.draftMeta;
  return {
    id: record.id,
    siteId: record.siteId,
    pageType: record.pageType,
    slug: record.slug,
    title: record.title,
    draftJson,
    publishedJson: normalizeThemePageJson(record.publishedJson),
    draftMeta,
    createdAt: toIsoString(record.createdAt),
    updatedAt: toIsoString(record.updatedAt)
  };
}

export function draftJsonWithMeta(page: import("@/lib/types").ThemePage): Prisma.InputJsonValue {
  return cloneJson({
    ...page.draftJson,
    draftMeta: page.draftMeta
  }) as unknown as Prisma.InputJsonValue;
}

export function toThemeSettings(record?: { draftJson: unknown; publishedJson: unknown } | null): import("@/lib/types").Site["themeSettings"] {
  const draftJson = cloneJson(record?.draftJson ?? {}) as import("@/lib/types").ThemeSettings;
  const draftMeta = normalizeThemeDraftMeta(draftJson.draftMeta, 1);
  if (draftMeta) delete draftJson.draftMeta;
  return {
    draftJson,
    publishedJson: cloneJson(record?.publishedJson ?? {}) as import("@/lib/types").ThemeSettings,
    draftMeta
  };
}

export function toStorefrontProfile(record?: {
  id: string;
  siteId: string;
  draftJson: unknown;
  publishedJson?: unknown;
  draftMeta?: unknown;
  createdAt?: Date | string;
  updatedAt?: Date | string;
} | null): import("@/lib/types").StorefrontProfile | undefined {
  if (!record) return undefined;
  const draftJson = cloneJson(record.draftJson ?? {}) as import("@/lib/types").StorefrontProfileJson & {
    draftMeta?: import("@/lib/types").ThemeDraftMeta;
  };
  const draftMeta = normalizeThemeDraftMeta(draftJson.draftMeta ?? record.draftMeta, 1);
  if ("draftMeta" in draftJson) delete draftJson.draftMeta;
  return {
    id: record.id,
    siteId: record.siteId,
    draftJson,
    publishedJson: cloneJson(record.publishedJson ?? record.draftJson ?? {}) as import("@/lib/types").StorefrontProfileJson,
    draftMeta,
    createdAt: toIsoString(record.createdAt),
    updatedAt: toIsoString(record.updatedAt)
  };
}

export function themeSettingsDraftJsonWithMeta(settings: import("@/lib/types").Site["themeSettings"]): Prisma.InputJsonValue {
  return cloneJson({
    ...settings.draftJson,
    draftMeta: settings.draftMeta
  }) as unknown as Prisma.InputJsonValue;
}

export function toSite(record: {
  id: string;
  name: string;
  slug: string;
  status: string;
  timezone: string;
  currency: string;
  signupCreditGrant?: number | null;
  branding: unknown;
  domains?: Array<{ domain: string; isPrimary: boolean }>;
  pages?: Array<Parameters<typeof toThemePage>[0]>;
  settings?: { draftJson: unknown; publishedJson: unknown } | null;
  storefrontProfile?: Parameters<typeof toStorefrontProfile>[0];
  currentPublishedState?: Parameters<typeof toSitePublishedState>[0] | null;
  publications?: Array<Parameters<typeof toThemePublication>[0]>;
  activePublication?: { publication: Parameters<typeof toThemePublication>[0] } | null;
  mediaAssets?: Array<Parameters<typeof toMediaAsset>[0]>;
  connect?: { stripeAccountId: string; onboardingStatus: string; chargesEnabled: boolean; payoutsEnabled: boolean } | null;
}): import("@/lib/types").Site {
  const primaryDomain = record.domains?.find((domain) => domain.isPrimary)?.domain ?? record.domains?.[0]?.domain ?? "";
  return {
    id: record.id,
    name: record.name,
    slug: record.slug,
    status: record.status as import("@/lib/types").Site["status"],
    primaryDomain,
    currency: record.currency,
    timezone: record.timezone,
    signupCreditGrant: Math.max(0, Math.trunc(Number(record.signupCreditGrant ?? 0))),
    branding: cloneJson(record.branding) as import("@/lib/types").Site["branding"],
    connect: {
      stripeAccountId: record.connect?.stripeAccountId ?? `acct_pending_${record.slug}`,
      status: (record.connect?.onboardingStatus ?? "pending") as import("@/lib/types").Site["connect"]["status"],
      chargesEnabled: Boolean(record.connect?.chargesEnabled),
      payoutsEnabled: Boolean(record.connect?.payoutsEnabled)
    },
    themeSettings: toThemeSettings(record.settings),
    storefrontProfile: toStorefrontProfile(record.storefrontProfile),
    currentPublishedState: record.currentPublishedState
      ? toSitePublishedState(record.currentPublishedState)
      : undefined,
    activePublication: record.activePublication?.publication
      ? toThemePublication(record.activePublication.publication)
      : undefined,
    latestPublication: record.activePublication?.publication
      ? toThemePublication(record.activePublication.publication)
      : undefined,
    pages: (record.pages ?? []).map(toThemePage),
    mediaAssets: (record.mediaAssets ?? []).map(toMediaAsset)
  };
}

export function toSitePublishedState(record: {
  siteId: string;
  payload: unknown;
  contentHash: string;
  revision: string;
  publishedAt: Date | string;
  publishedBy: string;
}): import("@/lib/types").SitePublishedState {
  return {
    siteId: record.siteId,
    payload: cloneJson(record.payload) as import("@/lib/types").SitePublishedState["payload"],
    contentHash: record.contentHash,
    revision: record.revision,
    publishedAt: toIsoString(record.publishedAt) ?? new Date().toISOString(),
    publishedBy: record.publishedBy
  };
}

export function toSiteDomain(record: {
  id: string;
  siteId: string;
  domain: string;
  isPrimary: boolean;
  status: string;
  allowedAiProviderIds?: string[] | null;
  createdAt?: Date | string;
}): import("@/lib/types").SiteDomain {
  return {
    id: record.id,
    siteId: record.siteId,
    domain: record.domain,
    isPrimary: record.isPrimary,
    status: record.status as import("@/lib/types").SiteDomain["status"],
    allowedAiProviderIds: record.allowedAiProviderIds ?? [],
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString()
  };
}

export function toSiteAdmin(record: {
  id: string;
  siteId: string;
  email: string;
  displayName: string;
  role: string;
  createdAt?: Date | string;
}): import("@/lib/types").SiteAdmin {
  return {
    id: record.id,
    siteId: record.siteId,
    email: record.email,
    displayName: record.displayName,
    role: record.role as import("@/lib/types").SiteAdmin["role"],
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString()
  };
}

export function toCreativePack(record: {
  id: string;
  siteId: string;
  categoryId?: string | null;
  name: string;
  headline: string;
  description: string;
  prompt?: string | null;
  category: string;
  aiAppSlug: string;
  status: string;
  creditCost: number;
  outputCount: number;
  trainingRequired: boolean;
  generationCount: number;
  conversionRate: number;
  imageUrl?: string | null;
  galleryImages?: unknown;
  galleryImageAlts?: unknown;
  categoryRecord?: {
    id: string;
    siteId: string;
    parentId?: string | null;
    parent?: {
      id: string;
      siteId: string;
      parentId?: string | null;
      slug: string;
      label: string;
      description?: string | null;
      heroTitle?: string | null;
      heroSubtitle?: string | null;
      icon?: string | null;
      imageUrl?: string | null;
      sortOrder: number;
      status: string;
      createdAt?: Date | string;
    } | null;
    slug: string;
    label: string;
    description?: string | null;
    heroTitle?: string | null;
    heroSubtitle?: string | null;
    imageUrl?: string | null;
    sortOrder: number;
    status: string;
    createdAt?: Date | string;
  } | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}): CreativePack {
  const galleryMedia = Array.isArray(record.galleryImages)
    ? storefrontGalleryMediaPairs(record.galleryImages, record.galleryImageAlts, 24)
    : undefined;
  return {
    id: record.id,
    siteId: record.siteId,
    categoryId: record.categoryId ?? undefined,
    name: record.name,
    headline: record.headline,
    description: record.description,
    prompt: record.prompt ?? undefined,
    category: record.category,
    aiAppSlug: record.aiAppSlug,
    status: record.status as CreativePack["status"],
    creditCost: record.creditCost,
    outputCount: record.outputCount,
    trainingRequired: record.trainingRequired,
    generationCount: record.generationCount,
    conversionRate: record.conversionRate,
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(record.updatedAt),
    imageUrl: record.imageUrl ?? undefined,
    galleryImages: galleryMedia?.galleryImages,
    galleryImageAlts: galleryMedia?.galleryImageAlts,
    categoryRecord: record.categoryRecord ? toCreativePackCategory(record.categoryRecord) : undefined
  };
}

export function toCreativePackCategory(record: {
  id: string;
  siteId: string;
  parentId?: string | null;
  parent?: {
    id: string;
    siteId: string;
    parentId?: string | null;
    slug: string;
    label: string;
    description?: string | null;
    heroTitle?: string | null;
    heroSubtitle?: string | null;
    imageUrl?: string | null;
    sortOrder: number;
    status: string;
    createdAt?: Date | string;
  } | null;
  slug: string;
  label: string;
  description?: string | null;
  heroTitle?: string | null;
  heroSubtitle?: string | null;
  icon?: string | null;
  imageUrl?: string | null;
  sortOrder: number;
  status: string;
  createdAt?: Date | string;
}): CreativePackCategory {
  return {
    id: record.id,
    siteId: record.siteId,
    parentId: record.parentId ?? undefined,
    parent: record.parent ? toCreativePackCategory(record.parent) : undefined,
    slug: record.slug,
    label: record.label,
    description: record.description ?? undefined,
    heroTitle: record.heroTitle ?? undefined,
    heroSubtitle: record.heroSubtitle ?? undefined,
    icon: record.icon ?? undefined,
    iconName: record.icon ?? undefined,
    imageUrl: record.imageUrl ?? undefined,
    sortOrder: record.sortOrder,
    status: record.status as CreativePackCategory["status"],
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString()
  };
}

export function toVideoThemeCategory(record: {
  id: string;
  siteId: string;
  parentId?: string | null;
  parent?: Parameters<typeof toVideoThemeCategory>[0] | null;
  children?: Parameters<typeof toVideoThemeCategory>[0][];
  slug: string;
  label: string;
  description?: string | null;
  icon?: string | null;
  accentColor?: string | null;
  imageUrl?: string | null;
  sortOrder: number;
  status: string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}): VideoThemeCategory {
  return {
    id: record.id,
    siteId: record.siteId,
    parentId: record.parentId ?? undefined,
    parent: record.parent ? toVideoThemeCategory({ ...record.parent, parent: undefined, children: undefined }) : undefined,
    children: Array.isArray(record.children)
      ? record.children.map((child) => toVideoThemeCategory({ ...child, parent: undefined, children: undefined }))
      : undefined,
    slug: record.slug,
    label: record.label,
    description: record.description ?? undefined,
    icon: record.icon ?? undefined,
    accentColor: record.accentColor ?? undefined,
    imageUrl: record.imageUrl ?? undefined,
    sortOrder: record.sortOrder,
    status: record.status as VideoThemeCategory["status"],
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(record.updatedAt)
  };
}

export function toVideoTheme(record: {
  id: string;
  siteId: string;
  categoryId?: string | null;
  category?: Parameters<typeof toVideoThemeCategory>[0] | null;
  slug: string;
  name: string;
  headline: string;
  description: string;
  prompt: string;
  status: string;
  creditCost: number;
  modelPricing?: unknown;
  durationSeconds: number;
  maxFrames: number;
  sortOrder: number;
  providerModelFamilies?: unknown;
  textToVideoProviderModelFamilies?: unknown;
  imageToVideoProviderModelFamilies?: unknown;
  generationCount: number;
  imageUrl?: string | null;
  galleryImages?: unknown;
  examples?: Array<Parameters<typeof toVideoThemeExample>[0]>;
  createdAt?: Date | string;
}): VideoTheme {
  return {
    id: record.id,
    siteId: record.siteId,
    categoryId: record.categoryId ?? undefined,
    category: record.category ? toVideoThemeCategory(record.category) : undefined,
    slug: record.slug,
    name: record.name,
    headline: record.headline,
    description: record.description,
    prompt: record.prompt,
    status: record.status as VideoTheme["status"],
    creditCost: record.creditCost,
    modelPricing: normalizeVideoModelPricing(record.modelPricing, record.creditCost),
    durationSeconds: record.durationSeconds,
    maxFrames: normalizeVideoFrameLimit(record.maxFrames),
    sortOrder: record.sortOrder,
    providerModelFamilies: Array.isArray(record.providerModelFamilies)
      ? record.providerModelFamilies.filter((item): item is "grok" | "gemini" => item === "grok" || item === "gemini")
      : undefined,
    textToVideoProviderModelFamilies: Array.isArray(record.textToVideoProviderModelFamilies)
      ? record.textToVideoProviderModelFamilies.filter((item): item is "grok" | "gemini" => item === "grok" || item === "gemini")
      : undefined,
    imageToVideoProviderModelFamilies: Array.isArray(record.imageToVideoProviderModelFamilies)
      ? record.imageToVideoProviderModelFamilies.filter((item): item is "grok" | "gemini" => item === "grok" || item === "gemini")
      : undefined,
    generationCount: record.generationCount,
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString(),
    imageUrl: record.imageUrl ?? undefined,
    galleryImages: Array.isArray(record.galleryImages)
      ? record.galleryImages.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : undefined,
    examples: Array.isArray(record.examples) ? record.examples.map(toVideoThemeExample) : undefined
  };
}

export function toVideoThemeExample(record: {
  id: string;
  siteId: string;
  themeId: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  galleryImages?: unknown;
  prompt: string;
  status: string;
  sortOrder: number;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}): VideoThemeExample {
  return {
    id: record.id,
    siteId: record.siteId,
    themeId: record.themeId,
    name: record.name,
    description: record.description ?? undefined,
    imageUrl: record.imageUrl ?? undefined,
    galleryImages: Array.isArray(record.galleryImages)
      ? record.galleryImages.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : undefined,
    prompt: record.prompt,
    status: record.status as VideoThemeExample["status"],
    sortOrder: record.sortOrder,
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(record.updatedAt)
  };
}

export function toToolCategory(record: {
  id: string;
  siteId: string;
  parentId?: string | null;
  parent?: {
    id: string;
    siteId: string;
    parentId?: string | null;
    slug: string;
    label: string;
    description?: string | null;
    icon?: string | null;
    sortOrder: number;
    status: string;
    createdAt?: Date | string;
  } | null;
  slug: string;
  label: string;
  description?: string | null;
  icon?: string | null;
  sortOrder: number;
  status: string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}): ToolCategory {
  return {
    id: record.id,
    siteId: record.siteId,
    parentId: record.parentId ?? undefined,
    parent: record.parent ? toToolCategory(record.parent) : undefined,
    slug: record.slug,
    label: record.label,
    description: record.description ?? undefined,
    icon: record.icon ?? undefined,
    iconName: record.icon ?? undefined,
    sortOrder: record.sortOrder,
    status: record.status as ToolCategory["status"],
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(record.updatedAt)
  };
}

export function toToolMenuItem(record: {
  id: string;
  siteId: string;
  categoryId?: string | null;
  category?: Parameters<typeof toToolCategory>[0] | null;
  slug: string;
  title: string;
  description?: string | null;
  badge?: string | null;
  icon?: string | null;
  imageUrl?: string | null;
  href: string;
  detailJson?: unknown;
  sortOrder: number;
  status: string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}): ToolMenuItem {
  return {
    id: record.id,
    siteId: record.siteId,
    categoryId: record.categoryId ?? undefined,
    category: record.category ? toToolCategory(record.category) : undefined,
    slug: record.slug,
    title: record.title,
    description: record.description ?? undefined,
    badge: record.badge ?? undefined,
    icon: record.icon ?? undefined,
    imageUrl: record.imageUrl ?? undefined,
    href: record.href,
    detailJson: jsonObject<ToolMenuItem["detailJson"]>(record.detailJson as Prisma.JsonValue | null | undefined),
    sortOrder: record.sortOrder,
    status: record.status as ToolMenuItem["status"],
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(record.updatedAt)
  };
}

export function toMediaAsset(record: {
  id: string;
  siteId: string;
  label: string;
  storageKey: string;
  mimeType: string;
  usageType?: string;
  usage?: string;
  sourceType?: string | null;
  previewUrl?: string | null;
  originUrl?: string | null;
  altText?: string | null;
  notes?: string | null;
  createdAt: Date | string;
}): import("@/lib/types").MediaAsset {
  return {
    id: record.id,
    siteId: record.siteId,
    label: record.label,
    storageKey: record.storageKey,
    mimeType: record.mimeType,
    usage: (record.usageType ?? record.usage ?? "theme") as import("@/lib/types").MediaAsset["usage"],
    sourceType: (record.sourceType ?? "manual") as import("@/lib/types").MediaAsset["sourceType"],
    previewUrl: record.previewUrl ?? undefined,
    originUrl: record.originUrl ?? undefined,
    altText: record.altText ?? undefined,
    notes: record.notes ?? undefined,
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString()
  };
}

export function toSiteAiApp(record: {
  id: string;
  siteId: string;
  enabled: boolean;
  creditCost: number;
  routeKey: string;
  workflowConfig?: unknown;
  providerConfig?: unknown;
  aiApp: {
    id: string;
    slug: string;
    name: string;
    description: string;
    appType: string;
    parameterSchema: unknown;
  };
}): import("@/lib/types").SiteAiApp {
  return {
    id: record.id,
    siteId: record.siteId,
    enabled: record.enabled,
    creditCost: record.creditCost,
    routeKey: record.routeKey,
    workflowConfig: jsonObject<import("@/lib/types").SiteAiApp["workflowConfig"]>(record.workflowConfig as Prisma.JsonValue | null | undefined),
    providerConfig: jsonObject<import("@/lib/types").SiteAiApp["providerConfig"]>(record.providerConfig as Prisma.JsonValue | null | undefined),
    aiApp: {
      id: record.aiApp.id,
      slug: record.aiApp.slug,
      name: record.aiApp.name,
      description: record.aiApp.description,
      appType: record.aiApp.appType as import("@/lib/types").AiApp["appType"],
      parameterSchema: Array.isArray(record.aiApp.parameterSchema)
        ? (cloneJson(record.aiApp.parameterSchema) as import("@/lib/types").AiApp["parameterSchema"])
        : []
    }
  };
}

export function toThemePublication(record: {
  id: string;
  siteId: string;
  version: number;
  snapshot: unknown;
  pageCount?: number | null;
  sectionCount?: number | null;
  snapshotBytes?: number | null;
  scope?: unknown;
  manifestHash?: string | null;
  factsRevision?: string | null;
  publishedBy: string;
  publishedAt: Date | string;
}): import("@/lib/types").ThemePublication {
  const snapshot = cloneJson(record.snapshot) as import("@/lib/types").ThemePublication["snapshot"];
  const pageCount = record.pageCount ?? snapshot.pages.length;
  const sectionCount =
    record.sectionCount ??
    snapshot.pages.reduce((sum, page) => sum + (page.publishedJson.sectionsOrder?.length ?? 0), 0);
  const snapshotBytes = record.snapshotBytes ?? Buffer.byteLength(JSON.stringify(snapshot), "utf8");
  return {
    id: record.id,
    siteId: record.siteId,
    version: record.version,
    snapshot,
    pageCount,
    sectionCount,
    snapshotBytes,
    scope: record.scope && typeof record.scope === "object"
      ? cloneJson(record.scope) as import("@/lib/types").ThemePublication["scope"]
      : undefined,
    manifestHash: record.manifestHash ?? undefined,
    factsRevision: record.factsRevision ?? undefined,
    publishedBy: record.publishedBy,
    publishedAt: toIsoString(record.publishedAt) ?? new Date().toISOString()
  };
}

export function toSiteTheme(record: {
  id: string;
  siteId: string;
  name: string;
  themeId: string;
  themeKey: string;
  status: string;
  templates: unknown;
  settings: unknown;
  source: string;
  createdBy: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}): import("@/lib/types").SiteTheme {
  return {
    id: record.id,
    siteId: record.siteId,
    name: record.name,
    themeId: record.themeId,
    themeKey: record.themeKey,
    status: record.status as import("@/lib/types").SiteTheme["status"],
    templates: cloneJson(record.templates),
    settings: cloneJson(record.settings),
    source: record.source as import("@/lib/types").SiteTheme["source"],
    createdBy: record.createdBy,
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(record.updatedAt) ?? new Date().toISOString()
  };
}

export function toThemeCopy(record: {
  id: string;
  siteId: string;
  name: string;
  themeKey: string;
  source: string;
  templates: unknown;
  settings: unknown;
  createdBy: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}): import("@/lib/types").ThemeCopy {
  return {
    id: record.id,
    siteId: record.siteId,
    name: record.name,
    themeKey: record.themeKey,
    source: record.source as import("@/lib/types").ThemeCopy["source"],
    templates: cloneJson(record.templates),
    settings: cloneJson(record.settings),
    createdBy: record.createdBy,
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(record.updatedAt) ?? new Date().toISOString()
  };
}

export function toGatewayGroup(record: {
  id: string;
  siteId: string;
  name: string;
  status: string;
  modelAllowlist: string[];
  monthlyQuota: number;
  usedQuota: number;
  retryStatusCodes: number[];
  rateLimitPerMinute: number;
  accountPoolMode: string;
  unavailableReason?: string | null;
}): import("@/lib/types").AiGatewayGroup {
  return {
    id: record.id,
    siteId: record.siteId,
    name: record.name,
    status: record.status as import("@/lib/types").AiGatewayGroup["status"],
    modelAllowlist: record.modelAllowlist,
    monthlyQuota: record.monthlyQuota,
    usedQuota: record.usedQuota,
    retryStatusCodes: record.retryStatusCodes,
    rateLimitPerMinute: record.rateLimitPerMinute,
    accountPoolMode: record.accountPoolMode as import("@/lib/types").AiGatewayGroup["accountPoolMode"],
    unavailableReason: record.unavailableReason ?? undefined
  };
}

export function toPlatformEmailSettings(record: {
  provider: string;
  apiKey?: string | null;
  fromEmail?: string | null;
  replyTo?: string | null;
  updatedBy?: string | null;
  updatedAt: Date | string;
}): import("@/lib/types").PlatformEmailSettings {
  return {
    provider: "resend",
    apiKey: record.apiKey ?? undefined,
    fromEmail: record.fromEmail ?? undefined,
    replyTo: record.replyTo ?? undefined,
    updatedAt: toIsoString(record.updatedAt),
    updatedBy: record.updatedBy ?? undefined
  };
}

export function toPlatformEmailConfig(record: {
  id: string;
  label: string;
  provider: string;
  apiKey?: string | null;
  fromEmail?: string | null;
  replyTo?: string | null;
  isDefault: boolean;
  updatedBy?: string | null;
  updatedAt: Date | string;
}): import("@/lib/types").PlatformEmailConfig {
  return {
    id: record.id,
    label: record.label,
    provider: "resend",
    apiKey: record.apiKey ?? undefined,
    fromEmail: record.fromEmail ?? undefined,
    replyTo: record.replyTo ?? undefined,
    isDefault: record.isDefault,
    updatedAt: toIsoString(record.updatedAt),
    updatedBy: record.updatedBy ?? undefined
  };
}

export function toSiteEmailConfigAssignment(record: {
  siteId: string;
  configId: string;
  updatedBy?: string | null;
  updatedAt: Date | string;
}): import("@/lib/types").SiteEmailConfigAssignment {
  return {
    siteId: record.siteId,
    configId: record.configId,
    updatedAt: toIsoString(record.updatedAt),
    updatedBy: record.updatedBy ?? undefined
  };
}

export function toPlatformCloudflareAccount(record: {
  id: string;
  label: string;
  email: string;
  accountId: string;
  apiToken: string;
  createdAt: Date | string;
  updatedAt?: Date | string;
  updatedBy?: string | null;
}): import("@/lib/types").PlatformCloudflareAccount {
  return {
    id: record.id,
    label: record.label,
    email: record.email,
    accountId: record.accountId,
    apiToken: record.apiToken,
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(record.updatedAt),
    updatedBy: record.updatedBy ?? undefined
  };
}

/** 读取模型通道的维度价格矩阵，非法项直接丢弃。 */
function readPriceMatrix(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const matrix: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const trimmed = key.trim();
    if (!trimmed) continue;
    const parsed = typeof raw === "number" || typeof raw === "string" ? Number(raw) : Number.NaN;
    if (!Number.isFinite(parsed) || parsed < 0) continue;
    matrix[trimmed] = Math.trunc(parsed);
  }
  return matrix;
}

/** Optional positive whole-second bound (duration windows); null/0 → undefined. */
function optionalPositiveSeconds(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const numeric = Number(value);
  return Number.isSafeInteger(numeric) && numeric > 0 ? numeric : undefined;
}

export function toPlatformAiProvider(record: {
  id: string;
  label: string;
  aiUrl: string;
  apiKey?: string | null;
  modelType: string;
  providerType?: string | null;
  priority: number;
  preferred: boolean;
  enabled?: boolean | null;
  supportsGenerationN?: boolean | null;
  supportsEditN?: boolean | null;
  maxImagesPerRequest?: number | null;
  maxVideoInputs?: number | null;
  maxAudioInputs?: number | null;
  imageAspectRatio?: string | null;
  imageResolution?: string | null;
  imageQuality?: string | null;
  imageOutputFormat?: string | null;
  apiProtocol?: string | null;
  videoModelFamily?: string | null;
  videoDurations?: number[] | null;
  videoAspectRatios?: string[] | null;
  videoResolutions?: string[] | null;
  imageResolutions?: string[] | null;
  imageQualities?: string[] | null;
  imageAspectRatios?: string[] | null;
  videoNativeSpeech?: boolean | null;
  relayId?: string | null;
  upstreamModelId?: string | null;
  syncState?: string | null;
  priceEnabled?: boolean | null;
  priceCredits?: number | null;
  priceVideoDurations?: unknown;
  priceVideoResolutions?: unknown;
  priceImageQualities?: unknown;
  priceImageResolutions?: unknown;
  priceImageInput?: number | null;
  priceVideoInput?: number | null;
  priceVideoInputPerSecond?: number | null;
  priceAudioInput?: number | null;
  priceAudioInputPerSecond?: number | null;
  billingMode?: string | null;
  billingExpr?: string | null;
  upstreamPricingSyncedAt?: Date | string | null;
  minDuration?: number | null;
  maxDuration?: number | null;
  groupId?: string | null;
  variantLabel?: string | null;
  isDefaultVariant?: boolean | null;
  familyOverride?: boolean | null;
  healthState?: string | null;
  consecutiveFailures?: number | null;
  cooldownUntil?: Date | string | null;
  lastProbeAt?: Date | string | null;
  lastProbeError?: string | null;
  priceReviewedAt?: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  updatedBy?: string | null;
}): import("@/lib/types").PlatformAiProvider {
  const maxImagesPerRequest = Number(record.maxImagesPerRequest);
  const videoDurations = normalizeAiProviderVideoDurations(record.videoDurations);
  const videoAspectRatios = normalizeAiProviderVideoAspectRatios(record.videoAspectRatios);
  const videoResolutions = normalizeAiProviderVideoResolutions(record.videoResolutions);
  const imageResolutions = normalizeRelayStringList(record.imageResolutions);
  const imageQualities = normalizeRelayStringList(record.imageQualities);
  const imageAspectRatios = normalizeRelayStringList(record.imageAspectRatios);
  return {
    id: record.id,
    label: record.label,
    aiUrl: record.aiUrl,
    apiKey: record.apiKey ?? undefined,
    modelType: record.modelType,
    providerType: normalizePlatformAiProviderType(record.providerType, inferPlatformAiProviderType(record)),
    priority: record.priority,
    preferred: record.preferred,
    enabled: record.enabled ?? true,
    supportsGenerationN: Boolean(record.supportsGenerationN),
    supportsEditN: Boolean(record.supportsEditN),
    maxImagesPerRequest: Number.isFinite(maxImagesPerRequest) ? Math.max(1, Math.min(Math.trunc(maxImagesPerRequest), 20)) : 1,
    maxVideoInputs: normalizeAiProviderReferenceLimit(record.maxVideoInputs, 1),
    maxAudioInputs: normalizeAiProviderReferenceLimit(record.maxAudioInputs, 1),
    imageAspectRatio: normalizeImageProviderAspectRatio(record.imageAspectRatio),
    imageResolution: normalizeImageProviderResolution(record.imageResolution),
    imageQuality: normalizeImageProviderQuality(record.imageQuality),
    imageOutputFormat: normalizeImageProviderOutputFormat(record.imageOutputFormat),
    apiProtocol: normalizeAiProviderProtocol(record.apiProtocol),
    videoModelFamily: record.videoModelFamily === "grok" || record.videoModelFamily === "gemini" ? record.videoModelFamily : "auto",
    videoDurations,
    videoAspectRatios,
    videoResolutions,
    imageResolutions,
    imageQualities,
    imageAspectRatios,
    videoNativeSpeech: record.videoNativeSpeech ?? null,
    relayId: record.relayId ?? undefined,
    upstreamModelId: record.upstreamModelId ?? undefined,
    syncState: record.syncState === "synced" || record.syncState === "upstream_removed" ? record.syncState : "manual",
    priceEnabled: Boolean(record.priceEnabled),
    priceCredits: Number.isFinite(Number(record.priceCredits)) ? Math.max(0, Math.trunc(Number(record.priceCredits))) : 0,
    priceVideoDurations: readPriceMatrix(record.priceVideoDurations),
    priceVideoResolutions: readPriceMatrix(record.priceVideoResolutions),
    priceImageQualities: readPriceMatrix(record.priceImageQualities),
    priceImageResolutions: readPriceMatrix(record.priceImageResolutions),
    priceImageInput: Number.isFinite(Number(record.priceImageInput)) ? Math.max(0, Math.trunc(Number(record.priceImageInput))) : 0,
    priceVideoInput: Number.isFinite(Number(record.priceVideoInput)) ? Math.max(0, Math.trunc(Number(record.priceVideoInput))) : 0,
    priceVideoInputPerSecond: Number.isFinite(Number(record.priceVideoInputPerSecond)) ? Math.max(0, Math.trunc(Number(record.priceVideoInputPerSecond))) : 0,
    priceAudioInput: Number.isFinite(Number(record.priceAudioInput)) ? Math.max(0, Math.trunc(Number(record.priceAudioInput))) : 0,
    priceAudioInputPerSecond: Number.isFinite(Number(record.priceAudioInputPerSecond)) ? Math.max(0, Math.trunc(Number(record.priceAudioInputPerSecond))) : 0,
    billingMode: record.billingMode === "per_second" ? "per_second" : "per_request",
    billingExpr: record.billingExpr ?? undefined,
    upstreamPricingSyncedAt: toIsoString(record.upstreamPricingSyncedAt) ?? undefined,
    minDuration: optionalPositiveSeconds(record.minDuration),
    maxDuration: optionalPositiveSeconds(record.maxDuration),
    groupId: record.groupId ?? undefined,
    variantLabel: record.variantLabel ?? undefined,
    isDefaultVariant: Boolean(record.isDefaultVariant),
    familyOverride: Boolean(record.familyOverride),
    healthState: record.healthState === "healthy" || record.healthState === "degraded" || record.healthState === "down" ? record.healthState : "unknown",
    consecutiveFailures: Number.isFinite(Number(record.consecutiveFailures)) ? Math.max(0, Math.trunc(Number(record.consecutiveFailures))) : 0,
    cooldownUntil: toIsoString(record.cooldownUntil) ?? undefined,
    lastProbeAt: toIsoString(record.lastProbeAt) ?? undefined,
    lastProbeError: record.lastProbeError ?? undefined,
    priceReviewedAt: toIsoString(record.priceReviewedAt) ?? undefined,
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(record.updatedAt) ?? new Date().toISOString(),
    updatedBy: record.updatedBy ?? undefined
  };
}

export async function getPlatformDocumentState(db: PrismaLike): Promise<Partial<import("@/lib/types").PlatformState>> {
  const document = await db.platformStateDocument.findUnique({ where: { id: PLATFORM_DOCUMENT_ID } });
  return cloneJson((document?.state ?? {}) as Partial<import("@/lib/types").PlatformState>);
}

export async function updatePlatformDocumentState<T>(
  db: PrismaLike,
  mutator: (state: Partial<import("@/lib/types").PlatformState>) => T
): Promise<T> {
  const state = await getPlatformDocumentState(db);
  const result = mutator(state);
  await db.platformStateDocument.upsert({
    where: { id: PLATFORM_DOCUMENT_ID },
    create: { id: PLATFORM_DOCUMENT_ID, state: state as unknown as Prisma.InputJsonValue },
    update: { state: state as unknown as Prisma.InputJsonValue }
  });
  return result;
}

export async function addAuditLogRelational(
  db: PrismaLike,
  entry: Omit<import("@/lib/types").AuditLogEntry, "id" | "createdAt"> & { id?: string; createdAt?: string },
  options: { syncPlatformState?: boolean } = {}
) {
  const createdAt = entry.createdAt ? new Date(entry.createdAt) : new Date();
  const id = entry.id ?? relationalUid("audit");
  const auditDelegate = "auditLog" in db ? db.auditLog : (db as unknown as { adminAuditLog: Prisma.TransactionClient["auditLog"] }).adminAuditLog;
  await auditDelegate.create({
    data: {
      id,
      siteId: entry.siteId,
      actorType: entry.actorType,
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      metadata: (entry.metadata ?? {}) as unknown as Prisma.InputJsonValue,
      createdAt
    }
  });
  if (options.syncPlatformState === false) return;
  await updatePlatformDocumentState(db, (state) => {
    state.auditLogs ??= [];
    state.auditLogs.unshift({
      id,
      siteId: entry.siteId,
      actorType: entry.actorType,
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      createdAt: createdAt.toISOString(),
      metadata: entry.metadata
    });
  });
}

/** Public model family row. Capabilities and prices stay on the channels. */
export function toPlatformAiModelGroup(record: {
  id: string;
  providerType?: string | null;
  key: string;
  displayName: string;
  vendor?: string | null;
  logo?: string | null;
  subtitle?: string | null;
  sortOrder: number;
  enabled?: boolean | null;
  defaultAspect?: string | null;
  defaultDuration?: number | null;
  defaultResolution?: string | null;
  priceMode?: string | null;
  priceMarkupPct?: number | null;
  priceCredits?: number | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}): import("@/lib/types").PlatformAiModelGroup {
  return {
    id: record.id,
    providerType: normalizePlatformAiProviderType(
      record.providerType,
      record.providerType === "image" ? "image" : record.providerType === "text" ? "text" : record.providerType === "audio" ? "audio" : "video"
    ),
    key: record.key,
    displayName: record.displayName,
    vendor: record.vendor ?? undefined,
    logo: record.logo ?? undefined,
    subtitle: record.subtitle ?? undefined,
    sortOrder: Number.isFinite(Number(record.sortOrder)) ? Math.trunc(Number(record.sortOrder)) : 100,
    enabled: record.enabled ?? true,
    defaultAspect: record.defaultAspect ?? undefined,
    defaultDuration: Number.isFinite(Number(record.defaultDuration)) ? Math.trunc(Number(record.defaultDuration)) : undefined,
    defaultResolution: record.defaultResolution ?? undefined,
    priceMode: record.priceMode === "markup" || record.priceMode === "fixed" ? record.priceMode : "inherit",
    priceMarkupPct: Number.isFinite(Number(record.priceMarkupPct)) ? Math.max(0, Math.trunc(Number(record.priceMarkupPct))) : 0,
    priceCredits: Number.isFinite(Number(record.priceCredits)) ? Math.max(0, Math.trunc(Number(record.priceCredits))) : undefined,
    createdAt: toIsoString(record.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(record.updatedAt) ?? new Date().toISOString()
  };
}
