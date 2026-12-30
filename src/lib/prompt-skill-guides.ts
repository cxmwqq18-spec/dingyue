/**
 * Customer-facing copy for the prompt styles shown in the workspace picker.
 *
 * The long internal skill instructions live in PromptSkill.skillMd and are never
 * shown to customers; this file only carries short, plain-language "best for"
 * hints, a full style description, and one illustrative before/after example
 * per style or enhancement.
 */
export type PromptSkillGuideExample = {
  /** What the customer types in the composer. */
  input: string;
  /** Shortened excerpt of the kind of rewritten prompt the style produces. */
  output: string;
};

export type PromptSkillGuide = {
  /** Full, plain-language description shown in the style & enhancement guide. */
  description: string;
  bestFor: string[];
  examples: PromptSkillGuideExample[];
};

export const PROMPT_SKILL_GUIDES: Record<string, PromptSkillGuide> = {
  "higgsfield-ugc-product-local": {
    description: "Put your product front and center in a product-first demo. Use an off-screen voiceover with optional hands-on shots; no on-camera presenter is shown.",
    bestFor: [
      "A product-first video where packaging and label stay the star",
      "Quick product showcase without an on-camera presenter"
    ],
    examples: [
      {
        input: "Stainless steel water bottle, one-hand lid, 15s vertical, product photo attached",
        output:
          "Style & Mood: UGC iPhone aesthetic — soft window light, STATIC locked-off framing, social media vertical format. Narrative Summary: PRODUCT-INTRO → PRODUCT-DEMO-A → PRODUCT-DEMO-B → PRODUCT-RESULT..."
      }
    ]
  },
  "higgsfield-ugc-review-local": {
    description: "A natural, unpolished creator speaks directly to the camera in a lived-in setting, reviews your product and can demonstrate use, visible results, and before/after comparisons.",
    bestFor: [
      "Creator-style reviews, demos and shop visits",
      "Showing product use, consumption, or a requested before/after result",
      "When you want a natural first-person recommendation in a real setting"
    ],
    examples: [
      {
        input: "Creator review of this supplement, 30s vertical: show taking one tablet with water as directed, then a before/after comparison. Use only confirmed usage and results; add real comparison photos if available.",
        output:
          "Style & Mood: UGC iPhone aesthetic — handheld selfie framing in a lived-in room. Narrative Summary: a creator introduces the product, demonstrates the confirmed use, shows the requested before/after result, and closes with a natural recommendation..."
      }
    ]
  },
  "higgsfield-ugc-tutorial-local": {
    description: "A clear step-by-step demonstration of how your product works, with an on-camera presenter and captions for each step.",
    bestFor: [
      "Step-by-step product instructions",
      "Demonstrating how a product works with clear before/after states"
    ],
    examples: [
      {
        input: "How to use this coffee foam maker, 15s vertical, show each step",
        output:
          "Style & Mood: UGC iPhone aesthetic — clean counter top-down framing. Narrative Summary: Step 1 Add milk → Step 2 Press once → Step 3 Pour the foam → clean result hold..."
      }
    ]
  },
  "higgsfield-ugc-unboxing-local": {
    description: "A creator opens the package on camera, reveals the product, and shares a natural first impression.",
    bestFor: [
      "Opening a package and revealing the product",
      "Showing the first look, packaging details and the real product inside"
    ],
    examples: [
      {
        input: "Unbox this gift set, 15s vertical, show the box reveal and first look",
        output:
          "Style & Mood: UGC iPhone aesthetic — warm tabletop unboxing setup. Narrative Summary: sealed package → open reveal → product close-up → satisfied final hold..."
      }
    ]
  },
  "higgsfield-ugc-try-on-local": {
    description: "The same creator wears and styles your product on camera to show fit, fabric, details, and different looks.",
    bestFor: [
      "Clothing, shoes and accessories try-on videos",
      "Showing fit, fabric details and styling changes with the same creator"
    ],
    examples: [
      {
        input: "Same creator tries on this linen shirt, 15s vertical, show fit and fabric",
        output:
          "Style & Mood: UGC iPhone aesthetic — handheld mirror-free try-on framing. Narrative Summary: everyday outfit → shirt swap reveal → twirl fit check → fabric detail → final look..."
      }
    ]
  },
  "higgsfield-ugc-website-local": {
    description: "A host presents your website or app on camera while real screenshots appear on screen. No fake UI is generated.",
    bestFor: [
      "Promoting a website, app or SaaS product",
      "When you have real screenshots to show alongside a host speaking to camera"
    ],
    examples: [
      {
        input: "Website demo for my booking app, 15s vertical, screenshot attached",
        output:
          "Style & Mood: UGC iPhone aesthetic — natural selfie framing with real screenshot overlays. Narrative Summary: host introduces a booking task, walks through the real screen, and ends with the result..."
      }
    ]
  },
  "higgsfield-brand-film-local": {
    description: "A polished cinematic film for your brand, storefront, or product, with deliberate lighting, camera moves, and sound. A presenter is optional.",
    bestFor: [
      "A cinematic brand, storefront or product film",
      "Atmospheric videos with polished lighting, camera moves and sound"
    ],
    examples: [
      {
        input: "Cinematic brand film for a small coffee shop, 15s 16:9, no voiceover",
        output:
          "Style & Mood: cinematic brand film — warm practical lighting, slow tracking shots, shallow depth of field. Narrative Summary: opening storefront detail → pour and texture close-ups → warm final brand frame..."
      }
    ]
  },
  "higgsfield-ad-multiplier-local": {
    description: "Creates multiple versions of one ad idea so you can test different audiences, angles, scenes, or markets. Verified facts stay consistent across versions.",
    bestFor: [
      "Turning one ad idea into several testable versions",
      "Comparing audiences, angles, scenes or markets without changing verified facts"
    ],
    examples: [
      {
        input: "Make 3 versions of my bottle ad: busy parents, gym goers, office workers",
        output:
          "Version 1 — Style & Mood: UGC iPhone aesthetic, warm kitchen window light... Dynamic Description: Cut 1 (0-2.5s) ... Cut 4 (11-15s) ... Audio: Off-screen parent voiceover... Version 2 — [complete clean prompt for gym goers]..."
      }
    ]
  },
  "higgsfield-marketing-adapt-video-local": {
    description: "Uses the pacing and persuasion structure of a reference ad to create an original video for your own product, without copying its people, lines, or footage.",
    bestFor: [
      "Borrowing the pacing and persuasion flow of a reference ad",
      "Creating an original video around your own product without copying the reference"
    ],
    examples: [
      {
        input: "Use this reference ad structure: pain → failed old option → product reveal → result → CTA; make it about my bottle",
        output:
          "Style & Mood: UGC iPhone aesthetic — soft window light, handheld selfie framing... Narrative Summary: pain → old option fails → product reveal → visible result → clear next step... Dynamic Description: Cut 1 (0-2.5s) ... Cut 4 (11-15s) ... Audio: Natural creator voiceover..."
      }
    ]
  },
  "higgsfield-marketing-hook-variants-local": {
    description: "Rewrites only the opening hook of an existing video while keeping the rest of the video unchanged.",
    bestFor: [
      "Trying new ways to open an existing video",
      "Testing several first-three-second hooks while keeping the rest of the video intact"
    ],
    examples: [
      {
        input: "Keep my 15s bottle ad from 3s onward, give me 3 different openings",
        output:
          "Version 1 — Style & Mood: UGC iPhone aesthetic... Dynamic Description: Cut 1 (0-3s) bottle drops into frame with the opening line \"One hand is all this lid needs.\" Hard cut to. Cut 2 (3-15s) original body retained unchanged... Audio: Natural creator voiceover..."
      }
    ]
  }
};
