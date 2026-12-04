/**
 * Legacy media-detail links still present in a few reviewed content records.
 *
 * The redirects at these paths are permanent, but internal links should not
 * make visitors or crawlers pay for a redirect hop. Keep this map explicit:
 * matching by title or by a fuzzy slug would silently rewrite unrelated links.
 */
const LEGACY_MEDIA_HREF_TARGETS: Readonly<Record<string, string>> = {
  "/ai-video-generation/first-bite-of-a-berry-bowl": "/industries/food-drinks/berry-bowl-first-bite-reel",
  "/ai-video-generation/first-sip-of-a-citrus-drink": "/industries/food-drinks/citrus-drink-sensory-sip",
  "/ai-video-generation/full-turn-of-a-linen-shirt": "/industries/fashion-clothing/linen-shirt-360-showcase",
  "/ai-video-generation/home-app-walkthrough-opener": "/industries/apps/home-app-tablet-walkthrough",
  "/ai-video-generation/powder-burst-around-a-kettlebell": "/industries/sports-gym/kettlebell-powder-reveal-reel",
  "/ai-video-generation/spoken-lesson-about-skin-care": "/industries/beauty-skincare/face-cream-skincare-lesson",
  "/ai-video-generation/studio-style-watch-close-up": "/industries/jewelry-accessories/cinematic-watch-detail",
  "/ai-video-generation/black-milk-frother-morning-demo": "/industries/home-living/black-milk-frother-morning-demo",
  "/ai-video-generation/green-notebook-desk-ritual": "/industries/home-living/green-notebook-desk-ritual",
  "/ai-video-generation/magnetic-power-bank-snap-on-unboxing": "/industries/electronics/magnetic-power-bank-snap-on-unboxing",
  "/ai-video-generation/sealed-box-order-unboxing": "/industries/e-commerce/sealed-box-order-unboxing",
  "/ai-video-generation/unboxing-experience": "/ai-video-generation/product-video"
};

/**
 * Project a legacy /ai-video-generation/<slug> content link onto its final
 * public URL while preserving a query string or fragment. Every other href is
 * returned untouched.
 */
export function canonicalizeAidreamcapesLegacyMediaHref(value: string): string {
  if (!value.startsWith("/ai-video-generation/")) return value;

  const suffixAt = value.search(/[?#]/);
  const path = (suffixAt === -1 ? value : value.slice(0, suffixAt)).replace(/\/+$/, "");
  const suffix = suffixAt === -1 ? "" : value.slice(suffixAt);
  const target = LEGACY_MEDIA_HREF_TARGETS[path];
  return target ? `${target}${suffix}` : value;
}
