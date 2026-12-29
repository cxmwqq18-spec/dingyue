import "server-only";

import type { PromptSkillTemplate } from "@/lib/prompt-skill-files";
import type { PromptPlan, PromptPlanCut, PromptPlanPov, PromptPlanReferenceRole, PromptPlanRegister } from "@/lib/prompt-skill-plan";
import { buildPromptOptimizationPreflight } from "@/lib/prompt-optimization-preflight";

type TimedCut = PromptPlanCut & {
  start: number;
  end: number;
  leftHandRepeated?: boolean;
  rightHandRepeated?: boolean;
};

const PRODUCT_NEGATIVE =
  "No on-screen text, no subtitles, no captions, no watermarks, no badges, no price stickers, no mirror or reflection shots, no phone visible in frame, no third arm, no extra hands, no duplicated limbs, no impossible grip. No legible text on any object except the product's own label; keep the product label, colors and print exactly as shown in the reference images, never re-letter, recolor or flip them. Avoid duplicate product, unplanned extra props, unexplained prop appearance or disappearance, altered product appearance or label colors, unconfirmed claims, on-camera speaking or mouth movement, and camera movement in locked-off shots.";

function sentence(value: string): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

function stripEnding(value: string): string {
  return value.replace(/[.!?]+$/, "").trim();
}

function lowerFirst(value: string): string {
  const clean = value.trim();
  if (!clean) return "";
  return clean[0].toLowerCase() + clean.slice(1);
}

function upperFirst(value: string): string {
  const clean = value.trim();
  if (!clean) return "";
  return clean[0].toUpperCase() + clean.slice(1);
}

function speakerPronoun(speaker: "she" | "he"): string {
  return speaker;
}

function speakerSubject(speaker: "she" | "he"): string {
  return speaker === "she" ? "She" : "He";
}

function speakerPossessive(speaker: "she" | "he"): string {
  return speaker === "she" ? "her" : "his";
}

function formatSeconds(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}

function formatTimeCode(value: number): string {
  const minutes = Math.floor(value / 60);
  const seconds = value - minutes * 60;
  const secondsText = Number.isInteger(seconds) ? String(seconds).padStart(2, "0") : seconds.toFixed(1).padStart(4, "0");
  return `${minutes}:${secondsText}`;
}

function evenTimeline(cuts: PromptPlanCut[], durationSeconds: number): Array<{ start: number; end: number }> {
  const step = durationSeconds / Math.max(cuts.length, 1);
  return cuts.map((_, index) => ({
    start: index === 0 ? 0 : Math.round(index * step * 10) / 10,
    end: index === cuts.length - 1 ? durationSeconds : Math.round((index + 1) * step * 10) / 10
  }));
}

function dedupeRepeatedCutDetails(cuts: TimedCut[]): TimedCut[] {
  const seenState = new Set<string>();
  const seenProps = new Set<string>();
  const seenExpression = new Set<string>();
  const seenLeftHands = new Set<string>();
  const seenRightHands = new Set<string>();
  const key = (value: string) => value.toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]+/g, " ").trim();
  return cuts.map((cut) => {
    const next: TimedCut = { ...cut };
    if (cut.productState) {
      const value = key(cut.productState);
      if (seenState.has(value)) delete next.productState;
      else seenState.add(value);
    }
    if (cut.props?.length) {
      const value = cut.props.map(key).join("|");
      if (seenProps.has(value)) delete next.props;
      else seenProps.add(value);
    }
    if (cut.expression) {
      const value = key(cut.expression);
      if (seenExpression.has(value)) delete next.expression;
      else seenExpression.add(value);
    }
    if (cut.hands) {
      const leftKey = cut.hands.left ? key(cut.hands.left) : "";
      const rightKey = cut.hands.right ? key(cut.hands.right) : "";
      const leftRepeated = Boolean(leftKey && seenLeftHands.has(leftKey));
      const rightRepeated = Boolean(rightKey && seenRightHands.has(rightKey));
      if (leftKey && !leftRepeated) seenLeftHands.add(leftKey);
      if (rightKey && !rightRepeated) seenRightHands.add(rightKey);
      if (leftRepeated) next.leftHandRepeated = true;
      if (rightRepeated) next.rightHandRepeated = true;
      const nextHands: { left?: string; right?: string } = {};
      if (cut.hands.left && !leftRepeated) nextHands.left = cut.hands.left;
      if (cut.hands.right && !rightRepeated) nextHands.right = cut.hands.right;
      if (nextHands.left || nextHands.right) next.hands = nextHands;
      else delete next.hands;
    }
    return next;
  });
}

function timedCuts(plan: PromptPlan, template: PromptSkillTemplate, durationSeconds: number): TimedCut[] {
  if (template.timeline === "preflight") {
    const preflight = buildPromptOptimizationPreflight(plan.skillSlug, durationSeconds);
    if (preflight && preflight.lockedTimeline.length === plan.cuts.length) {
      return dedupeRepeatedCutDetails(plan.cuts.map((cut, index) => ({
        ...cut,
        start: preflight.lockedTimeline[index].start,
        end: preflight.lockedTimeline[index].end
      })));
    }
  }
  const timeline = evenTimeline(plan.cuts, durationSeconds);
  return dedupeRepeatedCutDetails(plan.cuts.map((cut, index) => ({ ...cut, ...timeline[index] })));
}

function povPhrase(pov: PromptPlanPov, skillSlug: string): string {
  if (pov === "STATIC") return skillSlug === "higgsfield-ugc-product-local" ? "STATIC locked-off" : "STATIC locked-off";
  if (pov === "SELFIE") return "SELFIE handheld";
  if (pov === "FIRST_PERSON_POV") return "FIRST-PERSON-POV handheld";
  return "MACRO locked-off";
}

function hasHandheldCut(cuts: PromptPlanCut[]): boolean {
  return cuts.some((cut) => cut.pov === "SELFIE" || cut.pov === "FIRST_PERSON_POV");
}

function hasStaticCut(cuts: PromptPlanCut[]): boolean {
  return cuts.some((cut) => cut.pov === "STATIC" || cut.pov === "MACRO");
}

function cameraCadence(cuts: PromptPlanCut[], skillSlug: string): string {
  const handheld = hasHandheldCut(cuts);
  const staticCut = hasStaticCut(cuts);
  const staticPhrase = "locked-off static camera, absolutely static, zero camera movement of any kind, no shake, no drift, no breathing wobble; only in-frame people, products, water and light move naturally";
  const selfiePhrase = "handheld first-person selfie camera, slight natural micro-shake from the grip, only the operator's hand or forearm at frame edge if natural, phone object NEVER visible";
  if (!handheld) return staticPhrase;
  if (!staticCut) {
    if (cuts.every((cut) => cut.pov === "SELFIE")) return selfiePhrase;
    return "handheld first-person POV camera, slight natural micro-shake from the operator's grip, phone object NEVER visible";
  }
  const labels = cuts.map((cut) => {
    if (cut.pov === "STATIC") return "STATIC locked-off";
    if (cut.pov === "MACRO") return "MACRO locked-off";
    if (cut.pov === "SELFIE") return "SELFIE handheld";
    return "FIRST-PERSON-POV handheld";
  });
  if ((skillSlug === "higgsfield-ugc-review-local" || skillSlug === "higgsfield-ugc-try-on-local") && cuts.length > 4) {
    const countWord = cuts.length === 8 ? "eight" : String(cuts.length);
    return `MIXED: starts ${labels[0]}, then hard-cuts through the remaining beats — POV alternates per cut across the ${countWord} beats`;
  }
  return `MIXED: ${labels.join(", hard-cuts to ")} — POV alternates per cut`;
}

function cameraSuffix(cuts: PromptPlanCut[]): string {
  const handheld = hasHandheldCut(cuts);
  const staticCut = hasStaticCut(cuts);
  if (!handheld) return "Locked-off static camera, absolutely static, zero camera movement of any kind, no shake, no drift, no breathing wobble.";
  if (!staticCut) return "Slight natural handheld micro-shake from the operator's grip; the phone object is never visible.";
  return "Handheld micro-shake only during SELFIE/FIRST-PERSON-POV cuts; locked-off static camera during STATIC and MACRO cuts.";
}

function cleanHandRole(value: string): string {
  return value.replace(/^(?:her|his|the|creator's|operator's)?\s*(?:left|right)\s+hand\s*/i, "").trim();
}

function handsSentence(cut: PromptPlanCut, index: number, skillSlug: string): string {
  if (cut.macroDetail) return "";
  const repeated = cut as Pick<TimedCut, "leftHandRepeated" | "rightHandRepeated">;
  if (!cut.hands?.left && !cut.hands?.right) {
    if (repeated.leftHandRepeated || repeated.rightHandRepeated) return "";
    if (skillSlug === "higgsfield-ugc-product-local" && index === 0) return "No hands are visible.";
    return "";
  }
  const parts: string[] = [];
  if (cut.hands?.left) parts.push(`Left hand: ${sentence(cleanHandRole(cut.hands.left))}`);
  if (cut.hands?.right) parts.push(`Right hand: ${sentence(cleanHandRole(cut.hands.right))}`);
  if (parts.length === 1) {
    const missing = cut.hands?.left ? "right" : "left";
    const missingRepeated = missing === "right" ? repeated.rightHandRepeated : repeated.leftHandRepeated;
    if (!missingRepeated) parts.push(`The ${missing} hand stays out of frame.`);
  }
  return parts.join(" ");
}

function microBeatSentence(cut: PromptPlanCut): string {
  if (!cut.microBeats.length) return "";
  return cut.microBeats.map((beat) => sentence(upperFirst(beat))).join(" ");
}

function spokenLineSentence(cut: PromptPlanCut, speaker: "she" | "he"): string {
  if (!cut.spokenLine) return "";
  const line = cut.spokenLine.replace(/"/g, "'");
  const subject = speakerSubject(speaker);
  if (cut.dialogueMode === "voiceover") {
    return `${subject} says off-camera, mouth closed: "${line}".`;
  }
  if (cut.dialogueMode === "on_camera") {
    return `${subject} says on camera, lip-syncing: "${line}".`;
  }
  return `${subject} says: "${line}".`;
}

function productStateSentence(cut: PromptPlanCut): string {
  const parts: string[] = [];
  if (cut.productState) parts.push(`Product state: ${sentence(cut.productState)}`);
  if (cut.props?.length) parts.push(`Props: ${sentence(cut.props.join(", "))}`);
  return parts.join(" ");
}

function expressionSentence(cut: PromptPlanCut): string {
  return cut.expression ? `Expression: ${sentence(cut.expression)}` : "";
}

function registerPhrase(skillSlug: string, register?: PromptPlanRegister): string {
  if (register === "CALM") return "";
  const actual = register ?? "NATURAL";
  if (skillSlug === "higgsfield-ugc-review-local") {
    return actual === "HYPED"
      ? "performed by an INSANELY hyped creator with explosive screaming energy throughout"
      : "performed by a natural, engaged creator — genuine reactions, lively but human, never staged screaming energy";
  }
  if (skillSlug === "higgsfield-ugc-try-on-local") {
    return actual === "HYPED"
      ? "performed by an INSANELY hyped creator with explosive grin and glowing-with-joy energy across every beat of the try-on"
      : "performed by a natural, engaged creator — genuine delight across every beat of the try-on, lively but human, never staged screaming energy";
  }
  if (skillSlug === "higgsfield-ugc-unboxing-local") {
    return actual === "HYPED"
      ? "performed by an INSANELY hyped creator with explosive screaming energy across every beat of the unboxing"
      : "performed by a natural, engaged creator — genuine reactions across every beat of the unboxing, lively but human, one honest peak at the reveal, never staged screaming energy";
  }
  return "";
}

function summaryWithRegister(plan: PromptPlan): string {
  const phrase = registerPhrase(plan.skillSlug, plan.register);
  const withoutModelRegister = stripEnding(plan.summary)
    .replace(/(?:[,;—–-]\s*)?performed by (?:a natural, engaged creator|an INSANELY hyped creator).*$/i, "")
    .replace(/[,\s;—–-]+$/g, "")
    .trim();
  const base = withoutModelRegister || stripEnding(plan.summary);
  return phrase ? `${base} — ${phrase}.` : sentence(base);
}

function optionalAudioDetails(plan: PromptPlan): string {
  const parts: string[] = [];
  if (plan.audio.foley?.length) parts.push(`Subtle natural foley: ${plan.audio.foley.map(stripEnding).join(", ")}.`);
  if (plan.audio.music) parts.push(`Music: ${stripEnding(plan.audio.music)}.`);
  return parts.join(" ");
}

function negativeTail(plan: PromptPlan, standard: string, _skillSlug?: string, _referenceCount = 0): string {
  const extras = (plan.negative ?? []).map(stripEnding).filter(Boolean);
  let tail = standard;
  if (extras.length) tail += ` Additional risks to avoid: ${extras.join("; ")}.`;
  return tail;
}

const REFERENCE_ROLE_LABELS: Record<PromptPlanReferenceRole, string> = {
  "actor": "actor/presenter portrait reference (use only when the selected style has an on-camera presenter)",
  "product-hero": "primary product/hero appearance reference",
  "product-label": "label and packaging print reference",
  "product-detail": "product detail and tablet/component appearance reference",
  "product-scene": "usage scene/environment reference",
  "facts-only": "factual reference only; do not copy its on-screen layout",
  "supporting-product": "supporting product reference"
};

function referenceRolesClause(plan: PromptPlan): string {
  const roles = plan.referenceRoles;
  if (!roles) return "";
  const entries = Object.entries(roles)
    .filter(([token]) => /^@img\d+$/.test(token))
    .sort((left, right) => Number(left[0].slice(4)) - Number(right[0].slice(4)));
  if (!entries.length) return "";
  const assignments = entries.map(([token, role]) => `${token} = ${REFERENCE_ROLE_LABELS[role]}`).join("; ");
  const supplemental = entries
    .filter(([, role]) => role !== "actor" && role !== "product-hero")
    .map(([token]) => token);
  let clause = `Reference roles: ${assignments}. Use every reference only for its declared role; do not swap roles between tokens.`;
  if (supplemental.length) {
    clause += ` Use ${supplemental.join(", ")} only as product/factual reference; never reproduce their infographic layouts, icons, checkmarks, badges or promotional text on screen.`;
  }
  return clause;
}

function cleanAudioDelivery(value: string | undefined): string {
  if (!value) return "";
  return value
    .replace(/\boff[- ]screen\s+(?:female\s+|male\s+)?(?:UGC\s+)?creator\s+voice\b/gi, "")
    .replace(/\b(?:not\s+|no\s+)?on[- ]camera\s+(?:dialogue|speaking|mouth movement)\b/gi, "")
    .replace(/\bno\s+lip[- ]?sync\b/gi, "")
    .replace(/\biphone\s+microphone\s+audio(?:\s+with\s+natural\s+room\s+tone)?\b/gi, "")
    .replace(/\bphone[- ]microphone\s+room tone\b/gi, "")
    .replace(/\broom tone\b/gi, "")
    .replace(/\s*[,;]\s*(?=[,;])/g, "")
    .replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function cutHeaderFraming(cut: TimedCut, skillSlug: string): string {
  const pov = povPhrase(cut.pov, skillSlug);
  return cut.pov === "MACRO" && cut.framing.trim().toUpperCase() === "MACRO"
    ? pov
    : `${cut.framing}, ${pov}`;
}

function renderProduct(plan: PromptPlan, timed: TimedCut[], context: RenderContext): string {
  const voiceGender = plan.audio.speaker === "she" ? "female" : "male";
  const audioDelivery = cleanAudioDelivery(plan.audio.delivery);
  const voice = audioDelivery ? `${voiceGender} UGC creator voice, ${lowerFirst(stripEnding(audioDelivery))}` : `${voiceGender} UGC creator voice`;
  const referenceClause = context.referenceCount > 0
    ? "The product label, colors and print follow the attached reference images exactly; never re-letter, recolor or flip them."
    : "Keep every product detail grounded in the confirmed description and never invent unseen label text, colors or product details.";
  const cutsText = timed.map((cut, index) => {
    const line = [
      `Cut ${index + 1} (${formatSeconds(cut.start)}-${formatSeconds(cut.end)}s) — ${cutHeaderFraming(cut, plan.skillSlug)}:`,
      sentence(cut.action),
      microBeatSentence(cut),
      handsSentence(cut, index, plan.skillSlug),
      productStateSentence(cut),
      index < timed.length - 1 ? "Hard cut to." : ""
    ].filter(Boolean).join(" ").replace(/\s+([.!?])/g, "$1");
    return line;
  }).join("\n");
  const style = `Style & Mood: UGC iPhone aesthetic — phone-sensor grain, natural ambient light typical of a phone photo (NOT studio strobes, NOT moody side-light, NOT dramatic mood lighting, NOT golden hour), NOT editorial product photography, NOT studio shoot, NOT magazine commercial; ${lowerFirst(stripEnding(plan.light))}; ${cameraCadence(plan.cuts, plan.skillSlug)}, social media vertical format.`;
  const productNegative = PRODUCT_NEGATIVE.replace(
    "exactly as shown in the reference images",
    context.referenceCount > 0 ? "exactly as shown in the attached reference images" : "consistent with the confirmed product description"
  );
  const framingLabel = hasHandheldCut(plan.cuts) ? "casual handheld framing" : "natural phone-camera framing";
  const suffix = `No face is shown in hands-only shots; any visible auxiliary person stays cropped to hands and forearms with mouth closed throughout. Shot on iPhone, ${framingLabel}, natural ambient light, phone-sensor grain and realistic textures preserved, no retouch, no professional gloss — authentic UGC creator phone capture, NOT editorial product photography, NOT studio shoot, NOT magazine commercial. ${cameraSuffix(plan.cuts)} Deep focus throughout, 23mm-equivalent wide lens, real-time speed, mild digital smartphone sharpness with faint noise in shadows, no fisheye lens, no ultra-wide distortion. ${negativeTail(plan, productNegative, plan.skillSlug, context.referenceCount)}`;
  const audio = `Audio: Off-screen ${voice}, NOT on-camera dialogue, NO lip-sync, no on-camera mouth movement, iPhone microphone audio with natural room tone: "${plan.audio.script.replace(/"/g, "'")}"${plan.audio.foley?.length || plan.audio.music ? ` ${optionalAudioDetails(plan)}` : ""}`;
  const staticText = sentence(plan.staticDescription);
  const staticLower = staticText.toLowerCase();
  const hasScaleClause = /realistic real[- ]world scale|without enlargement|never scale (?:the )?product/.test(staticLower);
  const hasReferenceClause = context.referenceCount > 0 && /@img\d|reference images?|re-letter|recolor/.test(staticLower);
  const staticTail = [
    hasScaleClause ? "" : "The product is rendered at realistic real-world scale relative to any hand, body or surface, without enlargement; never scale the product up or move the camera.",
    hasReferenceClause ? "" : referenceClause,
    referenceRolesClause(plan)
  ].filter(Boolean).join(" ");
  return [
    style,
    "",
    `Narrative Summary: ${sentence(plan.summary)}`,
    "",
    "Dynamic Description:",
    cutsText,
    "",
    `Static Description: ${[staticText, staticTail].filter(Boolean).join(" ")}`,
    "",
    audio,
    "",
    suffix
  ].join("\n");
}

function audioSegmentsForCuts(plan: PromptPlan, timed: TimedCut[]): string {
  const speaker = speakerPronoun(plan.audio.speaker);
  return timed.map((cut, index) => {
    const line = cut.spokenLine?.replace(/"/g, "'") ?? "";
    if (!line) {
      if (cut.dialogueMode === "silent") return `Cut ${index + 1} — silent detail beat, character silent on camera, natural room tone only.`;
      return "";
    }
    if (cut.dialogueMode === "voiceover") {
      return `Cut ${index + 1} — layered voiceover, character silent on camera (NOT lip-syncing, mouth not forming words), ${speaker} voice off-camera: "${line}".`;
    }
    return `Cut ${index + 1} — on-camera dialogue, ${speaker} speaks visibly to camera, mouth moves, lip-syncing: "${line}".`;
  }).filter(Boolean).join(" ");
}

function renderReview(plan: PromptPlan, timed: TimedCut[]): string {
  const cutsText = timed.map((cut, index) => {
    const parts = [
      `Cut ${index + 1} (${formatSeconds(cut.start)}-${formatSeconds(cut.end)}s) — ${cut.framing}, ${povPhrase(cut.pov, plan.skillSlug)}:`,
      sentence(cut.action),
      microBeatSentence(cut),
      handsSentence(cut, index, plan.skillSlug),
      expressionSentence(cut),
      spokenLineSentence(cut, plan.audio.speaker),
      productStateSentence(cut),
      index < timed.length - 1 ? "Hard cut to." : ""
    ].filter(Boolean).join(" ");
    return parts.replace(/\s+([.!?])/g, "$1");
  }).join("\n");
  const style = `Style & Mood: UGC iPhone aesthetic, ${lowerFirst(stripEnding(plan.light))}, ${cameraCadence(plan.cuts, plan.skillSlug)}, social media vertical format.`;
  const audioSegments = audioSegmentsForCuts(plan, timed);
  const audio = `Audio: ${audioSegments || `${speakerSubject(plan.audio.speaker)} speaks to camera: "${plan.audio.script.replace(/"/g, "'")}"`} iPhone microphone audio with natural room tone throughout.${plan.audio.foley?.length || plan.audio.music ? ` ${optionalAudioDetails(plan)}` : ""}`;
  const suffix = `Facial features clear and undistorted, consistent clothing throughout. Shot on iPhone, natural lighting, social media aesthetic. ${cameraSuffix(plan.cuts)} No on-screen text, no subtitles, no captions, no watermarks. No legible text on any object except the product's own label; no real brand logos other than the product's, no mirrored or reversed lettering. No cinematic grade, no film grain, no bokeh, no lens flare, no fisheye lens, no ultra-wide distortion, no slow motion, no beauty filter, no third arm, no extra hands, no duplicated limbs, no deformed hands. ${negativeTail(plan, "Avoid invented product facts, changed label colors, fake personal results, duplicate people or products, and unconfirmed claims.")}`;
  return [
    style,
    "",
    `Narrative Summary: ${summaryWithRegister(plan)}`,
    "",
    "Dynamic Description:",
    cutsText,
    "",
    `Static Description: ${sentence(plan.staticDescription)}`,
    "",
    audio,
    "",
    suffix
  ].join("\n");
}

function renderTryOn(plan: PromptPlan, timed: TimedCut[]): string {
  const cutsText = timed.map((cut, index) => {
    const wardrobe = index === 0
      ? `The creator is in the pre-wear outfit with the plain kraft bag; the product is not worn yet.`
      : cut.macroDetail
        ? (index === 3 ? `This hand-free macro keeps hands out of frame.` : `A second hand-free macro keeps hands out of frame.`)
        : `She wears the product; the kraft bag is gone.`;
    const parts = [
      `Cut ${index + 1} (${formatSeconds(cut.start)}-${formatSeconds(cut.end)}s) — ${cut.framing}, ${povPhrase(cut.pov, plan.skillSlug)}:`,
      sentence(cut.action),
      microBeatSentence(cut),
      handsSentence(cut, index, plan.skillSlug),
      wardrobe,
      expressionSentence(cut),
      spokenLineSentence(cut, plan.audio.speaker),
      productStateSentence(cut),
      index < timed.length - 1 ? "Hard cut to." : ""
    ].filter(Boolean).join(" ");
    return parts.replace(/\s+([.!?])/g, "$1");
  }).join("\n");
  const style = `Style & Mood: UGC iPhone aesthetic, ${lowerFirst(stripEnding(plan.light))}, ${cameraCadence(plan.cuts, plan.skillSlug)}, social media vertical format.`;
  const audio = `Audio: ${audioSegmentsForCuts(plan, timed)} iPhone microphone audio with natural room tone throughout.${plan.audio.foley?.length || plan.audio.music ? ` ${optionalAudioDetails(plan)}` : ""}`;
  const suffix = `Facial features clear and undistorted, hairstyle consistent across all cuts. Garment is consistent across all cuts in which it appears — silhouette, color, print and recognizable design details identical; realistic fit on the creator's body and natural drape. Shot on iPhone, natural lighting, social media aesthetic. ${cameraSuffix(plan.cuts)} No mirror or reflection shots. No on-screen text, no subtitles, no captions, no watermarks. No legible text on any object except the product's own label, no real brand logos other than the product's; no mirrored lettering. No cinematic color grade, film grain, shallow depth of field, bokeh, lens flare, slow motion, or beauty filter. No fisheye lens, no ultra-wide distortion. No third arm, no extra hands, no duplicated limbs, no deformed hands. No CTA tail. ${negativeTail(plan, "Avoid showing a costume change on camera, the kraft bag returning after Cut 1, hand contact during macro cuts, garment drift, and unconfirmed fabric performance claims.")}`;
  return [
    style,
    "",
    `Narrative Summary: ${summaryWithRegister(plan)}`,
    "",
    "Dynamic Description:",
    cutsText,
    "",
    `Static Description: ${sentence(plan.staticDescription)}`,
    "",
    audio,
    "",
    suffix
  ].join("\n");
}

function renderTutorial(plan: PromptPlan, timed: TimedCut[]): string {
  const speaker = plan.audio.speaker;
  const captionStyleValue = stripEnding(plan.captionStyle ?? "clean, readable sans-serif");
  const captionStyle = /identical typography/i.test(captionStyleValue)
    ? sentence(lowerFirst(captionStyleValue))
    : `${lowerFirst(captionStyleValue)}, identical typography across cuts in this clip.`;
  const cutsText = timed.map((cut, index) => {
    const caption = `Caption stays baked in frame: "Step ${cut.stepNumber ?? index + 1} — ${cut.stepHeading ?? ""}".`;
    const parts = [
      `Cut ${index + 1} (${formatSeconds(cut.start)}-${formatSeconds(cut.end)}s) — ${cut.framing}, ${povPhrase(cut.pov, plan.skillSlug)}:`,
      sentence(cut.action),
      microBeatSentence(cut),
      handsSentence(cut, index, plan.skillSlug),
      expressionSentence(cut),
      productStateSentence(cut),
      caption,
      index < timed.length - 1 ? "Hard cut to." : ""
    ].filter(Boolean).join(" ");
    return parts.replace(/\s+([.!?])/g, "$1");
  }).join("\n");
  const style = `Style & Mood: UGC iPhone aesthetic, ${lowerFirst(stripEnding(plan.light))}, ${cameraCadence(plan.cuts, plan.skillSlug)}, social media vertical format. Each cut shows the on-screen text caption "Step N — Heading" baked into the frame in ${captionStyle}`;
  const audio = `Audio: ${speakerSubject(speaker)} speaks to camera, iPhone microphone audio with natural room tone: "${plan.audio.script.replace(/"/g, "'")}"${plan.audio.foley?.length || plan.audio.music ? ` ${optionalAudioDetails(plan)}` : ""}`;
  const suffix = `Facial features clear and undistorted, consistent clothing throughout. Shot on iPhone, natural lighting, social media aesthetic. ${cameraSuffix(plan.cuts)} The Step captions baked into each slot stay sharp, legible, undistorted, and unchanged throughout each cut. No additional on-screen text, no subtitles, no extra captions, no watermarks beyond the Step captions baked into the source frames. No legible text on any object except the product's own label and the baked Step captions, no real brand logos other than the product's, no mirrored or reversed lettering. No third arm, no extra hands, no duplicated limbs, no deformed hands. ${negativeTail(plan, "Avoid changing step order, skipping a step, mutating the Step captions, product appearance drift, and unconfirmed claims.")}`;
  return [
    style,
    "",
    `Narrative Summary: ${sentence(plan.summary)}`,
    "",
    "Dynamic Description:",
    cutsText,
    "",
    `Static Description: ${sentence(plan.staticDescription)}`,
    "",
    audio,
    "",
    suffix
  ].join("\n");
}

function renderUnboxing(plan: PromptPlan, timed: TimedCut[]): string {
  const cutsText = timed.map((cut, index) => {
    const boxSentence = index === 0
      ? "The sealed package is the focus; the product stays hidden."
      : cut.boxState === "gone"
        ? (index === 2 ? "The packaging is gone and never returns." : "The packaging stays gone in this final frame.")
        : "The product emerges from the open package; the box remains only at the frame edge.";
    const parts = [
      `Cut ${index + 1} (${formatSeconds(cut.start)}-${formatSeconds(cut.end)}s) — ${cut.framing}, ${povPhrase(cut.pov, plan.skillSlug)}:`,
      sentence(cut.action),
      microBeatSentence(cut),
      handsSentence(cut, index, plan.skillSlug),
      boxSentence,
      expressionSentence(cut),
      productStateSentence(cut),
      index < timed.length - 1 ? "Hard cut to." : ""
    ].filter(Boolean).join(" ");
    return parts.replace(/\s+([.!?])/g, "$1");
  }).join("\n");
  const style = `Style & Mood: UGC iPhone aesthetic, ${lowerFirst(stripEnding(plan.light))}, ${cameraCadence(plan.cuts, plan.skillSlug)}, social media vertical format.`;
  const audio = `Audio: ${speakerSubject(plan.audio.speaker)} speaks to camera, iPhone microphone audio with natural room tone: "${plan.audio.script.replace(/"/g, "'")}"${plan.audio.foley?.length || plan.audio.music ? ` ${optionalAudioDetails(plan)}` : ""}`;
  const suffix = `Facial features clear and undistorted, consistent clothing throughout. Shot on iPhone, natural lighting, social media aesthetic. ${cameraSuffix(plan.cuts)} No on-screen text, no subtitles, no captions, no watermarks. No legible text on any object except the product's own label, no real brand logos other than the product's, no mirrored or reversed lettering. No third arm, no extra hands, no duplicated limbs, no deformed hands. ${negativeTail(plan, "Avoid duplicate packages, the box reappearing after reveal, product drift, missing product state changes, and unconfirmed claims.")}`;
  return [
    style,
    "",
    `Narrative Summary: ${summaryWithRegister(plan)}`,
    "",
    "Dynamic Description:",
    cutsText,
    "",
    `Static Description: ${sentence(plan.staticDescription)}`,
    "",
    audio,
    "",
    suffix
  ].join("\n");
}

function renderWebsite(plan: PromptPlan, context: RenderContext): string {
  const cut = plan.cuts[0];
  const framingToken = (cut?.framing.match(/\b(THREE-QUARTER MEDIUM-WIDE|MEDIUM-WIDE|MEDIUM CLOSE-UP|TIGHT CLOSE-UP|CLOSE-UP|FULL-BODY|WAIST-UP|WIDE|MEDIUM|MACRO)\b/i)?.[1] ?? "MEDIUM").toLowerCase();
  const action = cut ? sentence(cut.action) : "";
  const beats = cut ? microBeatSentence(cut) : "";
  const hands = cut ? handsSentence(cut, 0, plan.skillSlug) : "";
  const delivery = plan.audio.delivery
    ? sentence(plan.audio.delivery)
    : "Natural, lively conversational delivery; US accent, never British; around 2.4-2.7 words per second with natural variation.";
  const negative = negativeTail(plan, "Avoid AI-tell phrases, generic praise, unconfirmed claims, invented UI or browser content, captions, subtitles, watermarks, and extra people.");
  return [
    `Subject: ${sentence(plan.subject ?? "One consistent adult host")}`,
    `Framing: ${framingToken} (vertical 9:16) — the creator occupies about two-thirds of the frame with the head centered horizontally and vertically, eyeline into the lens, hands kept out of the bottom 15% caption safe-zone.`,
    `Setting: ${sentence(plan.staticDescription)}`,
    `Action and delivery: ${[action, beats, hands, cut?.expression ? expressionSentence(cut) : "", delivery].filter(Boolean).join(" ")}`,
    `Spoken line (verbatim, English): "${plan.audio.script.replace(/"/g, "'")}"`,
    `Audio: Recorded on the scene's iPhone front-camera microphone; natural ambient sound of the setting low under the voice; no background music.${plan.audio.foley?.length ? ` ${optionalAudioDetails(plan)}` : ""}`,
    `No website, no web interface, no app UI, no screen, monitor, browser, or rendered content on any phone or device screen anywhere in the shot. Negative constraints: ${negative}`,
    "The clip is one continuous take with no scene breaks."
  ].join("\n");
}

function renderBrandFilm(plan: PromptPlan, timed: TimedCut[], context: RenderContext): string {
  const blocks = timed.map((cut, index) => {
    const blockLines = [
      `${formatTimeCode(cut.start)} to ${formatTimeCode(cut.end)}`,
      [
        sentence(cut.action),
        microBeatSentence(cut),
        handsSentence(cut, index, plan.skillSlug),
        productStateSentence(cut),
        cut.expression ? expressionSentence(cut) : "",
        `Framing: ${cut.framing}, ${povPhrase(cut.pov, plan.skillSlug)}.`
      ].filter(Boolean).join(" ")
    ];
    return blockLines.join("\n");
  }).join("\n\n");
  const audio = plan.audio.script.trim()
    ? `Audio: Dialogue: "${plan.audio.script.replace(/"/g, "'")}".${plan.audio.foley?.length || plan.audio.music ? ` ${optionalAudioDetails(plan)}` : ""}`
    : `Audio: Natural ambience only, no dialogue, no narration, no background music.${plan.audio.foley?.length ? ` ${optionalAudioDetails(plan)}` : ""}`;
  const suffix = `Camera: ${cameraSuffix(plan.cuts)} Lighting: ${sentence(plan.light)} Setting: ${sentence(plan.staticDescription)} Maintain real physical weight, contact, momentum and continuity across blocks; keep light direction consistent; no impossible motion, floating objects, or teleporting. ${negativeTail(plan, "Avoid visual discontinuity, camera drift during locked shots, inconsistent light direction, and unconfirmed claims.")}`;
  return [
    `Narrative Summary: ${sentence(plan.summary)}`,
    "",
    blocks,
    "",
    audio,
    "",
    suffix
  ].join("\n");
}

export type RenderContext = {
  durationSeconds: number;
  referenceCount: number;
};

export function renderPromptFromPlan(plan: PromptPlan, template: PromptSkillTemplate, context: RenderContext): string {
  const timed = timedCuts(plan, template, context.durationSeconds);
  let rendered: string;
  switch (template.renderer) {
    case "product":
      rendered = renderProduct(plan, timed, context);
      break;
    case "review":
      rendered = renderReview(plan, timed);
      break;
    case "try-on":
      rendered = renderTryOn(plan, timed);
      break;
    case "tutorial":
      rendered = renderTutorial(plan, timed);
      break;
    case "unboxing":
      rendered = renderUnboxing(plan, timed);
      break;
    case "website":
      rendered = renderWebsite(plan, context);
      break;
    case "brand-film":
      rendered = renderBrandFilm(plan, timed, context);
      break;
    default:
      throw new Error("prompt_skill_renderer_unknown");
  }
  return rendered.replace(/\n{3,}/g, "\n\n").trim();
}
