# Authoritative final-output contract — Product Review Video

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
- Inspect references and keep the declared role mapping consistent everywhere. `facts-only`/infographic images never supply product label, packaging or detail appearance; never reproduce infographic layouts, icons, checkmarks, badges or promotional copy. Every attached product photo token must be referenced at least once.
- Use only confirmed facts from the source prompt/product brief. Preserve quoted source dialogue verbatim and do not repeat the same selling point in multiple Cuts. Never invent dosage, timing, efficacy, price, certification, ingredients or label details.
- One primary action per Cut; add at most 3 brief micro-beats only when useful. Do not stack multiple product actions or decorative beats into a short Cut.
- Keep the prompt concise and non-repetitive: each section/header appears once; state the iPhone style and camera cadence once; use one consolidated `Avoid:` block; never repeat the same fixed sentence or negative item in multiple places.
- Cut 1 opens in action on the first frame and first spoken word, with no warm-up greeting. Keep at least one quiet/detail beat (1–2s) with the creator silent. When a person appears, keep the same creator's identity, clothing, hairstyle and hand/body count consistent.
- For on-camera dialogue, include the exact line inline in each speaking Cut as `She says: "..."` or `He says: "..."` AND repeat the complete script under `Audio:`. Lip-sync only in speaking on-camera Cuts. Preserve quoted source lines verbatim and distribute them by natural phrase boundaries.

## Final prompt template (follow exactly)

```text
Style & Mood: UGC iPhone aesthetic — [concise natural light description], [single concise camera cadence: SELFIE handheld / STATIC locked-off / MIXED with per-cut POVs], social media vertical format.

Narrative Summary: [one sentence covering hook → audience situation/need → product → demonstration/proof → natural close; mention natural, engaging creator delivery].

Dynamic Description:
Cut 1 (0-Xs) — [framing + POV]: [hook action already in progress, hand roles, expression, product position; one primary action and at most 3 brief micro-beats]; She says: "verbatim hook line". Hard cut to.
Cut 2 (Xs-Ys) — [different framing + POV]: [situation/need action; exact spoken line]. Hard cut to.
Cut 3 (Ys-Zs) — [framing + POV]: [product use/evidence action; exact spoken line]. Hard cut to.
Cut 4 (Zs-As) — [different framing + POV]: [detail or alternate use; silent or spoken as appropriate; exact spoken line if any]. Hard cut to.
Cut 5 (As-Bs) — [framing + POV]: [experience/context extension; exact spoken line]. Hard cut to.
Cut 6 (Bs-Cs) — [framing + POV]: [second detail/evidence or use result; exact spoken line if any]. Hard cut to.
Cut 7 (Cs-Ds) — [framing + POV]: [new angle/environment or fuller pre-close view; exact spoken line]. Hard cut to.
Cut 8 (Ds-end) — [framing + POV]: [natural closing action; exact closing line if any; no extra CTA tail].

Static Description: [1–2 concise sentences: room/surface, grounded props, light direction and atmosphere].
Reference roles: [only when references are attached: `@imgN = ...` for every token, consistent with `referenceRoles`].

Audio: [She | He] speaks to camera, iPhone microphone audio with natural room tone: "[complete script; every on-camera line matches the inline Cut lines verbatim and is distributed naturally]"[; optional subtle action foley][ Music only if explicitly requested].

Avoid: [one consolidated concise list: product/label appearance drift, extra people/hands/limbs, lip-sync outside speaking Cuts, on-screen text/subtitles/watermarks, impossible physics, repeated dialogue, unverified claims or unrequested music].
```

## Timing and adaptation

- Use the selected skill's eight-beat structure and requested duration; assign contiguous `Cut N (start-end)s` ranges covering the full duration, every Cut at least 0.5s, and 7 `Hard cut to.` markers after Cuts 1–7 only.
- Adjacent Cuts use noticeably different framing or camera distance. Keep at least 4 speaking Cuts for 15s and at least 5 for 30s (one 1–2s silent detail Cut is allowed). English pacing is about 30–40 words for 15s and 60–75 for 30s.
- Keep the language of `optimizedPrompt` per platform language rules (English by default; preserve quoted source dialogue verbatim).
