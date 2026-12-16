/**
 * 工作台 6 套统一 Prompt style（2026-12-17 改版设计稿 AFTER_UNIFIED）。
 *
 * 与视频模板（WORKSPACE_VIDEO_TEMPLATES）同 id、同标题、1:1 联动。
 * 只放纯数据，客户端组件与服务端都能安全导入。
 */
export type UnifiedPromptStyle = {
  slug: string;
  title: string;
  summary: string;
  isDefault: boolean;
};

export const UNIFIED_PROMPT_STYLES: readonly UnifiedPromptStyle[] = [
  { slug: "general_product", title: "General Product Video", summary: "Clear all-round showcase of your product in real use.", isDefault: true },
  { slug: "hook_ad", title: "Hook & Convert Ad", summary: "Fast first-second hook, one selling point, and clear CTA.", isDefault: false },
  { slug: "ugc_review", title: "UGC Creator Review", summary: "Authentic phone-shot review with natural first-person tone.", isDefault: false },
  { slug: "product_demo", title: "Product Demo & Details", summary: "Macro textures, step-by-step usage, or before/after proof.", isDefault: false },
  { slug: "voiceover_explainer", title: "Voiceover Explainer", summary: "Off-camera narration paired with clean visual proof.", isDefault: false },
  { slug: "cinematic_launch", title: "Cinematic Launch", summary: "Slow confident camera moves and dramatic studio lighting.", isDefault: false }
];

export const UNIFIED_PROMPT_STYLE_ORDER: Record<string, number> = Object.fromEntries(UNIFIED_PROMPT_STYLES.map((style, index) => [style.slug, index]));

/** 旧版 7 套 PromptSkill slug → 新 6 套的兼容映射（历史草稿/请求仍可解析）。 */
export const PROMPT_STYLE_SLUG_ALIASES: Record<string, string> = {
  "wan30-ecommerce": "general_product",
  "ad-campaign": "hook_ad",
  "ugc-creator-video": "ugc_review",
  "product-shot-catalog": "product_demo",
  "faceless-explainer": "voiceover_explainer",
  "post-looks": "cinematic_launch",
  "reel-typography": "general_product"
};

export function normalizePromptStyleSlug(slug?: string | null): string {
  const raw = String(slug ?? "").trim();
  if (!raw) return "";
  return PROMPT_STYLE_SLUG_ALIASES[raw] ?? raw;
}
