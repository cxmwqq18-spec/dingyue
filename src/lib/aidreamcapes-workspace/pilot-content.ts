import actorsData from "./actors.json";

export type DetailPilotContent = {
  howTo: string[];
  whatToChange: string[];
  mistakes: string[];
  faq: { q: string; a: string }[];
};

export type ActorPilotContent = {
  profile: string;
  voice: string;
  scripts: string[];
  faq: { q: string; a: string }[];
};

export const DETAIL_PILOT_SLUGS: ReadonlySet<string> = new Set([
  // photo detail pilot
  "cream-candle-jar",
  "canvas-tote-sidewalk",
  "color-variants",
  "clothing-try-on",
  "story-ad-vertical",
  "professional-headshot",
  "matcha-bowl-set-on-linen",
  "jewelry-try-on-layered-gold-necklaces",
  "crossbody-try-on-fabric-messenger-bag",
  "gift-reveal-product-bundle",
  // video detail pilot (slugs are the rendered detail.slug values after rewrites)
  "hook-home-app-walkthrough",
  "phone-grip-app-demo-ugc",
  "app-screen-walkthrough-ugc",
  "clay-mask-texture-demo",
  "coral-lipstick-swatch",
  "fragrance-reveal-reaction",
  "green-clay-mask-sunday-reset",
  "beauty-routine-video",
  "jelly-mask-sunday-reset",
  "shopping-shop-aisle-update",
  "pink-serum-dropper-routine",
  // video detail expansion 2026-12-24
  "berry-citrus-iced-drink",
  "budget-tool-desk-explainer",
  "cardigan-turn-reel",
  "coffee-maker-how-to-demo",
  "stemless-earbud-product-detail",
  "hot-sauce-taco-drizzle",
  "kitchen-tool-lesson-demo",
  "orange-glass-ring-lamp-glow",
  "mug-color-reveal-hook",
  "color-block-unboxing-ugc",
  "trail-bottle-detail",
  "sealed-box-order-unboxing",
  "wooden-stacker-play-demo",
  "black-milk-frother-morning-demo",
  "running-shoe-color-lineup",
  "black-espresso-machine-counter-demo",
  "night-serum-order-packing",
  "silver-magnetic-ring-snap-on-demo",
  "headphone-creator-review",
  "folded-trousers-detail",
  // video detail expansion 3 2026-12-25
  "white-laceup-sneaker-styling",
  "phone-stand-speaker-desk",
  "canvas-tote-product-detail",
  "tinted-balm-detail",
  "protein-pouch-gym-detail",
  "cufflink-detail-demo",
  "yoga-mat-stretch-ugc",
  "green-notebook-desk-ritual",
  "package-reveal-unboxing-ugc",
  "speaker-feature-detail",
  "yogurt-demo-spoonful-tasted",
  "skincare-order-packing-reel",
  "360-showcase-linen-shirt",
  "mirror-selfie-denim",
  "pump-moisturizer-routine-reel",
  "pet-brush-living-room-demo",
  "cinematic-watch-detail",
  "sage-overshirt-unboxing",
  "interview-street-interview-answer",
  "kettlebell-powder-reveal-reel"
]);

export const ACTOR_PILOT_NAMES: ReadonlySet<string> = new Set([
  "adrian",
  "mateo",
  "amara",
  "anika",
  "anjali",
  "ari",
  "asha",
  "bria",
  "caleb",
  "casey"
]);

export function buildDetailPilotContent(detail: {
  kind: "video" | "photo";
  card: {
    label: string;
    line?: string;
    prompt: string;
    aspect?: string;
    duration?: number | string;
    tool?: string;
  };
  ownerLabel?: string;
}): DetailPilotContent {
  const { card } = detail;
  const label = card.label;
  const format = card.aspect ?? "the example format";
  const tool = card.tool ? card.tool.replace(/-/g, " ") : detail.kind === "photo" ? "AI image" : "AI video";
  const intro = card.line?.trim() || `${label} is a product example made with ${tool}.`;
  const isPhoto = detail.kind === "photo";

  if (isPhoto) {
    return {
      howTo: [
        `Open the workspace from the “Use this template” button. Replace the reference with your own product photo while keeping the same framing and light direction.`,
        `Edit the prompt for ${label}: keep the composition and replace the product description, surface and props with details from your own listing.`,
        `Generate a few variations in ${format}, then keep the one where the product shape, label placement and background stay accurate.`
      ],
      whatToChange: [
        `Product: replace “${label}” with your item and describe its material, colour and label position.`,
        `Setting: change the surface, background and light source to match the campaign or marketplace listing.`,
        `Composition: keep clean space for a headline or price sticker if the image will be used in an ad.`
      ],
      mistakes: [
        "Letting the product change shape, colour or label between the reference and the generated image.",
        "Adding readable brand names, badges or props that were not in the original listing.",
        "Filling the frame with too many objects so the product is no longer the clear subject."
      ],
      faq: [
        { q: `What is ${label} best for?`, a: `${intro} It works as a starting point for a product photo, social post or marketplace image; change the product and setting in the prompt before generating.` },
        { q: `Can I change the format?`, a: `Yes. The example uses ${format}; choose the output format in the workspace and adjust the prompt so the product stays fully visible.` }
      ]
    };
  }

  const seconds = card.duration ? `${card.duration}-second` : "short";
  return {
    howTo: [
      `Open the workspace from the “Make a video like this” button. Replace the product image and, where the prompt asks for a presenter, keep the same character reference across shots.`,
      `Keep the shot order and timing from the ${seconds} example, then edit the product, scene and spoken line for your own item.`,
      `Generate the storyboard first, review the frames, then render in ${format} and check product consistency before downloading.`
    ],
    whatToChange: [
      `Product: replace “${label}” with your product and describe its shape, colour and packaging.`,
      `Creator and scene: keep one presenter and one setting throughout, or swap in your own actor reference.`,
      `Script: keep one clear spoken line per beat and change the wording to match the product benefit.`
    ],
    mistakes: [
      "Changing the product between shots so the shape, colour or label drifts.",
      "Adding extra people, hands or fingers that were not in the reference.",
      "Leaving readable logos, subtitles or background music when the prompt asks for a clean clip."
    ],
    faq: [
      { q: `How long is ${label}?`, a: `The example is a ${seconds} clip in ${format}. The workspace opens with this template selected, so you can change the length and format before generating.` },
      { q: `Can I use my own product and actor?`, a: `Yes. The prompt uses image references for the product and creator; replace them with your own assets and keep the shot timing and spoken beats.` }
    ]
  };
}

export function buildActorPilotContent(actor: {
  name: string;
  appearance: string;
  ageRange: string;
  scene: string;
  style: string;
  description: string;
  action: string;
  ambient: string;
  sampleLine: string;
  voice?: {
    label?: string;
    vocalProfile?: string;
    languages?: string[];
  };
}): ActorPilotContent {
  const name = actor.name;
  const scene = actor.scene;
  const voiceLabel = actor.voice?.label ?? "natural";
  const vocalProfile = actor.voice?.vocalProfile ?? `A ${voiceLabel} voice suited to a ${scene} scene.`;
  const languages = actor.voice?.languages?.join(", ") ?? "English";
  return {
    profile: `${name} is ${actor.appearance}, presented in a ${scene} setting for a ${actor.style.toLowerCase()}. ${actor.description}. The pose is ${actor.action}, so the product stays in frame while ${name} speaks directly to the camera.`,
    voice: `${voiceLabel}: ${vocalProfile} Languages: ${languages}. Ambient sound: ${actor.ambient}.`,
    scripts: [
      actor.sampleLine,
      `If you sell a product that fits a ${scene.toLowerCase()} routine, ${name} can introduce it in one clear line and show the product without a studio setup.`,
      `Use ${name} for a short product tip, then change the spoken line in the workspace to match your own benefit and offer.`
    ],
    faq: [
      { q: `What is ${name} best for?`, a: `${name} fits ${actor.description.toLowerCase()} in a ${scene.toLowerCase()} setting. The ${actor.ageRange} ${actor.style.toLowerCase()} works best for one product and one clear spoken line.` },
      { q: `What does ${name} sound like?`, a: `${vocalProfile} The voice is available in ${languages}; you can change the line in the workspace while keeping ${name} as the presenter.` },
      { q: `Can I change the scene?`, a: `Yes. ${name} is available with related ${scene.toLowerCase()} scenes and other actors in the same setting; pick the scene that matches your product.` }
    ]
  };
}

const actorByName = new Map<string, (typeof actorsData.actors)[number]>();
for (const actor of actorsData.actors) actorByName.set(actor.name.toLowerCase(), actor);

export function buildActorPilotContentByName(name: string): ActorPilotContent | undefined {
  if (!ACTOR_PILOT_NAMES.has(name.toLowerCase())) return undefined;
  const actor = actorByName.get(name.toLowerCase());
  return actor ? buildActorPilotContent(actor as Parameters<typeof buildActorPilotContent>[0]) : undefined;
}
