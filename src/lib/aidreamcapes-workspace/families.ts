import type { ModelCapability, WorkspaceModelFamily } from "./types";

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
  if (spec.duration && !model.durations.includes(spec.duration)) return false;
  if (spec.resolution && !model.resolutions.includes(spec.resolution)) return false;
  return true;
}

/** Deterministic pick: keep the current channel when it fits, otherwise take
 * the first available channel in the family's order (preferred → price). */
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
  const fitting = channels.filter((model) => model.available && channelSupportsSpec(model, spec));
  if (currentChannelId && fitting.some((model) => model.id === currentChannelId)) return currentChannelId;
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
