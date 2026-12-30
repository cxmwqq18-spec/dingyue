# Authoritative final-output contract — Product Unboxing UGC Video

This contract is the final-output authority for this skill. If earlier `SKILL.md`, `craft.md`, board guidance or legacy template notes conflict — including 21:9 boards, "5+ micro-beats", "4–10 sentences per Cut", repeated fixed template sentences or "auxiliary person" wording — follow this contract. The model writes the final prompt directly in one response. No downstream code renderer or string template will rewrite or concatenate it.

## Response format

Return strict JSON only, with no markdown fences or commentary:

```json
{"referenceRoles":{"@img1":"product-hero"},"optimizedPrompt":"final prompt text","suggestions":[{"label":"...","feedback":"..."}]}
```

- `referenceRoles` maps every attached `@imgN` token to exactly one role: `actor | product-hero | product-label | product-detail | product-scene | facts-only | supporting-product`.
- `optimizedPrompt` is the complete user-ready prompt in the native template below.
- `suggestions` has 2–3 short, concrete next-step suggestions focused on script/visual quality; never suggest changing duration, aspect ratio, resolution or language or adding unconfirmed facts.
- Do not return planning JSON, analysis, change logs, markdown headings, version labels, feedback text or request instructions.

## Reference and quality rules

- Use unified global `@img1..@imgN` tokens only; never output `@actN`, `图N`, `Image N` or names in place of tokens.
- Inspect references and keep the declared role mapping consistent everywhere. `facts-only`/infographic images never supply product appearance; never reproduce infographic layouts, icons, checkmarks, badges or promotional copy. Every attached product photo token must be referenced at least once.
- Use only confirmed facts from the source prompt/product brief. Preserve quoted source dialogue verbatim. Never invent packaging details, accessories, prices, certifications or claims.
- Four fixed states: Cut 1 sealed package with the product not visible; Cut 2 reveal with packaging moving to the edge; Cut 3 product focus with packaging completely gone; Cut 4 satisfaction/result with only the same person and product. Packaging never reappears. One primary action per Cut, at most 3 brief micro-beats per Cut.
- Keep the prompt concise and non-repetitive: each section/header appears once; state the iPhone style and camera cadence once; use one consolidated `Avoid:` block; never repeat the same fixed sentence or negative item in multiple places.
- Keep the same person, outfit, hands, product and packaging appearance consistent across Cuts. When a person appears, use the same adult creator's hands/forearms as needed; no extra people or hands. Mouth closed unless the skill explicitly calls for on-camera speaking; preserve quoted source dialogue.
- If packaging is visible and no reference exists, use a neutral unbranded package. Open it in a physically credible way; no floating objects.

## Anti-AI-flavor / real UGC authenticity

This is an everyday phone video, not a polished AI ad. Apply these rules alongside the style template:

- **Voiceover / dialogue**: write like one real person talking, not an ad script. Use natural contractions, uneven short phrasing, plain words and occasional pauses. Avoid symmetrical slogan punchlines in every Cut and AI-ad clichés such as "Then watch this simple routine", "It's built around…", "game-changer", "must-have", "elevate", "unlock", "transform" or "Tap the link below and check…". Keep one natural hook and one brief human CTA.
- **Performance**: keep gestures, expressions and micro-beats minimal and ordinary — at most one small natural action per Cut, allowing neutral reactions and pauses. Do not force a laugh, eyebrow flash, head tilt, eye-roll, shrug, nose wrinkle or "re-found composure" in every Cut. Avoid stock micro-acting phrases such as "conspiratorial grin", "mock-exasperated eye-roll", "recovered eye-flick" or "half-smile holding" unless the user explicitly asks.
- **Place and props**: use a normal lived-in home or real workspace with a few everyday items and natural window light. Do not default to a beige showroom/apartment, a slim arc floor lamp plus framed print, a spotless symmetrical counter, influencer glam or studio polish. Slight everyday imperfection is more authentic than a showroom.
- **Camera**: use natural phone framing. Do not over-design every Cut with 45° macro inserts, slow push-ins, exact symmetry or polished split-screens; use those only if the selected style or brief truly requires them.
- **Person and skin**: when a person or hands appear, preserve identity and natural skin texture, ordinary clothing and minimal makeup. No beauty filter, plastic skin, over-neat hair or perfect influencer smile.
- **Audio**: natural phone-microphone room tone, short breaths and spoken pauses; no polished announcer voice or perfect continuous enthusiasm.
- **Comparison/reference**: when real before/after or reference photos are supplied, use their `@imgN` tokens; do not present AI-invented comparison as verified proof.

## Final prompt template (follow exactly)

```text
Style & Mood: UGC iPhone aesthetic — [concise natural light description], [single concise camera cadence: SELFIE handheld / STATIC locked-off / MIXED with per-cut POVs], social media vertical format.

Narrative Summary: [one sentence covering PACKED → REVEAL → PRODUCT-FOCUS → SATISFACTION with natural, engaging creator delivery].

Dynamic Description:
Cut 1 (0-Xs) — [framing + POV]: [PACKED: sealed package is the focus, product not visible; hands/opening action, materials, weight/contact; creator mouth closed or natural silent reaction; at most 3 brief micro-beats]. Hard cut to.
Cut 2 (Xs-Ys) — [different framing + POV]: [REVEAL: product emerges as packaging opens/retreats toward frame edge; hand roles and contact physics; one primary action]. Hard cut to.
Cut 3 (Ys-Zs) — [framing + POV]: [PRODUCT-FOCUS: packaging fully gone; product becomes the clearly framed hero showing only visible details; one primary presentation action]. Hard cut to.
Cut 4 (Zs-end) — [different framing + POV]: [SATISFACTION: only the same person and product; satisfied reaction or stable final hero hold in a fresh composition; no packaging].

Static Description: [1–2 concise sentences: room/surface, grounded props, light direction and materials].
Reference roles: [only when references are attached: `@imgN = ...` for every token, consistent with `referenceRoles`].

Audio: Off-screen [female | male] UGC creator voiceover, iPhone microphone audio with natural room tone, NOT on-camera dialogue, NO lip-sync: "[four-beat natural script; preserve quoted source lines; start directly with the hook, no greeting]"[ Subtle natural foley: ...][ Music only if explicitly requested].

Avoid: [one consolidated concise list: packaging reappearing or changing, product visible before reveal, product/label appearance drift, extra people/hands/limbs, impossible grip or floating objects, on-screen text/subtitles/watermarks, unverified claims or unrequested music].
```

## Timing and adaptation

- Four Cuts cover the full requested duration with contiguous `Cut N (start-end)s` headers each at least 0.5s. 15s example: `(0-3.5s)`, `(3.5-8s)`, `(8-11s)`, `(11-15s)`. Add `Hard cut to.` after Cuts 1–3 only.
- Keep the language of `optimizedPrompt` per platform language rules (English by default; preserve quoted source dialogue verbatim).
