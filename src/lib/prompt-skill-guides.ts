/**
 * Customer-facing detail copy for the prompt styles shown in the workspace picker.
 *
 * The long internal skill instructions live in PromptSkill.skillMd and are never
 * shown to customers; this file only carries short, plain-language "best for"
 * hints and one illustrative before/after example per style.
 */
export type PromptSkillGuideExample = {
  /** What the customer types in the composer. */
  input: string;
  /** Shortened excerpt of the kind of rewritten prompt the style produces. */
  output: string;
};

export type PromptSkillGuide = {
  bestFor: string[];
  examples: PromptSkillGuideExample[];
};

export const PROMPT_SKILL_GUIDES: Record<string, PromptSkillGuide> = {
  "wan30-ecommerce": {
    bestFor: [
      "Any product video when you are not sure which style fits",
      "A clear, complete structure: product, scene, shot order, sound and constraints"
    ],
    examples: [
      {
        input: "Stainless steel water bottle, one-hand lid, 15s vertical, product photo attached",
        output:
          "Real product photography, brushed steel keeps its natural highlights and believable weight. 15s, 9:16, 1080P product showcase with one selling point: one-hand opening. Shot 1 [0-3s]: slow push-in on the bottle standing on a light matte counter... Avoid finger clipping, drifting label text, and the lid floating after release."
      }
    ]
  },
  "product-shot-catalog": {
    bestFor: [
      "Main image videos, single-benefit demos, before/after, how-to, detail and launch shots",
      "When you want a specific shot type instead of a general product video"
    ],
    examples: [
      {
        input: "Main image video for a stainless steel bottle, 15s vertical, highlight the brushed texture",
        output:
          "15s, 9:16 main-image video focused on one thing: the brushed texture. Background sampled from the bottle's metal grey, slightly lifted; soft key light from the upper left. Shot 2 [3-7s]: a controlled band of light sweeps left to right and the brushed grain glints as it passes, then settles."
      }
    ]
  },
  "ugc-creator-video": {
    bestFor: [
      "Creator-style review, product-first demo, unboxing, try-on and tutorial videos",
      "When the tone should feel handheld and real, not studio-polished"
    ],
    examples: [
      {
        input: "First-person creator review of this bottle, 30s vertical, focus on one-hand opening",
        output:
          "Native handheld vertical footage in a lived-in room with window light, no studio polish. The creator makes no unverified claims about capacity or insulation. Shot 2 [3-9s]: close-up, thumb presses the lid button and the lid pops open while the other hand stays on the desk..."
      }
    ]
  },
  "faceless-explainer": {
    bestFor: [
      "Narrated explainers, history-style stories, kids videos and picture stories with no on-camera host",
      "When voiceover and visuals must line up within a fixed length"
    ],
    examples: [
      {
        input: "45s vertical explainer: why a vacuum bottle stays cool outside with hot water inside",
        output:
          "Clean explainer look alternating real shots and simple diagrams; no host, only hands and the bottle. 0-9s: real shot, hands unscrew the lid and pour hot water... 18-30s: diagram of the double wall with heat stopping at the inner layer. Voiceover stays within the time budget."
      }
    ]
  },
  "reel-typography": {
    bestFor: [
      "Word-synced captions, on-screen keywords, tier lists, metric cards and kinetic text for a talking-head clip",
      "Words and numbers come only from what is actually said"
    ],
    examples: [
      {
        input: "Add word-by-word captions to a talking-head clip and turn key numbers into a trend card, 15s vertical",
        output:
          "Captions sit inside the bottom safe area, white with a thin outline; the current word turns warm yellow. Captions match the spoken words exactly and are never rewritten. When two comparable numbers are spoken, a frosted trend card rises from the bottom edge with the old value on the left and the new value at the end of the line..."
      }
    ]
  },
  "post-looks": {
    bestFor: [
      "Recolour or relight an existing clip, or build a layered reveal",
      "Everything else — people, motion, timing, lip sync, audio and on-screen text — stays untouched"
    ],
    examples: [
      {
        input: "Make this clip warm and low-saturation, keep original captions and lip sync, 15s vertical",
        output:
          "Colour only: shift white balance warmer, cut saturation by about 20%, lift shadows slightly, keep highlights from clipping. Keep position, people, shot order, framing, lip sync and original audio unchanged. Keep all on-screen text — words, font, position and timing — exactly as it is."
      }
    ]
  },
  "ad-campaign": {
    bestFor: [
      "Short video ads with a clear goal: a hook, one selling point with visible proof, and a call to action",
      "Any goal — awareness, clicks or conversion — without invented discounts or claims"
    ],
    examples: [
      {
        input: "Drop-proof phone case, 15s vertical ad, conversion goal, product photo attached",
        output:
          "Real product photography, 15s, 9:16, 1080P ad with a conversion goal and one selling point: drop protection. Hook = result first: second 1 shows the phone already fitted in the case, steady on a light table... ends on a clear call to action. No invented discounts, ratings or guarantees."
      }
    ]
  }
};
