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

/**
 * A sibling may cover a superset of the chosen channel's specs (e.g. one that
 * also sells 4s/8s/30s can take over a 6/10/15s channel), but must never cover
 * less: every duration/aspect/resolution the chosen channel supports, with at
 * least the same reference limits and native speech.
 */
function covers(chosen: Channel, candidate: Channel): boolean {
  const coversList = (superList?: Array<number | string> | null, subList?: Array<number | string> | null) => {
    const sup = new Set(superList ?? []);
    return (subList ?? []).every((value) => sup.has(value));
  };
  return coversList(candidate.videoDurations, chosen.videoDurations)
    && coversList(candidate.videoAspectRatios, chosen.videoAspectRatios)
    && coversList(candidate.videoResolutions, chosen.videoResolutions)
    && (candidate.maxImagesPerRequest ?? 1) >= (chosen.maxImagesPerRequest ?? 1)
    && (candidate.maxVideoInputs ?? 0) >= (chosen.maxVideoInputs ?? 0)
    && (candidate.maxAudioInputs ?? 0) >= (chosen.maxAudioInputs ?? 0)
    && (!chosen.videoNativeSpeech || Boolean(candidate.videoNativeSpeech));
}

function samePrice(left: Channel, right: Channel, creditsOf?: (provider: Channel) => number | null | undefined): boolean {
  if (creditsOf) {
    const leftCredits = creditsOf(left);
    const rightCredits = creditsOf(right);
    if (typeof leftCredits === "number" && Number.isFinite(leftCredits) && typeof rightCredits === "number" && Number.isFinite(rightCredits)) {
      return leftCredits === rightCredits;
    }
  }
  return Boolean(left.priceEnabled) === Boolean(right.priceEnabled)
    && (left.priceEnabled ? (left.priceCredits ?? 0) === (right.priceCredits ?? 0) : true);
}

/** Pick a same-family, same-shape, same-price sibling that is not cooling. */
export function pickFallbackProvider<T extends Channel>(
  providers: readonly T[],
  chosen: T,
  specs: ChannelSpecs,
  now = Date.now(),
  creditsOf?: (provider: T) => number | null | undefined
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
    && covers(chosen, provider)
    && samePrice(chosen, provider, creditsOf as ((provider: Channel) => number | null | undefined) | undefined));
  return candidates.sort((left, right) => (left.priceCredits ?? 0) - (right.priceCredits ?? 0))[0];
}

