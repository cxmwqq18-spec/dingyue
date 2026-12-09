import type { SceneId } from "./types";

export const WORKSPACE_VIEWS = ["home", "multi", "tools", "agent", "video", "images", "chat", "subtitles", "product", "videoLink", "actors", "batch", "library", "assets", "presenters", "account", "twin", "clone", "inspirations", "analytics", "teams", "developer", "rewards", "starterOffer"] as const;
export type WorkspaceView = typeof WORKSPACE_VIEWS[number];
export function isWorkspaceView(value: unknown): value is WorkspaceView {
  return typeof value === "string" && (WORKSPACE_VIEWS as readonly string[]).includes(value);
}

export const WORKSPACE_MODULES: { id: WorkspaceView; title: string; summary: string; group: "main" | "create" | "explore"; status?: "planned" | "simulation" }[] = [
  { id: "home", title: "UGC Video", summary: "Start your next UGC video.", group: "main" },
  // AI Multi: the owner asked for the entry now and a "coming soon" surface
  // until the multi-shot workflow ships.
  { id: "multi", title: "AI Multi", summary: "Cast several presenters and let them interact around one product.", group: "main" },
  { id: "chat", title: "AI Assistant", summary: "Chat with an assistant for video ideas, scripts, and product marketing advice.", group: "main" },
  // First-video $1 offer: the nav entry and home card only render while the
  // customer is eligible or still holds the purchased offer (workspace.tsx).
  { id: "starterOffer", title: "First Video Offer", summary: "Claim your first 15s product video for $1.", group: "main" },
  { id: "tools", title: "All Tools", summary: "Find a tool for your next project.", group: "main" },
  { id: "library", title: "Library", summary: "Resume saved videos and download your results.", group: "main" },
  // Assets is the reusable media library: customer uploads plus presenter
  // portraits, shared by the composer's "Add media" picker, so it sits next
  // to Library in the sidebar.
  { id: "assets", title: "Assets", summary: "Reuse your product photos and presenter portraits in any project.", group: "main" },
  // Presenter library: the built-in cast (read-only) and the customer's own
  // presenters. Assets only lists the customer's own uploads now.
  { id: "presenters", title: "AI Presenters", summary: "Browse the built-in presenters and the ones you created, then use one in a video.", group: "main" },
  { id: "agent", title: "Text to Video", summary: "Turn a written idea and product details into an editable video storyboard.", group: "create" },
  { id: "video", title: "AI Video", summary: "Start a video from your own description and reference photos.", group: "create" },
  { id: "images", title: "AI Image", summary: "Create product images from your description and reference photos.", group: "create" },
  // videoLink (URL to Video, /app/create/url-to-video) is hidden from the sidebar
  // and All Tools for now per the site owner; the route and entry intents still work.
  { id: "product", title: "Product Links", summary: "Import product pages into your product library, then create videos without leaving the page.", group: "create" },
  { id: "actors", title: "AI Avatar", summary: "Browse presenters, preview voices or add your own portrait.", group: "create" },
  { id: "subtitles", title: "Subtitle Studio", summary: "Pick a finished video and burn in subtitles, promo lines, or product copy.", group: "create" },
  { id: "inspirations", title: "Inspirations", summary: "Browse video and photo ideas, then use one in your own project.", group: "explore" },
  { id: "twin", title: "AI Twin", summary: "Save a presenter profile and preview the workflow before voice training is available.", group: "explore" },
  { id: "clone", title: "Ad Clone", summary: "Start from a reference ad structure and rebuild it around your product.", group: "explore" },
  { id: "analytics", title: "Performance", summary: "Import your advertising results and compare creative performance.", group: "explore" },
  { id: "teams", title: "Teams & Brands", summary: "Manage team access, brand profiles, and product facts you have reviewed.", group: "explore" },
  { id: "developer", title: "Developer access", summary: "Manage API keys and webhook endpoints for your workspace.", group: "explore" },
];

export function workspaceViewHref(basePath: string, view: WorkspaceView): string {
  return `${basePath}/app/create/${workspaceViewSegment(view)}`;
}

/**
 * Sidebar visibility allowlist.
 *
 * Only these views keep a permanent entry in the left navigation. Every other
 * view stays fully reachable: the route keeps working for deep links and the
 * entry lives in the "All features" drawer. Add a view here to give it a
 * permanent sidebar entry again.
 */
/**
 * Sidebar groups. Rendered permanently (no collapsible drawer): the site owner
 * asked for every module to be reachable in one click.
 */
export const WORKSPACE_NAV_GROUPS: { id: "main" | "characters" | "explore"; title?: string; views: WorkspaceView[] }[] = [
  { id: "main", views: ["home", "multi", "subtitles"] },
  { id: "characters", title: "Character Creation", views: ["presenters", "twin"] },
  { id: "explore", title: "Explore", views: ["library", "assets", "inspirations", "clone", "chat"] }
];

export type WorkspaceDrawerEntry = { id: WorkspaceView; title: string; summary: string; status?: "planned" | "simulation" };

/** Signature tools surfaced in the All Tools hero. */
export const WORKSPACE_FEATURED: readonly WorkspaceView[] = ["twin", "clone"];

/** Tools that stay listed on the All Tools page after the owner hid the rest. */
export const WORKSPACE_ALL_TOOL_VIEWS: readonly WorkspaceView[] = ["subtitles", "inspirations"];

/**
 * Modules that intentionally have no row in WORKSPACE_MODULES: they are opened
 * from the composer with parameters, so they only need a drawer entry.
 */
export const WORKSPACE_DRAWER_EXTRA: WorkspaceDrawerEntry[] = [
  { id: "batch", title: "Batch", summary: "Turn one prompt into a batch of drafts." }
];

/**
 * "All features" drawer groups. Deliberately excluded:
 * - `videoLink`: hidden from navigation by the site owner (see note above).
 * - `rewards`: the referral programme is not active yet, the page is a placeholder.
 * - `agent`, `video`, `images`, `product`, `analytics`, `teams`, `developer`,
 *   `batch`: removed from the drawer on 2026-12-09 at the site owner's request.
 *   The routes keep working for deep links; the create tabs on the composer stay.
 */

// Base editors keep their established segments. Individual tools use their
// own short segment directly below /app/create.
export const WORKSPACE_VIEW_SEGMENTS = {
  video: "ai-video-generation",
  images: "ai-image-generation",
  actors: "ai-actors",
  videoLink: "url-to-video",
  product: "product-links",
  agent: "text-to-video",
  multi: "ai-multi",
  starterOffer: "starter-offer",
} as const;
export type WorkspaceViewSegment = keyof typeof WORKSPACE_VIEW_SEGMENTS;

export function workspaceViewSegment(view: WorkspaceView): string {
  return (WORKSPACE_VIEW_SEGMENTS as Record<string, string | undefined>)[view] ?? view;
}

export type WorkspaceQuickStart = { label: string; sceneId: SceneId; aspect?: "9:16" | "1:1" | "16:9"; duration?: 6 | 10 | 15 | 30 };
