#!/usr/bin/env node
/**
 * Seed curated video templates from the bundled fallback list.
 *
 *   node -r ./scripts/load-runtime-env.mjs scripts/seed-workspace-video-templates.mjs            # preview
 *   node -r ./scripts/load-runtime-env.mjs scripts/seed-workspace-video-templates.mjs --apply    # upsert
 *
 * Covers point at real video posters in the deployed site assets, not tutorial
 * screenshots. Existing rows are updated in place (same site + slug).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
import { PrismaClient } from "@prisma/client";
import { loadRuntimeEnv } from "./load-runtime-env.mjs";
import { assertDatabaseTarget } from "./lib/database-target.mjs";

loadRuntimeEnv();
assertDatabaseTarget({ expectedTarget: "local" });
const apply = process.argv.includes("--apply");

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "video-templates-"));
const require = createRequire(path.join(temp, "entry.cjs"));
const code = ts.transpileModule(
  fs.readFileSync(path.join(process.cwd(), "src/lib/workspace-video-templates.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }
).outputText;
fs.writeFileSync(path.join(temp, "templates.cjs"), code);
const { WORKSPACE_VIDEO_TEMPLATES } = require(path.join(temp, "templates.cjs"));

// Real video posters (not UI screenshots), one per template in order.
const COVERS = [
  "/assets/sites/site_aidreamcapes/guides/video-real-ch04.jpg",
  "/assets/sites/site_aidreamcapes/guides/video-real-ch10.jpg",
  "/assets/sites/site_aidreamcapes/guides/video-real-ch11.jpg",
  "/assets/sites/site_aidreamcapes/guides/skincare-gift-set-unbox-routine-poster.jpg",
  "/assets/sites/site_aidreamcapes/guides/subtitle-example-study-desk-lamp-poster.jpg",
  "/assets/sites/site_aidreamcapes/guides/subtitle-example-drawer-original-poster.jpg",
  "/assets/sites/site_aidreamcapes/guides/video-real-ch10-poster.jpg"
];

const db = new PrismaClient();
try {
  const sites = await db.site.findMany({ where: { id: { in: ["site_aidreamcapes", "site_aivideosugc"] } }, select: { id: true } });
  const rows = WORKSPACE_VIDEO_TEMPLATES.map((template, index) => ({
    siteId: "",
    slug: template.id,
    title: template.title,
    summary: template.summary,
    prompt: template.prompt,
    aspect: template.aspect ?? null,
    duration: template.duration ?? null,
    coverPath: COVERS[index] ?? COVERS[0],
    tags: template.tags ?? [],
    status: "published",
    sortOrder: (index + 1) * 10
  }));

  console.log(`${apply ? "APPLY" : "PREVIEW"} · templates=${rows.length} · sites=${sites.map((site) => site.id).join(",")}`);
  for (const row of rows) console.log(`- ${row.slug.padEnd(18)} ${row.title.padEnd(20)} ${row.coverPath.split("/").pop()}`);

  if (!apply) {
    console.log("\nRe-run with --apply to upsert these rows.");
  } else {
    let count = 0;
    for (const site of sites) {
      for (const row of rows) {
        await db.workspaceVideoTemplate.upsert({
          where: { siteId_slug: { siteId: site.id, slug: row.slug } },
          create: { id: `wvt_${site.id}_${row.slug}`, ...row, siteId: site.id },
          update: { ...row, siteId: site.id }
        });
        count += 1;
      }
    }
    console.log(`upserted ${count} rows.`);
  }
} finally {
  await db.$disconnect();
}
