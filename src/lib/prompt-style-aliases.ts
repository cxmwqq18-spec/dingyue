/**
 * 工作台 10 套 Higgsfield 本地 Prompt styles（2026-12-19 导入）。
 *
 * 第一项为站点默认技能；旧版 6 套工作台 slug 与旧导入 slug 通过别名映射到新技能，
 * 历史草稿、模板与链接仍可解析。
 */
export type UnifiedPromptStyle = {
  slug: string;
  title: string;
  summary: string;
  isDefault: boolean;
};

export const UNIFIED_PROMPT_STYLES: readonly UnifiedPromptStyle[] = [
  { slug: "higgsfield-ugc-product-local", title: "Product Showcase", summary: "Put your product front and center with a clear voiceover and a simple hands-on demo.", isDefault: true },
  { slug: "higgsfield-ugc-review-local", title: "Creator Review", summary: "A creator talks naturally about your product in a real-life setting.", isDefault: false },
  { slug: "higgsfield-ugc-tutorial-local", title: "How-To Tutorial", summary: "Show each step clearly so viewers can see how your product works.", isDefault: false },
  { slug: "higgsfield-ugc-unboxing-local", title: "Unboxing", summary: "Open the package, reveal the product and share the first impression.", isDefault: false },
  { slug: "higgsfield-ugc-try-on-local", title: "Outfit Try-On", summary: "Show the same creator wearing and styling your product from every angle.", isDefault: false },
  { slug: "higgsfield-ugc-website-local", title: "Website Demo", summary: "A host presents your website or app while real screenshots appear on screen.", isDefault: false },
  { slug: "higgsfield-brand-film-local", title: "Brand Film", summary: "A cinematic brand or storefront film with polished lighting, camera moves and sound.", isDefault: false },
  { slug: "higgsfield-ad-multiplier-local", title: "Ad Variations", summary: "Turn one ad idea into several versions to test different audiences, angles or scenes.", isDefault: false },
  { slug: "higgsfield-marketing-adapt-video-local", title: "Reference Ad Remake", summary: "Use the pacing and persuasion flow of a reference ad for your own original video.", isDefault: false },
  { slug: "higgsfield-marketing-hook-variants-local", title: "Different Openings", summary: "Keep the rest of your video and test new ways to open it.", isDefault: false }
];

export const UNIFIED_PROMPT_STYLE_ORDER: Record<string, number> = Object.fromEntries(UNIFIED_PROMPT_STYLES.map((style, index) => [style.slug, index]));

/**
 * 旧 PromptSkill slug / 旧统一风格 slug → 新 10 套 Higgsfield 本地技能。
 * 保留历史草稿、模板选择与浏览器缓存中的老 slug 路径，避免 400。
 */
export const PROMPT_STYLE_SLUG_ALIASES: Record<string, string> = {
  "wan30-ecommerce": "higgsfield-ugc-product-local",
  "general_product": "higgsfield-ugc-product-local",
  "ad-campaign": "higgsfield-ad-multiplier-local",
  "hook_ad": "higgsfield-ad-multiplier-local",
  "ugc-creator-video": "higgsfield-ugc-review-local",
  "ugc_review": "higgsfield-ugc-review-local",
  "product-shot-catalog": "higgsfield-ugc-tutorial-local",
  "product_demo": "higgsfield-ugc-tutorial-local",
  "faceless-explainer": "higgsfield-ugc-product-local",
  "voiceover_explainer": "higgsfield-ugc-product-local",
  "post-looks": "higgsfield-brand-film-local",
  "cinematic_launch": "higgsfield-brand-film-local",
  "reel-typography": "higgsfield-ugc-tutorial-local"
};

export function normalizePromptStyleSlug(slug?: string | null): string {
  const raw = String(slug ?? "").trim();
  if (!raw) return "";
  return PROMPT_STYLE_SLUG_ALIASES[raw] ?? raw;
}
