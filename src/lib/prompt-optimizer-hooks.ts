export type PromptOptimizerPhase = "queued" | "starting" | "calling_model" | "checking_result" | "repairing" | "finalizing";

export type PromptOptimizerHooks = {
  onPhase?: (phase: PromptOptimizerPhase) => void | Promise<void>;
};
