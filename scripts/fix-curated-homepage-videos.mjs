// Keep the workspace showcase aligned with the four homepage seller examples.
// Field-level update against the existing curated/template rows; scoped to
// site_aidreamcapes. No snapshots, imports, or full-site generation.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const SITE_ID = "site_aidreamcapes";
const MEDIA = "https://www.aivideosugc.com/ai-video-generation";
const ADS = "/assets/sites/site_aidreamcapes/v2-responsive/ai-image-generation";

const PICKS = [
  {
    slug: "showcase-01",
    video: `${MEDIA}/serum-nightly-glow-p10.mp4`,
    cover: `${ADS}/teams1-home-r1-ad-640--320.webp`,
    prompt: (caption) => `15s vertical UGC ad for this serum. Use @img1 as the product photo and keep the bottle shape, label, and color exact. Use @img2 for framing. A creator in a bathrobe holds the serum toward the camera and says: "${caption}". End on the bottle.`,
    tag: "Skincare"
  },
  {
    slug: "showcase-02",
    video: `${MEDIA}/candle-cozy-gift-p10.mp4`,
    cover: `${ADS}/teams1-home-r2-ad-640--320.webp`,
    prompt: (caption) => `15s vertical UGC ad for this candle. Use @img1 as the product photo and keep the jar, wax color, and label exact. Use @img2 for framing. A creator in a cozy living room holds the lit candle to camera and says: "${caption}". End on the candle.`,
    tag: "Home fragrance"
  },
  {
    slug: "showcase-03",
    video: `${MEDIA}/sneakers-every-day-p10.mp4`,
    cover: `${ADS}/teams1-home-r4-ad-640--320.webp`,
    prompt: (caption) => `15s vertical UGC ad for these sneakers. Use @img1 as the product photo and keep the shape, stitching, and color exact. Use @img2 for framing. A creator on front steps holds one sneaker toward the camera and says: "${caption}". End on the pair.`,
    tag: "Footwear"
  },
  {
    slug: "showcase-04",
    video: `${MEDIA}/supplement-morning-routine-p10.mp4`,
    cover: `${ADS}/teams1-home-r3-ad-640--320.webp`,
    prompt: (caption) => `15s vertical UGC ad for this supplement. Use @img1 as the product photo and keep the bottle shape, label, and color exact. Use @img2 for framing. A creator in a kitchen holds the bottle beside a glass of water and says: "${caption}". End on the bottle.`,
    tag: "Supplements"
  }
];

const TEMPLATE_COVERS = {
  general: `${ADS}/teams1-home-r1-ad-640--320.webp`,
  product_ad: `${ADS}/teams1-home-r2-ad-640--320.webp`,
  tiktok_ad: `${ADS}/teams1-home-r4-ad-640--320.webp`,
  ugc_review: `${ADS}/teams1-home-r3-ad-640--320.webp`
};

async function main() {
  const page = await prisma.livePage.findFirst({ where: { siteId: SITE_ID, slug: "/" }, select: { contentJson: true } });
  const reviews = page?.contentJson?.sections?.v2_main?.settings?.data?.reviews?.items ?? [];
  const captionFor = (title) => {
    const item = reviews.find((entry) => entry.t === title);
    return item?.caption ?? "See how it fits into my routine";
  };

  for (const pick of PICKS) {
    const row = await prisma.workspaceCuratedVideo.findUnique({ where: { siteId_slug: { siteId: SITE_ID, slug: pick.slug } }, select: { title: true } });
    if (!row) throw new Error(`Missing curated row ${pick.slug}`);
    await prisma.workspaceCuratedVideo.update({
      where: { siteId_slug: { siteId: SITE_ID, slug: pick.slug } },
      data: {
        coverPath: pick.cover,
        videoPath: pick.video,
        tags: [pick.tag],
        promptTemplate: pick.prompt(captionFor(row.title)),
        status: "published",
        sortOrder: Number(pick.slug.slice(-2))
      }
    });
    console.log(`curated ${pick.slug} -> ${pick.tag}`);
  }

  const hidden = await prisma.workspaceCuratedVideo.updateMany({
    where: { siteId: SITE_ID, slug: { notIn: PICKS.map((pick) => pick.slug) } },
    data: { status: "draft" }
  });
  console.log(`curated drafts: ${hidden.count}`);

  const keepTemplates = Object.keys(TEMPLATE_COVERS);
  const hiddenTemplates = await prisma.workspaceVideoTemplate.updateMany({
    where: { siteId: SITE_ID, slug: { notIn: keepTemplates } },
    data: { status: "draft" }
  });
  for (const [slug, coverPath] of Object.entries(TEMPLATE_COVERS)) {
    await prisma.workspaceVideoTemplate.update({
      where: { siteId_slug: { siteId: SITE_ID, slug } },
      data: { status: "published", coverPath }
    });
  }
  console.log(`template drafts: ${hiddenTemplates.count}; photo covers updated: ${keepTemplates.length}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
