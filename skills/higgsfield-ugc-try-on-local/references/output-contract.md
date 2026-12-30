# Authoritative final-output contract — Outfit Try-On UGC Video

This contract is the final-output authority for this skill. If earlier `SKILL.md`, `craft.md`, board guidance or legacy template notes conflict — including 21:9 boards, "5+ micro-beats", "4–10 sentences per Cut", repeated fixed template sentences or "auxiliary person" wording — follow this contract. The model writes the final prompt directly in one response. No downstream code renderer or string template will rewrite or concatenate it.

## Response format

Return strict JSON only, with no markdown fences or commentary:

```json
{"referenceRoles":{"@img1":"actor"},"optimizedPrompt":"final prompt text","suggestions":[{"label":"...","feedback":"..."}]}
```

- `referenceRoles` maps every attached `@imgN` token to exactly one role: `actor | product-hero | product-label | product-detail | product-scene | facts-only | supporting-product`.
- `optimizedPrompt` is the complete user-ready prompt in the native template below.
- `suggestions` has 2–3 short, concrete next-step suggestions focused on script/visual quality; never suggest changing duration, aspect ratio, resolution or language or adding unconfirmed facts.
- Do not return planning JSON, analysis, change logs, markdown headings, version labels, feedback text or request instructions.

## Reference and quality rules

- Use unified global `@img1..@imgN` tokens only; never output `@actN`, `图N`, `Image N` or names in place of tokens.
- Inspect references and keep the declared role mapping consistent everywhere. `facts-only`/infographic images never supply garment appearance; never reproduce infographic layouts, icons, checkmarks, badges or promotional copy. Every attached product photo token must be referenced at least once.
- Use only confirmed facts from the source prompt/product brief. Preserve quoted source dialogue verbatim. Never invent fabric performance claims, prices, certifications or unseen garment sides.
- One primary action per Cut; add at most 3 brief micro-beats only when useful. Do not stack multiple actions into one short Cut.
- Keep the prompt concise and non-repetitive: each section/header appears once; state the iPhone style and camera cadence once; use one consolidated `Avoid:` block; never repeat the same fixed sentence or negative item in multiple places.
- Eight-beat continuity: Cut 1 is pre-wear with a plain unbranded kraft bag and the product not visible; Cut 2 onward is wearing the product with the bag gone; never describe changing clothes on camera. Cuts 4 and 6 are hand-free macro details (hands do not touch or pull the garment). Keep the same creator, hairstyle, outfit design, fit and hand count consistent across all Cuts.
- For on-camera dialogue include the exact line inline in each speaking Cut as `She says: "..."` or `He says: "..."` AND repeat the complete script under `Audio:`. Lip-sync only in speaking Cuts; Cuts 4/6 use silent-on-camera voiceover.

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

Narrative Summary: [one sentence covering PRE_WEAR → WEARING → front silhouette → texture macro → turn → detail macro → styled room → FINAL_LOOK].

Dynamic Description:
Cut 1 (0-Xs) — [framing + POV]: [PRE_WEAR: creator in plain everyday clothes holding or beside an unbranded kraft bag; product not visible; hands/action/expression; on-camera dialogue]. Hard cut to.
Cut 2 (Xs-Ys) — [different framing + POV]: [WEARING: creator is already wearing the product; bag gone; one natural quick turn to show the back then front; on-camera dialogue]. Hard cut to.
Cut 3 (Ys-Zs) — [framing + POV]: [FRONT_POSE: front silhouette, posture/gesture; one primary action and at most 3 brief micro-beats; on-camera dialogue]. Hard cut to.
Cut 4 (Zs-As) — [MACRO + locked-off]: [TEXTURE_CLOSEUP: hand-free garment texture/weave/edge macro; creator silent on camera, voiceover continues]. Hard cut to.
Cut 5 (As-Bs) — [framing + POV]: [TURN: side/back cut and drape; on-camera dialogue]. Hard cut to.
Cut 6 (Bs-Cs) — [MACRO + locked-off]: [DETAIL: a second hand-free macro of a different detail such as hem, cuff, collar, hardware or seam; voiceover continues]. Hard cut to.
Cut 7 (Cs-Ds) — [framing + POV]: [STYLE_POSE: full styled look in a different room/angle; on-camera dialogue]. Hard cut to.
Cut 8 (Ds-end) — [framing + POV]: [FINAL_LOOK: settled natural final pose/light movement; on-camera dialogue or natural close; no extra CTA tail].

Static Description: [1–2 concise sentences: room/surface, grounded props, light direction and atmosphere].
Reference roles: [only when references are attached: `@imgN = ...` for every token, consistent with `referenceRoles`].

Audio: [Cut-by-cut delivery note: on-camera lip-sync in Cuts 1/2/3/5/7/8; silent creator with voiceover in Cuts 4/6; natural iPhone microphone room tone]: "[complete script; every quoted line matches inline Cut lines verbatim and is distributed naturally]"[; optional subtle fabric/room foley][ Music only if explicitly requested].

Avoid: [one consolidated concise list: garment silhouette/color/print/detail drift, on-camera costume change, bag reappearing, hand touching macro garment, mirror/reversed text, extra people/hands/limbs, on-screen text/subtitles/watermarks, unverified claims or unrequested music].
```

## Timing and adaptation

- Eight beats cover the full requested duration; use contiguous `Cut N (start-end)s` headers each at least 0.5s. 15s default: `(0-1.9s)`, `(1.9-4.2s)`, `(4.2-6.1s)`, `(6.1-7.5s)`, `(7.5-9.4s)`, `(9.4-10.8s)`, `(10.8-13.1s)`, `(13.1-15s)`. Add `Hard cut to.` after Cuts 1–7 only.
- Keep the language of `optimizedPrompt` per platform language rules (English by default; preserve quoted source dialogue verbatim).
