import "server-only";
import { prisma } from "@/lib/prisma";
import { providerCreditsForRequest } from "@/lib/ai-provider-billing";
import { getCachedChannelStats, getCachedProviderSelectionStrategy, sortProvidersForSelection } from "@/lib/provider-selection-strategy";
import type { PlatformAiProvider } from "@/lib/types";
import { WORKSPACE_ASPECTS } from "./catalogs";
import type { VideoAspect, WorkspaceImageModelFamily } from "./types";

/**
 * Image model catalogue + channel resolver.
 *
 * The AI Image composer used to hide the channel: the quote and the charge
 * both auto-selected one image connection. This module gives the customer the
 * same family picker the video tab has, built from the relational tables only
 * (`PlatformAiModelGroup` where `providerType = "image"` plus its channels).
 *
 * Two rules keep the customer honest:
 *
 * 1. The composer only supports whole-image generation from at least one
 *    reference photo, so a family advertises `needsReference` and the maximum
 *    number of reference photos a channel accepts.
 * 2. The catalogue's usable-channel predicate and the quote resolver are the
 *    same function, so a family shown as available is a family that can
 *    actually be quoted and dispatched.
 */

/** Ratios the AI Image composer sells; the resolver never invents others. */
export const IMAGE_MODEL_ASPECTS: VideoAspect[] = [...WORKSPACE_ASPECTS];

/** The composer and the image task both cap one request at four references. */
export const IMAGE_MODEL_REFERENCE_CAP = 4;

/**
 * A channel whose model id spells "video" is a video renderer the relay filed
 * under the image provider type; it can never answer an image request, so it
 * must not appear as an image model.
 */
export function isImageGenerationModel(modelType: unknown): boolean {
  if (typeof modelType !== "string" || !modelType.trim()) return false;
  return !/(^|[-_])video($|[-_])/i.test(modelType.trim());
}

function isCoolingDown(provider: PlatformAiProvider, now: number): boolean {
  if (provider.healthState !== "down" && provider.healthState !== "degraded") return false;
  if (!provider.cooldownUntil) return true;
  const until = new Date(provider.cooldownUntil).getTime();
  return Number.isFinite(until) ? until > now : true;
}

/**
 * A channel is pinned to a single output ratio when `imageAspectRatio` is not
 * `auto`; such a channel cannot serve a different requested ratio.
 */
export function imageChannelSupportsAspect(provider: PlatformAiProvider, aspect: string | null | undefined): boolean {
  const ratio = String(provider.imageAspectRatio ?? "auto").trim().toLowerCase();
  if (!ratio || ratio === "auto") return true;
  if (!aspect) return true;
  return ratio === String(aspect).trim().toLowerCase();
}

/** Why a channel in this family cannot serve a request right now. */
export function imageChannelUnavailableReason(provider: PlatformAiProvider, now = Date.now()): string {
  if (!isImageGenerationModel(provider.modelType)) return "workspace_image_model_unavailable";
  if (!provider.enabled) return "workspace_image_model_disabled";
  if (!provider.apiKey?.trim()) return "workspace_image_model_credentials_missing";
  if (!provider.aiUrl?.trim()) return "workspace_image_model_endpoint_missing";
  if (isCoolingDown(provider, now)) return "workspace_provider_cooling_down";
  return "workspace_image_model_unavailable";
}

function tierKey(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, "").toLowerCase();
}

/**
 * Does the channel publish this output resolution? A channel that publishes no
 * list only renders its single configured `imageResolution`.
 */
export function imageChannelSupportsResolution(provider: PlatformAiProvider, resolution: string | null | undefined): boolean {
  const requested = tierKey(resolution);
  if (!requested) return true;
  const published = (provider.imageResolutions ?? []).map(tierKey).filter(Boolean);
  return published.length ? published.includes(requested) : tierKey(provider.imageResolution) === requested;
}

/** Same contract for the quality tier. */
export function imageChannelSupportsQuality(provider: PlatformAiProvider, quality: string | null | undefined): boolean {
  const requested = tierKey(quality);
  if (!requested) return true;
  const published = (provider.imageQualities ?? []).map(tierKey).filter(Boolean);
  return published.length ? published.includes(requested) : tierKey(provider.imageQuality || "low") === requested;
}

/** The single "this channel may run an image right now" predicate. */
export function isUsableImageChannel(provider: PlatformAiProvider, now = Date.now()): boolean {
  return Boolean(provider.enabled)
    && Boolean(provider.apiKey?.trim())
    && Boolean(provider.aiUrl?.trim())
    && isImageGenerationModel(provider.modelType)
    && !isCoolingDown(provider, now);
}

function familyChannels(providers: PlatformAiProvider[], groupId: string): PlatformAiProvider[] {
  return sortProvidersForSelection(providers.filter((provider) => provider.groupId === groupId), undefined, {
    stats: getCachedChannelStats()
  });
}

/**
 * Per-image platform price, resolved through the same function the quote and
 * the charge use: the channel's model-level image price first, then the site
 * `image_generator` app price.
 */
function familyImageCredits(provider: PlatformAiProvider, appCredits: number | null | undefined): number | undefined {
  const modelPrice = providerCreditsForRequest(provider, {
    capabilityType: "image",
    // The flow always sends at least one reference photo; per-input surcharges
    // are therefore priced on that same minimum.
    imageInputCount: 1
  });
  const credits = modelPrice ? modelPrice.unitCredits : appCredits;
  return typeof credits === "number" && Number.isSafeInteger(credits) && credits >= 0 ? credits : undefined;
}

function familyResolutions(channels: PlatformAiProvider[]): string[] {
  // Upstream `image_settings` publishes the real tiers (1K/2K/4K, sometimes
  // lowercase). Union them in a deterministic tier order; channels that only
  // carry a single configured `imageResolution` still contribute that value.
  const published = channels.flatMap((provider) => (provider.imageResolutions ?? []).length
    ? provider.imageResolutions!
    : provider.imageResolution ? [provider.imageResolution] : []);
  const seen = new Map<string, string>();
  for (const raw of published) {
    const label = String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
    if (!label) continue;
    if (!seen.has(label.toLowerCase())) seen.set(label.toLowerCase(), label);
  }
  return [...seen.values()].sort((left, right) => {
    const leftTier = Number(left.match(/^(\d+(?:\.\d+)?)K$/i)?.[1] ?? Number.NaN);
    const rightTier = Number(right.match(/^(\d+(?:\.\d+)?)K$/i)?.[1] ?? Number.NaN);
    if (Number.isFinite(leftTier) && Number.isFinite(rightTier)) return leftTier - rightTier;
    if (Number.isFinite(leftTier)) return -1;
    if (Number.isFinite(rightTier)) return 1;
    return left.localeCompare(right);
  });
}

/** Union of the published quality tiers, first-seen order (upstream order). */
function familyQualities(channels: PlatformAiProvider[]): string[] {
  const seen = new Map<string, string>();
  for (const provider of channels) {
    for (const raw of provider.imageQualities ?? []) {
      const label = String(raw ?? "").trim().toLowerCase();
      if (!label || seen.has(label)) continue;
      seen.set(label, label);
    }
  }
  return [...seen.values()];
}

/**
 * Union of the ratios the family can serve: the upstream `image_settings` list
 * intersected with the ratios this composer sells (1:1 / 9:16 / 16:9), and the
 * channel's pinned `imageAspectRatio` still wins. Upstream rich lists (3:2,
 * 21:9 …) are stored on the channel but cannot be quoted by the composer, so
 * they are never advertised here.
 */
function familyImageAspects(channels: PlatformAiProvider[]): VideoAspect[] {
  const seen = new Set<string>();
  for (const provider of channels) {
    const published = (provider.imageAspectRatios ?? [])
      .map((value) => String(value ?? "").trim().replace(/\s+/g, ""))
      .filter(Boolean);
    for (const aspect of IMAGE_MODEL_ASPECTS) {
      if (published.length && !published.includes(aspect)) continue;
      if (!imageChannelSupportsAspect(provider, aspect)) continue;
      seen.add(aspect);
    }
  }
  return IMAGE_MODEL_ASPECTS.filter((aspect) => seen.has(aspect));
}

/**
 * Preselect a resolution/quality: the channel's configured default when the
 * upstream really publishes it, otherwise the first (lowest) published tier.
 */
function pickDefaultTier(published: string[], configured: string | null | undefined): string | undefined {
  if (!published.length) return undefined;
  const wanted = String(configured ?? "").trim().toLowerCase();
  return published.find((value) => value.toLowerCase() === wanted) ?? published[0];
}

/**
 * Customer-visible image families. Disabled groups and groups without any
 * channel are dropped; a group whose channels are all unavailable keeps its
 * row with `available: false` and a reason so the picker can explain itself.
 */
export async function imageModelFamilies(args: {
  providers: PlatformAiProvider[];
  /** Site `image_generator` app price; the quote's fallback price. */
  appCredits?: number | null;
  /** False when the site has no enabled image app: nothing can be generated. */
  appEnabled: boolean;
  now?: number;
}): Promise<WorkspaceImageModelFamily[]> {
  const now = args.now ?? Date.now();
  const groups = await prisma.platformAiModelGroup
    .findMany({ where: { providerType: "image", enabled: true }, orderBy: [{ sortOrder: "asc" }, { displayName: "asc" }] })
    .catch(() => []);
  const families: WorkspaceImageModelFamily[] = [];
  for (const group of groups) {
    const all = familyChannels(args.providers, group.id);
    // A group whose channels are all video renderers (or none at all) is not an
    // image family: offering it would let a customer pick a model that cannot
    // answer an image request.
    if (!all.some((provider) => isImageGenerationModel(provider.modelType))) continue;
    const usable = all.filter((provider) => isUsableImageChannel(provider, now));
    const pool = usable.length ? usable : all;
    const prices = usable
      .map((provider) => familyImageCredits(provider, args.appCredits))
      .filter((value): value is number => value !== undefined);
    const credits = prices.length ? Math.min(...prices) : undefined;
    const resolutions = familyResolutions(pool);
    const qualities = familyQualities(pool);
    const aspects = familyImageAspects(pool);
    const defaultResolution = pickDefaultTier(resolutions, (pool[0] ?? all[0])?.imageResolution);
    const defaultQuality = pickDefaultTier(qualities, (pool[0] ?? all[0])?.imageQuality);
    const maxImages = Math.min(IMAGE_MODEL_REFERENCE_CAP, Math.max(0, ...pool.map((provider) => Math.max(1, provider.maxImagesPerRequest))));
    let reason: string | undefined;
    if (!args.appEnabled) reason = "workspace_generation_app_missing";
    else if (!usable.length) reason = imageChannelUnavailableReason(all[0], now);
    else if (!aspects.length) reason = "workspace_image_model_aspect_unsupported";
    const available = reason === undefined;
    families.push({
      key: group.key,
      displayName: group.displayName,
      ...(group.vendor ? { vendor: group.vendor } : {}),
      ...(group.logo ? { logo: group.logo } : {}),
      ...(group.subtitle ? { subtitle: group.subtitle } : {}),
      available,
      ...(reason ? { reason } : {}),
      ...(resolutions.length ? { resolutions } : {}),
      ...(qualities.length ? { qualities } : {}),
      ...(defaultResolution ? { defaultResolution } : {}),
      ...(defaultQuality ? { defaultQuality } : {}),
      aspects: aspects.length ? aspects : IMAGE_MODEL_ASPECTS,
      ...(available && credits !== undefined ? { credits } : {}),
      needsReference: true,
      maxImages,
      channels: usable.map((provider) => provider.id)
    });
  }
  return families;
}

/**
 * The single image channel resolver. The quote, the signed quote check and the
 * charged submit all reach this function with the requested `modelId`, so the
 * channel a customer picks is the channel that is priced and runs the job.
 *
 * `modelId` accepts a provider id (`aiprov_…`) or a family key (`seedream-4.5`).
 * No `modelId` at all is not handled here: that path keeps the platform's
 * auto-selection so every existing caller behaves exactly as before.
 */
/** Ordered same-family image attempts for worker fallback (price / speed / P0–P99). */
export function resolveImageFamilyAttempts(args: {
  providers: PlatformAiProvider[];
  providerId: string;
  aspect?: string | null;
  resolution?: string | null;
  quality?: string | null;
  now?: number;
}): PlatformAiProvider[] {
  const now = args.now ?? Date.now();
  const selected = args.providers.find((provider) => provider.id === args.providerId);
  if (!selected) return [];
  if (!selected.groupId) return [selected];
  const fitting = familyChannels(args.providers, selected.groupId)
    .filter((provider) => isUsableImageChannel(provider, now))
    .filter((provider) => imageChannelSupportsAspect(provider, args.aspect)
      && imageChannelSupportsResolution(provider, args.resolution)
      && imageChannelSupportsQuality(provider, args.quality));
  const ordered = sortProvidersForSelection(fitting, getCachedProviderSelectionStrategy(), {
    stats: getCachedChannelStats(),
    creditsOf: (provider) => {
      const row = provider as PlatformAiProvider;
      return providerCreditsForRequest(row, {
        capabilityType: "image",
        resolution: args.resolution ?? null,
        quality: args.quality ?? null,
        imageInputCount: 1
      })?.unitCredits ?? null;
    }
  });
  return [selected, ...ordered.filter((provider) => provider.id !== selected.id)];
}

export async function resolveImageModelProvider(args: {
  modelId: string;
  aspect?: string | null;
  /** Requested output tier; must be one the chosen channel publishes. */
  resolution?: string | null;
  quality?: string | null;
  providers: PlatformAiProvider[];
  now?: number;
}): Promise<{ provider: PlatformAiProvider } | { reason: string }> {
  const now = args.now ?? Date.now();
  const modelId = args.modelId.trim();
  if (!modelId) return { reason: "workspace_image_model_unavailable" };
  const groups = await prisma.platformAiModelGroup
    .findMany({ where: { providerType: "image" }, select: { id: true, key: true, enabled: true } })
    .catch(() => []);
  const enabledGroup = (groupId: string | undefined) => !groupId || groups.some((group) => group.id === groupId && group.enabled);
  const supportsTier = (provider: PlatformAiProvider) =>
    imageChannelSupportsResolution(provider, args.resolution) && imageChannelSupportsQuality(provider, args.quality);
  const tierReason = (provider: PlatformAiProvider) => imageChannelSupportsResolution(provider, args.resolution)
    ? "workspace_image_model_quality_unsupported"
    : "workspace_image_model_resolution_unsupported";
  const direct = args.providers.find((provider) => provider.id === modelId);
  if (direct) {
    if (!enabledGroup(direct.groupId)) return { reason: "workspace_model_family_disabled" };
    if (!isUsableImageChannel(direct, now)) return { reason: imageChannelUnavailableReason(direct, now) };
    if (!imageChannelSupportsAspect(direct, args.aspect)) return { reason: "workspace_image_model_aspect_unsupported" };
    if (!supportsTier(direct)) return { reason: tierReason(direct) };
    return { provider: direct };
  }
  const group = groups.find((candidate) => candidate.key === modelId && candidate.enabled);
  if (!group) return { reason: "workspace_image_model_unavailable" };
  const usable = familyChannels(args.providers, group.id).filter((provider) => isUsableImageChannel(provider, now));
  if (!usable.length) return { reason: "workspace_image_model_unavailable" };
  const fitting = usable.filter((provider) => imageChannelSupportsAspect(provider, args.aspect));
  if (!fitting.length) return { reason: "workspace_image_model_aspect_unsupported" };
  const tierFitting = fitting.filter(supportsTier);
  if (!tierFitting.length) return { reason: tierReason(fitting[0]) };
  return { provider: tierFitting[0] };
}

