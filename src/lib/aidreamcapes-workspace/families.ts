import { modelSupportsDurationSeconds } from "./capabilities";
import type { ModelCapability, WorkspaceBillingMode, WorkspaceModelFamily } from "./types";
import { DEFAULT_SMART_POLICY, sortProvidersSmart } from "@/lib/ai-channel-smart-core";

/**
 * Family → concrete channel resolution.
 *
 * A family exposes the union of its channels' specs; the chosen specs decide
 * which channel actually runs the job. Pure and shared by the picker and the
 * server so the channel shown is the channel that gets dispatched.
 */
export type FamilySpec = { aspect?: string | null; duration?: number | null; resolution?: string | null };

export function channelSupportsSpec(model: ModelCapability | undefined, spec: FamilySpec): boolean {
  if (!model) return false;
  if (spec.aspect && !model.aspects.includes(spec.aspect as ModelCapability["aspects"][number])) return false;
  // Range channels accept any second inside their window; tier channels only
  // their declared tiers (see modelSupportsDurationSeconds).
  if (spec.duration && !modelSupportsDurationSeconds(model, spec.duration)) return false;
  if (spec.resolution && !model.resolutions.includes(spec.resolution)) return false;
  return true;
}

/**
 * Channel preference by duration (owner rule):
 *
 * - 15s and 30s are the lengths per-request channels sell flat, which is the
 *   cheaper purchase → prefer `per_request`, then `per_second`.
 * - Any other length only a per-second channel can bill honestly → prefer
 *   `per_second`, then `per_request`.
 *
 * Inside one billing mode the family's channel order is kept, which already
 * encodes the configured strategy (preferred → default variant → priority →
 * price). An unknown/legacy channel lands after both.
 */
export function preferredBillingModesForDuration(duration: number | null | undefined): WorkspaceBillingMode[] {
  return duration === 15 || duration === 30 ? ["per_request", "per_second"] : ["per_second", "per_request"];
}

export function billingModeRank(duration: number | null | undefined, mode: WorkspaceBillingMode | null | undefined): number {
  if (!mode) return 2;
  const index = preferredBillingModesForDuration(duration).indexOf(mode);
  return index < 0 ? 2 : index;
}

/** Stable re-order of already-strategy-ordered channels by billing preference. */
export function orderChannelsByBillingPreference<T extends { billingMode?: WorkspaceBillingMode | null }>(
  channels: ReadonlyArray<T>,
  duration: number | null | undefined
): T[] {
  return channels
    .map((channel, index) => ({ channel, index, rank: billingModeRank(duration, channel.billingMode) }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map((entry) => entry.channel);
}

/** Deterministic pick: keep the current channel when it fits, otherwise the
 * first fitting channel in billing-preference then family order. */
export function resolveFamilyChannel(
  models: ReadonlyArray<ModelCapability>,
  family: WorkspaceModelFamily | undefined,
  spec: FamilySpec,
  currentChannelId?: string | null
): string | undefined {
  if (!family) return undefined;
  const channels = family.channels
    .map((id) => models.find((model) => model.id === id))
    .filter((model): model is ModelCapability => Boolean(model));
  const matches = channels.filter((model) => model.available && channelSupportsSpec(model, spec));
  const smart = family.selectionStrategy === "smart";
  const fitting = smart
    ? sortProvidersSmart(matches, {
        stats: Object.fromEntries(matches.map((model) => [model.id, model.channelStats])),
        durationSeconds: spec.duration ?? null,
        policy: family.smartPolicy ?? DEFAULT_SMART_POLICY,
        creditsOf: (channel) => {
          const model = channel as ModelCapability;
          return model.durationCredits?.[String(spec.duration ?? "")] ?? null;
        }
      })
    : orderChannelsByBillingPreference(matches, spec.duration);
  // Smart already ranks by measured success/speed for this duration; keeping a
  // previous channel would ignore the fresh ranking when the length changes.
  if (!smart && currentChannelId && fitting.some((model) => model.id === currentChannelId)) return currentChannelId;
  return (fitting[0] ?? channels.find((model) => model.available) ?? channels[0])?.id;
}

/** The family a channel belongs to (used when only a stored modelId exists).
 * A channel outside every family (ungrouped) resolves to undefined: falling
 * back to the first family would show, and then dispatch, a different model. */
export function familyForChannel(
  families: ReadonlyArray<WorkspaceModelFamily> | undefined,
  channelId: string | null | undefined
): WorkspaceModelFamily | undefined {
  if (!channelId) return families?.find((family) => family.available) ?? families?.[0];
  return families?.find((family) => family.channels.includes(channelId));
}
