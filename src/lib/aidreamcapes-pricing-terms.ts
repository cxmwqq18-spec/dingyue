/**
 * Package terms currently purchasable on the Aidreamcapes storefront.
 * Six- and twelve-month terms stay in the published pricing content and Price
 * rows as hidden configuration until their checkout/delivery model is live.
 */
export const AIDREAMCAPES_VISIBLE_PRICING_TERMS = ["1"] as const;

export function aidreamcapesPricingTermEnabled(value: string): boolean {
  return (AIDREAMCAPES_VISIBLE_PRICING_TERMS as readonly string[]).includes(value);
}
