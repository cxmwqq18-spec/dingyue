import { sitemapIndexXml } from "@/lib/sitemap-xml";

export const AIDREAMCAPES_SITEMAP_SITE_ID = "site_aidreamcapes";
export const AIDREAMCAPES_SITEMAP_ORIGIN = "https://www.aivideosugc.com";

export type AidreamcapesSitemapKey = "watch" | "video" | "photo" | "category" | "blog";

export const AIDREAMCAPES_SITEMAP_CHILDREN = [
  { key: "watch", path: "/sitemap-watch.xml", label: "Video watch pages" },
  { key: "video", path: "/sitemap-video.xml", label: "Video detail pages" },
  { key: "photo", path: "/sitemap-photo.xml", label: "Photo pages" },
  { key: "category", path: "/sitemap-category.xml", label: "Category directories and fixed pages" },
  { key: "blog", path: "/sitemap-blog.xml", label: "Blog and guides" }
] as const satisfies ReadonlyArray<{ key: AidreamcapesSitemapKey; path: string; label: string }>;

type SitemapEntryLike = { loc: string; lastmod?: string };

function sitemapPathname(loc: string): string {
  try {
    return new URL(loc).pathname || "/";
  } catch {
    return loc.split(/[?#]/)[0] || "/";
  }
}

function isVideoDetailPath(pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length !== 3 || parts[0] !== "industries") return false;
  return !/^page\d+$/i.test(parts[2] ?? "");
}

/**
 * Split the Aidreamcapes sitemap into the five public child maps.
 *
 * `/industries/<category>/<slug>` are video detail pages (their watch twin
 * lives at `/watch/<slug>`); `/industries/<category>` and `/pageN` are
 * category directories. `/ai-image-generation/*` includes both the photo
 * tool pages and the photo detail pages, so the whole prefix belongs to the
 * photo map. Video tools and `/templates/video*` are directory/tool pages and
 * stay in the category map; `/templates/photo*` stays in the photo map.
 */
export function classifyAidreamcapesSitemapPath(pathname: string): AidreamcapesSitemapKey {
  const path = pathname.split(/[?#]/)[0] || "/";
  if (path === "/watch" || path.startsWith("/watch/")) return "watch";
  if (isVideoDetailPath(path)) return "video";
  if (
    path === "/ai-image-generation"
    || path.startsWith("/ai-image-generation/")
    || path === "/templates/photo"
    || path.startsWith("/templates/photo/")
  ) return "photo";
  if (
    path === "/blog"
    || path.startsWith("/blog/")
    || path === "/guides"
    || path.startsWith("/guides/")
  ) return "blog";
  return "category";
}

export function splitAidreamcapesSitemapEntries<T extends SitemapEntryLike>(
  entries: readonly T[]
): Record<AidreamcapesSitemapKey, T[]> {
  const split: Record<AidreamcapesSitemapKey, T[]> = {
    watch: [],
    video: [],
    photo: [],
    category: [],
    blog: []
  };
  for (const entry of entries) {
    split[classifyAidreamcapesSitemapPath(sitemapPathname(entry.loc))].push(entry);
  }
  return split;
}

function latestLastmod(entries: readonly SitemapEntryLike[]): string | undefined {
  let bestValue = Number.NEGATIVE_INFINITY;
  let best: string | undefined;
  for (const entry of entries) {
    if (!entry.lastmod) continue;
    const parsed = Date.parse(entry.lastmod);
    if (Number.isFinite(parsed) && parsed > bestValue) {
      bestValue = parsed;
      best = entry.lastmod;
    }
  }
  return best;
}

export function aidreamcapesSitemapIndexXml(
  entries: readonly SitemapEntryLike[],
  origin = AIDREAMCAPES_SITEMAP_ORIGIN
): string {
  const split = splitAidreamcapesSitemapEntries(entries);
  const sitemaps = AIDREAMCAPES_SITEMAP_CHILDREN
    .map((child) => {
      const childEntries = split[child.key];
      if (!childEntries.length) return undefined;
      return {
        loc: `${origin}${child.path}`,
        ...(latestLastmod(childEntries) ? { lastmod: latestLastmod(childEntries) } : {})
      };
    })
    .filter((item): item is { loc: string; lastmod?: string } => Boolean(item));
  return sitemapIndexXml(sitemaps);
}

export type AidreamcapesCategoryMapGroup = {
  key: string;
  label: string;
  root: string;
  directories: readonly string[];
};

/**
 * Fixed category/directory taxonomy for the Aidreamcapes site. The sitemap
 * split smoke asserts every link here exists, is indexable, and is submitted
 * by the expected child map, so category URLs cannot silently disappear or
 * move between maps after a content/code change.
 */
export const AIDREAMCAPES_CATEGORY_MAP_GROUPS: readonly AidreamcapesCategoryMapGroup[] = [
  {
    key: "industries",
    label: "Industries",
    root: "/industries",
    directories: [
      "/industries/apps",
      "/industries/beauty-skincare",
      "/industries/e-commerce",
      "/industries/education",
      "/industries/electronics",
      "/industries/explainer",
      "/industries/fashion-clothing",
      "/industries/financial-services",
      "/industries/food-drinks",
      "/industries/health-wellness",
      "/industries/home-living",
      "/industries/jewelry-accessories",
      "/industries/kids-toy",
      "/industries/other",
      "/industries/pet",
      "/industries/shoes",
      "/industries/sports-gym",
      "/industries/ugc",
      "/industries/viral"
    ]
  },
  {
    key: "platforms",
    label: "Platforms",
    root: "/platforms",
    directories: [
      "/platforms/amazon-product-photos",
      "/platforms/facebook-ads",
      "/platforms/instagram-ads",
      "/platforms/shopify-product-photos",
      "/platforms/tiktok-ads",
      "/platforms/youtube-shorts-ads"
    ]
  },
  {
    key: "occasions",
    label: "Occasions",
    root: "/occasions",
    directories: [
      "/occasions/black-friday",
      "/occasions/holidays",
      "/occasions/sale-discount"
    ]
  },
  {
    key: "templates",
    label: "Templates",
    root: "/templates",
    directories: ["/templates/video", "/templates/photo"]
  },
  {
    key: "ai-actors",
    label: "AI Actors",
    root: "/ai-actors",
    directories: [
      "/ai-actors/scene",
      "/ai-actors/age-range",
      "/ai-actors/men",
      "/ai-actors/women",
      "/ai-actors/age-range/20s",
      "/ai-actors/age-range/30s",
      "/ai-actors/age-range/40s",
      "/ai-actors/age-range/50s",
      "/ai-actors/age-range/60s-plus",
      "/ai-actors/scene/balcony",
      "/ai-actors/scene/bathroom",
      "/ai-actors/scene/beach",
      "/ai-actors/scene/bedroom",
      "/ai-actors/scene/cafe",
      "/ai-actors/scene/car",
      "/ai-actors/scene/classroom",
      "/ai-actors/scene/exercise",
      "/ai-actors/scene/fitness",
      "/ai-actors/scene/garage",
      "/ai-actors/scene/garden",
      "/ai-actors/scene/gym",
      "/ai-actors/scene/home",
      "/ai-actors/scene/hospital",
      "/ai-actors/scene/indoor",
      "/ai-actors/scene/interview",
      "/ai-actors/scene/kitchen",
      "/ai-actors/scene/living-room",
      "/ai-actors/scene/office",
      "/ai-actors/scene/outdoor",
      "/ai-actors/scene/pet",
      "/ai-actors/scene/podcast",
      "/ai-actors/scene/pool",
      "/ai-actors/scene/reporting",
      "/ai-actors/scene/shopping",
      "/ai-actors/scene/sports",
      "/ai-actors/scene/studio",
      "/ai-actors/scene/study-room",
      "/ai-actors/scene/terrace",
      "/ai-actors/scene/travel",
      "/ai-actors/scene/yoga"
    ]
  },
  {
    key: "video-tools",
    label: "Video tools",
    root: "/ai-video-generation",
    directories: [
      "/ai-video-generation/ai-twin",
      "/ai-video-generation/beauty-routine",
      "/ai-video-generation/before-after-video",
      "/ai-video-generation/black-friday-countdown",
      "/ai-video-generation/cinematic-video",
      "/ai-video-generation/fashion-try-on-reel",
      "/ai-video-generation/food-video",
      "/ai-video-generation/home-organization",
      "/ai-video-generation/how-to-video",
      "/ai-video-generation/image-to-video",
      "/ai-video-generation/product-video",
      "/ai-video-generation/promo-video",
      "/ai-video-generation/spark-ads-style-video",
      "/ai-video-generation/spokesperson-video",
      "/ai-video-generation/text-to-video",
      "/ai-video-generation/url-to-video",
      "/ai-video-generation/video-ads"
    ]
  },
  {
    key: "photo-tools",
    label: "Photo tools",
    root: "/ai-image-generation",
    directories: [
      "/ai-image-generation/white-background-photos",
      "/ai-image-generation/lifestyle-photos",
      "/ai-image-generation/model-photos",
      "/ai-image-generation/change-background",
      "/ai-image-generation/social-ad-photos",
      "/ai-image-generation/packaging-mockup",
      "/ai-image-generation/packshot-multi-angle",
      "/ai-image-generation/colorway-variations",
      "/ai-image-generation/professional-headshot",
      "/ai-image-generation/sale-campaign-key-visual",
      "/ai-image-generation/story-ad-vertical",
      "/ai-image-generation/ugc-still-ad",
      "/ai-image-generation/virtual-try-on",
      "/ai-image-generation/jewelry-positioning"
    ]
  },
  {
    key: "core",
    label: "Fixed site pages",
    root: "/",
    directories: [
      "/about-us",
      "/pricing",
      "/partners",
      "/ai-info",
      "/contact-us",
      "/faq",
      "/glossary",
      "/inspiration",
      "/digital-delivery",
      "/trust-and-safety",
      "/privacy",
      "/terms",
      "/cookies",
      "/refunds",
      "/content",
      "/children-privacy",
      "/state-privacy"
    ]
  }
];

export function aidreamcapesFixedCategoryLinks(): Array<{ path: string; group: string }> {
  const links: Array<{ path: string; group: string }> = [];
  for (const group of AIDREAMCAPES_CATEGORY_MAP_GROUPS) {
    links.push({ path: group.root, group: group.key });
    for (const path of group.directories) links.push({ path, group: group.key });
  }
  return links;
}
