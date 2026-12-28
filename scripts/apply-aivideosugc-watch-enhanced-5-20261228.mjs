#!/usr/bin/env node
// Field-level LivePage.contentJson update for the 5-watch-page enhancement pilot.
// Adds reviewed watch-page-only content (summary / bestFor / whatToNotice / steps / FAQ)
// and contextual inbound links from each matching industry hub, actor page and
// indexed blog article. Uses compare-and-set on contentJson hash + updatedAt and
// never writes outside site_aidreamcapes.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const CONFIRM = "aivideosugc-watch-enhanced-5-20261228";
const APPLY = process.argv.includes("--apply") || process.env.WATCH_ENHANCED_APPLY === "1";
const CONFIRMED = process.argv.includes(`--confirm=${CONFIRM}`) || process.env.WATCH_ENHANCED_CONFIRM === CONFIRM;
if (APPLY && !CONFIRMED) throw new Error(`Apply requires --confirm=${CONFIRM}`);
const SITE_ID = "site_aidreamcapes";
const CHANGES = [
  {
    "kind": "set-watch-content",
    "id": "aidreamcapes_mirror_page_738da1c3aeee6bfa",
    "slug": "/ai-video-generation/video-ads",
    "path": "/sections/v2_main/settings/data/visual/picker/cards/15/video/watchContent",
    "publicSlug": "hook-home-app-walkthrough",
    "label": "Home App Tablet Walkthrough: watch summary / bestFor / whatToNotice / steps / FAQ",
    "value": {
      "summary": "A 30-second vertical walkthrough of a home-planning tablet app. On a front-yard walkway, a woman in a white top shows a soft screen glow, taps through rooms and points back at the finished house.",
      "bestFor": [
        "Home-planning apps, renovation tools and property services.",
        "A calm presenter-led walkthrough without a readable interface.",
        "A 30-second 9:16 demo with one speaker and one location."
      ],
      "whatToNotice": [
        "The tablet stays in her left hand while her right hand taps and points.",
        "The screen remains a soft glow, so her words explain the app.",
        "She turns from the tablet to the house, linking plan and result."
      ],
      "steps": [
        "Swap in your tablet reference and keep the screen glow-only.",
        "Keep one presenter, one outfit and one fixed walkway mark.",
        "Rewrite the spoken beats for your rooms, then check the tablet across all shots."
      ],
      "faq": [
        {
          "question": "Can I show a real app screen?",
          "answer": "The example keeps the screen abstract so AI cannot invent unreadable UI. Use a real screen recording when you need to prove the interface."
        },
        {
          "question": "Why point at the house?",
          "answer": "The gesture connects the plan on the tablet with the finished home. It suits renovation, design and property apps."
        },
        {
          "question": "What should I change?",
          "answer": "Replace the tablet reference and room list, but keep the single presenter and fixed side angle."
        }
      ]
    }
  },
  {
    "kind": "set-watch-content",
    "id": "aidreamcapes_mirror_page_738da1c3aeee6bfa",
    "slug": "/ai-video-generation/video-ads",
    "path": "/sections/v2_main/settings/data/visual/picker/cards/16/video/watchContent",
    "publicSlug": "finance-hook-phone-demo",
    "label": "Finance App Phone Demo: watch summary / bestFor / whatToNotice / steps / FAQ",
    "value": {
      "summary": "A 30-second vertical savings-app demo at a home-office desk. A seated woman in a beige sweater shows a glowing phone screen, taps twice, points through the savings story and tilts the phone toward the light.",
      "bestFor": [
        "Savings, budgeting and personal-finance apps with a friendly hook.",
        "Habit or progress stories told through voiceover, not UI.",
        "A 30-second 9:16 desk demo with one small update action."
      ],
      "whatToNotice": [
        "The hook names the payoff immediately: “Money app hook - watch the top number.”",
        "The phone stays a soft glow, so the spoken bars and ring explain the app.",
        "Small taps and one tilt keep the hands active without fake charts."
      ],
      "steps": [
        "Keep a clean handset and make the screen glow-only.",
        "Map four spoken lines to one habit, one signal and one quick update.",
        "Check the phone, sweater and desk stay consistent across every beat."
      ],
      "faq": [
        {
          "question": "Can I display real savings numbers?",
          "answer": "Keep the hook abstract, then show real figures in a real screen recording or add them in a trusted edit."
        },
        {
          "question": "Does this work for non-finance apps?",
          "answer": "Yes. Swap the spoken example for any app that tracks habits, progress or weekly results."
        },
        {
          "question": "Why one fixed camera angle?",
          "answer": "A single side angle makes the 30-second take feel natural and keeps phone, hand and desk stable."
        }
      ]
    }
  },
  {
    "kind": "set-watch-content",
    "id": "aidreamcapes_promo_category_beauty_routine",
    "slug": "/ai-video-generation/beauty-routine",
    "path": "/sections/v2_main/settings/data/examples/groups/0/items/1/video/watchContent",
    "publicSlug": "skincare-gift-set-unbox-routine",
    "label": "Skincare Gift Set Unbox Routine: watch summary / bestFor / whatToNotice / steps / FAQ",
    "value": {
      "summary": "A 30-second vertical gift-set video at a bright worktable. A woman in a beige sweater shows a skincare set, lines up cleanser, serum and cream, wraps them with tissue and a card, then lifts the sealed box.",
      "bestFor": [
        "Skincare bundles and gift sets with three or more products.",
        "Holiday or seasonal offers that need a pack-with-me moment.",
        "A 30-second 9:16 routine with one presenter and a clear reveal."
      ],
      "whatToNotice": [
        "Each product gets a clear beat on the table before it enters the box.",
        "The close-up shows tissue, card and seal for a satisfying gift reveal.",
        "Holding the sealed box at the end gives the clip a clean stopping point."
      ],
      "steps": [
        "Swap in your own set and keep generated packaging free of text.",
        "Keep the sweater, table and light fixed, and give each product one spoken beat.",
        "Check three items stay on screen and the sealed box matches the opening set."
      ],
      "faq": [
        {
          "question": "Can I use a two-piece set?",
          "answer": "Yes. Keep the open, pack and close structure, drop the extra product line and let the box show what is included."
        },
        {
          "question": "Why avoid on-pack text?",
          "answer": "AI video often turns small labels into unreadable marks. Keep packaging clean and add brand names in post-production or with a real product photo."
        },
        {
          "question": "What makes the gift angle work?",
          "answer": "Viewers see the products, the wrapping and the finished gift in one short take, so they know exactly what arrives."
        }
      ]
    }
  },
  {
    "kind": "set-watch-content",
    "id": "aidreamcapes_promo_category_fashion_try_on_reel",
    "slug": "/ai-video-generation/fashion-try-on-reel",
    "path": "/sections/v2_main/settings/data/examples/groups/0/items/6/video/watchContent",
    "publicSlug": "canvas-tote-pack-with-me",
    "label": "Canvas Tote Pack With Me: watch summary / bestFor / whatToNotice / steps / FAQ",
    "value": {
      "summary": "A 30-second vertical pack-with-me video at an entryway table. A woman in a striped shirt fills a canvas tote with a laptop, bottle, sweater and notebook, checks the handles and stitching, then puts it on her shoulder.",
      "bestFor": [
        "Canvas totes, work bags and everyday carry accessories.",
        "Capacity-focused demos that show what actually fits.",
        "A 30-second 9:16 clip with one bag and one walking beat."
      ],
      "whatToNotice": [
        "The opening asks what fits, framing the demo around capacity.",
        "Each item is named as it goes in, so viewers can judge size.",
        "A close-up checks handles, stitching and opening before she wears the bag."
      ],
      "steps": [
        "Replace the tote reference and keep its shape and handles consistent.",
        "Pick four items that match your bag's real size and name each one.",
        "Keep the striped shirt and entryway fixed, then check stitching and contents stay stable."
      ],
      "faq": [
        {
          "question": "Can I start with an empty bag?",
          "answer": "Yes. Add a short beat showing the opening and size, then continue with the item-by-item pack."
        },
        {
          "question": "What if my tote has more pockets?",
          "answer": "Swap the stitching beat for one pocket close-up; avoid adding too many features in 30 seconds."
        },
        {
          "question": "Why include the walking shot?",
          "answer": "It shows how the full bag sits on a shoulder, answering fit and comfort questions without another line."
        }
      ]
    }
  },
  {
    "kind": "set-watch-content",
    "id": "aidreamcapes_mirror_page_bf80d4528b76f1ef",
    "slug": "/ai-video-generation/product-video",
    "path": "/sections/v2_main/settings/data/visual/picker/cards/16/video/watchContent",
    "publicSlug": "vegetable-chopper-kitchen-demo",
    "label": "Multifunction Vegetable Chopper Demo: watch summary / bestFor / whatToNotice / steps / FAQ",
    "value": {
      "summary": "A 30-second vertical kitchen demo for a multifunction vegetable chopper. A woman in a white top holds the tool up, halves an onion, presses it through the grid and tips neat cubes into a hot pan.",
      "bestFor": [
        "Kitchen tools with one clear action and result.",
        "Choppers, dicers and compact prep gadgets.",
        "A 30-second 9:16 demo with one presenter and one ingredient."
      ],
      "whatToNotice": [
        "The opening names the everyday annoyance before any product detail.",
        "The close-up shows the press and the clean cubes falling into the container.",
        "The pan shot completes the prep loop and shows the result in use."
      ],
      "steps": [
        "Replace the chopper reference and keep blades, container and lid consistent.",
        "Choose one soft ingredient and keep the prep sequence to three beats.",
        "Match each line to the action, then check cube size and pan consistency."
      ],
      "faq": [
        {
          "question": "Can I use another vegetable?",
          "answer": "Yes. Pick one whose cut shape is easy to see, keep the same sequence and name the ingredient in the opening."
        },
        {
          "question": "Why show the pan?",
          "answer": "The quick tip into a hot pan places the tool in a real routine and gives the demo a natural finish."
        },
        {
          "question": "Can I add a price or store name?",
          "answer": "Keep packaging text-free in the video, then add pricing, store details or branding in your caption or edit."
        }
      ]
    }
  },
  {
    "kind": "append-array",
    "id": "aidreamcapes_v2_ind_apps",
    "slug": "/industries/apps",
    "path": "/sections/v2_main/settings/data/relatedLinks",
    "publicSlug": "/industries/apps",
    "label": "Industry hub related link -> /watch/hook-home-app-walkthrough",
    "item": {
      "label": "Watch a home app tablet walkthrough",
      "href": "/watch/hook-home-app-walkthrough"
    }
  },
  {
    "kind": "append-array",
    "id": "aidreamcapes_v2_ind_financial_services",
    "slug": "/industries/financial-services",
    "path": "/sections/v2_main/settings/data/relatedLinks",
    "publicSlug": "/industries/financial-services",
    "label": "Industry hub related link -> /watch/finance-hook-phone-demo",
    "item": {
      "label": "Watch a finance app phone demo",
      "href": "/watch/finance-hook-phone-demo"
    }
  },
  {
    "kind": "append-array",
    "id": "aidreamcapes_v2_ind_beauty_skincare",
    "slug": "/industries/beauty-skincare",
    "path": "/sections/v2_main/settings/data/relatedLinks",
    "publicSlug": "/industries/beauty-skincare",
    "label": "Industry hub related link -> /watch/skincare-gift-set-unbox-routine",
    "item": {
      "label": "Watch a skincare gift set unboxing",
      "href": "/watch/skincare-gift-set-unbox-routine"
    }
  },
  {
    "kind": "append-array",
    "id": "aidreamcapes_v2_ind_jewelry_accessories",
    "slug": "/industries/jewelry-accessories",
    "path": "/sections/v2_main/settings/data/relatedLinks",
    "publicSlug": "/industries/jewelry-accessories",
    "label": "Industry hub related link -> /watch/canvas-tote-pack-with-me",
    "item": {
      "label": "Watch a canvas tote pack-with-me",
      "href": "/watch/canvas-tote-pack-with-me"
    }
  },
  {
    "kind": "append-array",
    "id": "aidreamcapes_v2_ind_home_living",
    "slug": "/industries/home-living",
    "path": "/sections/v2_main/settings/data/relatedLinks",
    "publicSlug": "/industries/home-living",
    "label": "Industry hub related link -> /watch/vegetable-chopper-kitchen-demo",
    "item": {
      "label": "Watch a vegetable chopper kitchen demo",
      "href": "/watch/vegetable-chopper-kitchen-demo"
    }
  },
  {
    "kind": "append-array",
    "id": "aidreamcapes_v2_ai_actors_women_bria",
    "slug": "/ai-actors/women/bria",
    "path": "/sections/v2_main/settings/data/relatedLinks",
    "publicSlug": "/ai-actors/women/bria",
    "label": "Actor page related link -> /watch/hook-home-app-walkthrough",
    "item": {
      "label": "Watch a home app tablet walkthrough",
      "href": "/watch/hook-home-app-walkthrough"
    }
  },
  {
    "kind": "append-array",
    "id": "aidreamcapes_v2_ai_actors_women_nisha",
    "slug": "/ai-actors/women/nisha",
    "path": "/sections/v2_main/settings/data/relatedLinks",
    "publicSlug": "/ai-actors/women/nisha",
    "label": "Actor page related link -> /watch/finance-hook-phone-demo",
    "item": {
      "label": "Watch a finance app phone demo",
      "href": "/watch/finance-hook-phone-demo"
    }
  },
  {
    "kind": "append-array",
    "id": "aidreamcapes_v2_ai_actors_women_lila",
    "slug": "/ai-actors/women/lila",
    "path": "/sections/v2_main/settings/data/relatedLinks",
    "publicSlug": "/ai-actors/women/lila",
    "label": "Actor page related link -> /watch/skincare-gift-set-unbox-routine",
    "item": {
      "label": "Watch a skincare gift set unboxing",
      "href": "/watch/skincare-gift-set-unbox-routine"
    }
  },
  {
    "kind": "append-array",
    "id": "aidreamcapes_v2_ai_actors_women_ari",
    "slug": "/ai-actors/women/ari",
    "path": "/sections/v2_main/settings/data/relatedLinks",
    "publicSlug": "/ai-actors/women/ari",
    "label": "Actor page related link -> /watch/canvas-tote-pack-with-me",
    "item": {
      "label": "Watch a canvas tote pack-with-me",
      "href": "/watch/canvas-tote-pack-with-me"
    }
  },
  {
    "kind": "append-array",
    "id": "aidreamcapes_v2_ai_actors_women_asha",
    "slug": "/ai-actors/women/asha",
    "path": "/sections/v2_main/settings/data/relatedLinks",
    "publicSlug": "/ai-actors/women/asha",
    "label": "Actor page related link -> /watch/vegetable-chopper-kitchen-demo",
    "item": {
      "label": "Watch a vegetable chopper kitchen demo",
      "href": "/watch/vegetable-chopper-kitchen-demo"
    }
  },
  {
    "kind": "append-text",
    "id": "aidreamcapes_v2_blog_why_ai_ugc_fails_for_mobile_app_marketing",
    "slug": "/blog/why-ai-ugc-fails-for-mobile-app-marketing",
    "path": "/sections/v2_main/settings/data/sections/3/blocks/0/text",
    "publicSlug": "/blog/why-ai-ugc-fails-for-mobile-app-marketing",
    "label": "Indexed blog contextual link -> /watch/hook-home-app-walkthrough",
    "append": " The [Home App Tablet Walkthrough](/watch/hook-home-app-walkthrough) shows a glow-only app hook where the presenter carries the value while the screen stays abstract.",
    "itemHref": "/watch/hook-home-app-walkthrough"
  },
  {
    "kind": "append-text",
    "id": "aidreamcapes_v2_blog_why_ai_ugc_fails_for_b2b_saas_marketing",
    "slug": "/blog/why-ai-ugc-fails-for-b2b-saas-marketing",
    "path": "/sections/v2_main/settings/data/sections/3/blocks/0/text",
    "publicSlug": "/blog/why-ai-ugc-fails-for-b2b-saas-marketing",
    "label": "Indexed blog contextual link -> /watch/finance-hook-phone-demo",
    "append": " For a simpler consumer-app hook that keeps the interface abstract, watch the [Finance App Phone Demo](/watch/finance-hook-phone-demo).",
    "itemHref": "/watch/finance-hook-phone-demo"
  },
  {
    "kind": "append-text",
    "id": "aidreamcapes_v2_blog_from_product_page_to_viral_beauty_ad_the_ai_ugc_playbook_for_skincare_and_cosmetics_brands",
    "slug": "/blog/from-product-page-to-viral-beauty-ad-the-ai-ugc-playbook-for-skincare-and-cosmetics-brands",
    "path": "/sections/v2_main/settings/data/sections/3/blocks/0/text",
    "publicSlug": "/blog/from-product-page-to-viral-beauty-ad-the-ai-ugc-playbook-for-skincare-and-cosmetics-brands",
    "label": "Indexed blog contextual link -> /watch/skincare-gift-set-unbox-routine",
    "append": " You can see the format in action in the [Skincare Gift Set Unbox Routine](/watch/skincare-gift-set-unbox-routine), a 30-second pack-and-reveal video for a three-piece set.",
    "itemHref": "/watch/skincare-gift-set-unbox-routine"
  },
  {
    "kind": "append-text",
    "id": "aidreamcapes_v2_blog_ai_ugc_ad_generator_for_ecommerce_jewelry_and_accessories",
    "slug": "/blog/ai-ugc-ad-generator-for-ecommerce-jewelry-and-accessories",
    "path": "/sections/v2_main/settings/data/sections/2/blocks/0/text",
    "publicSlug": "/blog/ai-ugc-ad-generator-for-ecommerce-jewelry-and-accessories",
    "label": "Indexed blog contextual link -> /watch/canvas-tote-pack-with-me",
    "append": " The same rapid-testing approach works for other accessories, as in the [Canvas Tote Pack With Me](/watch/canvas-tote-pack-with-me) example, which shows what fits in one continuous take.",
    "itemHref": "/watch/canvas-tote-pack-with-me"
  },
  {
    "kind": "append-text",
    "id": "aidreamcapes_v2_blog_ugc_ads_ai_tool_for_agencies_home_and_living_campaigns",
    "slug": "/blog/ugc-ads-ai-tool-for-agencies-home-and-living-campaigns",
    "path": "/sections/v2_main/settings/data/sections/1/blocks/0/text",
    "publicSlug": "/blog/ugc-ads-ai-tool-for-agencies-home-and-living-campaigns",
    "label": "Indexed blog contextual link -> /watch/vegetable-chopper-kitchen-demo",
    "append": " For a quick home-and-living example, watch the [Multifunction Vegetable Chopper Demo](/watch/vegetable-chopper-kitchen-demo), a 30-second kitchen prep clip built around one clear action.",
    "itemHref": "/watch/vegetable-chopper-kitchen-demo"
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
  for (const name of [".env.local", ".env"]) {
    const envPath = path.resolve(process.cwd(), name);
    if (!fs.existsSync(envPath)) continue;
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const t = line.trim(); if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("="); if (i < 0) continue;
      const k = t.slice(0, i).trim(); let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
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
    if (site.slug !== "aidreamcapes") throw new Error(`Unexpected site slug ${site.slug}`);
    if (!/aivideosugc\.com$/.test(site.primaryDomain ?? "")) throw new Error("Site domain is not aivideosugc.com");
    const protectedRows = () => tx.livePage.findMany({ where: { siteId: { not: SITE_ID } }, orderBy: { id: "asc" }, select: { id: true, contentJson: true } });
    const protectedBefore = hash(await protectedRows());
    const rowIds = [...new Set(CHANGES.map((c) => c.id))];
    const rows = await tx.livePage.findMany({ where: { siteId: SITE_ID, id: { in: rowIds } }, select: { id: true, siteId: true, slug: true, contentJson: true, updatedAt: true } });
    if (rows.length !== rowIds.length) throw new Error(`Some owning LivePage rows were not found: ${rowIds.filter((id) => !rows.some((r) => r.id === id)).join(", ")}`);
    const plans = new Map();
    const operations = [];
    for (const change of CHANGES) {
      const row = rows.find((r) => r.id === change.id);
      if (!row) throw new Error(`Missing row ${change.id}`);
      if (row.slug !== change.slug) throw new Error(`Row slug mismatch for ${change.id}: ${row.slug} != ${change.slug}`);
      let plan = plans.get(change.id);
      if (!plan) {
        plan = { row, next: structuredClone(row.contentJson), baseHash: hash(row.contentJson) };
        plans.set(change.id, plan);
      }
      const current = getAt(row.contentJson, change.path);
      if (change.kind === "set-watch-content") {
        if (current !== undefined) throw new Error(`watchContent already exists at ${change.id}:${change.path}; refusing overwrite`);
        const card = getAt(row.contentJson, change.path.replace(/\/video\/watchContent$/, ""));
        if (!card || card.publicSlug !== change.publicSlug) throw new Error(`publicSlug mismatch at ${change.id}:${change.path}`);
        if (!card.video?.src) throw new Error(`video missing at ${change.id}:${change.path}`);
        setAt(plan.next, change.path, change.value);
        operations.push({ entityType: "live_page", id: change.id, field: "contentJson", path: change.path, publicSlug: change.publicSlug, label: change.label, kind: change.kind, previousValue: null, value: change.value, baseHash: hash(change.value) });
      } else if (change.kind === "append-array") {
        if (!Array.isArray(current)) throw new Error(`Expected array at ${change.id}:${change.path}`);
        if (current.some((item) => item?.href === change.item.href)) throw new Error(`Link already exists at ${change.id}:${change.path}`);
        const next = [...current, change.item];
        setAt(plan.next, change.path, next);
        operations.push({ entityType: "live_page", id: change.id, field: "contentJson", path: change.path, publicSlug: change.publicSlug, label: change.label, kind: change.kind, previousValue: current, value: next, appended: change.item, baseHash: hash(next) });
      } else if (change.kind === "append-text") {
        if (typeof current !== "string" || !current.trim()) throw new Error(`Expected non-empty string at ${change.id}:${change.path}`);
        if (current.includes(change.append.trim()) || current.includes(change.itemHref ?? "__never__")) throw new Error(`Append text already present at ${change.id}:${change.path}`);
        const next = current + change.append;
        setAt(plan.next, change.path, next);
        operations.push({ entityType: "live_page", id: change.id, field: "contentJson", path: change.path, publicSlug: change.publicSlug, label: change.label, kind: change.kind, previousValue: current, value: next, appended: change.append, baseHash: hash(next) });
      } else {
        throw new Error(`Unknown change kind ${change.kind}`);
      }
    }
    const updates = [...plans.values()].map((p) => ({ id: p.row.id, slug: p.row.slug, updatedAt: p.row.updatedAt, baseHash: p.baseHash, nextHash: hash(p.next), contentJson: p.next }));
    if (APPLY) {
      for (const u of updates) {
        const result = await tx.livePage.updateMany({ where: { siteId: SITE_ID, id: u.id, updatedAt: u.updatedAt }, data: { contentJson: u.contentJson } });
        if (result.count !== 1) throw new Error(`Concurrent change detected for ${u.id}; no content was overwritten`);
      }
      const readback = await tx.livePage.findMany({ where: { siteId: SITE_ID, id: { in: updates.map((u) => u.id) } }, select: { id: true, contentJson: true } });
      for (const u of updates) {
        const rb = readback.find((r) => r.id === u.id);
        if (!rb) throw new Error(`Readback missing ${u.id}`);
        if (hash(rb.contentJson) !== u.nextHash) throw new Error(`Readback mismatch for ${u.id}`);
      }
      const protectedAfter = hash(await protectedRows());
      if (protectedBefore !== protectedAfter) throw new Error("Other site data changed during update");
    }
    const [relation] = await tx.$queryRaw`SELECT to_regclass('public."SitePublishedState"')::text AS relation`;
    const derived = relation.relation ? await tx.sitePublishedState.findUnique({ where: { siteId: SITE_ID }, select: { revision: true, contentHash: true } }) : null;
    return {
      ok: true, siteId: SITE_ID, confirm: CONFIRM, applying: APPLY,
      source: "current relational LivePage.contentJson",
      protectedBefore, protectedAfter: APPLY ? hash(await protectedRows()) : protectedBefore,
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
