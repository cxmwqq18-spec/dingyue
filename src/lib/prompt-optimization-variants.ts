/**
 * Shared structured optimizer output shape. One optimizer run can return
 * multiple ready-to-use prompt variants, each with an AI-written English
 * title and process summary for the picker UI.
 */
export type PromptOptimizationVariant = {
  title: string;
  summary: string;
  optimizedPrompt: string;
};

/** A context-specific next-step suggestion generated for the current prompt. */
export type PromptOptimizationSuggestion = {
  /** Short English chip label shown in the refine panel. */
  label: string;
  /** Complete feedback sentence filled into the feedback box when clicked. */
  feedback: string;
};

export function combinePromptVariants(variants: PromptOptimizationVariant[]): string {
  return variants.map((variant, index) => `Version ${index + 1}\n${variant.optimizedPrompt}`).join("\n\n");
}
