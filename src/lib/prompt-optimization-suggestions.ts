import type { PromptOptimizationSuggestion } from "@/lib/prompt-optimization-variants";

/**
 * Context-specific fallback suggestions for optimizer results that predate
 * AI suggestions (saved history) or when a model response omitted them.
 * The rules inspect the actual prompt so the chips still point to real fixes
 * instead of showing generic static copy.
 */
const MAX_SUGGESTIONS = 3;

function quotedLines(block: string): string[] {
  return Array.from(
    block.matchAll(/"([^"\n]{2,400})"|“([^”\n]{2,400})”/g),
    (match) => (match[1] ?? match[2] ?? "").trim()
  ).filter(Boolean);
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function videoFallbackSuggestions(prompt: string): PromptOptimizationSuggestion[] {
  const suggestions: PromptOptimizationSuggestion[] = [];
  const seen = new Set<string>();
  const add = (label: string, feedback: string) => {
    if (suggestions.length >= MAX_SUGGESTIONS) return;
    const key = normalizeKey(label);
    if (!key || seen.has(key)) return;
    seen.add(key);
    suggestions.push({ label, feedback });
  };

  const staticSections = prompt.match(/^\s*Static Description\s*:/gmi)?.length ?? 0;
  const audioSections = prompt.match(/^\s*Audio\s*:/gmi)?.length ?? 0;
  if (staticSections > 1 || audioSections > 1) {
    add(
      "Remove repeated sections",
      "Keep one Dynamic Description, Static Description and Audio block; remove duplicate prompt sections while preserving the same story and product facts."
    );
  }

  const cutBlocks = prompt
    .split(/(?=^\s*Cut\s+\d+\b)/mi)
    .filter((block) => /^\s*Cut\s+\d+\b/im.test(block));
  let speakingCuts = 0;
  let labelLikeLines = 0;
  let firstQuote = "";
  let lastQuote = "";
  let longSilentBeat: { cut: number; seconds: number } | null = null;
  for (const block of cutBlocks) {
    const quotes = quotedLines(block);
    if (quotes.length) {
      speakingCuts += 1;
      if (!firstQuote) firstQuote = quotes[0];
      lastQuote = quotes[quotes.length - 1];
      labelLikeLines += quotes.filter((quote) => /^(?:this is|the label\b|the front label\b|the title (?:describes|calls)|the bottle (?:holds|is labeled)|it(?:'|’)s (?:described|labeled))\b/i.test(quote)).length;
      continue;
    }
    const timing = /^\s*Cut\s+(\d+)\s*\(\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*s\s*\)/im.exec(block);
    if (timing) {
      const seconds = Number(timing[3]) - Number(timing[2]);
      if (seconds > 2.5 && (!longSilentBeat || seconds > longSilentBeat.seconds)) {
        longSilentBeat = { cut: Number(timing[1]), seconds };
      }
    }
  }

  if (labelLikeLines >= Math.max(2, Math.ceil(speakingCuts * 0.4))) {
    add(
      "Make dialogue more natural",
      "Rewrite the label-style lines into a natural, conversational hook-to-CTA script while keeping confirmed product facts and your key spoken points unchanged."
    );
  }
  if (longSilentBeat) {
    add(
      "Shorten the silent beat",
      `Cut ${longSilentBeat.cut} is silent for about ${longSilentBeat.seconds} seconds; reduce it to 1–2 seconds or add a short voiceover while keeping the same flow and product facts.`
    );
  }
  if (firstQuote && /^(?:this is|the label\b|the front label\b|the bottle\b|it(?:'|’)s\b)/i.test(firstQuote)) {
    add(
      "Improve the opening hook",
      "Open the first two seconds with a natural, curiosity-driven hook instead of a product label line, keeping the same confirmed product facts."
    );
  }
  if (lastQuote && (lastQuote.length < 36 || /on amazon\.?$|available (?:on|at) /i.test(lastQuote))) {
    add(
      "Strengthen the closing line",
      "Make the closing line a clearer, more natural call to action without adding new claims, discounts or urgency."
    );
  }
  if (!/close-up|macro|detail shot|tight product/i.test(prompt)) {
    add(
      "Add product close-up",
      "Add one clean close-up of the product or label while keeping the same story, duration and confirmed product facts."
    );
  }

  add(
    "Improve the opening hook",
    "Make the first one or two seconds more curiosity-driven and immediate while keeping the confirmed product facts and dialogue unchanged."
  );
  add(
    "Add product close-up",
    "Add one clean product close-up or label detail shot while keeping the same story, duration and confirmed product facts."
  );
  add(
    "Tighten the pacing",
    "Tighten the cut timing and remove slow moments while keeping every required product fact and spoken line unchanged."
  );
  return suggestions;
}

function imageFallbackSuggestions(prompt: string): PromptOptimizationSuggestion[] {
  const suggestions: PromptOptimizationSuggestion[] = [];
  if (/headline|copy space|text block|logo space/i.test(prompt)) {
    suggestions.push({
      label: "Balance copy space",
      feedback: "Keep cleaner negative space for the overlay copy and shift the product slightly so the composition feels balanced and intentional."
    });
  }
  if (!/shadow|rim light|directional light|window light/i.test(prompt)) {
    suggestions.push({
      label: "Refine lighting",
      feedback: "Make the lighting more intentional and dimensional with a clear light direction and grounded contact shadow while keeping the product appearance unchanged."
    });
  }
  if (!/background|minimal|clean|negative space/i.test(prompt)) {
    suggestions.push({
      label: "Simplify the background",
      feedback: "Reduce background distractions and keep the product as the clear hero without changing its real appearance, colors or packaging."
    });
  }
  suggestions.push({
    label: "Tighten product focus",
    feedback: "Keep the product as the clear hero with crisp focus and a cleaner composition while preserving its real appearance, aspect ratio and colors."
  });
  suggestions.push({
    label: "Refine framing",
    feedback: "Adjust the crop and product placement to create a cleaner hero composition while keeping the same scene and confirmed product facts."
  });
  suggestions.push({
    label: "Refine material detail",
    feedback: "Bring out natural material texture, contact shadows and crisp product edges while preserving the true colors, logo and packaging."
  });
  const seen = new Set<string>();
  return suggestions.filter((suggestion) => {
    const key = normalizeKey(suggestion.label);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, MAX_SUGGESTIONS);
}

const SUGGESTION_CJK = /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/;
const SUGGESTION_LOCKED_LABEL = /\b(?:\d+\s*(?:s|sec|secs|second|seconds)|version|duration|runtime|aspect ratio|resolution|1080p|720p|480p|4k|9:16|16:9|1:1)\b/i;
const SUGGESTION_RISKY_ADD = /\b(?:add|include|confirm|mention|state|emphasize|highlight|insert|put|call out)\b[^.!?]{0,70}\b(?:dosage|dose|ingredients?|clinical|medical|cure|guarantee|free shipping|shipping|discount|price|pricing|review|rating|ranking|offer|promo|sale|sales number|fda|thermogenic|metabolism)\b/i;
const SUGGESTION_AWKWARD_PHRASE = /\b(?:dosage line|first-second|second hook|first and second hook|proof asset|label asset|cta)\b/i;
const SUGGESTION_LOCKED_FEEDBACK = [
  /\b(?:make|create|cut|turn|convert|produce)\b[^.!?]{0,30}\b(?:a\s+)?\d{1,2}\s*(?:s|sec|secs|seconds?)\b[^.!?]{0,12}\b(?:version|cut|edit|spot|video|ad|prompt)\b/i,
  /\b\d{1,2}\s*(?:s|sec|secs|seconds?)\b[^.!?]{0,15}\b(?:version|cut|edit|spot|video|ad|prompt)\b/i,
  /\b(?:make|create|cut|turn|convert|produce)\b[^.!?]{0,30}\b(?:shorter|longer)\b[^.!?]{0,15}\b(?:version|video|spot|ad|prompt)\b/i,
  /\b(?:change|alter|adjust|modify)\b[^.!?]{0,30}\b(?:duration|length|runtime|aspect ratio|resolution|format|language)\b/i,
  /\b\d{1,2}[- ]?(?:second|seconds?)\b[^.!?]{0,12}\b(?:version|cut|edit|spot|video|ad|prompt)\b/i
];

/** Reject suggestions that are machine-translation-hostile jargon, ask for
 * locked workbench settings to change, or try to add unconfirmed claims. */
export function isPromptOptimizationSuggestionAllowed(label: string, feedback: string): boolean {
  const cleanLabel = label.replace(/\s+/g, " ").trim();
  const cleanFeedback = feedback.replace(/[ \t]+/g, " ").trim();
  if (!cleanLabel || !cleanFeedback) return false;
  if (cleanLabel.length > 40 || cleanFeedback.length > 240) return false;
  if (SUGGESTION_CJK.test(cleanLabel) || SUGGESTION_CJK.test(cleanFeedback)) return false;
  if (!/[A-Za-z]/.test(cleanLabel) || !/[A-Za-z]/.test(cleanFeedback)) return false;
  if (cleanLabel.split(/\s+/).length > 5) return false;
  if (SUGGESTION_LOCKED_LABEL.test(cleanLabel)) return false;
  if (SUGGESTION_AWKWARD_PHRASE.test(cleanLabel) || SUGGESTION_AWKWARD_PHRASE.test(cleanFeedback)) return false;
  if (SUGGESTION_RISKY_ADD.test(cleanFeedback) || SUGGESTION_RISKY_ADD.test(cleanLabel)) return false;
  if (SUGGESTION_LOCKED_FEEDBACK.some((pattern) => pattern.test(cleanFeedback))) return false;
  return true;
}

export function fallbackPromptOptimizationSuggestions(
  medium: "video" | "image",
  prompt: string
): PromptOptimizationSuggestion[] {
  const normalized = String(prompt ?? "").trim();
  if (!normalized) {
    return medium === "image"
      ? imageFallbackSuggestions("")
      : videoFallbackSuggestions("");
  }
  return medium === "image" ? imageFallbackSuggestions(normalized) : videoFallbackSuggestions(normalized);
}

/** Prefer validated model suggestions (2–3); fill from the context-aware
 * fallback only when the model returned fewer than two (including none). */
export function ensurePromptOptimizationSuggestions(
  medium: "video" | "image",
  prompt: string,
  preferred?: PromptOptimizationSuggestion[]
): PromptOptimizationSuggestion[] {
  const cleanPreferred = (preferred ?? [])
    .filter((item) => isPromptOptimizationSuggestionAllowed(item.label, item.feedback))
    .slice(0, MAX_SUGGESTIONS);
  if (cleanPreferred.length >= 2) return cleanPreferred;
  const merged = [...cleanPreferred];
  const seen = new Set(cleanPreferred.map((item) => normalizeKey(item.label)));
  for (const fallback of fallbackPromptOptimizationSuggestions(medium, prompt)) {
    if (merged.length >= MAX_SUGGESTIONS) break;
    const key = normalizeKey(fallback.label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(fallback);
  }
  return merged;
}
