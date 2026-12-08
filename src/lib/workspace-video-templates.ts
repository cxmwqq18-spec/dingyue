import type { Wan30VideoTypeId } from "./wan30-video-prompt-types";

export type WorkspaceVideoTemplate = {
  /** Same id as the existing WAN30_VIDEO_TYPES entry. */
  id: Wan30VideoTypeId;
  title: string;
  summary: string;
  prompt: string;
  aspect?: "9:16" | "1:1" | "16:9";
  duration?: 6 | 10 | 15 | 30;
  cover: string;
  tags: string[];
};

export const WORKSPACE_VIDEO_TEMPLATES: WorkspaceVideoTemplate[] = [
  {
    id: "general",
    title: "Product video",
    summary: "A clear all-round video that shows my product in use.",
    prompt:
      "Create a short product video for my product. Show it clearly in use, add one close detail shot, and end on a clean view of the product.",
    aspect: "16:9",
    duration: 10,
    cover: "/assets/sites/site_aidreamcapes/guides/li-ch02-home-composer.webp",
    tags: ["All-round"],
  },
  {
    id: "product_ad",
    title: "Product ad",
    summary: "A focused ad built around one selling point and a call to action.",
    prompt:
      "Create a short product ad for my product. Open with a clear hook, show one main selling point in use, then end on a clean shot of the product with a short call to action.",
    aspect: "16:9",
    duration: 15,
    cover: "/assets/sites/site_aidreamcapes/guides/li-ch03-confirm-modal.webp",
    tags: ["Hook", "Brand"],
  },
  {
    id: "tiktok_ad",
    title: "TikTok ad",
    summary: "A fast vertical ad that hooks in the first second.",
    prompt:
      "Create a fast vertical TikTok ad for my product. Start with a hook in the first second, keep the cuts quick, and finish with a short spoken call to action.",
    aspect: "9:16",
    duration: 10,
    cover: "/assets/sites/site_aidreamcapes/guides/li-ch04-ready.webp",
    tags: ["Vertical", "Fast"],
  },
  {
    id: "ugc_review",
    title: "UGC review",
    summary: "A casual phone-shot review with a natural first-person voice.",
    prompt:
      "Create a phone-shot UGC style review of my product. Use handheld footage, natural light and casual first-person speech, and show me using the product.",
    aspect: "9:16",
    duration: 15,
    cover: "/assets/sites/site_aidreamcapes/guides/ch05-ai-video-references.webp",
    tags: ["Authentic"],
  },
  {
    id: "social_reels",
    title: "Social Reels",
    summary: "A lifestyle Reels clip with a light, shareable rhythm.",
    prompt:
      "Create a short social Reels video for my product. Place it in a lifestyle moment, keep a light trend-aware rhythm, and close with a soft brand moment.",
    aspect: "9:16",
    duration: 10,
    cover: "/assets/sites/site_aidreamcapes/guides/li-ch12-inspirations.webp",
    tags: ["Lifestyle"],
  },
  {
    id: "cinematic_launch",
    title: "Cinematic launch",
    summary: "A premium launch film with slow camera moves and rich light.",
    prompt:
      "Create a cinematic launch video for my product. Use premium lighting and slow confident camera moves, reveal the material details, and end on a clean brand frame.",
    aspect: "16:9",
    duration: 15,
    cover: "/assets/sites/site_aidreamcapes/guides/video-real-ch11.jpg",
    tags: ["Premium"],
  },
  {
    id: "how_to_demo",
    title: "How-to demo",
    summary: "A step-by-step demo that makes my product easy to follow.",
    prompt:
      "Create a step-by-step how-to demo for my product. Show each step in order in its own shot, keep the handling accurate, and close with a call to action.",
    aspect: "16:9",
    duration: 30,
    cover: "/assets/sites/site_aidreamcapes/guides/li-ch04-creating.webp",
    tags: ["Steps"],
  },
];

export function workspaceVideoTemplate(id: Wan30VideoTypeId): WorkspaceVideoTemplate {
  return WORKSPACE_VIDEO_TEMPLATES.find((template) => template.id === id) ?? WORKSPACE_VIDEO_TEMPLATES[0];
}
