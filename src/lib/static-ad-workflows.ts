/**
 * Built-in static ad image workflows available in the AI Image composer.
 *
 * The five ad workflows mirror the local marketing skill packs; the first
 * entry is the default product-image polish workflow so the Optimize button
 * works without requiring a campaign-specific choice.
 */
export type StaticAdWorkflowOption = {
  slug: string;
  title: string;
  summary: string;
  isDefault?: boolean;
};

export const STATIC_AD_WORKFLOWS: readonly StaticAdWorkflowOption[] = [
  {
    slug: "static-ad-product-image",
    title: "Product image",
    summary: "Polish a product image prompt with clear framing, lighting and accurate product details.",
    isDefault: true
  },
  {
    slug: "higgsfield-marketing-feedback-to-ads-local",
    title: "Ads from customer reviews",
    summary: "Turn real customer feedback into static ad concepts and prompts."
  },
  {
    slug: "higgsfield-marketing-research-to-ads-local",
    title: "Ads from product research",
    summary: "Turn product facts and competitor notes into fresh static ad concepts and prompts."
  },
  {
    slug: "higgsfield-marketing-headline-variants-local",
    title: "New headline versions",
    summary: "Keep the ad layout and test new headline options."
  },
  {
    slug: "higgsfield-marketing-resize-ads-local",
    title: "Resize for placements",
    summary: "Adapt an ad for a specific size or placement without stretching."
  },
  {
    slug: "higgsfield-marketing-localize-ads-local",
    title: "Translate & localize ads",
    summary: "Adapt ad copy for another language or market while keeping claims and packaging accurate."
  }
] as const;

export const DEFAULT_STATIC_AD_WORKFLOW_SLUG = STATIC_AD_WORKFLOWS[0].slug;

export function findStaticAdWorkflow(slug?: string | null): StaticAdWorkflowOption {
  const normalized = String(slug ?? "").trim();
  return STATIC_AD_WORKFLOWS.find((workflow) => workflow.slug === normalized)
    ?? STATIC_AD_WORKFLOWS[0];
}
