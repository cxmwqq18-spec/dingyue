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
      "Sharpen the opening hook",
      "Open the first two seconds with a natural, curiosity-driven hook instead of a product label line, keeping the same confirmed product facts."
    );
  }
  if (lastQuote && (lastQuote.length < 36 || /on amazon\.?$|available (?:on|at) /i.test(lastQuote))) {
    add(
      "Strengthen the closing CTA",
      "Make the closing line a clearer, more natural call to action without adding new claims, discounts or urgency."
    );
  }
  if (!/close-up|macro|detail shot|tight product/i.test(prompt)) {
    add(
      "Add a product detail shot",
      "Add one clean close-up of the product or label while keeping the same story, duration and confirmed product facts."
    );
  }

  add(
    "Polish the opening hook",
    "Make the first one or two seconds more curiosity-driven and immediate while keeping the confirmed product facts and dialogue unchanged."
  );
  add(
    "Add a product detail shot",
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
  const cleanPreferred = (preferred ?? []).slice(0, MAX_SUGGESTIONS);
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
