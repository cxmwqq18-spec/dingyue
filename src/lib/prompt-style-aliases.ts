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
  { slug: "higgsfield-ugc-product-local", title: "UGC Product Hero", summary: "Product-first UGC ad with a silent helper, voiceover and a four-beat product arc.", isDefault: true },
  { slug: "higgsfield-ugc-review-local", title: "UGC Creator Review", summary: "Creator-led talking-head review and shop visit with authentic iPhone UGC pacing.", isDefault: false },
  { slug: "higgsfield-ugc-tutorial-local", title: "UGC Tutorial", summary: "Step-by-step hands-on product demo with clear mechanics, state changes and readable steps.", isDefault: false },
  { slug: "higgsfield-ugc-unboxing-local", title: "UGC Unboxing", summary: "Sealed package to reveal, product focus and satisfied payoff in a crisp UGC unboxing arc.", isDefault: false },
  { slug: "higgsfield-ugc-try-on-local", title: "UGC Try-On", summary: "Eight-beat UGC try-on with outfit continuity, twirl reveal and hand-free fabric macro shots.", isDefault: false },
  { slug: "higgsfield-ugc-website-local", title: "Website & SaaS Ad", summary: "Host-led website or SaaS ad pairing natural selfie speech with real screenshot overlays.", isDefault: false },
  { slug: "higgsfield-brand-film-local", title: "Brand Film", summary: "Cinematic brand or storefront film with physics, lighting, lens and sound continuity.", isDefault: false },
  { slug: "higgsfield-ad-multiplier-local", title: "Ad Multiplier", summary: "Independent ad variations across audience, market, product angle or scene without changing confirmed facts.", isDefault: false },
  { slug: "higgsfield-marketing-adapt-video-local", title: "Ad Structure Remix", summary: "Borrow a reference ad persuasion structure into an original script and video prompt.", isDefault: false },
  { slug: "higgsfield-marketing-hook-variants-local", title: "Hook Variants", summary: "Replace only the opening hook while preserving the retained body, join point and audio continuity.", isDefault: false }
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
