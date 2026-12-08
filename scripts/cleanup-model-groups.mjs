#!/usr/bin/env node
/**
 * Model-group cleanup: removes groups that can never be shown or chosen.
 *
 *   node -r ./scripts/load-runtime-env.mjs scripts/cleanup-model-groups.mjs           # dry run
 *   node -r ./scripts/load-runtime-env.mjs scripts/cleanup-model-groups.mjs --apply   # write
 *
 * A group is removed only when it has no providers AND is either disabled or a
 * wrong-type duplicate of a key that exists under the correct provider type.
 * Providers of removed groups are never touched: the FK is SET NULL, and we
 * refuse to remove a group that still has providers.
 */
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { assertDatabaseTarget } from "./lib/database-target.mjs";

loadRuntimeEnv();
assertDatabaseTarget({ expectedTarget: "local" });
const apply = process.argv.includes("--apply");
const db = new PrismaClient();

try {
  const groups = await db.platformAiModelGroup.findMany({
    include: { _count: { select: { providers: true } } }
  });
  const byTypeKey = new Map(groups.map((group) => [`${group.providerType}:${group.key}`, group]));
  const removals = [];

  for (const group of groups) {
    if (group._count.providers > 0) continue;
    if (!group.enabled) { removals.push({ group, reason: "disabled" }); continue; }
    // Wrong-type duplicates: the same key exists under the right type and this
    // row only misleads the picker (e.g. gpt-image-2 registered as video).
    const correctType = group.providerType === "video" ? ["image", "text"] : group.providerType === "image" ? ["video", "text"] : ["video", "image"];
    if (correctType.some((type) => byTypeKey.has(`${type}:${group.key}`))) {
      removals.push({ group, reason: `wrong-type duplicate of ${correctType.find((type) => byTypeKey.has(`${type}:${group.key}`))}` });
    }
  }

  console.log(`${apply ? "APPLY" : "DRY RUN"} · groups=${groups.length} · removals=${removals.length}`);
  for (const { group, reason } of removals) {
    console.log(`- ${group.providerType.padEnd(5)} ${group.key.padEnd(24)} ${group.displayName.padEnd(26)} ${reason}`);
  }

  if (apply && removals.length) {
    await db.$transaction(removals.map(({ group }) => db.platformAiModelGroup.delete({ where: { id: group.id } })));
    const remaining = await db.platformAiModelGroup.count();
    console.log(`deleted ${removals.length}; remaining groups: ${remaining}`);
  } else if (!apply) {
    console.log("\nRe-run with --apply to delete these rows.");
  }
} finally {
  await db.$disconnect();
}
