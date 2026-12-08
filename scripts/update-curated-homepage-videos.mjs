// Promote the four homepage seller examples into the workspace showcase.
// Field-level update of the existing curated rows (no snapshot/import), scoped
// to site_aidreamcapes. Prompts reference the product photo as @img1 and the
// finished ad poster as @img2 so "Use this video" restores the tokens too.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const SITE_ID = "site_aidreamcapes";
const SLUGS = ["showcase-01", "showcase-02", "showcase-03", "showcase-04"];
const VIDEO_KEYS = ["sellerSerumAd", "sellerCandleAd", "sellerSneakerAd", "sellerSupplementAd"];

// Homepage copy points at the 640px storefront files; the workspace app serves
// the generated 320px responsive variant from its own public assets.
function workspaceImage(src) {
  if (!src || !src.startsWith("/ai-image-generation/")) return src;
  return `/assets/sites/site_aidreamcapes/v2-responsive/ai-image-generation/${src.split("/").pop().replace(/\.webp$/, "--320.webp")}`;
}

function promptFor(item) {
  const caption = item.caption ?? item.t ?? "";
  return [
    `${item.t}. ${item.d}`.replace(/\s+/g, " ").trim(),
    `Create a ${item.length ?? 15}-second vertical UGC ad. Use @img1 as the product photo and keep the product's shape, color, label, and packaging accurate. Use @img2 as the framing reference for the presenter scene.`,
    `Open on the product, cut to a creator holding it toward the camera and speaking naturally, then end with the on-screen caption "${caption}". Keep claims factual and based on the product details.`
  ].join("\n\n");
}

async function main() {
  const page = await prisma.livePage.findFirst({
    where: { siteId: SITE_ID, slug: "/" },
    select: { contentJson: true }
  });
  const experience = page?.contentJson?.sections?.v2_main?.settings?.data?.homeExperience;
  const reviews = page?.contentJson?.sections?.v2_main?.settings?.data?.reviews?.items ?? [];
  if (!experience?.videos) throw new Error("Homepage experience data not found");

  const picks = VIDEO_KEYS.map((key, index) => {
    const video = experience.videos[key];
    const item = reviews.find((entry) => entry.video === key);
    if (!video || !item) throw new Error(`Missing homepage video or review item for ${key}`);
    return { key, index, video, item };
  });

  for (const { index, video, item } of picks) {
    const slug = SLUGS[index];
    const cover = workspaceImage(video.poster?.src ?? item.img?.src);
    const frames = [workspaceImage(item.srcImg?.src), workspaceImage(item.img?.src)].filter(Boolean);
    const data = {
      title: item.t,
      creator: item.who ?? "Homepage creator",
      coverPath: cover,
      durationSeconds: item.length ?? video.duration ?? 15,
      aspect: "9:16",
      tags: ["homepage", "product photo"],
      promptTemplate: promptFor(item),
      referenceFrames: frames,
      status: "published",
      sortOrder: index + 1
    };
    await prisma.workspaceCuratedVideo.update({
      where: { siteId_slug: { siteId: SITE_ID, slug } },
      data
    });
    console.log(`updated ${slug}: ${data.title}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
