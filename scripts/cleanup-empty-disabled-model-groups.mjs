#!/usr/bin/env node
/**
 * Delete model-family rows that are disabled and have no channels left.
 * These are leftovers from earlier grouping/sync runs; usable families and
 * channels are untouched. Default is dry-run/plan.
 *
 *   node scripts/cleanup-empty-disabled-model-groups.mjs
 *   node scripts/cleanup-empty-disabled-model-groups.mjs --apply --confirm=cleanup-empty-disabled-model-groups
 */
import "./load-runtime-env.mjs";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
if (apply) assert.ok(args.has("--confirm=cleanup-empty-disabled-model-groups"), "Explicit --confirm=cleanup-empty-disabled-model-groups is required");

const db = new PrismaClient();
try {
  const groups = await db.platformAiModelGroup.findMany({
    where: { enabled: false, providers: { none: {} } },
    select: { id: true, providerType: true, key: true, displayName: true, enabled: true },
    orderBy: [{ providerType: "asc" }, { key: "asc" }]
  });
  const report = { mode: apply ? "apply" : "plan", candidates: groups, count: groups.length };
  if (apply && groups.length) {
    const deleted = await db.platformAiModelGroup.deleteMany({
      where: { id: { in: groups.map((group) => group.id) }, enabled: false, providers: { none: {} } }
    });
    report.deleted = deleted.count;
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db.$disconnect();
}
