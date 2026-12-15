/**
 * AI Image quick-start presets.
 *
 * The instruction text is part of the product contract: the server used to
 * prepend it to the customer prompt for a chosen `toolId`. The composer now
 * writes the same sentence into the prompt itself (editable) so the customer
 * can see and refine what is sent, so both sides must read the text from this
 * one module.
 */

export type WorkspaceImageTool =
  | "custom"
  | "white-background"
  | "change-background"
  | "lifestyle-photos"
  | "model-photos";

/**
 * The instruction injected for each preset. `custom` injects nothing: it is the
 * free-form entry the prompt box itself provides (kept for stored drafts and
 * older links, not offered as a chip).
 */
export const IMAGE_TOOL_INSTRUCTIONS: Record<Exclude<WorkspaceImageTool, "custom">, string> = {
  "white-background": "Isolate the product from the uploaded reference on a clean, uniform pure-white background (RGB 255,255,255). Preserve the actual product's shape, colors, label and visible details.",
  "change-background": "Replace the background of the uploaded product photo using the user's description. Preserve the actual product's appearance and visible details.",
  "lifestyle-photos": "Place the actual uploaded product in a natural lifestyle setting described by the user. Preserve its appearance and visible details. Do not invent product claims.",
  "model-photos": "Create a model presentation of the actual uploaded product using the user's description. Preserve product appearance and details. Do not invent product functionality or claim a specific person's identity."
};

export const IMAGE_TOOL_KEYS: WorkspaceImageTool[] = ["custom", ...Object.keys(IMAGE_TOOL_INSTRUCTIONS) as Array<Exclude<WorkspaceImageTool, "custom">>];

/**
 * Quick-start chips above the prompt, in presentation order.
 *
 * A chip only selects the purpose. The instruction is added by the server, so
 * the prompt box stays the customer's own description — earlier the chip wrote
 * the instruction into the box, which pushed the customer's text down and made
 * the control look like an unexplained wall of English.
 */
export const IMAGE_PRESET_CHIPS: Array<{ id: Exclude<WorkspaceImageTool, "custom">; label: string; hint: string }> = [
  { id: "white-background", label: "White background", hint: "Pure white background; the product itself is kept as photographed." },
  { id: "change-background", label: "Change background", hint: "Replace the background, keep the product unchanged." },
  { id: "lifestyle-photos", label: "Lifestyle photo", hint: "Place the product in a real-life setting you describe." },
  { id: "model-photos", label: "Model photo", hint: "Show the product with a model, without inventing claims." }
];
