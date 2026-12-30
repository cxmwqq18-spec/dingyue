# Authoritative final-output contract — Product Showcase Video

This contract is the final-output authority for this skill. If earlier `SKILL.md`, `craft.md`, board guidance or legacy template notes conflict — including 21:9 four-grid boards, "5+ micro-beats", "4–10 sentences per Cut", repeated fixed template sentences or "auxiliary person" wording — follow this contract. The model writes the final prompt directly in one response. No downstream code renderer or string template will rewrite or concatenate it.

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
- Inspect references and keep the declared role mapping consistent everywhere. `facts-only`/infographic images never supply bottle label, packaging or tablet appearance; never reproduce infographic layouts, icons, checkmarks, badges or promotional copy. Every attached product photo token must be referenced at least once.
- Use only confirmed facts from the source prompt/product brief. Preserve quoted source dialogue verbatim. Never invent dosage, timing, efficacy, price, certification, ingredients or label details.
- One primary action per Cut; add at most 3 brief micro-beats only when useful. Do not stack multiple product actions or decorative beats into a short Cut.
- Keep the prompt concise and non-repetitive: each section/header appears once; state the iPhone style and camera cadence once; use one consolidated `Avoid:` block; never repeat the same fixed sentence or negative item in multiple places.
- When a person appears, show only the same adult woman's hands and forearms as needed; mouth closed, no on-camera speech; never mention an "auxiliary person" or invite an extra person. Keep left/right hand roles and product state continuous. No face or extra person is required for a hands-only demo.
- Product label, colors, scale, cap/open state and props must stay consistent across all Cuts. A removed cap stays off-frame; an opened state never re-closes.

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
Style & Mood: UGC iPhone aesthetic — natural phone-camera look, phone-sensor grain, realistic textures, [concise natural light description]; [single concise camera cadence: STATIC locked-off or MIXED with per-cut POVs]; social media vertical format.

Narrative Summary: [one sentence covering PRODUCT-INTRO → PRODUCT-DEMO-A → PRODUCT-DEMO-B → PRODUCT-RESULT].

Dynamic Description:
Cut 1 (0-2.5s) — MEDIUM-WIDE, STATIC locked-off: [PRODUCT-INTRO: product established in its real use environment, not yet actively demonstrated; no active hands required; one or two restrained ambient beats]. Hard cut to.
Cut 2 (2.5-7s) — MEDIUM, STATIC locked-off: [PRODUCT-DEMO-A: first distinct demonstration; clear left/right hand roles if hands appear, contact/weight/physics, one primary action and continuity; mouth closed]. Hard cut to.
Cut 3 (7-11s) — MACRO, locked-off: [PRODUCT-DEMO-B: a clearly different angle, scale or detail from Cut 2; one primary product action and visible state change; mouth closed]. Hard cut to.
Cut 4 (11-15s) — THREE-QUARTER MEDIUM-WIDE, STATIC locked-off: [PRODUCT-RESULT: settled result or hero hold in a composition clearly different from Cut 1; product stable; hands may rest or exit].

Static Description: [1–2 concise sentences: surface/room, 2–3 grounded props, light direction and material feel].
Reference roles: [only when references are attached: `@imgN = ...` for every token, consistent with `referenceRoles`].

Audio: Off-screen [female | male] UGC creator voiceover, iPhone microphone audio with natural room tone, NOT on-camera dialogue, NO lip-sync: "[natural four-beat script; about 30–40 English words for 15s, spoken in natural phrases]"[ Subtle natural foley: ...].

Avoid: [one consolidated concise list: product/label appearance drift, extra hands/arms or extra person/face, cap or state continuity errors, on-screen text/subtitles/watermarks, impossible grip, unverified claims or extra props].
```

## Timing and adaptation

- 15 seconds uses the four Cut timings above; other durations distribute all four Cuts proportionally, each at least 0.5s, covering the full requested duration.
- Cut headers must use the exact `Cut N (start-end)s` format with `Hard cut to.` only after Cuts 1–3.
- Keep the language of `optimizedPrompt` per platform language rules (English by default; preserve quoted source dialogue verbatim).
