# Authoritative final-output contract — Cinematic Brand Film

This contract is the final-output authority for this skill. If earlier `SKILL.md`, `craft.md`, board guidance or legacy template notes conflict — including 21:9 boards, repeated fixed template sentences or "auxiliary person" wording — follow this contract. The model writes the final prompt directly in one response. No downstream code renderer or string template will rewrite or concatenate it.

## Response format

Return strict JSON only, with no markdown fences or commentary:

```json
{"referenceRoles":{"@img1":"product-scene"},"optimizedPrompt":"final prompt text","suggestions":[{"label":"...","feedback":"..."}]}
```

- `referenceRoles` maps every attached `@imgN` token to exactly one role: `actor | product-hero | product-label | product-detail | product-scene | facts-only | supporting-product`.
- `optimizedPrompt` is the complete user-ready prompt in the native template below.
- `suggestions` has 2–3 short, concrete next-step suggestions focused on script/visual quality; never suggest changing duration, aspect ratio, resolution or language or adding unconfirmed facts.
- Do not return planning JSON, analysis, change logs, markdown headings, version labels, feedback text or request instructions.

## Reference and quality rules

- Use unified global `@img1..@imgN` tokens only; never output `@actN`, `图N`, `Image N` or names in place of tokens.
- Inspect references and keep the declared role mapping consistent everywhere. `facts-only`/infographic images never supply product appearance; never reproduce infographic layouts, icons, checkmarks, badges or promotional copy. Every attached product photo token must be referenced at least once.
- Use only confirmed facts/dialogue from source or product brief. Preserve quoted source dialogue verbatim; never invent slogans, voiceover, certifications, history or claims. If no dialogue is supplied, write `No dialogue / No narration`.
- One clear visual/audio brand memory point repeated in the opening and closing; no new selling points per block. Keep light direction, lens, physics, props and product state continuous across time blocks. Every time block has a physically feasible action that fits its duration.
- Keep the prompt concise and non-repetitive: one `Style & Mood`, one `Reference & Lighting Lock`, one `Shot Sequence` with ordered time blocks, one `Dialogue`, one `Negative Constraints`; no duplicate wording or repeated fixed sentences.
- Time blocks use `0:00 to 0:03` (or other exact ranges) and include the required fields once each; adjacent blocks connect logically. No Cut headers or `Hard cut to.` unless the source explicitly asks for cuts (this film template uses time blocks). Keep the same person/garment/product/prop state across blocks.

## Final prompt template (follow exactly)

```text
Style & Mood: [cinematic visual tone; state the single tangible or audible brand memory point and how it echoes in the opening and closing].

Reference & Lighting Lock: [if references exist, map @imgN roles: identity/prop/location control and what each controls; state the key light, direction, camera side relative to light, subject/background exposure priority; no unmotivated flat fill, studio light or conflicting sources].

Shot Sequence:
0:00 to 0:03
Subject position: [subject placement and foreground/background/focus]
Action: [one physically grounded action with contact, weight and inertia]
Camera behavior: [lens, framing, movement/speed or locked position]
Critical prop state: [state carried from/to next block]
Physics: [gravity, mass, friction, liquid/cloth/hair follow-through]
Audio: [foley/ambience; dialogue cue or No dialogue]

0:03 to ... 
[continue ordered blocks with the same six fields until the requested duration is covered; final block leaves a readable closing hold]

Dialogue: [verbatim quoted source dialogue only, or No dialogue / No narration]

Negative Constraints: [one consolidated concise list: floating objects, teleporting, rubbery CG, impossible friction/gravity, prop/garment/liquid discontinuity, unmotivated camera shake, unlit flat exposure, conflicting light sources, color-temperature drift, unreadable/deformed signage, invented brand facts, subtitles/watermarks, unrequested music or voiceover, plus task-specific risks].
```

## Adaptation

- Cover the requested duration exactly with contiguous time blocks; use `0:00 to 0:03` style headers and keep each block physically feasible.
- If references exist, append one concise `Reference roles: @imgN = ...` line after `Reference & Lighting Lock` consistent with `referenceRoles`; never use facts-only images as appearance references.
- Keep the language of `optimizedPrompt` per platform language rules (English by default; preserve quoted source dialogue verbatim).
