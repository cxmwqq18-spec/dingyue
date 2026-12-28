#!/usr/bin/env node

// Wan3.0 提示词优化器冒烟：验证 system 前缀（skill 全文）、多模态消息、
// 校验器（参数一致性/台词保留/负面栏）与 repair 重试路径。纯离线，走 test hook。

import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import createJiti from "jiti";

process.env.NODE_ENV = "test";

const originalLoad = Module._load;
Module._load = function load(request, ...args) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...args);
};
const sourceRoot = path.join(process.cwd(), "src");
const jiti = createJiti(import.meta.url, {
  alias: {
    "@": sourceRoot,
    "server-only": path.join(sourceRoot, "lib/storefront-context/types.ts"),
  },
});

const { optimizeWan30VideoPrompt } = jiti("../src/lib/wan30-video-prompt-optimizer.ts");
const { parsePromptVersions } = jiti("../src/lib/prompt-version-parser.ts");
const { WAN30_PROMPT_SKILL_MD, WAN30_OPTIMIZER_SYSTEM_PREFIX } = jiti("../src/lib/wan30-prompt-skill.ts");
const { WAN30_VIDEO_TYPES } = jiti("../src/lib/wan30-video-prompt-types.ts");

const optimizerSource = fs.readFileSync(path.join(sourceRoot, "lib/wan30-video-prompt-optimizer.ts"), "utf8");
assert.match(optimizerSource, /generatePlatformText/);
assert.match(optimizerSource, /WAN30_OPTIMIZER_TIMEOUT_MS = 180_000/u, "优化器必须显式放宽 provider 超时");
assert.ok(WAN30_PROMPT_SKILL_MD.includes("七段"), "skill 资产必须包含七段结构原文");
assert.equal(WAN30_VIDEO_TYPES.length >= 5, true);

const PNG_DATA_URI = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

/** 模拟一次正常优化响应（符合全部校验器），并捕获请求消息。 */
const captured = [];
function hookRespond(payloadBuilder) {
  return async (input) => {
    captured.push(input);
    return { text: JSON.stringify(payloadBuilder(input)), providerId: "hook", providerLabel: "Hook" };
  };
}

const baseInput = {
  sourcePrompt: '15秒 9:16 1080p，不锈钢电动咖啡奶泡器，厨房早晨场景，英文口播 "Make smooth, creamy foam for your morning latte."，结尾拿起产品对镜头展示',
  videoTypeId: "how_to_demo",
  durationSeconds: 15,
  aspectRatio: "9:16",
  resolution: "1080p",
  referenceImages: [PNG_DATA_URI]
};

function validPayloadFor(_input) {
  return {
    optimizedPrompt: [
      "真实商品摄影，材质遵从商品本身。",
      `15秒、9:16、1080P 电商展示视频，以商品收尾。`,
      `商品沿用图1的参考，不擅自补写未展示的文字和细节。`,
      "厨房早晨场景，柔和晨光，商品清晰对焦。",
      `镜头1[0-15秒]：呈现正文动作，机位稳定。`,
      `人声英文口播 "Make smooth, creamy foam for your morning latte."，音效自然。`,
      "避免商品外观、颜色、尺寸比例变化，避免画面文字乱码。"
    ].join("\n")
  };
}

// 1) 正常路径：system 含 skill 全文 + 固定前缀；user 为多模态 parts；校验通过。
const currentHook = hookRespond(() => validPayloadFor(baseInput));
(globalThis).__dingyuePlatformTextProviderTestHook = currentHook;
const result = await optimizeWan30VideoPrompt(baseInput);
assert.ok(result.optimizedPrompt.includes("Make smooth, creamy foam"));
assert.ok(result.optimizedPrompt.includes("@img1"), "优化结果必须把 图1 规范化为 @img1 引用 token");
assert.ok(!result.optimizedPrompt.includes("图1"), "优化结果不应残留裸 图1 引用");
assert.match(result.optimizerVersion, /^wan30-video-prompt-optimizer-v1:wan30-skill-/u);

const systemMessage = captured[0].messages[0];
assert.equal(systemMessage.role, "system");
assert.ok(systemMessage.content.startsWith(WAN30_OPTIMIZER_SYSTEM_PREFIX), "system 必须以固定前缀开头（缓存前缀）");
assert.ok(systemMessage.content.includes(WAN30_PROMPT_SKILL_MD), "system 必须包含 skill 全文");
assert.ok(systemMessage.content.includes("write optimizedPrompt in English by default"), "system 必须包含默认英文输出规则");
assert.ok(systemMessage.content.includes("refer to uploaded images with @img1"), "system 必须包含 @imgN 参考图引用规则");
assert.equal((systemMessage.content.match(/Treat a short sourcePrompt/g) ?? []).length, 1, "narrative quality rules must appear exactly once");
assert.ok(!systemMessage.content.includes("The label describes"), "must not model label-recitation phrasing");
assert.equal((systemMessage.content.match(/Return strict JSON only/g) ?? []).length, 0, "legacy single-output JSON prefix must not contradict the structured JSON rule");
const userMessage = captured[0].messages[1];
assert.ok(Array.isArray(userMessage.content), "带参考图时 user 必须是多模态 parts");
assert.equal(userMessage.content.filter((part) => part.type === "image_url").length, 1);
assert.ok(userMessage.content[0].text.includes('"videoTypeInstruction"'), "user payload 必须带视频类型指令");
assert.ok(userMessage.content[0].text.includes("Product Demo"), "user payload 必须带所选类型");

// 1a-structured) 原 Higgsfield 结构化模板必须原样通过校验，不被压成纯段落。
const structuredTemplate = [
  "Style & Mood: UGC iPhone aesthetic — soft neutral daylight from a window, mixed STATIC and FIRST-PERSON-POV camera language, social media vertical format.",
  "",
  "Narrative Summary: A 15-second 9:16 1080P four-cut product demo that follows the product from introduction through two distinct demos to a clean result.",
  "",
  "Dynamic Description:",
  "Cut 1 (0-2.5s) — MEDIUM-WIDE STATIC: The product rests on a kitchen counter in natural light while the camera holds completely still and five subtle environment beats unfold; no person speaks. Hard cut to.",
  "Cut 2 (2.5-7s) — MEDIUM STATIC: One hand picks up the product, applies it in a continuous believable action with right-hand grip and left-hand support, five kinetic beats, mouth closed. Hard cut to.",
  "Cut 3 (7-11s) — MACRO FIRST-PERSON-POV: A tighter handheld angle on the product mechanism and texture shows a different demo state with five micro-beats. Hard cut to.",
  "Cut 4 (11-15s) — MEDIUM-WIDE STATIC: The product settles in the finished result state, composed differently from Cut 1, with five micro-beats and a clean hold.",
  "",
  "Static Description: A light stone kitchen counter with natural window light from camera-left, small everyday props used only as atmosphere.",
  "",
  "Audio: Off-screen female UGC creator voiceover, iPhone microphone audio with natural room tone, NOT on-camera dialogue, NO lip-sync, no on-camera mouth movement: \"Make smooth, creamy foam for your morning latte. One press does the work. Look at that texture. Clean and ready to go.\"",
  "",
  "Facial features clear and undistorted, mouth closed throughout. Shot on iPhone, casual handheld framing, natural ambient light, phone-sensor grain and realistic textures preserved, no retouch, no professional gloss. No on-screen text, no subtitles, no watermarks. Avoid adding any brand story, reviews, sales numbers, certifications, guaranteed results, price tags, discounts, limited-time offers, free shipping or buy-now language that the user did not provide."
].join("\n");
captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({ optimizedPrompt: structuredTemplate }));
const structuredResult = await optimizeWan30VideoPrompt(baseInput);
assert.equal(structuredResult.optimizedPrompt, structuredTemplate.trim(), "结构化模板不得被改写或压平成段落");
assert.ok(structuredResult.optimizedPrompt.includes("Style & Mood:"));
assert.ok(structuredResult.optimizedPrompt.includes("Cut 1 (0-2.5s)"));
assert.ok(structuredResult.optimizedPrompt.includes("Audio:"));
assert.ok(captured[0].messages[0].content.includes("FOLLOW THE SELECTED BASE VIDEO STYLE'S NATIVE PROMPT TEMPLATE"), "平台规则必须要求遵循基础风格模板");

// 1b) 英文 Image 1 引用同样规范化成 @img1。
captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond((input) => ({
  optimizedPrompt: validPayloadFor(input).optimizedPrompt.replace("图1", "Image 1")
}));
const englishRefResult = await optimizeWan30VideoPrompt(baseInput);
assert.ok(englishRefResult.optimizedPrompt.includes("@img1"));
assert.ok(!englishRefResult.optimizedPrompt.includes("Image 1"));
assert.equal(englishRefResult.suggestions?.length, 3, "legacy response without suggestions receives context-aware fallback options");

// 1c) 默认英文输出的长否定清单不得被 unverified_claim 误杀；句子中的正向声明仍须拦截。
captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond((input) => ({
  optimizedPrompt: validPayloadFor(input).optimizedPrompt.replace(
    /避免[^\n]*/u,
    "Avoid adding any brand story, customer reviews, sales numbers, certification badges, performance promises, medical claims, guaranteed results, price tags, discounts, limited-time offers, free shipping or buy-now language that the user did not provide."
  )
}));
const englishNegativeResult = await optimizeWan30VideoPrompt(baseInput);
assert.ok(englishNegativeResult.optimizedPrompt.startsWith("真实商品摄影"));
assert.match(englishNegativeResult.optimizedPrompt, /Avoid adding any brand story/);
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond((input) => ({
  optimizedPrompt: validPayloadFor(input).optimizedPrompt.replace(
    /避免[^\n]*/u,
    "Avoid waterproof claims. This product is waterproof and guaranteed to work."
  )
}));
await assert.rejects(() => optimizeWan30VideoPrompt(baseInput), /unverified_claim/u);

// 2) 无参考图：user 为纯文本，且正文不得提参考图。
captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond((input) => ({
  optimizedPrompt: validPayloadFor(input).optimizedPrompt.replace("商品沿用图1的参考，", "无参考素材，")
}));
const noRefResult = await optimizeWan30VideoPrompt({ ...baseInput, referenceImages: [] });
assert.equal(typeof noRefResult.optimizedPrompt, "string");
assert.equal(Array.isArray(captured[0].messages[1].content), false);

// 3) 校验失败 → repair 重试成功：第一次回错参数，第二次修正。
captured.length = 0;
let call = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = async (input) => {
  captured.push(input);
  call += 1;
  if (call === 1) return { text: JSON.stringify({ optimizedPrompt: validPayloadFor(baseInput).optimizedPrompt.replace("15秒、9:16", "30秒、9:16") }) };
  return { text: JSON.stringify(validPayloadFor(baseInput)) };
};
const repaired = await optimizeWan30VideoPrompt(baseInput);
assert.equal(call, 2, "第一次被校验器拒绝后必须走 repair");
assert.ok(repaired.optimizedPrompt.includes("15秒"));

// 4) repair 也失败 → 抛错。
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  optimizedPrompt: validPayloadFor(baseInput).optimizedPrompt.replace("9:16", "16:9")
}));
await assert.rejects(() => optimizeWan30VideoPrompt(baseInput), /setting_conflict|dialogue_missing/u);

// 5) 丢失台词必须被拦。
captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  optimizedPrompt: validPayloadFor(baseInput).optimizedPrompt.replace('英文口播 "Make smooth, creamy foam for your morning latte."', "英文口播介绍产品")
}));
await assert.rejects(() => optimizeWan30VideoPrompt(baseInput), /dialogue_missing/u);

// 6) 缺负面栏必须被拦。
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  optimizedPrompt: validPayloadFor(baseInput).optimizedPrompt.replace(/避免[^\n]*\n?/gu, "")
}));
await assert.rejects(() => optimizeWan30VideoPrompt(baseInput), /negative_missing/u);

// 7) 增强操作组合：最终只允许干净基础风格提示词；最小 Version 标签可接受，策划元数据必须被拒绝并进入 repair。
const adMultiplierSkillMd = fs.readFileSync("docs/skills/packs/higgsfield-ad-multiplier-local.md", "utf8");
const operationSkill = { slug: "higgsfield-ad-multiplier-local", title: "Ad Variations", version: "hf-clean-2026-12-28-v3", skillMd: adMultiplierSkillMd };
captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({ optimizedPrompt: structuredTemplate }));
const combinedResult = await optimizeWan30VideoPrompt({ ...baseInput, operationSkill });
assert.equal(combinedResult.optimizedPrompt, structuredTemplate.trim());
assert.match(captured[0].messages[0].content, /Combined enhancement rules/);
assert.match(captured[0].messages[0].content, /NEVER output workflow or planning fields/);

captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond((input) => ({
  optimizedPrompt: "Version 01\nTime Segment: 0-15 seconds\nFixed: base ad\nChanged: N/A\nTarget Language: English\nPrompt: " + structuredTemplate + "\nAcceptance Criteria: clean"
}));
await assert.rejects(() => optimizeWan30VideoPrompt({ ...baseInput, operationSkill }), /planning_metadata/u);

// 7b) Library action requestedOutputCount=3 drives structured multi-output
// with AI titles/summaries, without injecting an English instruction into the source prompt.
captured.length = 0;
const cleanSourcePrompt = "陶瓷马克杯三只摆放在木桌上，晨光从左侧照入，展示杯口釉色和把手。";
const versionBlock = validPayloadFor(baseInput).optimizedPrompt;
const threeVersions = [1, 2, 3].map((index) => `Version ${index}\n${versionBlock}`).join("\n\n");
const normalizedThreeVersions = threeVersions.replaceAll("图1", "@img1");
const structuredVariants = [1, 2, 3].map((index) => ({
  title: `Option ${index}`,
  summary: `Process summary ${index} describing the shots and pacing.`,
  optimizedPrompt: versionBlock
}));
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({ variants: structuredVariants }));
const requestedResult = await optimizeWan30VideoPrompt({ ...baseInput, sourcePrompt: cleanSourcePrompt, operationSkill, requestedOutputCount: 3 });
assert.equal(requestedResult.optimizedPrompt, normalizedThreeVersions);
assert.equal(requestedResult.variants?.length, 3);
assert.deepEqual(requestedResult.variants?.map((variant) => variant.title), ["Option 1", "Option 2", "Option 3"]);
assert.ok(requestedResult.variants?.every((variant) => variant.summary.includes("Process summary")));
assert.ok(requestedResult.variants?.every((variant) => variant.optimizedPrompt.includes("@img1") && !variant.optimizedPrompt.includes("图1")));
const requestedPayload = JSON.parse(captured[0].messages[1].content[0].text);
assert.equal(requestedPayload.sourcePrompt, cleanSourcePrompt);
assert.equal(requestedPayload.requestedOutputCount, 3);
assert.ok(captured[0].messages[0].content.includes("requestedOutputCount=N"));
const parsedVersions = parsePromptVersions(requestedResult.optimizedPrompt);
assert.equal(parsedVersions?.versions.length, 3);
assert.deepEqual(parsedVersions?.versions.map((version) => version.label), ["Version 1", "Version 2", "Version 3"]);
const openingVersions = parsePromptVersions(threeVersions.replace(/^Version /gm, "Opening "));
assert.equal(openingVersions?.versions.length, 3);
assert.deepEqual(openingVersions?.versions.map((version) => version.label), ["Opening 1", "Opening 2", "Opening 3"]);
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({ optimizedPrompt: versionBlock }));
await assert.rejects(() => optimizeWan30VideoPrompt({ ...baseInput, sourcePrompt: cleanSourcePrompt, operationSkill, requestedOutputCount: 3 }), /variants_required/u);
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({ variants: structuredVariants.slice(0, 2) }));
await assert.rejects(() => optimizeWan30VideoPrompt({ ...baseInput, sourcePrompt: cleanSourcePrompt, operationSkill, requestedOutputCount: 3 }), /version_count_invalid/u);

// 7c) Feedback regeneration sends previousPrompt + feedback and returns fresh structured variants.
captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  variants: structuredVariants.slice(0, 2).map((variant, index) => ({
    ...variant,
    title: `Revised ${index + 1}`,
    summary: `Revised process summary ${index + 1}.`
  }))
}));
const feedbackResult = await optimizeWan30VideoPrompt({
  ...baseInput,
  sourcePrompt: cleanSourcePrompt,
  operationSkill,
  requestedOutputCount: 2,
  previousPrompt: versionBlock,
  feedback: "Make the cuts shorter and add a close-up."
});
assert.equal(feedbackResult.variants?.length, 2);
assert.equal(feedbackResult.variants?.[0].title, "Revised 1");
const feedbackPayload = JSON.parse(captured[0].messages[1].content[0].text);
assert.equal(feedbackPayload.feedback, "Make the cuts shorter and add a close-up.");
assert.ok(feedbackPayload.previousPrompt.includes("Make smooth, creamy foam"));
assert.equal(feedbackPayload.requestedOutputCount, 2);
await assert.rejects(() => optimizeWan30VideoPrompt({
  ...baseInput,
  sourcePrompt: cleanSourcePrompt,
  operationSkill,
  requestedOutputCount: 2,
  feedback: "Make it shorter."
}), /previous_prompt_required/u);

// 7d) Feedback may explicitly change quoted dialogue; the original dialogue is not forced back.
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  variants: structuredVariants.slice(0, 2).map((variant) => ({
    ...variant,
    optimizedPrompt: variant.optimizedPrompt.replace(
      "Make smooth, creamy foam for your morning latte.",
      "Make a quick foam every morning."
    )
  }))
}));
const dialogueRevision = await optimizeWan30VideoPrompt({
  ...baseInput,
  sourcePrompt: cleanSourcePrompt,
  operationSkill,
  requestedOutputCount: 2,
  previousPrompt: versionBlock,
  feedback: 'Change the spoken line to "Make a quick foam every morning."'
});
assert.ok(dialogueRevision.variants?.[0].optimizedPrompt.includes("Make a quick foam every morning."));

// 8) Unified global @imgN references: actor portrait first (@img1), product photo second (@img2).
captured.length = 0;
const actorProductInput = {
  ...baseInput,
  sourcePrompt: '角色@act1 使用产品@img1，英文口播 "Make smooth, creamy foam for your morning latte."，厨房早晨场景，结尾展示产品',
  referenceImages: [PNG_DATA_URI, PNG_DATA_URI],
  referenceRoles: ["actor", "product"]
};
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  optimizedPrompt: validPayloadFor(baseInput).optimizedPrompt.replace("商品沿用图1的参考", "角色@act1 手持@img1")
}));
const unifiedResult = await optimizeWan30VideoPrompt(actorProductInput);
const unifiedUserPayload = JSON.parse(captured[0].messages[1].content[0].text);
assert.equal(unifiedUserPayload.sourcePrompt, '角色@img1 使用产品@img2，英文口播 "Make smooth, creamy foam for your morning latte."，厨房早晨场景，结尾展示产品', "legacy source tokens must normalize to unified @imgN order");
assert.deepEqual(unifiedUserPayload.references.map((item) => item.label), ["@img1", "@img2"]);
assert.ok(unifiedUserPayload.references[0].role.includes("actor/presenter"));
assert.match(unifiedUserPayload.references[1].role, /primary product/u);
assert.ok(unifiedResult.optimizedPrompt.includes("角色@img1 手持@img2"), "legacy @actN/@imgN output must normalize to unified @imgN order");
assert.ok(!unifiedResult.optimizedPrompt.includes("@act"), "output must never contain @actN tokens");
assert.match(captured[0].messages[0].content, /Actor\/presenter portraits and product photos share this single sequence/);
assert.match(captured[0].messages[0].content, /never output @actN/);

// 9) Product Review Video: short briefs must expand into a story arc with
// embedded per-cut dialogue, enough spoken substance, and no label recitation.
const reviewSkillMd = fs.readFileSync("docs/skills/packs/higgsfield-ugc-review-local.md", "utf8");
const reviewSkill = {
  slug: "higgsfield-ugc-review-local",
  title: "Product Review Video",
  version: "hf-native-2026-12-28-v5",
  skillMd: reviewSkillMd
};
const reviewInput = {
  ...baseInput,
  sourcePrompt: "Phenylmine supplement product review, 30 seconds, use these photos.",
  durationSeconds: 30,
  resolution: "720p",
  skill: reviewSkill,
  productBrief: {
    title: "Phenylmine Weight Management Supplement",
    description: "Phenylmine is a dietary supplement described as an appetite, energy and focus activator and a complete daily formula for men and women."
  }
};
const reviewPrompt = [
  "Style & Mood: UGC iPhone aesthetic, bright waterfront daylight, MIXED handheld selfie and static POV, 9:16 vertical format; presenter locked to @img1 and product locked to @img2.",
  "Narrative Summary: A creator turns a relatable busy-morning moment into a clear story about checking Phenylmine's label, from hook to product introduction, proof and closing orientation.",
  "Dynamic Description:",
  'Cut 1 (0-4s) — Medium close-up selfie POV: The creator walks toward the camera and lifts @img2 into frame. She says: "Mornings can feel nonstop when you are trying to balance everything at once." Hard cut to.',
  'Cut 2 (4-8s) — Static bench POV: She leans in and frames the bottle label. She says: "If your daily routine keeps slipping, meet Phenylmine from Performacal." Hard cut to.',
  'Cut 3 (8-12s) — Tight product close-up: A slow wrist turn presents the bottle clearly. She says: "The label shows a white bottle with 60 speckled tablets and a clear front panel." Hard cut to.',
  "Cut 4 (12-14s) — Macro detail on the tablets and open bottle cap: A quiet product-focused beat with natural ambience and no spoken line. Hard cut to.",
  'Cut 5 (14-18s) — Medium close-up selfie POV: She gestures toward the label while holding the bottle steady. She says: "Here is the part I would check first: the label calls it an appetite, energy and focus activator." Hard cut to.',
  'Cut 6 (18-22s) — Static bench POV: She points beside the daily-formula line without covering it. She says: "It also describes a complete daily formula for men and women." Hard cut to.',
  'Cut 7 (22-26s) — Medium-wide promenade POV: She relaxes her shoulders and looks into the lens. She says: "So if you are comparing daily options, read the label and see whether it fits your routine." Hard cut to.',
  'Cut 8 (26-30s) — Clean close-up ending: She holds the bottle square to camera and gives a small nod. She says: "Phenylmine is on Amazon.com if you want to check the listing."',
  "Static Description: Sunny waterfront promenade with a bench, clear water, green trees and warm natural daylight from camera-left.",
  'Audio: The same creator speaks to camera with natural outdoor ambience; Cut 4 is a silent detail beat. Lines by cut: Cut 1: "Mornings can feel nonstop when you are trying to balance everything at once." Cut 2: "If your daily routine keeps slipping, meet Phenylmine from Performacal." Cut 3: "The label shows a white bottle with 60 speckled tablets and a clear front panel." Cut 5: "Here is the part I would check first: the label calls it an appetite, energy and focus activator." Cut 6: "It also describes a complete daily formula for men and women." Cut 7: "So if you are comparing daily options, read the label and see whether it fits your routine." Cut 8: "Phenylmine is on Amazon.com if you want to check the listing."',
  "Facial features clear and undistorted; consistent clothing and product appearance. Shot on iPhone with natural light. Avoid medical or weight-loss outcome claims, fake personal results, invented prices or discounts, label distortion, extra people, on-screen text and background music."
].join("\n");
captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({ optimizedPrompt: reviewPrompt }));
const reviewResult = await optimizeWan30VideoPrompt(reviewInput);
assert.ok(reviewResult.optimizedPrompt.includes("She says:"));
assert.ok(captured[0].messages[0].content.includes("Narrative quality & creative expansion rules"), "system must instruct story expansion for short briefs");
assert.ok(captured[0].messages[0].content.includes("short sourcePrompt"), "system must state that short briefs still need full ad structure");
const reviewPayload = JSON.parse(captured[0].messages[1].content[0].text);
assert.equal(reviewPayload.narrativeQuality, undefined, "narrative rules must not be duplicated in the user payload");
assert.ok(captured[0].messages[0].content.includes("Do not repeat the same fact, label sentence or selling point"), "system must carry the anti-repetition rule");
assert.equal((captured[0].messages[0].content.match(/Narrative quality & creative expansion rules/g) ?? []).length, 1, "narrative quality section must be unique");

(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  optimizedPrompt: reviewPrompt
    .replaceAll(/ She says: "[^"]+"/g, " She speaks the line.")
    .replace(/Lines by cut:[\s\S]*?(?=\n\nFacial features)/, "Lines by cut: seven short spoken lines.")
}));
await assert.rejects(
  () => optimizeWan30VideoPrompt(reviewInput),
  /inline_dialogue_missing|dialogue_too_thin/u,
  "review prompts without inline per-cut dialogue must be rejected"
);

(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  optimizedPrompt: reviewPrompt.replaceAll(/She says: "[^"]+"/g, (match, offset, whole) => {
    return 'She says: "The label describes this product as a daily supplement with sixty tablets for men and women."';
  })
}));
await assert.rejects(
  () => optimizeWan30VideoPrompt(reviewInput),
  /label_recitation|unverified_claim/u,
  "a review script made mostly of label-reading sentences must be rejected"
);

(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  optimizedPrompt: reviewPrompt.replace(
    'Cut 2 (4-8s) — Static bench POV: She leans in and frames the bottle label. She says: "If your daily routine keeps slipping, meet Phenylmine from Performacal." Hard cut to.',
    'Cut 2 (4-8s) — Static bench POV: She leans in and frames the bottle label. She says: "Mornings can feel nonstop when you are trying to balance everything at once." Hard cut to.'
  )
}));
await assert.rejects(
  () => optimizeWan30VideoPrompt(reviewInput),
  /repeated_sections/u,
  "the same spoken line repeated across two cuts must be rejected"
);


// 10) Dynamic suggestions are accepted, validated, capped, and dropped when invalid.
captured.length = 0;
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  variants: structuredVariants.slice(0, 1),
  suggestions: [
    { label: "Stronger opening hook", feedback: "Rewrite the first two seconds with a more natural attention-grabbing hook." },
    { label: "Shorten the silent beat", feedback: "Reduce the silent macro beat to two seconds or add a short voiceover." },
    { label: "Bad suggestion", feedback: "包含中文的无效建议" },
    { label: "Strengthen closing line", feedback: "Make the closing line shorter and more natural." },
    { label: "Extra suggestion", feedback: "This fifth valid suggestion should be ignored because the cap is three." }
  ]
}));
const suggestionResult = await optimizeWan30VideoPrompt({ ...baseInput, sourcePrompt: cleanSourcePrompt, operationSkill, requestedOutputCount: 1 });
assert.equal(suggestionResult.suggestions?.length, 3);
assert.equal(suggestionResult.suggestions?.[0].label, "Stronger opening hook");
assert.ok(suggestionResult.suggestions?.[1].feedback.includes("Reduce the silent macro beat"));
assert.equal(suggestionResult.suggestions?.[2].label, "Strengthen closing line");
assert.match(captured[0].messages[0].content, /"suggestions":\[\{"label":/);

// 11) Repeated sections and overlong silent beats are rejected.
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({ optimizedPrompt: reviewPrompt + "\n\nStatic Description: " + reviewPrompt.split("Static Description:")[1] }));
await assert.rejects(() => optimizeWan30VideoPrompt(reviewInput), /repeated_sections/u);
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({ optimizedPrompt: reviewPrompt.replace("Cut 4 (12-14s)", "Cut 4 (12-16s)") }));
await assert.rejects(() => optimizeWan30VideoPrompt(reviewInput), /pacing_silent_too_long/u);

// 12) A revision may reuse a fact that already survived validation in previousPrompt.
(globalThis).__dingyuePlatformTextProviderTestHook = hookRespond(() => ({
  variants: [{ ...structuredVariants[0], optimizedPrompt: structuredVariants[0].optimizedPrompt.replace("真实商品摄影", "真实商品摄影，经临床验证") }]
}));
const previousFact = await optimizeWan30VideoPrompt({
  ...baseInput,
  sourcePrompt: cleanSourcePrompt,
  operationSkill,
  requestedOutputCount: 1,
  previousPrompt: "Style & Mood: 经临床验证的展示风格。",
  feedback: "Keep the same approach."
});
assert.ok(previousFact.variants?.[0].optimizedPrompt.includes("经临床验证"));

delete (globalThis).__dingyuePlatformTextProviderTestHook;
console.log("smoke-wan30-video-prompt-optimization: all assertions passed");
