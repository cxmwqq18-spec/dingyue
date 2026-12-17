#!/usr/bin/env node
// Field-level LivePage.contentJson update for the first 10 thin watch pages.
// Adds watch-page-only copy (summary / bestFor / steps) to each owning media
// card. Does not modify detail-page copy, prompts, sitemap, SEO fields, or
// homepage rendering fields. The code allowlist that renders the new watch
// view is released separately.
import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const CONFIRM = "aivideosugc-watch-thin-pilot-10-2026-12-17";
const APPLY = process.argv.includes("--apply") || process.env.WATCH_THIN_APPLY === "1";
const CONFIRMED = process.argv.includes(`--confirm=${CONFIRM}`) || process.env.WATCH_THIN_CONFIRM === CONFIRM;
if (APPLY && !CONFIRMED) throw new Error(`Apply requires --confirm=${CONFIRM}`);
const SITE_ID = "site_aidreamcapes";

const CHANGES = [
  {
    id: "site_aidreamcapes_home",
    slug: "/",
    path: "sections/v2_main/settings/data/examples/groups/0/items/1",
    publicSlug: "matcha-whisk-morning-ugc",
    watchContent: {
      summary: "A 30-second vertical UGC tutorial in a bright home kitchen follows a creator making a matcha drink at the counter. She introduces the matcha, water, bowl and bamboo whisk, then adds milk and gives a short spoken tip for making the drink at home.",
      bestFor: [
        "A 30-second vertical tutorial that shows a drink being made step by step.",
        "Matcha, tea or wellness brands that want a calm kitchen demo with a spoken tip.",
        "Testing a prompt with product-in-hand action, hand close-ups and a direct-to-camera line."
      ],
      steps: [
        "Open the template in the workspace and replace the matcha tin, bowl, whisk and milk references with your own product set while keeping the bright kitchen setting.",
        "Keep the single creator and the same counter angle through the preparation; change the spoken line to match your product benefit or serving suggestion.",
        "Generate at 9:16 for 30 seconds, check that the whisk, tin and drink stay consistent between beats, then adjust the prompt before rendering."
      ]
    }
  },
  {
    id: "site_aidreamcapes_home",
    slug: "/",
    path: "sections/v2_main/settings/data/examples/groups/0/items/4",
    publicSlug: "berry-citrus-iced-drink",
    watchContent: {
      summary: "A 30-second vertical drink ad set on a bright bar counter. The camera travels along a condensation-covered cup of berry and citrus iced drink, showing orange slices, berries and ice before the presenter lifts the drink upright to camera.",
      bestFor: [
        "A short sensory product shot for a bottled or freshly made iced drink.",
        "Beverage brands that want condensation, ice and fruit details shown in close-up.",
        "A 30-second 9:16 ad with one creator holding the finished serve."
      ],
      steps: [
        "Replace the reference drink and glass with your own product; keep the bright bar counter and cool, condensation-rich look.",
        "Use the opening camera glide to highlight your own ingredients or garnish, then show the finished product lifted to camera.",
        "Edit the spoken line to describe your drink accurately and generate at 9:16 for 30 seconds; check the cup shape, colour and garnish stay consistent."
      ]
    }
  },
  {
    id: "site_aidreamcapes_home",
    slug: "/",
    path: "sections/v2_main/settings/data/examples/groups/0/items/0",
    publicSlug: "pink-serum-dropper-routine",
    watchContent: {
      summary: "A 30-second vertical skincare demo on a sunlit vanity with a pink glass dropper bottle and matching cream jar. The presenter explains the dropper in one line, shows a single drop on her fingertip, then presses it gently onto her cheek and finishes with a routine recommendation.",
      bestFor: [
        "Serum and skincare products with a dropper or a light, everyday texture.",
        "A 30-second 9:16 routine video with a spoken product tip and close-up application.",
        "Beauty brands that want a clean vanity scene and a calm, natural delivery."
      ],
      steps: [
        "Select the template and replace the pink serum bottle and cream jar with your own packaging; keep the sunlit vanity and soft, neutral props.",
        "Keep the line about how the dropper is used, then change it to the application tip that fits your product.",
        "Use the same creator and vanity angle across the close-ups; generate at 9:16 for 30 seconds and check the bottle, dropper and skin-tone consistency.",
        "Follow the drop-to-cheek motion as the main action, leaving out extra cuts that do not show the application."
      ]
    }
  },
  {
    id: "site_aidreamcapes_home",
    slug: "/",
    path: "sections/v2_main/settings/data/visual/picker/cards/34",
    publicSlug: "budget-desk-overview",
    watchContent: {
      summary: "A 15-second vertical desk-organizer demo shot by a window. The creator's hands move a loose pen into the long compartment of a wooden tray, place a small desk item beside it, then take the pen back out and start writing in a notebook.",
      bestFor: [
        "Desk organizers, trays and stationery products that need their compartments shown in use.",
        "A 15-second 9:16 demo built around one clear problem: loose items at a desk.",
        "Workspace and office-gift brands that want a simple, natural product video."
      ],
      steps: [
        "Swap the wooden tray and loose items for your own organizer; keep the desk by the window and the top-down framing clear.",
        "Show one item moving from loose on the desk into its compartment, then show that item being used from the tray.",
        "Rewrite the two voiceover lines around your product's main compartment or habit; generate at 9:16 for 15 seconds.",
        "Keep the tray in frame during the reach so viewers can follow where the item came from."
      ]
    }
  },
  {
    id: "site_aidreamcapes_home",
    slug: "/",
    path: "sections/v2_main/settings/data/visual/picker/cards/23",
    publicSlug: "app-screen-walkthrough-ugc",
    watchContent: {
      summary: "A 15-second vertical app demo with an unbranded smartphone at a desk. The presenter holds the screen toward camera, swipes once and taps a single tile, then keeps the same selected tile in view as he lowers the phone slightly.",
      bestFor: [
        "Apps and digital products that need a short screen interaction demo without a real interface.",
        "Illustrating a one-handed swipe-and-tap flow with an older or generic phone.",
        "Testing an explainer-style UGC clip with on-camera and voiceover lines."
      ],
      steps: [
        "Replace the generic phone and desk setup with your own reference device if needed; keep the screen layout abstract and free of readable text.",
        "Show only the swipe and tap actions in the prompt; replace the voiceover lines with the two-step interaction you want to demonstrate.",
        "Maintain the same hand, phone and over-the-shoulder angle between beats; generate at 9:16 for 15 seconds and check the highlighted tile stays consistent."
      ]
    }
  },
  {
    id: "site_aidreamcapes_home",
    slug: "/",
    path: "sections/v2_main/settings/data/visual/picker/cards/19",
    publicSlug: "stemless-earbud-product-detail",
    watchContent: {
      summary: "A 15-second vertical close-up of two sage-green stemless earbuds on a pale tabletop. Fingers pick up one earbud, turn it to show the tip and rounded bean-shaped shell, then place it in the ear while the second earbud stays on the table.",
      bestFor: [
        "Compact earbuds or small wearables with a distinctive shape and no visible stem.",
        "A 15-second 9:16 product-detail clip showing touch, size and fit.",
        "Audio and accessory brands that want a clean tabletop close-up without a busy set."
      ],
      steps: [
        "Replace the earbuds with your own product and keep both pieces in the reference; maintain the pale tabletop and soft daylight.",
        "Keep the sequence of picking up one piece and turning it so the tip, shell and size read clearly before the fit shot.",
        "Change the three voiceover lines to describe your product's actual shape or fit; generate at 9:16 for 15 seconds and check both earbuds stay the same colour and count."
      ]
    }
  },
  {
    id: "site_aidreamcapes_home",
    slug: "/",
    path: "sections/v2_main/settings/data/visual/picker/cards/52",
    publicSlug: "headphone-creator-review",
    watchContent: {
      summary: "A 15-second vertical review-style ad for white over-ear headphones in a home office. The creator holds the headphones beside his face, places both cups fully over his ears, talks to camera, then lifts one cup slightly and sets it back in place to show the fit.",
      bestFor: [
        "Comfort and fit features on over-ear headphones or similar wearables.",
        "A 15-second creator review with a spoken problem, proof and quick payoff.",
        "A single-person, single-room ad that shows the product being worn correctly."
      ],
      steps: [
        "Replace the white headphones with your own product and keep the same creator and home office from your reference image.",
        "Map the beats to your own feature: show the problem, put the product on, show it working, then show one small adjustment.",
        "Use a warm conversational delivery for each line and keep the stacked cuts in the same room and light; generate at 9:16 for 15 seconds.",
        "Check that both cups and the headband stay in place during the proof beat and no extra people or props appear."
      ]
    }
  },
  {
    id: "site_aidreamcapes_home",
    slug: "/",
    path: "sections/v2_main/settings/data/visual/picker/cards/25",
    publicSlug: "tinted-balm-detail",
    watchContent: {
      summary: "A 15-second vertical lipstick detail demo at a bright vanity. A coral lipstick in a black tube is shown beside its cap; the creator lifts it by the base, applies the angled tip along her lower lip, then turns back toward the window to show the colour.",
      bestFor: [
        "Lipsticks and tinted balms with an angled tip or a single strong shade.",
        "A 15-second 9:16 beauty demo that shows the bullet, the application and the final colour.",
        "Testing a close-up routine with daylight and a clean vanity."
      ],
      steps: [
        "Swap in your own lipstick or tinted balm; keep the black tube and cap placement if your packaging is similar, or match your own product reference.",
        "Show the angled bullet before the application, then use the lower-lip motion to demonstrate how the tip follows the lip line.",
        "Update the three voiceover lines to match your shade and finish; generate at 9:16 for 15 seconds and check the lip colour looks the same in the final daylight beat."
      ]
    }
  },
  {
    id: "site_aidreamcapes_home",
    slug: "/",
    path: "sections/v2_main/settings/data/visual/picker/cards/45",
    publicSlug: "color-block-unboxing-ugc",
    watchContent: {
      summary: "A 15-second vertical unboxing on a carpet. Two hands open a plain box of colourful wooden building blocks, close on the range of colours, stack three blocks, then return them to the box. The creator delivers each line in a warm, conversational voice.",
      bestFor: [
        "Toys, crafts and gift sets where colour variety and easy stacking are the selling points.",
        "A 15-second 9:16 unboxing built around a simple open, stack and pack-away sequence.",
        "Testing a product ad with only hands, one box and a clean overhead view."
      ],
      steps: [
        "Replace the wooden blocks with your own set; keep the plain box and natural light on the carpet.",
        "Show the full colour range as the box opens, then use one simple physical action (stack, fit or close) to demonstrate the product.",
        "Match each voiceover line to what is visible on screen and end by returning the pieces to the box.",
        "Generate at 9:16 for 15 seconds and check the block count, colours and hand consistency between beats."
      ]
    }
  },
  {
    id: "aidreamcapes_mirror_page_bf80d4528b76f1ef",
    slug: "/ai-video-generation/product-video",
    path: "sections/v2_main/settings/data/examples/groups/0/items/0",
    publicSlug: "orange-glass-ring-lamp-glow",
    watchContent: {
      summary: "A 15-second vertical product demo of a round orange glass ring lamp on a dark wood sideboard in a softly lit room. A demonstrator slides the switch by the rear cord, the lamp warms up, and she pulls her hands back to show the orange glow spilling onto the wall and table.",
      bestFor: [
        "Home lighting and decor products where the glow and surface colour are the main selling points.",
        "A 15-second 9:16 demo with one simple switch-on action and a clear before-and-after.",
        "Testing a low-light scene with a single product and one presenter."
      ],
      steps: [
        "Replace the ring lamp reference with your own light; keep one lamp only and match its shape, glass colour and cord position.",
        "Keep the sideboard, dusk light from the right and the presenter's cream sleeves so the warmer lamp glow reads clearly.",
        "Use the switch-on beat, then pull the hands back to reveal the spill on the wall and table; generate at 9:16 for 15 seconds.",
        "Adjust the two voiceover lines to match your lamp's actual feature, or keep them silent if you plan to add music elsewhere."
      ]
    }
  }
];

function getAt(root, pathStr) {
  return pathStr.split("/").filter(Boolean).reduce((v, k) => v?.[k], root);
}
function setAt(root, pathStr, value) {
  const keys = pathStr.split("/").filter(Boolean);
  const last = keys.pop();
  let parent = root;
  for (const key of keys) {
    if (parent[key] == null) parent[key] = {};
    parent = parent[key];
  }
  parent[last] = value;
}
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
const hash = (value) => crypto.createHash("sha256").update(stable(value)).digest("hex");

function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = line.trim(); if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("="); if (i < 0) continue;
    const k = t.slice(0, i).trim(); let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[k] === undefined) process.env[k] = v;
  }
}
loadEnv();
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const require = createRequire(path.resolve(process.cwd(), "package.json"));
const { PrismaClient } = require("@prisma/client");
const db = new PrismaClient();

try {
  const report = await db.$transaction(async (tx) => {
    const site = await tx.site.findUniqueOrThrow({ where: { id: SITE_ID }, select: { id: true, slug: true, primaryDomain: true } });
    assert.equal(site.slug, "aidreamcapes");
    assert.match(site.primaryDomain, /aivideosugc\.com$/);

    const protectedRows = () => tx.livePage.findMany({ where: { siteId: { not: SITE_ID } }, orderBy: { id: "asc" }, select: { id: true, contentJson: true } });
    const protectedBefore = hash(await protectedRows());
    const rowIds = [...new Set(CHANGES.map((c) => c.id))];
    const rows = await tx.livePage.findMany({ where: { siteId: SITE_ID, id: { in: rowIds } }, select: { id: true, siteId: true, slug: true, contentJson: true, updatedAt: true } });
    assert.equal(rows.length, rowIds.length, "Some owning LivePage rows were not found");

    const plans = new Map();
    const operations = [];
    for (const change of CHANGES) {
      const row = rows.find((r) => r.id === change.id);
      assert(row, `Missing row ${change.id}`);
      assert.equal(row.slug, change.slug, `Row slug mismatch for ${change.id}`);
      let plan = plans.get(change.id);
      if (!plan) {
        plan = { row, next: structuredClone(row.contentJson), baseHash: hash(row.contentJson) };
        plans.set(change.id, plan);
      }
      const currentCard = getAt(row.contentJson, change.path);
      assert(currentCard && typeof currentCard === "object", `Missing card at ${change.id}:${change.path}`);
      assert.equal(currentCard.publicSlug, change.publicSlug, `publicSlug mismatch at ${change.id}:${change.path}`);
      assert.ok(currentCard.video?.src, `video missing at ${change.path}`);
      assert.equal(currentCard.video.watchContent, undefined, `watchContent already exists at ${change.path}; refusing overwrite`);

      const watchPath = `${change.path}/video/watchContent`;
      const nextCard = getAt(plan.next, change.path);
      assert.equal(nextCard.publicSlug, change.publicSlug);
      setAt(plan.next, watchPath, change.watchContent);
      operations.push({
        entityType: "live_page",
        id: change.id,
        field: "contentJson",
        path: `/${change.path}/video/watchContent`,
        publicSlug: change.publicSlug,
        label: `${currentCard.label ?? currentCard.title ?? change.publicSlug}: watch summary / bestFor / steps`,
        previousValue: null,
        value: change.watchContent,
        baseHash: hash(change.watchContent)
      });
    }

    const updates = [...plans.values()].map((p) => ({
      id: p.row.id,
      slug: p.row.slug,
      updatedAt: p.row.updatedAt,
      baseHash: p.baseHash,
      nextHash: hash(p.next),
      contentJson: p.next
    }));

    if (APPLY) {
      for (const u of updates) {
        const result = await tx.livePage.updateMany({
          where: { siteId: SITE_ID, id: u.id, updatedAt: u.updatedAt },
          data: { contentJson: u.contentJson }
        });
        assert.equal(result.count, 1, `Concurrent change detected for ${u.id}; no content was overwritten`);
      }
      const readback = await tx.livePage.findMany({ where: { siteId: SITE_ID, id: { in: updates.map((u) => u.id) } }, select: { id: true, contentJson: true } });
      for (const u of updates) {
        const rb = readback.find((r) => r.id === u.id);
        assert(rb, `Readback missing ${u.id}`);
        assert.equal(hash(rb.contentJson), u.nextHash, `Readback mismatch for ${u.id}`);
      }
      const protectedAfter = hash(await protectedRows());
      assert.equal(protectedBefore, protectedAfter, "Other site data changed during update");
    }

    const [relation] = await tx.$queryRaw`SELECT to_regclass('public."SitePublishedState"')::text AS relation`;
    const derived = relation.relation ? await tx.sitePublishedState.findUnique({ where: { siteId: SITE_ID }, select: { revision: true, contentHash: true } }) : null;
    return {
      ok: true,
      siteId: SITE_ID,
      confirm: CONFIRM,
      applying: APPLY,
      source: "current relational LivePage.contentJson",
      protectedBefore,
      protectedAfter: APPLY ? hash(await protectedRows()) : protectedBefore,
      derivedState: { relation: relation.relation, record: derived, runtimeSource: "current relational LivePage on each SSR request" },
      operations,
      updates: updates.map(({ contentJson, ...rest }) => rest),
      historicalStateActivated: false
    };
  }, { isolationLevel: "Serializable", timeout: 120000 });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  await db.$disconnect();
}
