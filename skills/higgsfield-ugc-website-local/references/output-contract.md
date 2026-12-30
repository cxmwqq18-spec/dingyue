# Authoritative final-output contract — Website / SaaS Demo Video

This contract is the final-output authority for this skill. If earlier `SKILL.md`, `craft.md`, board guidance or legacy template notes conflict — including 21:9 boards, repeated fixed template sentences or "auxiliary person" wording — follow this contract. The model writes the final prompt directly in one response. No downstream code renderer or string template will rewrite or concatenate it.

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
- Inspect references and keep the declared role mapping consistent everywhere. `facts-only`/infographic images never supply website/UI appearance; never reproduce infographic layouts, icons, checkmarks, badges or promotional copy. Every attached product/actor token must be used consistently.
- This is ONE continuous self-filmed vertical shot. Never output `Cut 1`, `Hard cut to.`, a multi-cut sequence, or camera switches. The same host, room and lighting stay consistent throughout.
- Host speaks naturally to camera with lip-sync matching the quoted Spoken Line. Use only confirmed facts; never invent prices, free tiers, testimonials, guarantees or UI details. Preserve quoted source lines verbatim.
- Real screenshots only: if a real screenshot reference exists, describe it as a static post-production overlay with its `@imgN` token and do not ask the video model to redraw UI; if no screenshot exists, explicitly do not describe website UI or overlay any interface.
- Keep the prompt concise and non-repetitive: each field appears once; use one consolidated `Hard Bans:` block; no repeated boilerplate.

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
Style & Mood: Single continuous vertical 9:16 self-filmed shot, phone propped in a real home or workspace, natural light, lively natural delivery; no cuts and no camera switches.

Subject & Identity: [consistent adult host; match the actor @imgN when provided; same person throughout].

Framing: Vertical 9:16, medium shot, host about two-thirds of the frame, head centered with stable headroom, natural eyeline into the lens, hands kept out of the bottom caption-safe area.

Setting: [same real home/workspace scene, phone-propped selfie perspective, natural light; unchanged throughout].

Action & Delivery: [one continuous natural spoken delivery with restrained gestures; about 2.4–2.7 English words/sec for the default language, natural phrase pacing, one clear task line: problem → input → visible action → result → next step].

Spoken Line: "[verbatim spoken line; natural conversational contractions; only confirmed facts]"

Post-production Overlay: [if a real screenshot reference is provided: `@imgN` as a static card at 0:xx–0:xx in the specified screen position, preserving the host's face, no scrolling or fake UI; otherwise: No screenshot overlay provided — do not describe any website UI].

Audio: iPhone front-camera microphone with natural ambient room tone low under the voice; no background music; natural lip sync with the Spoken Line.

Hard Bans: No website, web interface, app UI, screen/monitor/browser content on any device screen; no cuts; no on-screen text, subtitles, captions or watermarks; no extra brand logos or mirror/reflection shots; [one concise list of task-specific risks such as invented prices, free tiers, testimonials or guarantees].
```

## Adaptation

- The requested duration applies to this single continuous shot; do not add Cut headers or `Hard cut to.`.
- Keep the language of `optimizedPrompt` per platform language rules (English by default; preserve quoted source dialogue verbatim).
- Reference roles: [only when references are attached, append one concise `Reference roles: @imgN = ...` line after Static/Setting if not already present, consistent with `referenceRoles`].
