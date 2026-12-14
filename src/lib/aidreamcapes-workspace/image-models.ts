import "server-only";
import { prisma } from "@/lib/prisma";
import { providerCreditsForRequest } from "@/lib/ai-provider-billing";
import { sortProvidersForSelection } from "@/lib/provider-selection-strategy";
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

/** The single "this channel may run an image right now" predicate. */
export function isUsableImageChannel(provider: PlatformAiProvider, now = Date.now()): boolean {
  return Boolean(provider.enabled)
    && Boolean(provider.apiKey?.trim())
    && Boolean(provider.aiUrl?.trim())
    && isImageGenerationModel(provider.modelType)
    && !isCoolingDown(provider, now);
}

function familyChannels(providers: PlatformAiProvider[], groupId: string): PlatformAiProvider[] {
  return sortProvidersForSelection(providers.filter((provider) => provider.groupId === groupId));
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
  const values = channels
    .map((provider) => String(provider.imageResolution ?? "").trim().toUpperCase())
    .filter(Boolean);
  return [...new Set(values)];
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
    const aspects = IMAGE_MODEL_ASPECTS.filter((aspect) => pool.some((provider) => imageChannelSupportsAspect(provider, aspect)));
    const prices = usable
      .map((provider) => familyImageCredits(provider, args.appCredits))
      .filter((value): value is number => value !== undefined);
    const credits = prices.length ? Math.min(...prices) : undefined;
    const resolutions = familyResolutions(usable);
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
export async function resolveImageModelProvider(args: {
  modelId: string;
  aspect?: string | null;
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
  const direct = args.providers.find((provider) => provider.id === modelId);
  if (direct) {
    if (!enabledGroup(direct.groupId)) return { reason: "workspace_model_family_disabled" };
    if (!isUsableImageChannel(direct, now)) return { reason: imageChannelUnavailableReason(direct, now) };
    if (!imageChannelSupportsAspect(direct, args.aspect)) return { reason: "workspace_image_model_aspect_unsupported" };
    return { provider: direct };
  }
  const group = groups.find((candidate) => candidate.key === modelId && candidate.enabled);
  if (!group) return { reason: "workspace_image_model_unavailable" };
  const usable = familyChannels(args.providers, group.id).filter((provider) => isUsableImageChannel(provider, now));
  if (!usable.length) return { reason: "workspace_image_model_unavailable" };
  const fitting = usable.filter((provider) => imageChannelSupportsAspect(provider, args.aspect));
  if (!fitting.length) return { reason: "workspace_image_model_aspect_unsupported" };
  return { provider: fitting[0] };
}
