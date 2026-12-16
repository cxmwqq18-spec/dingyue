import type { Wan30VideoTypeId } from "./wan30-video-prompt-types";

export type WorkspaceVideoTemplate = {
  /** Same id as the unified prompt style (WAN30_VIDEO_TYPES entry). */
  id: Wan30VideoTypeId;
  title: string;
  summary: string;
  prompt: string;
  aspect?: "9:16" | "1:1" | "16:9";
  duration?: 6 | 10 | 15 | 30;
  cover: string;
  tags: string[];
};

/**
 * 六套标准视频模板（2026-12-17 改版设计稿 AFTER_UNIFIED）。
 * 与右侧 Prompt style 一一对应（同 id / 同标题），所有默认时长 ≤ 15s。
 */
export const WORKSPACE_VIDEO_TEMPLATES: WorkspaceVideoTemplate[] = [
  {
    id: "general_product",
    title: "General Product Video",
    summary: "Clear all-round showcase of your product in real use.",
    prompt: "Showcase [your product] in a bright natural setting. Open with a clean hero shot, show one key feature in use, add a close detail shot, and finish on a clean brand frame.",
    aspect: "16:9",
    duration: 10,
    cover: "/assets/sites/site_aidreamcapes/workspace/templates/general_product.svg",
    tags: ["Default"]
  },
  {
    id: "hook_ad",
    title: "Hook & Convert Ad",
    summary: "Fast first-second hook, one selling point, and clear CTA.",
    prompt: "Create a fast vertical ad for [your product]. Start with a bold visual hook in the first 2 seconds, prove one key benefit in action, and close with a clean call-to-action frame.",
    aspect: "9:16",
    duration: 15,
    cover: "/assets/sites/site_aidreamcapes/workspace/templates/hook_ad.svg",
    tags: ["TikTok / Reels Ad"]
  },
  {
    id: "ugc_review",
    title: "UGC Creator Review",
    summary: "Authentic phone-shot review with natural first-person tone.",
    prompt: "Create a natural phone-shot UGC review of [your product]. Film in a lived-in room with soft window light, handheld framing, casual first-person speech, and show real hands-on use.",
    aspect: "9:16",
    duration: 15,
    cover: "/assets/sites/site_aidreamcapes/workspace/templates/ugc_review.svg",
    tags: ["Authentic UGC"]
  },
  {
    id: "product_demo",
    title: "Product Demo & Details",
    summary: "Macro textures, step-by-step usage, or before/after proof.",
    prompt: "Create a clear step-by-step demo of [your product]. Highlight the material texture up close, show each usage step cleanly in order, and finish with the visible result.",
    aspect: "16:9",
    duration: 15,
    cover: "/assets/sites/site_aidreamcapes/workspace/templates/product_demo.svg",
    tags: ["Detail & Demo"]
  },
  {
    id: "voiceover_explainer",
    title: "Voiceover Explainer",
    summary: "Off-camera narration paired with clean visual proof.",
    prompt: "Create a 15-second voiceover explainer for [your product] with no on-camera host. Pair calm narration with hands-only shots and simple visual cutaway cues explaining how it works.",
    aspect: "9:16",
    duration: 15,
    cover: "/assets/sites/site_aidreamcapes/workspace/templates/voiceover_explainer.svg",
    tags: ["No-Face Narration"]
  },
  {
    id: "cinematic_launch",
    title: "Cinematic Launch",
    summary: "Slow confident camera moves and dramatic studio lighting.",
    prompt: "Create a cinematic launch film for [your product]. Use moody studio rim lighting, slow confident camera tracking, macro material highlights, and end on a clean hero silhouette.",
    aspect: "16:9",
    duration: 15,
    cover: "/assets/sites/site_aidreamcapes/workspace/templates/cinematic_launch.svg",
    tags: ["Premium Brand"]
  }
];

/** 旧的 7 套模板 id 仍可能存在于历史草稿 / 链接中：统一映射到新 6 套。 */
const LEGACY_TEMPLATE_ID_ALIASES: Record<string, Wan30VideoTypeId> = {
  general: "general_product",
  product_ad: "hook_ad",
  tiktok_ad: "hook_ad",
  social_reels: "ugc_review",
  how_to_demo: "product_demo"
};

export function legacyWorkspaceVideoTemplateId(id?: string | null): Wan30VideoTypeId | undefined {
  const raw = String(id ?? "").trim();
  if (!raw) return undefined;
  if (WORKSPACE_VIDEO_TEMPLATES.some((template) => template.id === raw)) return raw as Wan30VideoTypeId;
  return LEGACY_TEMPLATE_ID_ALIASES[raw];
}

export function workspaceVideoTemplate(id: string): WorkspaceVideoTemplate {
  const normalized = legacyWorkspaceVideoTemplateId(id) ?? WORKSPACE_VIDEO_TEMPLATES[0].id;
  return WORKSPACE_VIDEO_TEMPLATES.find((template) => template.id === normalized) ?? WORKSPACE_VIDEO_TEMPLATES[0];
}
