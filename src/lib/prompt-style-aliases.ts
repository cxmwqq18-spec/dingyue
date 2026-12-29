/**
 * 工作台 10 套 Higgsfield 本地 Prompt skills（2026-12-19 导入）。
 *
 * 前 7 套是可直接选择的基础视频风格（一次优化生成一条视频）；后 3 套是
 * 可叠加在基础风格上的组合操作（多版本、开头变体、参考广告改编），不再和
 * 基础风格混在同一个下拉框里。旧版 6 套工作台 slug 与旧导入 slug 通过别名
 * 映射到基础风格，历史草稿、模板与链接仍可解析。
 */
export type PromptStyleKind = "style" | "operation";

/** What the generated prompt tells the video model about on-camera people. */
export type PromptPeopleMode =
  | "no-presenter-hands-optional"
  | "on-camera-creator"
  | "on-camera-hands-presenter"
  | "on-camera-model"
  | "on-camera-presenter"
  | "presenter-optional"
  | "inherit";

export type UnifiedPromptStyle = {
  slug: string;
  title: string;
  summary: string;
  isDefault: boolean;
  kind: PromptStyleKind;
  people: PromptPeopleMode;
  peopleHint: string;
};

export const UNIFIED_PROMPT_STYLES: readonly UnifiedPromptStyle[] = [
  { slug: "higgsfield-ugc-review-local", title: "Product Review Video", summary: "A creator reviews your product on camera.", isDefault: true, kind: "style", people: "on-camera-creator", peopleHint: "Creator speaks to camera (face shown)" },
  { slug: "higgsfield-ugc-tutorial-local", title: "How-To Demo Video", summary: "Step-by-step product demo with captions.", isDefault: false, kind: "style", people: "on-camera-hands-presenter", peopleHint: "Presenter demonstrates step by step (face shown) · step captions on screen" },
  { slug: "higgsfield-ugc-unboxing-local", title: "Unboxing Video", summary: "Creator opens and reveals the product.", isDefault: false, kind: "style", people: "on-camera-creator", peopleHint: "Creator opens the package on camera (face shown)" },
  { slug: "higgsfield-ugc-try-on-local", title: "Clothing Try-On", summary: "Same creator tries on the product.", isDefault: false, kind: "style", people: "on-camera-model", peopleHint: "Creator wears and styles the product on camera (face shown)" },
  { slug: "higgsfield-ugc-website-local", title: "Website Demo Video", summary: "Host presents your website or app.", isDefault: false, kind: "style", people: "on-camera-presenter", peopleHint: "Presenter talks through the website or app (face shown)" },
  { slug: "higgsfield-brand-film-local", title: "Brand Story Video", summary: "Cinematic brand or storefront film.", isDefault: false, kind: "style", people: "presenter-optional", peopleHint: "Presenter optional (face shown when a presenter is used) · cinematic brand film" },
  { slug: "higgsfield-ugc-product-local", title: "Product Showcase Video", summary: "Product-first demo with voiceover; no presenter on screen.", isDefault: false, kind: "style", people: "no-presenter-hands-optional", peopleHint: "No presenter (no face shown) · hands optional · off-screen voiceover · no on-screen text or captions" },
  { slug: "higgsfield-ad-multiplier-local", title: "Multiple Ad Versions", summary: "Make several versions of one idea.", isDefault: false, kind: "operation", people: "inherit", peopleHint: "Works on top of your selected video style (same on-camera rule)" },
  { slug: "higgsfield-marketing-adapt-video-local", title: "Adapt a Reference Ad", summary: "Borrow a reference ad's structure.", isDefault: false, kind: "operation", people: "inherit", peopleHint: "Works on top of your selected video style (same on-camera rule)" },
  { slug: "higgsfield-marketing-hook-variants-local", title: "Different Video Openings", summary: "Rewrite only the opening hook.", isDefault: false, kind: "operation", people: "inherit", peopleHint: "Works on top of your selected video style (same on-camera rule)" }
];

export const DEFAULT_PROMPT_STYLE_SLUG = "higgsfield-ugc-review-local";

export const UNIFIED_PROMPT_STYLE_ORDER: Record<string, number> = Object.fromEntries(UNIFIED_PROMPT_STYLES.map((style, index) => [style.slug, index]));

/** Short badge for the compact style picker. */
export function promptPeopleBadge(baseSlug?: string | null): string {
  const normalizedBase = normalizePromptStyleSlug(baseSlug);
  const base = UNIFIED_PROMPT_STYLES.find((style) => style.slug === normalizedBase && style.kind === "style")
    ?? UNIFIED_PROMPT_STYLES.find((style) => style.kind === "style" && style.isDefault)
    ?? UNIFIED_PROMPT_STYLES.find((style) => style.kind === "style")
    ?? UNIFIED_PROMPT_STYLES[0];
  if (base.people === "no-presenter-hands-optional") return "Voiceover only";
  if (base.people === "presenter-optional") return "Presenter optional";
  if (base.people === "inherit") return "";
  return "On camera";
}

/** Visible one-line explanation for the selected base style and optional enhancement. */
export function promptPeopleLabel(baseSlug?: string | null): string {
  const normalizedBase = normalizePromptStyleSlug(baseSlug);
  const base = UNIFIED_PROMPT_STYLES.find((style) => style.slug === normalizedBase && style.kind === "style")
    ?? UNIFIED_PROMPT_STYLES.find((style) => style.kind === "style" && style.isDefault)
    ?? UNIFIED_PROMPT_STYLES.find((style) => style.kind === "style")
    ?? UNIFIED_PROMPT_STYLES[0];
  return `On camera: ${base.peopleHint}`;
}

/**
 * 旧 PromptSkill slug / 旧统一风格 slug → 新 10 套 Higgsfield 本地技能。
 * 保留历史草稿、模板选择与浏览器缓存中的老 slug 路径，避免 400。
 */
export const PROMPT_STYLE_SLUG_ALIASES: Record<string, string> = {
  "wan30-ecommerce": "higgsfield-ugc-product-local",
  "general_product": "higgsfield-ugc-product-local",
  // 旧的通用广告/强钩子模板映射到基础风格；多版本属于增强操作，不能冒充视频风格。
  "ad-campaign": "higgsfield-ugc-product-local",
  "hook_ad": "higgsfield-ugc-product-local",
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

export function promptStyleKind(slug?: string | null): PromptStyleKind | undefined {
  const normalized = normalizePromptStyleSlug(slug);
  if (!normalized) return undefined;
  return UNIFIED_PROMPT_STYLES.find((style) => style.slug === normalized)?.kind;
}

export function isPromptStyleOperation(slug?: string | null): boolean {
  return promptStyleKind(slug) === "operation";
}
