# Authoritative final-output contract — Step-by-Step UGC Tutorial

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
- Use only confirmed facts from the source prompt/product brief. Preserve quoted source dialogue verbatim. Never invent dosage, timings, tools, ingredients or claims beyond the source.
- Four chronological steps: one completable primary action per Cut, product/hand state carried over logically; adjacent Cuts use visibly different framing/POV. Add at most 3 brief micro-beats per Cut; no action stacking.
- Keep the prompt concise and non-repetitive: each section/header appears once; state the iPhone style and camera cadence once; use one consolidated `Avoid:` block; never repeat the same fixed sentence or negative item in multiple places.
- Each Cut includes the exact baked caption `Step N — Heading` in the same clean typography and position; captions are part of the scene, not extra post text. No other on-screen text.
- Keep hand roles, grip/weight physics, and the same person's hands/sleeves consistent across Cuts. When a person appears, avoid extra people/faces beyond the framing needs; no on-camera lip-sync unless the skill actually calls for spoken dialogue, and preserve quoted source lines.

## Final prompt template (follow exactly)

```text
Style & Mood: UGC iPhone aesthetic — [concise natural light description], [single concise camera cadence: STATIC locked-off / SELFIE handheld / MIXED with per-cut POVs], social media vertical format. Each Cut shows the baked on-screen caption "Step N — Heading" in a consistent clean readable style.

Narrative Summary: [one sentence covering Step X to Step Y in chronological order, ending with the visible result].

Dynamic Description:
Cut 1 (0-Xs) — [framing + POV]: [Step 1: setup/start of the first real action; operator, hand roles, grip/force, product state; at most 3 brief micro-beats; baked caption "Step 1 — Heading" remains sharp/readable]. Hard cut to.
Cut 2 (Xs-Ys) — [different framing + POV]: [Step 2: one completable action continuing the state; hand roles and physics; baked caption "Step 2 — Heading" remains sharp/readable]. Hard cut to.
Cut 3 (Ys-Zs) — [framing + POV]: [Step 3: continue/complete the action with visible state change; baked caption "Step 3 — Heading" remains sharp/readable]. Hard cut to.
Cut 4 (Zs-end) — [different framing + POV]: [Step 4/result: completed action or clean satisfying result; hands may settle; baked caption "Step 4 — Heading" remains sharp/readable; natural close].

Static Description: [1–2 concise sentences: room/counter, grounded props, light direction and materials].
Reference roles: [only when references are attached: `@imgN = ...` for every token, consistent with `referenceRoles`].

Audio: Off-screen [female | male] UGC creator voiceover, iPhone microphone audio with natural room tone, NOT on-camera dialogue, NO lip-sync: "[four-beat practical script matched to the steps; preserve quoted source lines; natural pacing]"[ Subtle natural foley: ...][ Music only if explicitly requested].

Avoid: [one consolidated concise list: product/label appearance drift, missing or altered Step captions, extra/missing text, extra hands/limbs or extra people, impossible grip/force, skipping or reordering steps, on-screen subtitles/watermarks, unverified claims or unrequested music].
```

## Timing and adaptation

- Four Cuts cover the full requested duration; use contiguous `Cut N (start-end)s` headers each at least 0.5s. 15s example: `(0-3.5s)`, `(3.5-7.5s)`, `(7.5-11.5s)`, `(11.5-15s)`. Add `Hard cut to.` after Cuts 1–3 only.
- Keep the language of `optimizedPrompt` per platform language rules (English by default; preserve quoted source dialogue verbatim).
