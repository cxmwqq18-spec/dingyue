#!/usr/bin/env node
// Structured prompt-plan + deterministic skill-template renderer regression.
import assert from "node:assert/strict";
import path from "node:path";
import Module from "node:module";
import createJiti from "jiti";

process.env.NODE_ENV = "test";
const originalLoad = Module._load;
Module._load = function load(request, ...args) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...args);
};
const sourceRoot = path.join(process.cwd(), "src");
const jiti = createJiti(import.meta.url, {
  alias: { "@": sourceRoot, "server-only": path.join(sourceRoot, "lib/storefront-context/types.ts") }
});

const {
  loadFullPromptSkillFile,
  loadPromptSkillTemplateFile,
  clearPromptSkillFileCache
} = jiti("../src/lib/prompt-skill-files.ts");
const {
  validatePromptSkillPlan,
  PromptSkillPlanError,
  buildStructuredPlanFormat
} = jiti("../src/lib/prompt-skill-plan.ts");
const { renderPromptFromPlan } = jiti("../src/lib/prompt-skill-renderer.ts");
const { validatePromptSkillContract } = jiti("../src/lib/prompt-skill-contract.ts");
const { optimizeWan30VideoPrompt } = jiti("../src/lib/wan30-video-prompt-optimizer.ts");

const SOURCE = "15秒 9:16 1080p 产品展示，台面放在窗边";
const productPlan = {
  skillSlug: "higgsfield-ugc-product-local",
  light: "soft neutral morning daylight from a window on the left",
  summary: "A four-cut product showcase moves from a clean introduction through two distinct demonstrations to a settled result.",
  cuts: [
    { framing: "MEDIUM-WIDE", pov: "STATIC", action: "The product rests on a clean counter in soft neutral light.", microBeats: ["The daylight shifts gently across the surface", "A soft highlight settles on the product"] },
    { framing: "MEDIUM", pov: "STATIC", action: "Cropped hands lift the cap away and keep it out of frame while the product stays steady.", microBeats: ["A small highlight moves across the package"], hands: { left: "steadies the product", right: "lifts the cap out of frame" }, productState: "opened" },
    { framing: "MACRO", pov: "MACRO", action: "A close product detail shows the mechanism in use with one clean action.", microBeats: ["Surface texture stays sharp and steady"], productState: "in use" },
    { framing: "THREE-QUARTER MEDIUM-WIDE", pov: "STATIC", action: "The opened product settles in a clean final hero frame.", microBeats: ["A soft window highlight settles on the shoulder"], hands: { left: "rests beside the product" }, productState: "result state" }
  ],
  staticDescription: "Clean pale counter with natural morning light from the left and minimal background props.",
  audio: { speaker: "she", script: "A simple daily essential for your routine. Keep it within easy reach. A clean, straightforward finish. Ready when you are.", music: null }
};

const reviewLines = [
  "Here is what this daily routine looks like.",
  "It fits easily into a busy morning.",
  "The details stay clear and easy to follow.",
  "",
  "A simple format made for everyday use.",
  "Check the facts before you choose.",
  "Everything stays simple once you know what to check.",
  "Take a closer look before deciding."
];
const reviewPlan = {
  skillSlug: "higgsfield-ugc-review-local",
  light: "soft neutral morning daylight from a window on the left",
  register: "NATURAL",
  summary: "A creator introduces the product in a natural hook-to-close review across eight fast beats.",
  cuts: reviewLines.map((line, index) => ({
    framing: index === 3 ? "MACRO" : index === 0 ? "MEDIUM CLOSE-UP" : "MEDIUM",
    pov: index % 2 === 0 ? "SELFIE" : "STATIC",
    action: index === 3
      ? "A quiet macro beat shows the product detail while the creator stays silent on camera."
      : [
          "The creator opens with a natural gesture toward the camera.",
          "She settles into a steady medium shot and gestures beside the product.",
          "She shifts her weight and lifts the product slightly into frame.",
          "The creator frames the product detail with a calm macro composition.",
          "She turns slightly and opens one hand while explaining the routine.",
          "She leans closer to the lens and points out the detail naturally.",
          "She relaxes her shoulders and gives a small nod toward the camera.",
          "She holds the product steady and finishes with a clear closing gesture."
        ][index],
    microBeats: ["A small natural weight shift", "A soft indoor highlight shifts"],
    ...(line ? { spokenLine: line, dialogueMode: "on_camera" } : { dialogueMode: "silent" }),
    expression: index === 3 ? "calm focus" : "engaged and natural"
  })),
  staticDescription: "Bright indoor room with soft natural window light and a clean neutral background.",
  audio: { speaker: "she", script: reviewLines.filter(Boolean).join(" "), music: null }
};

const tryOnLines = [
  "This arrived just in time for my week.",
  "The fit feels easy the moment I put it on.",
  "Here is the front look in natural light.",
  "Look closely at the fabric texture here.",
  "The detail reads clearly up close.",
  "A second detail shows the same quality.",
  "A quick turn shows the shape from the side.",
  "This is the final look I would wear out."
];
const tryOnPlan = {
  skillSlug: "higgsfield-ugc-try-on-local",
  light: "soft neutral daylight from a large window",
  register: "NATURAL",
  summary: "A creator moves through an eight-beat try-on from the pre-wear arrival to a final styled look.",
  cuts: tryOnLines.map((line, index) => ({
    framing: index === 3 || index === 5 ? "MACRO" : index === 0 ? "WAIST-UP" : "FULL-BODY",
    pov: index === 0 ? "SELFIE" : "STATIC",
    action: index === 3
      ? "A hand-free macro rests on the garment texture."
      : index === 5
        ? "A second hand-free macro rests on a different garment detail."
        : [
            "The creator lifts the kraft bag slightly and turns toward the lens.",
            "She settles into the wearing beat and lets the garment drape naturally.",
            "She faces the lens squarely and shifts weight to one hip.",
            "The lens holds on the garment texture.",
            "She looks over her shoulder while the fabric moves with the turn.",
            "The lens holds on a different garment detail.",
            "She steps into a styled pose in a different corner of the room.",
            "She settles into a calm final pose and holds the look toward the lens."
          ][index],
    microBeats: ["A gentle natural weight shift", "Soft daylight shifts across the fabric"],
    ...(index === 3 || index === 5 ? {} : { hands: { left: "relaxes at the side", right: "smooths the outfit lightly" } }),
    spokenLine: line,
    dialogueMode: index === 3 || index === 5 ? "voiceover" : "on_camera",
    wardrobeState: index === 0 ? "pre_wear" : "wearing",
    bagState: index === 0 ? "present" : "gone",
    ...(index === 3 || index === 5 ? { macroDetail: true } : {}),
    expression: index === 3 || index === 5 ? "calm focus" : "natural and engaged"
  })),
  staticDescription: "Bright neutral home interior with soft window daylight and clean backgrounds.",
  audio: { speaker: "she", script: tryOnLines.join(" "), music: null }
};

const tutorialPlan = {
  skillSlug: "higgsfield-ugc-tutorial-local",
  light: "soft neutral daylight from a kitchen window",
  captionStyle: "clean readable sans-serif",
  summary: "A four-step tutorial demonstrates the product in chronological order from setup to result.",
  cuts: [
    { framing: "MEDIUM", pov: "STATIC", action: "The creator gets the product ready for the first step.", microBeats: ["Hands move into position"], hands: { left: "steadies the product", right: "prepares the action" }, stepNumber: 1, stepHeading: "Prep" },
    { framing: "MEDIUM CLOSE-UP", pov: "STATIC", action: "The creator performs the main application step.", microBeats: ["A small highlight shifts across the surface"], hands: { left: "steadies the product", right: "performs the step" }, stepNumber: 2, stepHeading: "Apply" },
    { framing: "TIGHT CLOSE-UP", pov: "STATIC", action: "The creator finishes the motion cleanly and shows the result.", microBeats: ["The surface settles into place"], hands: { left: "steadies the product", right: "completes the action" }, stepNumber: 3, stepHeading: "Finish" },
    { framing: "MEDIUM", pov: "SELFIE", action: "The creator faces the camera and finishes the routine.", microBeats: ["A relaxed nod to the lens"], hands: { right: "gestures lightly toward the product" }, stepNumber: 4, stepHeading: "Result" }
  ],
  staticDescription: "Clean home counter with soft natural daylight and minimal surrounding props.",
  audio: { speaker: "she", script: "Start with the product ready. Apply it in one steady motion. Finish the action cleanly. Now it is ready to use.", music: null }
};

const unboxingPlan = {
  skillSlug: "higgsfield-ugc-unboxing-local",
  light: "soft neutral daylight from a nearby window",
  register: "NATURAL",
  summary: "A four-beat unboxing moves from a sealed package through reveal and focus to a satisfied closer.",
  cuts: [
    { framing: "MEDIUM", pov: "STATIC", action: "The creator rests both hands on the sealed package and opens it cleanly.", microBeats: ["Fingers find the opening edge"], hands: { left: "steadies the box", right: "opens the package" }, boxState: "sealed", productVisible: false },
    { framing: "MEDIUM CLOSE-UP", pov: "STATIC", action: "The product emerges from the open package as the creator lifts it into view.", microBeats: ["The packing edge slips out of focus"], hands: { left: "holds the box edge", right: "lifts the product" }, boxState: "open", productVisible: true },
    { framing: "MEDIUM", pov: "STATIC", action: "The creator holds the product clearly and shows its details.", microBeats: ["A soft highlight moves across the product"], hands: { left: "supports the product", right: "gestures toward the details" }, boxState: "gone", productVisible: true },
    { framing: "MEDIUM", pov: "SELFIE", action: "The creator gives a warm, settled closer with the product.", microBeats: ["A relaxed nod to the lens"], hands: { right: "holds the product lightly" }, boxState: "gone", productVisible: true }
  ],
  staticDescription: "Clean home counter with neutral walls and soft natural window daylight.",
  audio: { speaker: "she", script: "The package just arrived. Here is the product inside. Look at the details up close. This is the one I would keep.", music: null }
};

const websitePlan = {
  skillSlug: "higgsfield-ugc-website-local",
  subject: "A consistent adult host in a plain casual outfit.",
  light: "soft natural daylight from a window beside the desk",
  summary: "A single continuous host clip explains one task clearly with a real screenshot overlay planned separately.",
  cuts: [{ framing: "MEDIUM", pov: "STATIC", action: "The host speaks directly to camera with a relaxed, natural gesture.", microBeats: ["A small hand gesture lands on the key point"], hands: { right: "gestures lightly at chest height" }, expression: "warm and engaged" }],
  staticDescription: "Bright home desk with a clean neutral background and soft window daylight.",
  audio: { speaker: "she", script: "If your workflow is getting messy, here is the step that saves time.", music: null }
};

const brandPlan = {
  skillSlug: "higgsfield-brand-film-local",
  light: "soft directional key light from camera-left",
  summary: "A three-block brand film connects a clear product action to a settled visual result.",
  cuts: [
    { framing: "WIDE", pov: "STATIC", action: "The product sits in warm practical light while the environment settles around it.", microBeats: ["A soft highlight moves across the surface"] },
    { framing: "MEDIUM", pov: "STATIC", action: "A hand enters naturally and demonstrates the product with one clear motion.", microBeats: ["The movement follows real weight and contact"], hands: { right: "demonstrates the product", left: "rests out of frame" } },
    { framing: "CLOSE", pov: "STATIC", action: "The result settles in a clean final composition.", microBeats: ["Light holds steady on the product"] }
  ],
  staticDescription: "Clean practical location with consistent light direction and minimal props.",
  audio: { speaker: "she", script: "", foley: ["natural room ambience"], music: null }
};

const fixtures = [
  ["higgsfield-ugc-product-local", "product", productPlan],
  ["higgsfield-ugc-review-local", "review", reviewPlan],
  ["higgsfield-ugc-try-on-local", "try-on", tryOnPlan],
  ["higgsfield-ugc-tutorial-local", "tutorial", tutorialPlan],
  ["higgsfield-ugc-unboxing-local", "unboxing", unboxingPlan],
  ["higgsfield-ugc-website-local", "website", websitePlan],
  ["higgsfield-brand-film-local", "brand-film", brandPlan]
];

const contexts = {};
for (const [slug, renderer, plan] of fixtures) {
  const template = await loadPromptSkillTemplateFile(slug);
  assert.ok(template, `${slug} requires references/template.json`);
  assert.equal(template.renderer, renderer);
  contexts[slug] = { skillSlug: slug, template, durationSeconds: 15, sourcePrompt: SOURCE, referenceCount: 1 };
  assert.ok(buildStructuredPlanFormat(template).planShape);
  const validated = validatePromptSkillPlan(plan, contexts[slug]);
  const rendered = renderPromptFromPlan(validated, template, { durationSeconds: 15, referenceCount: 1 });
  assert.ok(rendered.length > 500, `${slug} renders a real prompt`);
  assert.doesNotMatch(rendered, /frozen frame|camera moves closer|5\+ micro-beats/i, `${slug} must not repeat the old contradictory boilerplate`);
  const violations = validatePromptSkillContract(rendered, { skillSlug: slug, durationSeconds: 15, sourcePrompt: SOURCE });
  assert.deepEqual(violations.filter((violation) => violation.severity === "high"), [], `${slug} rendered prompt passes the skill contract`);

  if (slug === "higgsfield-ugc-product-local") {
    assert.match(rendered, /^Style & Mood:/);
    assert.match(rendered, /Cut 1 \(0-2\.5s\)/);
    assert.match(rendered, /Cut 4 \(11-15s\)/);
    assert.equal((rendered.match(/\bHard cut to\./g) ?? []).length, 3);
    assert.match(rendered, /No hands are visible\./);
    assert.match(rendered, /Off-screen female UGC creator voice/);
    assert.match(rendered, /Zero camera movement|locks?.*static|locked-off static camera/i);
  }
  if (slug === "higgsfield-ugc-review-local") {
    assert.equal((rendered.match(/^Cut \d+ \(/gm) ?? []).length, 8);
    assert.equal((rendered.match(/\bHard cut to\./g) ?? []).length, 7);
    assert.match(rendered, /performed by a natural, engaged creator/);
    assert.match(rendered, /She says on camera, lip-syncing: "Here is what this daily routine looks like\."/);
    assert.match(rendered, /Cut 4 — silent detail beat/);
  }
  if (slug === "higgsfield-ugc-try-on-local") {
    assert.equal((rendered.match(/^Cut \d+ \(/gm) ?? []).length, 8);
    assert.equal((rendered.match(/\bHard cut to\./g) ?? []).length, 7);
    assert.match(rendered, /pre-wear outfit with the plain kraft bag/);
    assert.match(rendered, /hand-free macro keeps hands out of frame/);
    assert.match(rendered, /Cut 4 — layered voiceover/);
    assert.match(rendered, /Cut 6 — layered voiceover/);
  }
  if (slug === "higgsfield-ugc-tutorial-local") {
    assert.match(rendered, /Step 1 — Prep/);
    assert.match(rendered, /Step 4 — Result/);
    assert.equal((rendered.match(/\bHard cut to\./g) ?? []).length, 3);
  }
  if (slug === "higgsfield-ugc-unboxing-local") {
    assert.match(rendered, /sealed package is the focus; the product stays hidden/);
    assert.match(rendered, /packaging is gone and never returns/);
    assert.equal((rendered.match(/\bHard cut to\./g) ?? []).length, 3);
  }
  if (slug === "higgsfield-ugc-website-local") {
    assert.doesNotMatch(rendered, /\bCut\s+\d+\b|\bHard cut to\b/i);
    assert.match(rendered, /one continuous take/);
    assert.match(rendered, /No website, no web interface/);
  }
  if (slug === "higgsfield-brand-film-local") {
    assert.doesNotMatch(rendered, /\bCut\s+\d+\b|\bHard cut to\b/i);
    assert.match(rendered, /0:00 to 0:05/);
    assert.match(rendered, /0:10 to 0:15/);
    assert.match(rendered, /Natural ambience only/);
  }
}

// Plan-level validators reject the exact classes of failures we saw in production.
function expectPlanError(plan, slug, sourcePrompt = SOURCE, pattern) {
  try {
    validatePromptSkillPlan(plan, { ...contexts[slug], sourcePrompt });
    assert.fail(`${slug} plan should be rejected: ${pattern}`);
  } catch (error) {
    assert.ok(error instanceof PromptSkillPlanError);
    if (pattern) assert.match(error.message, pattern);
  }
}
expectPlanError({
  ...productPlan,
  cuts: productPlan.cuts.map((cut, index) => index === 1 ? { ...cut, action: "The camera moves closer to the package." } : cut)
}, "higgsfield-ugc-product-local", SOURCE, /camera-mode language/);
expectPlanError({
  ...productPlan,
  cuts: productPlan.cuts.map((cut, index) => index === 1 ? { ...cut, microBeats: ["a", "b", "c", "d"] } : cut)
}, "higgsfield-ugc-product-local", SOURCE, /at most 3/);
expectPlanError({
  ...productPlan,
  summary: "A four-cut showcase for a bottle of 60 tablets."
}, "higgsfield-ugc-product-local", SOURCE, /unconfirmed product quantity/);
assert.ok(validatePromptSkillPlan({ ...productPlan, summary: "A four-cut showcase for a bottle of 60 tablets." }, {
  ...contexts["higgsfield-ugc-product-local"],
  sourcePrompt: "15秒 9:16 60 tablets supplement product showcase"
}));
assert.ok(validatePromptSkillPlan({
  ...productPlan,
  summary: "A four-cut showcase that demonstrates 2 tablets from a 60-tablet bottle.",
  cuts: productPlan.cuts.map((cut, index) => index === 1 ? { ...cut, action: "Cropped hands lift the cap away, then place 2 tablets on the counter." } : cut)
}, {
  ...contexts["higgsfield-ugc-product-local"],
  sourcePrompt: "15秒 9:16 每日2片，60片装保健品产品展示"
}), "Chinese quantity/units in the source prompt authorize the matching English plan facts");
assert.ok(validatePromptSkillPlan({
  ...productPlan,
  summary: "A four-cut showcase that demonstrates two pills from a 60-tablet bottle."
}, {
  ...contexts["higgsfield-ugc-product-local"],
  sourcePrompt: "15秒 9:16 每日2粒，60片装保健品产品展示"
}), "Chinese pill units normalize across tablet/pill/capsule synonyms");
expectPlanError({
  ...productPlan,
  summary: "A four-cut showcase that demonstrates 3 tablets from a 60-tablet bottle."
}, "higgsfield-ugc-product-local", "15秒 9:16 每日2片，60片装保健品产品展示", /unconfirmed product quantity/);
assert.ok(validatePromptSkillPlan({
  ...productPlan,
  summary: "A four-cut showcase for a white bottle with a teal label and 2 tablets."
}, {
  ...contexts["higgsfield-ugc-product-local"],
  sourcePrompt: "15秒 9:16 白色药瓶，蓝绿色标签，每日2片"
}), "Chinese color words in the source prompt authorize matching English plan colors");
expectPlanError({
  ...productPlan,
  summary: "A product showcase with a teal label."
}, "higgsfield-ugc-product-local", SOURCE, /unconfirmed product color/);
expectPlanError({
  ...productPlan,
  cuts: productPlan.cuts.map((cut, index) => index === 0 ? { ...cut, hands: { right: "holds the product" } } : cut)
}, "higgsfield-ugc-product-local", SOURCE, /Cut 1 of Product must not show hands/);
assert.equal(validatePromptSkillPlan({
  ...productPlan,
  cuts: productPlan.cuts.map((cut, index) => index === 1 ? { ...cut, pov: "FIRST_PERSON_POV", hands: { left: "holds", right: "twists" } } : cut)
}, contexts["higgsfield-ugc-product-local"]).cuts[1].pov, "STATIC", "Product two-hand actions normalize FIRST_PERSON_POV to STATIC");
assert.doesNotThrow(() => validatePromptSkillPlan({
  ...productPlan,
  cuts: productPlan.cuts.map((cut, index) => index === 0 ? { ...cut, microBeats: ["One gentle highlight settles on the product"] } : cut)
}, contexts["higgsfield-ugc-product-local"]), "plain words starting with a unit letter are not quantity facts");
expectPlanError({
  ...productPlan,
  cuts: productPlan.cuts.map((cut, index) => index === 1 ? { ...cut, action: "A frozen frame shows the package." } : cut)
}, "higgsfield-ugc-product-local", SOURCE, /camera-mode language/);
expectPlanError({
  ...productPlan,
  summary: "A showcase that references @img2 only."
}, "higgsfield-ugc-product-local", SOURCE, /out of range/);
const multiProductContext = {
  ...contexts["higgsfield-ugc-product-local"],
  referenceCount: 5,
  referenceRoles: ["actor", "product", "product", "product", "product"]
};
const multiProductRoles = {
  "@img1": "actor",
  "@img2": "product-hero",
  "@img3": "product-label",
  "@img4": "product-detail",
  "@img5": "product-detail"
};
const multiProductPlan = {
  ...productPlan,
  referenceRoles: multiProductRoles,
  summary: "A showcase using @img2 for the hero bottle, with @img3, @img4 and @img5 as supporting product references.",
  staticDescription: `${productPlan.staticDescription} Supporting product photos @img3, @img4 and @img5 inform the tablet and label details.`
};
assert.throws(
  () => validatePromptSkillPlan({ ...productPlan, summary: "A showcase that only references @img2." }, multiProductContext),
  (error) => error instanceof PromptSkillPlanError && /product reference @img3 is attached but never referenced/.test(error.message),
  "multiple uploaded product photos cannot collapse to @img2 only"
);
assert.throws(
  () => validatePromptSkillPlan({ ...multiProductPlan, referenceRoles: undefined }, multiProductContext),
  (error) => error instanceof PromptSkillPlanError && /referenceRoles is required/.test(error.message),
  "multi-reference plans must declare each reference role"
);
assert.throws(
  () => validatePromptSkillPlan({ ...multiProductPlan, referenceRoles: { ...multiProductRoles, "@img1": "product-hero" } }, multiProductContext),
  (error) => error instanceof PromptSkillPlanError && /must be actor/.test(error.message),
  "actor portrait role cannot be silently reassigned"
);
assert.doesNotThrow(() => validatePromptSkillPlan(multiProductPlan, multiProductContext), "every uploaded product photo must be referenced; actor portrait stays optional");
const renderedRoles = renderPromptFromPlan(validatePromptSkillPlan(multiProductPlan, multiProductContext), contexts["higgsfield-ugc-product-local"].template, { durationSeconds: 15, referenceCount: 5 });
assert.match(renderedRoles, /Reference roles: @img1 = actor\/presenter portrait reference[^;]*; @img2 = primary product\/hero appearance reference; @img3 = label and packaging print reference; @img4 = product detail and tablet\/component appearance reference; @img5 = product detail and tablet\/component appearance reference/);
assert.match(renderedRoles, /never reproduce their infographic layouts/);
const noisyPlan = {
  ...multiProductPlan,
  cuts: multiProductPlan.cuts.map((cut, index) => index === 2 ? { ...cut, framing: "MACRO", pov: "MACRO" } : cut),
  staticDescription: "A bright kitchen counter. The product sits at realistic real-world scale relative to the hand and counter; the bottle label, colors and print follow @img2 and @img3 exactly, never re-letter, recolor or flip them.",
  audio: {
    ...multiProductPlan.audio,
    delivery: "off-screen female UGC creator voice, natural and quick, like a real person sharing a daily routine; phone-microphone room tone; NOT on-camera dialogue, NO lip-sync, no on-camera mouth movement"
  }
};
const renderedNoisy = renderPromptFromPlan(validatePromptSkillPlan(noisyPlan, multiProductContext), contexts["higgsfield-ugc-product-local"].template, { durationSeconds: 15, referenceCount: 5 });
assert.equal((renderedNoisy.match(/realistic real-world scale/gi) ?? []).length, 1, "static scale boilerplate is emitted once");
assert.equal((renderedNoisy.match(/off-screen female UGC creator voice/gi) ?? []).length, 1, "audio voice boilerplate is emitted once");
assert.equal((renderedNoisy.match(/NOT on-camera dialogue/gi) ?? []).length, 1, "audio no-lip-sync boilerplate is emitted once");
assert.equal((renderedNoisy.match(/no on-camera mouth movement/gi) ?? []).length, 1, "audio mouth-movement boilerplate is emitted once");
assert.doesNotMatch(renderedNoisy, /MACRO, MACRO/, "duplicate MACRO header label is collapsed");
assert.match(renderedNoisy, /natural phone-camera framing/, "static product prompt avoids casual handheld framing contradiction");
const quotedSource = '15秒 9:16 产品展示，英文画外音 "Keep the morning simple and steady."';
assert.throws(
  () => validatePromptSkillPlan(productPlan, {
    ...contexts["higgsfield-ugc-product-local"],
    sourcePrompt: quotedSource
  }),
  (error) => error instanceof PromptSkillPlanError && /missing quoted source dialogue/.test(error.message)
);
assert.doesNotThrow(() => validatePromptSkillPlan({
  ...productPlan,
  audio: { ...productPlan.audio, script: "Keep the morning simple and steady." }
}, {
  ...contexts["higgsfield-ugc-product-local"],
  sourcePrompt: quotedSource
}));
expectPlanError({
  ...tryOnPlan,
  cuts: tryOnPlan.cuts.map((cut, index) => index === 0 ? { ...cut, bagState: "gone" } : cut)
}, "higgsfield-ugc-try-on-local", SOURCE, /bagState=present/);
expectPlanError({
  ...unboxingPlan,
  cuts: unboxingPlan.cuts.map((cut, index) => index === 0 ? { ...cut, boxState: "open" } : cut)
}, "higgsfield-ugc-unboxing-local", SOURCE, /boxState=sealed/);
expectPlanError({
  ...websitePlan,
  cuts: [{ ...websitePlan.cuts[0], action: "Cut 1 begins with the host speaking." }]
}, "higgsfield-ugc-website-local", SOURCE, /without Cut headers/);
expectPlanError({
  ...reviewPlan,
  cuts: reviewPlan.cuts.map((cut, index) => index >= 4 ? { ...cut, spokenLine: undefined, dialogueMode: "silent" } : cut)
}, "higgsfield-ugc-review-local", SOURCE, /speaking cuts/);
expectPlanError({
  ...reviewPlan,
  cuts: reviewPlan.cuts.map((cut, index) => index === 1 ? { ...cut, action: reviewPlan.cuts[0].action } : cut)
}, "higgsfield-ugc-review-local", SOURCE, /repeats plan\.cuts\[0\]\.action/);

// Optimizer integration: structured plan -> deterministic render, one call, no model title/summary.
const productSkillFile = await loadFullPromptSkillFile("higgsfield-ugc-product-local");
assert.ok(productSkillFile);
const productSkill = {
  slug: "higgsfield-ugc-product-local",
  title: "Product Showcase Video",
  version: `test+full-${productSkillFile.sha256.slice(0, 12)}`,
  skillMd: productSkillFile.content
};
let captured = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  return {
    text: JSON.stringify({
      plan: productPlan,
      suggestions: [{ label: "Tighten pacing", feedback: "Tighten the pacing while keeping the same flow." }]
    }),
    providerId: "hook",
    providerLabel: "Hook"
  };
};
const productResult = await optimizeWan30VideoPrompt({
  sourcePrompt: SOURCE,
  videoTypeId: "general_product",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [],
  skill: productSkill
});
assert.equal(captured.length, 1, "structured plan succeeds in one model call");
assert.match(captured[0].messages[0].content, /Structured prompt-plan output rules/);
assert.ok(captured[0].messages[0].content.includes("Full skill file: skills/higgsfield-ugc-product-local/SKILL.md"));
const productPayload = JSON.parse(captured[0].messages[1].content);
assert.equal(productPayload.planFormat.skillSlug, "higgsfield-ugc-product-local");
assert.equal(productPayload.planFormat.renderer, "product");
assert.ok(productPayload.preflight.lockedTimeline.length === 4);
assert.ok(productResult.optimizedPrompt.includes("Cut 1 (0-2.5s)"));
assert.ok(productResult.optimizedPrompt.includes("No hands are visible."));
assert.ok(!productResult.optimizedPrompt.includes("optimizedPrompt"));
assert.ok(productResult.suggestions && productResult.suggestions.length >= 2);
assert.doesNotMatch(productResult.optimizedPrompt, /frozen frame|camera moves closer|5\+ micro-beats/i);

const reviewSkillFile = await loadFullPromptSkillFile("higgsfield-ugc-review-local");
assert.ok(reviewSkillFile);
const reviewSkill = {
  slug: "higgsfield-ugc-review-local",
  title: "Product Review Video",
  version: `test+full-${reviewSkillFile.sha256.slice(0, 12)}`,
  skillMd: reviewSkillFile.content
};
captured = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  return {
    text: JSON.stringify({ plan: reviewPlan, suggestions: [{ label: "Strengthen closing line", feedback: "Make the closing line shorter and more natural." }] }),
    providerId: "hook",
    providerLabel: "Hook"
  };
};
const reviewResult = await optimizeWan30VideoPrompt({
  sourcePrompt: "15秒 9:16 1080p Phenylmine supplement product review",
  videoTypeId: "ugc_review",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [],
  skill: reviewSkill
});
assert.equal(captured.length, 1, "review structured plan succeeds in one call");
assert.ok(reviewResult.optimizedPrompt.includes('She says on camera, lip-syncing: "Here is what this daily routine looks like."'));
assert.ok(reviewResult.optimizedPrompt.includes("performed by a natural, engaged creator"));
assert.equal((reviewResult.optimizedPrompt.match(/\bHard cut to\./g) ?? []).length, 7);

// Every remaining style also runs through the structured optimizer path.
for (const [slug, , plan] of fixtures.slice(2)) {
  const skillFile = await loadFullPromptSkillFile(slug);
  assert.ok(skillFile, `${slug} full skill loads`);
  const styleCaptured = [];
  globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
    styleCaptured.push(input);
    return { text: JSON.stringify({ plan, suggestions: [{ label: "Tighten pacing", feedback: "Tighten the pacing while keeping the same flow." }] }), providerId: "hook", providerLabel: "Hook" };
  };
  const styleResult = await optimizeWan30VideoPrompt({
    sourcePrompt: SOURCE,
    videoTypeId: "general_product",
    durationSeconds: 15,
    aspectRatio: "9:16",
    resolution: "1080p",
    referenceImages: [],
    skill: { slug, title: slug, version: `test+full-${skillFile.sha256.slice(0, 12)}`, skillMd: skillFile.content }
  }).catch((error) => { throw new Error(`${slug}: ${error.message}`); });
  assert.equal(styleCaptured.length, 1, `${slug} structured plan succeeds in one call`);
  assert.ok(styleResult.optimizedPrompt.length > 500, `${slug} returns a complete rendered prompt`);
  assert.ok(styleResult.suggestions && styleResult.suggestions.length >= 2);
}

// Invalid plan triggers at most one structured repair; a valid second plan succeeds.
captured = [];
let calls = 0;
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  calls += 1;
  const plan = calls === 1
    ? { ...productPlan, cuts: productPlan.cuts.map((cut, index) => index === 1 ? { ...cut, action: "The camera moves closer to the package." } : cut) }
    : productPlan;
  return { text: JSON.stringify({ plan }), providerId: "hook", providerLabel: "Hook" };
};
const repairedPlanResult = await optimizeWan30VideoPrompt({
  sourcePrompt: SOURCE,
  videoTypeId: "general_product",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [],
  skill: productSkill
});
assert.equal(calls, 2, "one structured repair call follows an invalid plan");
assert.match(captured[1].messages.at(-1).content, /camera-mode language/);
assert.match(captured[1].messages.at(-1).content, /Do NOT return optimizedPrompt/);
assert.ok(repairedPlanResult.optimizedPrompt.includes("The opened product settles"));

// A rejected plan only gets one repair attempt, then fails fast.
captured = [];
globalThis.__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  return {
    text: JSON.stringify({ plan: { ...productPlan, cuts: productPlan.cuts.map((cut, index) => index === 1 ? { ...cut, action: "The camera moves closer to the package." } : cut) } }),
    providerId: "hook",
    providerLabel: "Hook"
  };
};
await assert.rejects(
  () => optimizeWan30VideoPrompt({
    sourcePrompt: SOURCE,
    videoTypeId: "general_product",
    durationSeconds: 15,
    aspectRatio: "9:16",
    resolution: "1080p",
    referenceImages: [],
    skill: productSkill
  }),
  /prompt_plan_validation_failed/
);
assert.equal(captured.length, 2, "structured plan path is initial call + one repair at most");

delete globalThis.__dingyuePlatformTextProviderTestHook;
delete globalThis.__dingyuePromptCriticTestHook;
clearPromptSkillFileCache();
console.log("smoke-prompt-skill-plan-renderer: all assertions passed");
