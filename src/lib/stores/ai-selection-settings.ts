import "server-only";

import { prisma } from "@/lib/prisma";
import {
  PROVIDER_SELECTION_SETTING_KEY,
  getCachedProviderSelectionStrategy,
  parseStoredProviderSelectionStrategy,
  providerSelectionCacheStale,
  providerSelectionStrategy,
  setCachedProviderSelectionStrategy,
  type ProviderSelectionStrategy
} from "@/lib/provider-selection-strategy";
import { addAuditLogRelational } from "./prisma-mappers";

/**
 * Admin-selected channel strategy (priority / price / stability), stored as a
 * `PlatformSetting` row so an operator can switch it without redeploying.
 *
 * Sync billing/dispatch paths cannot await a query, so the value is cached for
 * `PROVIDER_SELECTION_CACHE_TTL_MS` and refreshed on catalog loads and on save.
 */

export async function readAiProviderSelectionStrategyRelational(): Promise<ProviderSelectionStrategy> {
  const setting = await prisma.platformSetting.findUnique({
    where: { key: PROVIDER_SELECTION_SETTING_KEY },
    select: { value: true }
  });
  return parseStoredProviderSelectionStrategy(setting?.value) ?? providerSelectionStrategy();
}

let refreshInFlight: Promise<ProviderSelectionStrategy> | null = null;

export async function refreshAiProviderSelectionStrategyCache(force = false): Promise<ProviderSelectionStrategy> {
  if (!force && !providerSelectionCacheStale()) return getCachedProviderSelectionStrategy();
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = readAiProviderSelectionStrategyRelational()
    .then((strategy) => {
      setCachedProviderSelectionStrategy(strategy);
      return strategy;
    })
    .catch(() => getCachedProviderSelectionStrategy())
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

export async function writeAiProviderSelectionStrategyRelational(params: {
  strategy: ProviderSelectionStrategy;
  actor?: string;
}): Promise<ProviderSelectionStrategy> {
  await prisma.platformSetting.upsert({
    where: { key: PROVIDER_SELECTION_SETTING_KEY },
    create: {
      id: PROVIDER_SELECTION_SETTING_KEY,
      key: PROVIDER_SELECTION_SETTING_KEY,
      value: { strategy: params.strategy },
      updatedBy: params.actor
    },
    update: {
      value: { strategy: params.strategy },
      updatedBy: params.actor
    }
  });
  setCachedProviderSelectionStrategy(params.strategy);
  await addAuditLogRelational(prisma, {
    actorType: "platform_admin",
    actorId: params.actor ?? "platform",
    action: "platform_ai_selection_strategy_updated",
    targetType: "platform_setting",
    targetId: PROVIDER_SELECTION_SETTING_KEY,
    metadata: { strategy: params.strategy }
  });
  return params.strategy;
}
