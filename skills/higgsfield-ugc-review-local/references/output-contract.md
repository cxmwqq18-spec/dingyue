# Authoritative final-output contract — Product Review / UGC Demo Video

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
- Inspect references and keep the declared role mapping consistent everywhere. `facts-only`/infographic images never supply product label, packaging, tablet or creator appearance. Every attached product photo token must be referenced at least once. Whether a facts-only reference may be displayed is controlled only by `reviewBrief.referenceDisplay` and the reference-display rule below.
- Use only facts from the source prompt/product brief and attached references. Preserve quoted source dialogue verbatim. Never invent new dosage, ingredients, medical claims, prices, certifications or guarantees. When the user explicitly asks for a visible usage, result, body/appearance change or before/after comparison, include that requested storyline and visual change; do not refuse or silently replace it with a label-only review. Do not add new unrequested efficacy claims beyond the user's brief.
- One primary action per Cut; add at most 3 brief micro-beats only when useful. Keep the prompt clear and non-repetitive: each section/header appears once; state the iPhone style and camera cadence once; use one consolidated `Avoid:` block; do not repeat the same label details in multiple Cuts, Reference roles and Audio.
- Cut 1 opens in action on the first frame and first spoken word, with no warm-up greeting. Keep at least one quiet/detail beat (1–2s) with the creator silent. Preserve the same creator's identity (face, hair, body identity) according to `@img1`; clothing, styling and visible body/appearance state may change only when the user's brief calls for a time change or before/after result.
- For on-camera dialogue, include the exact line inline in each speaking Cut as `She says: "..."` or `He says: "..."` AND repeat the complete script under `Audio:`. For a hands-only / no-face Cut, use `Voiceover continues: "..."` or `She says over the shot: "..."` instead of implying on-camera lip-sync. Preserve quoted source lines verbatim and distribute them by natural phrase boundaries.

## Usage, consumption and before/after support

The skill remains an eight-Cut Product Review/Demo style, but its eight beats are flexible. Use the user's requested story instead of defaulting every Cut to packaging/label narration:

- **No usage/result requested**: follow the standard review arc (hook → situation → product reveal/demo → detail → experience/evidence → second detail/context → natural close).
- **Structured `reviewBrief` precedence**: when `reviewBrief` is present, it is the user's explicit structured intent and overrides contradictory stale lines in the original prompt or copied `Avoid` text. Never blindly carry a stale "do not open / keep closed" ban into a `usage.source=from-bottle` prompt, and never ignore a requested use/display because of old facts-only wording.
- **Consumption/use requested**: `usage.mode="shown"` requires an explicit `USE / CONSUMPTION` beat. Use only the usage details supplied in `reviewBrief`/product brief/source; never invent a dose, frequency, ingredient or medical instruction. `usage.source="from-bottle"` requires showing the container opening/dispensing on camera (removed cap/lid stays gone forever); `usage.source="pre-placed"` means the item was already out on the table before recording, so state that clearly and keep the bottle/package closed. Never let a tablet/food/item appear from a sealed container without a source path.
- **Physical action completion & common-sense continuity (general rule)**: every physical action must visibly finish with its normal real-world result inside the Cuts and never stop halfway or leave an object stuck in the hand. This applies to all actions, not just medicine — eating/drinking/tablet/capsule, applying skincare/makeup/cleaner, pouring, opening/closing packaging, cutting, wiping, putting on/removing clothing or accessories, picking up/putting down, throwing something away, and similar actions. Examples: food/drink/medicine must leave the hand, enter the mouth, be bitten/chewed/sipped/swallowed, leave the mouth closed and the hand visibly empty; applying a product must visibly transfer to the target surface; pouring must visibly reduce the source and fill the target; opening must actually open (and closing must actually close when requested); throwing away must leave frame. Never stop at a half-action such as "lifts the tablet to her mouth" or "brings the bottle near the skin" without the completed result. Allocate enough time or split the action across adjacent Cuts (`usage.pace="extra-time"` requires giving the use/swallow action extra screen time); do not begin a spoken line until the key result is clear. If a consumed/applied/placed item appears again later, show an explicit new serving/dispensing/applying action. Static Description and Avoid must match the final completed state (no leftover item counted twice).
- **Before/after or visible result requested**: include explicit `BEFORE` and `AFTER` / `RESULT` beats. Preserve the same person's identity while allowing the requested visible change in shape, posture, styling or setting. Show the requested comparison with a clear visual device — left/right split-screen, side-by-side comparison, time-lapse, flash/wipe transition, or matched before/after framing — as directed by the brief. Use the requested transformation/effect; do not turn it into another label-reading shot.
- **Reference image display mode**: with `referenceDisplay="facts-only"` (default), facts-only infographic images are never shown and only supply confirmed wording/facts. With `referenceDisplay="show-exact-cards"`, the original uploaded `@img3/@img4/@img5` images may appear only as unmodified exact static cards while the creator explains them; never redraw, re-letter, re-layout or recreate their icons/checkmarks/badges. This explicit structured mode overrides the generic "facts-only never shown" default.
- **Exact-card layout (mandatory with `show-exact-cards`)**: build a full-frame exact-card canvas. Preserve the card's original aspect ratio, full image content, all four corners, every text line, icon and bottom disclaimer. For a landscape card in 9:16, show the card at maximum full width in the upper area and extend only the card's own original background color/gradient seamlessly to the remaining frame edges so no kitchen/live background appears around the card. Keep the card flat and exact: preserve its original background and colors with no recolor, tint, color grade, grain, blur, relight, border or shadow. The UGC iPhone light/grain look applies only to live-action footage and the presenter inset; exact cards are digital overlays exempt from that grade. The card is the top visual layer and must be 100% unobstructed: never use a bottom-right picture-in-picture overlay over the card and never let the presenter, face, hair, shoulders, hands, captions, subtitles, badges or UI cover any part of it. When a presenter introduces from bottom-right, place only a small bottom-right live presenter inset entirely below the card's actual bottom edge inside a reserved clear safe area: maximum 24% of frame width, maximum 28% of frame height, anchored bottom-right with 4% margin, at least 8% of frame height clear gap below the card, zero overlap. Keep the inset's natural UGC kitchen light/white balance consistent with the live-action Cuts and keep its size and position fixed across all card Cuts. If the card is tall or leaves no clear safe area, use stacked split-screen (card in the upper panel, presenter in a separate lower panel below it) or show the full-frame exact-card canvas with voiceover only. State the full layout rule once in the first card Cut, use only a short phrase such as "same full-frame exact-card zero-overlap layout" in later card Cuts, and put the consolidated prohibition list once in `Avoid:`; do not paste the same long layout sentence into every Cut and never call the card composite "picture-in-picture".
- **Claims mode**: `claims.mode="confirmed-facts"` permits only facts explicitly provided in source/product brief/reviewBrief; `claims.mode="personal-feeling"` requires subjective first-person phrasing with no medical, efficacy or guaranteed outcome; `claims.mode="none"` forbids outcome claims. Never invent weight-loss figures, timeframes, dosages, medical claims or fake proof. Before/after visuals without a confirmed claim are illustrative only.
- **Real comparison references**: when real before/after photos are attached, refer to them through their `@imgN` tokens and keep their roles consistent. Do not copy infographic layouts into new scenes or treat promotional text as new claims; the only exception is the unmodified exact-card display under `show-exact-cards`.
- Only avoid *invented or unrequested* claims. Do not automatically ban consumption, opened packaging, visible result or before/after comparison when the user explicitly asks for them.

## Anti-AI-flavor / real UGC authenticity

The goal is a believable everyday phone video, not a polished AI ad. Apply these rules to every prompt:

- **Dialogue**: write like one real person talking to a friend. Use contractions, uneven short sentences, plain wording and occasional natural pauses/self-correction. Do not write an ad script: no symmetrical slogan punchlines in every Cut, no every-line payoff cadence, no AI marketing clichés such as "Then watch this simple routine", "It's built around…", "game-changer", "must-have", "elevate", "unlock", "transform", "Take it to the next level", or "Tap the link below and check the full label". Keep one natural hook and one brief, human CTA (for example "If you want to see the label, link's below").
- **Performance**: keep the creator ordinary and restrained. At most ONE small purposeful gesture or expression per Cut; allow neutral/relaxed faces, pauses, looking down at the product or slightly away. Never force a smile/laugh/eyebrow flash/head tilt/eye-roll/shrug/nose wrinkle in every Cut. Do not use stock AI-acting phrases such as "conspiratorial grin", "mock-exasperated eye-roll", "recovered eye-flick", "re-found composure", "half-smile holding" or "tiny head shake" unless the user explicitly requests them.
- **Place and props**: use a normal lived-in home space with a few ordinary everyday items and natural window light. Avoid beige showroom/apartment staging, perfect symmetry, spotless empty counters, a slim arc floor lamp plus framed print as a default set, influencer glam or studio polish. Slight clutter or an imperfect counter is more authentic than a showroom.
- **Camera**: natural phone framing and ordinary handheld movement/reframe. Do not over-design every Cut with 45° macro inserts, slow push-ins, exact symmetry or polished split-screens; use those only when the brief needs them.
- **Person and skin**: preserve the same real @img1 identity, but keep natural skin texture, ordinary casual clothing, minimal makeup and human asymmetry. No beauty filter, face smoothing, plastic skin, over-neat hair or perfect influencer expression.
- **Audio**: natural phone-microphone room tone, short breaths and spoken pauses. No polished announcer/ad voice, perfect rhythm or fake continuous enthusiasm.
- **Real comparison**: use real before/after photos as `@imgN` when supplied; if no real comparison reference exists, keep any body-change visuals clearly illustrative and restrained rather than presenting them as verified proof.

## Final prompt template (follow exactly; adapt beat purposes when usage/before-after is requested)

```text
Style & Mood: UGC iPhone aesthetic — [concise natural light description], [single concise camera cadence: SELFIE handheld / STATIC locked-off / MIXED with per-cut POVs], social media vertical format.

Narrative Summary: [one sentence covering the requested arc: hook → situation/before → product → action/use → result/after or detail → close; mention natural creator delivery].

Dynamic Description:
Cut 1 (0-Xs) — [framing + POV]: [hook already in action; optionally BEFORE state or product reveal; one primary action and at most 3 brief micro-beats]; She says: "verbatim hook line". Hard cut to.
Cut 2 (Xs-Ys) — [different framing + POV]: [situation/need or product reveal; exact spoken line]. Hard cut to.
Cut 3 (Ys-Zs) — [framing + POV]: [PRODUCT USE / DEMO: requested action, hand/product continuity, visible state change; exact spoken line]. Hard cut to.
Cut 4 (Zs-As) — [different framing + POV]: [detail, reaction or physical action-completion beat: show the completed real-world result — for eating/drinking/taking a tablet, item enters mouth, mouth closes, swallow and hand becomes visibly empty; for applying/pouring/opening/wiping/placing, visible transfer or state change — then the exact spoken line only after the action completes]. Hard cut to.
Cut 5 (As-Bs) — [framing + POV]: [RESULT / AFTER state when requested, otherwise experience/evidence; exact spoken line]. Hard cut to.
Cut 6 (Bs-Cs) — [framing + POV]: [BEFORE/AFTER COMPARISON, split-screen or result proof when requested, otherwise second detail; exact spoken line if any]. Hard cut to.
Cut 7 (Cs-Ds) — [framing + POV]: [new angle/environment or comparison context; exact spoken line]. Hard cut to.
Cut 8 (Ds-end) — [framing + POV]: [natural closing action and CTA; exact closing line if any].

Static Description: [1–2 concise sentences: room/surface, grounded props, light direction and atmosphere].
Reference roles: [only when references are attached: `@imgN = ...` for every token, consistent with `referenceRoles`].

Audio: [She | He] speaks to camera, iPhone microphone audio with natural room tone: "[complete script; every on-camera line matches inline Cut lines verbatim and is distributed naturally]"[; subtle action foley][; Music only if explicitly requested].

Avoid: [one concise list of real risks for this brief: product/label appearance drift, extra people/hands/limbs, impossible physics, lip-sync outside speaking Cuts, on-screen text/subtitles/watermarks, invented dosage/claims or fake proof not supplied by the user, unrequested music or unrelated effects. For any physical action shown, explicitly forbid leaving the item stuck in the hand/mid-action or reappearing later without a new explicit action; for consumption also forbid a tablet/food/drink remaining in the hand after swallowing, being spat out or reappearing without a new dispensing action. Do not ban requested consumption or before/after changes here.]
```

## Timing and adaptation

- Keep eight contiguous Cuts covering the full requested duration, each at least 0.5s, with 7 `Hard cut to.` markers after Cuts 1–7 only. Adjacent Cuts use noticeably different framing or camera distance.
- Keep at least 4 speaking Cuts for 15s and at least 5 for 30s (one 1–2s silent detail Cut allowed). English pacing is about 30–40 words for 15s and 60–75 for 30s.
- Keep the language of `optimizedPrompt` per platform language rules (English by default; preserve quoted source dialogue verbatim).
