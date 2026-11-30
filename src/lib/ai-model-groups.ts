import "server-only";

import { prisma } from "@/lib/prisma";
import { groupProvidersByFamily, modelFamilyFor } from "./ai-model-family";

/**
 * Re-grouping for the AI gateway.
 *
 * Rules derive the family for every channel; admins can lock a channel with
 * `familyOverride` so a later reassignment never moves it. Existing groups keep
 * their admin-edited name, vendor, sort order and price policy — a reassignment
 * only creates missing families and attaches channels.
 */

export type ModelGroupAssignment = {
  providerId: string;
  modelType: string;
  providerType: string;
  familyKey: string;
  displayName: string;
  groupId: string;
  variantLabel: string;
  isDefaultVariant: boolean;
};

export type ModelGroupPlan = {
  groups: Array<{
    id: string;
    providerType: string;
    key: string;
    displayName: string;
    vendor?: string;
    sortOrder: number;
  }>;
  assignments: ModelGroupAssignment[];
  locked: Array<{ providerId: string; modelType: string; groupId: string | null }>;
};

/** Brand mark for a newly created family, derived from its vendor. */
function logoForVendor(vendor?: string | null): string | undefined {
  if (!vendor) return undefined;
  if (vendor === "ByteDance") return "seedance";
  if (vendor === "Kuaishou") return "kling";
  if (vendor === "Alibaba") return "wan";
  if (vendor === "OpenAI") return "openai";
  if (vendor === "Google") return "gemini";
  if (vendor === "MiniMax") return "minimax";
  return undefined;
}

function groupIdFor(providerType: string, key: string): string {
  return `mg_${providerType}_${key.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")}`;
}

export async function planModelGroupAssignments(): Promise<ModelGroupPlan> {
  const providers = await prisma.platformAiProvider.findMany({
    select: {
      id: true,
      label: true,
      modelType: true,
      providerType: true,
      priority: true,
      preferred: true,
      priceEnabled: true,
      priceCredits: true,
      groupId: true,
      variantLabel: true,
      familyOverride: true
    },
    orderBy: [{ providerType: "asc" }, { priority: "asc" }, { label: "asc" }]
  });

  const locked = providers
    .filter((provider) => provider.familyOverride)
    .map((provider) => ({ providerId: provider.id, modelType: provider.modelType, groupId: provider.groupId ?? null }));
  const assignable = providers.filter((provider) => !provider.familyOverride);

  const byType = new Map<string, typeof assignable>();
  for (const provider of assignable) {
    const type = provider.providerType || "video";
    const bucket = byType.get(type) ?? [];
    bucket.push(provider);
    byType.set(type, bucket);
  }

  const groups: ModelGroupPlan["groups"] = [];
  const assignments: ModelGroupAssignment[] = [];
  for (const [providerType, bucket] of byType) {
    for (const family of groupProvidersByFamily(bucket)) {
      const groupId = groupIdFor(providerType, family.key);
      groups.push({
        id: groupId,
        providerType,
        key: family.key,
        displayName: family.displayName,
        vendor: family.vendor,
        sortOrder: family.sortOrder
      });
      const defaultChannel = family.channels.find((channel) => channel.preferred) ?? family.channels[0];
      for (const channel of family.channels) {
        assignments.push({
          providerId: channel.id,
          modelType: channel.modelType ?? "",
          providerType,
          familyKey: family.key,
          displayName: family.displayName,
          groupId,
          variantLabel: channel.variantLabel || "standard",
          isDefaultVariant: channel.id === defaultChannel.id
        });
      }
    }
  }
  return { groups, assignments, locked };
}

export type ModelGroupApplyResult = {
  createdGroups: number;
  updatedGroups: number;
  assignedChannels: number;
  skippedLocked: number;
  ungroupedAfter: number;
};

export async function applyModelGroupAssignments(plan: ModelGroupPlan): Promise<ModelGroupApplyResult> {
  let createdGroups = 0;
  let updatedGroups = 0;
  let assignedChannels = 0;

  await prisma.$transaction(async (tx) => {
    for (const group of plan.groups) {
      const existing = await tx.platformAiModelGroup.findFirst({
        where: { providerType: group.providerType, key: group.key },
        select: { id: true }
      });
      if (existing) {
        // Never overwrite an admin-edited family name, vendor or sort order.
        updatedGroups += 1;
        continue;
      }
      await tx.platformAiModelGroup.create({
        data: {
          id: group.id,
          providerType: group.providerType,
          key: group.key,
          displayName: group.displayName,
          vendor: group.vendor ?? null,
          logo: logoForVendor(group.vendor) ?? null,
          sortOrder: group.sortOrder
        }
      });
      createdGroups += 1;
    }

    // Resolve the real group id (an admin may have created the group by hand
    // with a different id before reassignment ran).
    const groupIds = new Map<string, string>();
    for (const group of plan.groups) {
      const row = await tx.platformAiModelGroup.findFirst({
        where: { providerType: group.providerType, key: group.key },
        select: { id: true }
      });
      if (row) groupIds.set(`${group.providerType}:${group.key}`, row.id);
    }

    // One default channel per group.
    const defaultsByGroup = new Map<string, string>();
    for (const assignment of plan.assignments) {
      const realGroupId = groupIds.get(`${assignment.providerType}:${assignment.familyKey}`);
      if (!realGroupId) continue;
      if (assignment.isDefaultVariant && !defaultsByGroup.has(realGroupId)) defaultsByGroup.set(realGroupId, assignment.providerId);
      assignment.groupId = realGroupId;
    }

    for (const assignment of plan.assignments) {
      await tx.platformAiProvider.update({
        where: { id: assignment.providerId },
        data: {
          groupId: assignment.groupId,
          variantLabel: assignment.variantLabel,
          isDefaultVariant: false
        }
      });
      assignedChannels += 1;
    }
    for (const [groupId, providerId] of defaultsByGroup) {
      await tx.platformAiProvider.updateMany({ where: { id: providerId, groupId }, data: { isDefaultVariant: true } });
    }
  }, {
    maxWait: Number(process.env.PLATFORM_AI_PROVIDER_TX_MAX_WAIT_MS ?? 10_000),
    timeout: Number(process.env.PLATFORM_AI_PROVIDER_TX_TIMEOUT_MS ?? 30_000)
  });

  const ungroupedAfter = await prisma.platformAiProvider.count({ where: { groupId: null, familyOverride: false } });
  return {
    createdGroups,
    updatedGroups,
    assignedChannels,
    skippedLocked: plan.locked.length,
    ungroupedAfter
  };
}

/** Display helper for the admin list: family key for a single channel. */
export function familyKeyForProvider(provider: { modelType?: string | null; label?: string | null }): string {
  return modelFamilyFor(provider).key;
}
