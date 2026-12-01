/**
 * Pure dispatch-fallback rules (no database, no server-only).
 *
 * Kept separate from the writer so the selection logic is unit-testable and
 * can be reused by the admin preview without pulling Prisma in.
 */
type Channel = {
  id: string;
  label?: string | null;
  providerType?: string | null;
  enabled?: boolean | null;
  groupId?: string | null;
  healthState?: string | null;
  cooldownUntil?: string | Date | null;
  priceEnabled?: boolean | null;
  priceCredits?: number | null;
  apiKey?: string | null;
  aiUrl?: string | null;
  videoDurations?: number[] | null;
  videoAspectRatios?: string[] | null;
  videoResolutions?: string[] | null;
  maxImagesPerRequest?: number | null;
  maxVideoInputs?: number | null;
  maxAudioInputs?: number | null;
  videoNativeSpeech?: boolean | null;
};

export type ChannelSpecs = { aspect?: string | null; duration?: number | null; resolution?: string | null };

/** True while a channel is inside its failure cooldown window. */
export function isChannelCooling(provider: Pick<Channel, "healthState" | "cooldownUntil">, now = Date.now()): boolean {
  if (provider.healthState !== "down" && provider.healthState !== "degraded") return false;
  if (!provider.cooldownUntil) return provider.healthState === "down";
  const until = provider.cooldownUntil instanceof Date ? provider.cooldownUntil.getTime() : new Date(provider.cooldownUntil).getTime();
  return Number.isFinite(until) && until > now;
}

function supports(provider: Channel, specs: ChannelSpecs): boolean {
  if (specs.aspect && !(provider.videoAspectRatios ?? []).includes(specs.aspect)) return false;
  if (specs.duration && !(provider.videoDurations ?? []).some((value) => value >= (specs.duration as number))) return false;
  if (specs.resolution && !(provider.videoResolutions ?? []).includes(specs.resolution)) return false;
  return true;
}

function sameShape(left: Channel, right: Channel): boolean {
  const list = (value?: number[] | string[] | null) => JSON.stringify(value ?? []);
  return list(left.videoDurations) === list(right.videoDurations)
    && list(left.videoAspectRatios) === list(right.videoAspectRatios)
    && list(left.videoResolutions) === list(right.videoResolutions)
    && (left.maxImagesPerRequest ?? 1) === (right.maxImagesPerRequest ?? 1)
    && (left.maxVideoInputs ?? 0) === (right.maxVideoInputs ?? 0)
    && (left.maxAudioInputs ?? 0) === (right.maxAudioInputs ?? 0)
    && Boolean(left.videoNativeSpeech) === Boolean(right.videoNativeSpeech);
}

function samePrice(left: Channel, right: Channel): boolean {
  return Boolean(left.priceEnabled) === Boolean(right.priceEnabled)
    && (left.priceEnabled ? (left.priceCredits ?? 0) === (right.priceCredits ?? 0) : true);
}

/** Pick a same-family, same-shape, same-price sibling that is not cooling. */
export function pickFallbackProvider<T extends Channel>(
  providers: readonly T[],
  chosen: T,
  specs: ChannelSpecs,
  now = Date.now()
): T | undefined {
  if (!isChannelCooling(chosen, now)) return undefined;
  if (!chosen.groupId) return undefined;
  const candidates = providers.filter((provider) => provider.id !== chosen.id
    && provider.groupId === chosen.groupId
    && provider.enabled !== false
    && Boolean(provider.aiUrl)
    && Boolean(provider.apiKey)
    && !isChannelCooling(provider, now)
    && supports(provider, specs)
    && sameShape(chosen, provider)
    && samePrice(chosen, provider));
  return candidates.sort((left, right) => (left.priceCredits ?? 0) - (right.priceCredits ?? 0))[0];
}

