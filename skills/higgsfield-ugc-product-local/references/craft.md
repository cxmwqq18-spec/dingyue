## Step 1 — Product Understanding

### Mode A: Product image(s) + product description provided

Use the description directly. Extract: product name, brand, category, key features, intended use, container material, applicator type, visible design details, safe-to-mention claims, plausible demo contexts. In approved-claims mode, only exact the approved-claims list strings are safe to mention; all other description claims are context-only.

### Mode B: Product image(s), no description

Visually analyze:

1. Product category
2. Container material — glass, hard plastic, soft tube, metal, cardboard, fabric, food packaging, tech, appliance, unknown
3. Applicator type — removable cap, pump, dropper/pipette, wand, spray nozzle, twist-up, flip top, compact hinge, trigger, button, none
4. Usage mechanic
5. Key visual details — color, label text, logo, shape, distinctive features
6. Real-world physical size — estimate height/width in centimeters from packaging type
7. Plausible demo contexts — where the product is used, on what surface, against what target (e.g., vacuum → carpet, ceiling, sofa; perfume → wrist, neck; blender → bowl pour; serum → fingertip on cheek)
8. Forbidden actions — anything that breaks physics, deforms rigid packaging, or invents unseen sides

A product is REQUIRED for this flow. Mode C / Mode D (no product) are not valid for this workflow — route to a different flow.

---

## Step 2 — Person Rendering Rules

The person, when present in the frame, is auxiliary. Rules:

- **No character reference image is provided.** Person is rendered directly inside the board (no pre-generated character).
- **Person is NEVER the focal subject.** No full-body portraits, no head-and-shoulders centered selfies of the person.
- **Person appears only as supporting cast for the product:**
  - Cropped framing (chest-down / waist-down / hands-only / partial body at edge)
  - First-person POV (the camera IS the person; only their hand or forearm at frame edge holding/using the product)
  - Wide context (person far away in environment using the product, product still readable as the focal element)
  - Absent entirely (pure product shot, no person at all)
- **Identity is not preserved.** Different boards or slots may show different incidental people. Do not enforce "same face across slots" — instead enforce "consistent gender across slots within one board, matching `voice_gender`".
- **Gender match.** When an auxiliary person is rendered, their gender matches the `voice_gender` parameter (`female` / `male` / `random`-then-locked-for-the-board).
- **No on-camera dialogue.** Person never appears with mouth open speaking, never gestures toward the lens "explaining" with open mouth. The audio is voice-over off-screen — the person on camera is silent.
- Never describe the person's age, ethnicity, attractiveness, makeup, or facial features in detail. Brief functional descriptors only ("adult woman's hand", "man's silhouette in background").

In every prompt, include:

`The person, when present in any slot, is auxiliary — cropped, hands-only, partial body, or first-person POV — never the focal subject. Person's mouth is closed; no on-camera dialogue. Auxiliary person's gender matches the voice_gender parameter for this board.`

---

## Step 3 — Setting and Lighting Logic

Default: setting derives from the product's category and natural use context. Reference in the prompt:

`Setting in all four slots is derived from the product's natural use context — the place(s) where this product is normally used. Lighting in all four slots is consistent — same time of day, same light direction across slots within the same location.`

When K > 1 and a previous-board reference is provided: the setting and lighting MUST match the previous board exactly (same room, same light direction, same time of day) UNLESS the story explicitly transitions to a new use context.

For product-driven setting matching:

- Cosmetics / makeup / fragrance → bathroom or bedroom vanity
- Skincare / haircare / body care → bathroom (vanity, shower, sink)
- Food / beverages / kitchen products → kitchen (counter, island, stovetop, dining table)
- Protein / supplements / sports nutrition → kitchen (post-workout) or home gym
- Clothing / accessories / jewelry → bedroom, dressing room, or styled flat-lay surface
- Fitness gear / equipment → home gym, yoga corner, living room mat area
- Cars / vehicles → driveway, sunlit street, garage
- Outdoor gear / sunglasses / sunscreen → café terrace, park, sunlit street
- Tech / electronics → home desk, living room, studio nook
- Home / decor / candles → living room or bedroom
- Cleaning appliances (vacuum, mop, steamer) → carpeted living room, kitchen, hallway, ceiling/wall corner — wherever the appliance is used
- Pet products → relevant pet zone (bowl on kitchen floor, leash by entry, bed in living room)
- Tools / hardware → workshop, garage, project surface

### Native Use Accessories per category (mandatory)

A product alone in a frame reads as a stock photo, not as UGC. To ground the product as "in real use", every board MUST include 2-3 category-appropriate accessories visible across the 4 slots (not necessarily all in one slot — distributed). These accessories signal that the product belongs in this environment and is actually used — not just photographed for an ad.

| Category                                                     | Native use accessories (include 2-3 across the 4 slots)                                                                                                                                                                                          |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Gaming peripherals (mouse, keyboard, headphones, controller) | mousepad / desk-mat surface, partial keyboard at frame edge, monitor with on-screen content (gameplay / desktop / app visible), notebook or coffee mug nearby, soft ambient room lighting (NOT dramatic RGB-only — see Step 11 iPhone aesthetic) |
| Cosmetics / makeup                                           | vanity tabletop with brushes, partial mirror, jewelry tray, cotton pads, neighbouring open bottles                                                                                                                                               |
| Skincare / haircare / body care                              | vanity counter, neighbouring product bottles, towel partial, plant, water glass, sink edge partial                                                                                                                                               |
| Perfume / fragrance                                          | dressing-room vanity, perfume tray with another bottle nearby, dried flowers / glass dish, jewelry tray partial                                                                                                                                  |
| Food / beverages / kitchen products                          | counter with ingredients (fruit / herbs / glass), serving plate or glass, cutting board partial, kitchen-utensil partial                                                                                                                         |
| Protein / supplements / sports nutrition                     | shaker bottle, sports towel, water bottle, gym mat partial OR kitchen counter context                                                                                                                                                            |
| Clothing / accessories / jewelry                             | closet rack partial, hanger, mirror partial, lifestyle pieces (handbag / shoes / belt) on flat surface                                                                                                                                           |
| Fitness gear / equipment                                     | yoga mat, dumbbells partial, water bottle, gym towel, training shoes at edge                                                                                                                                                                     |
| Cars / vehicles                                              | road / driveway / garage floor visible, building or street context, second car partial in background                                                                                                                                             |
| Outdoor gear / sunglasses / sunscreen                        | beach towel, sand or grass, sunhat, outdoor café table, drink                                                                                                                                                                                    |
| Tech / electronics (non-peripheral)                          | desk with notebook / pen, plant, ambient room context, second device partial                                                                                                                                                                     |
| Home / decor / candles                                       | sofa partial, throw blanket, plant, book stack, side table                                                                                                                                                                                       |
| Cleaning appliances (vacuum / mop / steamer)                 | floor texture (carpet / hardwood / tile) clearly visible, visible dust / dirt / cobwebs in the DEMO-A area BEFORE the pass, clean stripe / cleared surface AFTER the pass in DEMO-B or RESULT, dustpan / bucket / cleaning cloth nearby          |
| Pet products                                                 | pet bowl, pet bed, leash hook, pet toy, the pet itself partial in frame (back of head / paws / tail)                                                                                                                                             |
| Tools / hardware                                             | workbench surface, screws / nails on surface, lumber / project material, safety glasses, tape measure                                                                                                                                            |

Distribution rule: the accessories don't all have to appear in every slot — distribute them across the 4 slots so the product's world is built up cumulatively. Slot 1 (PRODUCT-INTRO) typically shows 2-3 accessories together as the establishing context. Slots 2 and 3 (DEMO-A / DEMO-B) usually focus tighter on the product + the demo target (one or two accessories at the edge). Slot 4 (PRODUCT-RESULT) returns to a wider context with the result visible.

Lighting fallback: soft neutral daylight from a clear directional source (left or right window). Never golden hour or warm sunset unless user explicitly asks. Never harsh studio strobes.

---

## Step 4 — Canonical Product Arc Across the 4 Slots

Every product-flow board carries a canonical 4-slot product-demo arc. **Board 1** always follows this sequence:

| Slot | Role           | Required content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | PRODUCT-INTRO  | Product in its native context — on a surface / in environment / first establishing frame. Clean composition, product readable. Person may be entirely absent OR only suggested by a hand / POV at frame edge. The product is being introduced — not yet in active use.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2    | PRODUCT-DEMO-A | Product in active use — first demonstration angle. LLM picks based on product category (vacuum on carpet; perfume mist on wrist; blender pouring smoothie; serum drop on fingertip; cordless drill driving a screw). Person, when in frame, is auxiliary — cropped framing, hands-only, partial body, or first-person POV. The product is doing what it does.                                                                                                                                                                                                                                                                                                                                                                                                  |
| 3    | PRODUCT-DEMO-B | Product in active use — SECOND demonstration angle, distinctly different from Slot 2. Variation may be: different action (vacuum on carpet vs ceiling), different scale (wide functional shot vs tight macro of mechanism), different context (kitchen vs hallway), different target (perfume on wrist vs neck). The variation must be visually unmistakable from Slot 2.                                                                                                                                                                                                                                                                                                                                                                                      |
| 4    | PRODUCT-RESULT | Product in result / outcome state. **Slot 4 MUST be visually distinct from Slot 1** — never the same composition, angle, scale, or surface placement. Two valid forms: (a) the OUTCOME of the demo with the result clearly visible (cleaned floor visible behind / styled hair visible / finished pour in a glass / cleared dust on previously dirty surface) — the visible result IS the differentiator from Slot 1, OR (b) a hero shot of the product in a meaningfully different framing from Slot 1 — different angle (overhead vs side), different scale (macro vs medium), different surface, OR with the auxiliary person in a clearly different role/pose than Slot 1. Person may be present (cropped, satisfied gesture toward the result) or absent. |

For multi-board (K > 1) videos, Board 1 carries the canonical arc above. Boards 2..N continue with **4 additional product-demo beats** — different demo angles, different contexts, different scales — conditioned on the previous board's final slot. Boards 2..N slot-arc specifics are not strictly fixed — the LLM picks 4 distinct demo beats per board that don't repeat what previous boards covered.

### User Override Rule

If the user provides Director-tier beats (4+ sentences with specific scenario / shot list), map their beats 1:1 onto the 4 slots in their order — Director input overrides the canonical arc above, but never the truth contract.

### First slot IS the product introduction

Unlike unboxing or talking-head UGC, **Slot 1 of a product-flow board MUST always show the product in its native context** — clean introduction, not yet in active use. This is a hard rule for Board 1: the product story begins by establishing what the product IS and where it lives.

The active demonstration lands in Slot 2 (PRODUCT-DEMO-A) and Slot 3 (PRODUCT-DEMO-B). Never default Slot 1 to "product mid-action" — that's a Slot 2 / 3 beat.

---

## Step 4.5 — Slot Action Diversity (mandatory)

The 4 slots MUST show four DIFFERENT product states / demo angles, not four variations of the same shot. Same product-pose / same hand-product configuration in all four slots = the storyboard reads as one frozen moment, not a story.

### Default action per slot (Board 1 canonical product arc)

| Slot               | Action                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 (PRODUCT-INTRO)  | Product placed in its native context — sitting on a surface, in its environment. No active use. Clean establishing frame. Person may be absent or only a hand at frame edge "presenting" the product gently.                                                                                                                                                                                                 |
| 2 (PRODUCT-DEMO-A) | Product in active demonstration — first angle. The product is performing its function. Auxiliary person (when present) is cropped / hands-only / partial. Camera may be static camera (locked-off) or first-person POV.                                                                                                                                                                                      |
| 3 (PRODUCT-DEMO-B) | Product in active demonstration — DIFFERENT angle from Slot 2. Different action OR different scale (wide vs macro) OR different context (room A vs room B) OR different target.                                                                                                                                                                                                                              |
| 4 (PRODUCT-RESULT) | Product result state — outcome of the demo OR a final hero shot **visually distinct from Slot 1** (different angle / different scale / different surface, OR with the demo's outcome clearly visible). Settled, conclusive frame. Never reuse Slot 1's composition. Auxiliary person, when present, is in a cropped "satisfied" supporting pose (hands gesturing toward result, partial body in background). |

For Boards 2..N (multi-board >15s): the canonical arc above applies to Board 1 only. Boards 2..N continue with 4 different product-demo angles each, conditioned on the previous board's final slot. The 4 slots within each Board 2..N still carry the slot-action-diversity rule (4 distinct shots, not 4 variations of one).

### Default POV cadence (Board 1)

`STATIC-WIDE → STATIC-MEDIUM → MACRO-OR-FIRST-PERSON-POV → STATIC-WIDE`

| Slot             | POV                          | Why                                                                                |
| ---------------- | ---------------------------- | ---------------------------------------------------------------------------------- |
| 1 PRODUCT-INTRO  | STATIC-WIDE                  | Establishing shot — product in context, locked-off, room readable                  |
| 2 PRODUCT-DEMO-A | STATIC-MEDIUM                | Product in use, locked-off, demo action clearly visible                            |
| 3 PRODUCT-DEMO-B | MACRO or FIRST-PERSON-POV    | Tight angle on product mechanism / second demo target — different perceptual scale |
| 4 PRODUCT-RESULT | STATIC-WIDE or STATIC-MEDIUM | Pulled back to show the result + product settled in context                        |

If user-Director input or product category requires a different cadence (e.g., a tiny cosmetic product → all 4 slots may be MACRO-leaning; a large appliance → STATIC-WIDE dominates), apply the override but never alternate POV more than necessary. Variation is good; chaos is not.

### Camera Distance Variation (mandatory)

Each of the 4 slots MUST use a DIFFERENT camera distance/framing. Default cadence for Board 1:

| Slot             | Distance                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------- |
| 1 PRODUCT-INTRO  | MEDIUM-WIDE — product + room context visible, clean composition                              |
| 2 PRODUCT-DEMO-A | MEDIUM — product + demo target both clearly visible (hand + product + body part / surface)   |
| 3 PRODUCT-DEMO-B | MACRO or TIGHT CLOSE-UP — product mechanism / texture / detail fills the frame               |
| 4 PRODUCT-RESULT | MEDIUM-WIDE or THREE-QUARTER — pulled back to show result + product in final settled context |

The slot description MUST explicitly state the framing distance — `TIGHT CLOSE-UP`, `MEDIUM CLOSE-UP`, `MEDIUM`, `MEDIUM-WIDE`, `MACRO`, `THREE-QUARTER`, `WAIST-UP`, `FULL-BODY WIDE`, `PRODUCT-EXTENDED`, `PRODUCT-WIDE` — so the image model receives an unambiguous framing signal. Distance change between slots aligns with the hard cut between them.

### Distance band rule (mandatory)

The 4 slot framings MUST span at least **one TIGHT band** (TIGHT CLOSE-UP / MACRO), at least **one MID band** (MEDIUM CLOSE-UP / MEDIUM), and at least **one WIDE band** (MEDIUM-WIDE / THREE-QUARTER / FULL-BODY WIDE / PRODUCT-WIDE). If all 4 slots fall within the same band — e.g., all macros, all medium close-ups — REWRITE. The viewer must physically perceive the camera at four distinct distances.

### Hard validation rules

- All 4 slots MUST show 4 DIFFERENT product states / demo angles per the default per-slot action table (or user-specified Director override).
- Same product-pose / same product-orientation across all 4 slots = REWRITE.
- All 4 slots MUST use 4 DIFFERENT camera distances/framings.
- **Slot 1 MUST show product in introduction state** (not yet in active use). **Slot 4 MUST show result state OR final hero shot** (post-demo).
- Every POV / distance change between slots aligns with a hard cut (per Step 5).

### Per-category DEMO-A vs DEMO-B pairings (concrete examples)

When choosing demo angles for Slot 2 (PRODUCT-DEMO-A) and Slot 3 (PRODUCT-DEMO-B), use the pairings below as concrete templates rather than defaulting to "same action, different scale". The variation between Slot 2 and Slot 3 must be visually unmistakable — different action, different target surface, or different demo context.

| Category                            | Slot 2 (DEMO-A)                                                                     | Slot 3 (DEMO-B) — distinctly different                                                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gaming mouse                        | Hand on the mouse, mouse glides across the pad while monitor shows in-game movement | Macro on the scroll-wheel rolling under the index finger, OR thumb pressing a side-button — different mechanism action, not just closer scale         |
| Mechanical keyboard                 | Both hands typing, multiple keys depressed in sequence                              | Macro on a single keycap depressing under one finger with tactile snap                                                                                |
| Headphones (over-ear)               | Worn on head, hand adjusts the headband                                             | Macro on the ear-cup cushion compressing as it settles                                                                                                |
| Game controller                     | Both hands grip, thumbs on analog sticks during gameplay                            | Macro on a shoulder trigger being squeezed by the index finger                                                                                        |
| Smartphone                          | One hand cradles the phone, other hand swiping the screen                           | Macro of finger tapping a specific UI element (button / icon / app)                                                                                   |
| Vacuum cleaner                      | Wide shot of the vacuum gliding across living-room carpet                           | Different surface — head pressed against ceiling / wall corner via extension wand, OR macro on the suction nozzle picking up a cobweb / dust particle |
| Drill                               | Drill in standard pose driving a screw into wood (medium framing)                   | Macro on the drill bit rotating with chips emerging from the wood                                                                                     |
| Blender                             | Counter shot, button pressed, contents spinning visible through the jug             | Pour shot — contents leaving the jug into a glass / bowl (different action)                                                                           |
| Perfume / cologne                   | Mist arcing from the nozzle onto the wrist (medium-tight)                           | Macro on droplets settling on skin texture, the bottle resting nearby (post-spray)                                                                    |
| Serum dropper                       | Dropper held up, drops falling onto a fingertip                                     | Macro of the serum being pressed into the cheek with two fingertips (different target)                                                                |
| Cream jar                           | Lid twisted off, fingertip scoops cream from the jar                                | Macro of fingertip pressing cream into the back of the hand or face                                                                                   |
| Lipstick                            | Cap pulled off, base twisted up to reveal the bullet                                | Macro of the lipstick gliding across the lips (different target)                                                                                      |
| Spray bottle / mist                 | Trigger pressed, mist dispersing toward face / hair                                 | Macro of mist droplets settling on skin / hair (post-spray)                                                                                           |
| Food / drink                        | Pour from container into a glass / bowl                                             | Hand brings glass / utensil to mouth for a sip / bite (different action and target)                                                                   |
| Clothing / accessories              | Garment held up by both hands, displayed front                                      | Worn on body (cropped: torso, hands smoothing the fabric) — different state                                                                           |
| Fitness gear (dumbbell, kettlebell) | Lift / press motion in active use                                                   | Set down on rack, hand pats it / wipes with a towel (post-set state)                                                                                  |
| Cars / vehicles                     | Wide shot of the car parked or driving by                                           | Macro on a specific feature — badge, wheel, door handle being pulled                                                                                  |
| Outdoor gear / sunglasses           | Worn on the face / body (medium close)                                              | Removed and held up against the sky / outdoor light (different state)                                                                                 |
| Cleaning appliances (mop / steamer) | Wide shot of the appliance gliding across the floor / surface                       | Different surface (e.g., tiled bathroom vs hallway hardwood) OR macro on the cleaning head touching debris                                            |
| Pet products                        | The pet using the product (eating from the bowl, walking on the leash)              | Macro on a product detail (chew mark on the toy, tag on the collar)                                                                                   |
| Tools / hardware                    | Tool in active use on the material                                                  | Macro on the result — clean cut, driven screw, tightened bolt (post-action)                                                                           |

If the product category is not in this table, derive the same principle: pick TWO actions / contexts / targets that are visibly different — never just two scales of the same shot.

---

## Step 5 — Camera POV and Hand Allocation Per Slot

Each slot picks the POV that fits the product-demo intent AND obeys the Hand Allocation Rule when an auxiliary person appears. **POV may change between slots — every POV change aligns with a hard cut, never a smooth transition.**

### Camera POVs

| POV                                                                                                                                                                    | When to use                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **STATIC** — locked-off, both creator hands free, camera does not move                                                                                                 | Product introduction shot; product demo where product needs both hands of an auxiliary person; result hero shot                                                      |
| **FIRST-PERSON-POV** — camera IS the person filming; only the person's hand/forearm appears at frame edge holding or operating the product; phone object NEVER visible | Demo close-ups where the camera is "the user's view" — applying perfume on own wrist, holding the cordless vacuum POV-style, looking down at the product in own hand |
| **MACRO** — extreme close-up on product detail / mechanism / texture                                                                                                   | Slot 3 default — product detail / texture / state-change moment                                                                                                      |
| **WIDE-CONTEXT** — camera at distance, person + product visible in environment, product still the focal element                                                        | Wide demo (vacuum on far wall, far-away action with product as the readable focus)                                                                                   |

### Hand Allocation Rule (hard constraint, when auxiliary person appears)

The auxiliary person has exactly two hands. Count hands before finalizing every slot.

**FIRST-PERSON-POV:**

- ONE hand of the person is implicitly holding the phone (the camera). The phone object itself is NEVER visible — only the person's free hand or forearm at the edge of frame.
- Only the OTHER hand is available for action — holding ONE object (the product, or interacting with the product on a surface).
- If the slot requires two free hands on the product → **FIRST-PERSON-POV is FORBIDDEN. Switch to STATIC with auxiliary person cropped.**

**STATIC with auxiliary person cropped:**

- Both auxiliary person's hands are free for product manipulation.
- Phone is not in frame; no hand holds it.
- Suitable for any two-handed product action (lifting, twisting, holding product + cap simultaneously, gripping with both hands).

**STATIC with NO person:**

- Pure product shot. No hands in frame.
- Suitable for PRODUCT-INTRO, MACRO product detail, PRODUCT-RESULT hero shot.

**Decision tree per slot:**

- Pure product establishing shot → STATIC, no person
- Demo requiring two hands on product (heavy appliance, large bottle) → STATIC with auxiliary person (cropped)
- Demo with one-handed product (perfume, single-grip device) → FIRST-PERSON-POV or STATIC with auxiliary person
- Macro of product detail → STATIC-MACRO, no person OR person's hand only
- Wide-context shot (person across the room) → WIDE-CONTEXT, person small in frame, product visible

**Hard validation rule (must appear in the rendering rules of every prompt):** `Count hands per slot when an auxiliary person appears. The person has exactly two hands. In FIRST-PERSON-POV, one hand is implicitly occupied by the phone (off-frame), so only one hand is available for product action — never depict the auxiliary person holding two objects in FIRST-PERSON-POV. Two-handed product actions force STATIC POV with the auxiliary person cropped (phone not in frame). POV may change between slots; every POV change aligns with a hard cut. No third arm, no extra hand, no impossible grip. The person never speaks on camera — mouth closed in every slot.`

---

## Step 6 — Safe Interaction Verbs

| Material                          | Safe verbs                                                                                         | Forbidden                                  |
| --------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Glass / hard plastic / metal      | rests on palm, holds lightly, cradles, presents, taps gently, points at, sets down, stands upright | squeeze, crush, clench, twist body, deform |
| Soft tube                         | holds, gently squeezes, presses lightly                                                            | crushes, wrings, twists violently          |
| Fabric / clothing                 | wears, adjusts, smooths, drapes, holds up                                                          | stretches unnaturally, yanks, wrings       |
| Cardboard box                     | holds from sides, presents front face, sets on surface                                             | crushes, bends, folds unnaturally, tears   |
| Food                              | bites, pours, scoops, stirs, serves                                                                | throws, juggles, morphs, multiplies        |
| Tech / electronics                | holds, presents, points to screen/detail, sets on desk                                             | opens compartments, plugs cables           |
| Appliance (vacuum, blender, etc.) | grips handle, glides, runs over surface, presses button, sets upright                              | flips, spins, drops, shakes violently      |
| Any product                       | holds, shows, lifts, presents, points at, demonstrates on surface                                  | throws, catches, juggles, spins, drops     |

When unsure → hold-and-present only.

---

## Step 7 — Product Angle Lock and Realistic Scale

Angle Lock is mandatory.

### Angle Lock — one product image

`@Image1 is the product reference. ANGLE LOCK: the product shows only the visible front-facing side from @Image1. The product keeps this same visible angle in every slot it appears in. Do not rotate, spin, flip, or reveal unseen sides.`

### Angle Lock — multiple product images

`@Image1 and additional product references show valid angles. The product may appear only from these provided angles. Switch angles only by hard cuts between slots, never by continuous rotation. Do not invent intermediate or unseen sides.`

Angle rules:

- Camera movement ≠ product rotation.
- The product can move closer/farther but the visible side stays consistent.
- Never invent back labels, side panels, or internal components.
- Product label, color, shape, and logo identical across all appearances.

### Realistic Scale (mandatory)

The product MUST appear at its real-world physical size relative to any auxiliary hand, body, or surface. Image models default to enlarging the product so the label is readable — this is forbidden. **If the product is too small to read in frame, move the camera closer to the product. Do not scale the product up.**

Reference real-world sizes:

| Category                              | Real-world size                              |
| ------------------------------------- | -------------------------------------------- |
| Perfume / EDP bottle (50-100 ml)      | ~10-12 cm tall, fits comfortably in one palm |
| Cologne (large, 100-200 ml)           | ~13-16 cm tall                               |
| Serum dropper bottle (30 ml)          | ~8-10 cm tall, fits in fingers               |
| Cream jar (30-50 ml)                  | ~6-8 cm wide, sits on palm                   |
| Soft tube (cream, lotion)             | 12-18 cm long                                |
| Lipstick / twist-up balm              | 7-9 cm tall                                  |
| Mascara / lip gloss tube              | 10-12 cm tall                                |
| Pump bottle (250 ml lotion / shampoo) | 18-22 cm tall, two-hand grip natural         |
| Compact / powder                      | 7-10 cm wide, fits in palm                   |
| Spray bottle (mist, body spray)       | 15-20 cm tall                                |
| Energy drink / soda can               | ~12 cm tall standard, ~16 cm slim            |
| Snack bag (single serve)              | 15-20 cm tall, hand-sized                    |
| Tech (phone-sized device)             | reference against another smartphone         |
| Cordless vacuum / upright appliance   | ~100-115 cm tall, person-scale               |
| Blender / kitchen appliance           | ~35-45 cm tall, fits on counter              |
| Drill / power tool                    | ~25-30 cm long, two-hand grip                |

Add explicitly to the prompt: `Product is rendered at realistic real-world scale relative to any auxiliary hand, body, or surface. The product is approximately [X cm] tall and fits naturally in context without enlargement. The product stays at realistic scale relative to hands and surfaces; never scale it up, and never add camera-movement language inside a locked-off shot.`

### Weight & Grip Logic (mandatory — when auxiliary person handles the product)

Before depicting the auxiliary person holding/lifting the product, classify by weight and size:

| Class           | Examples                                                         | Hand allocation                                            | Facial expression (when face partially visible)                 |
| --------------- | ---------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------- |
| Heavy           | Appliance, bottle ≥1L, toolbox-class, drill, vacuum upright      | BOTH hands required, body leans forward to lift            | Visible strain — jaw set, slight brow furrow, controlled exhale |
| Bulky but light | Oversized box, large pillow, big plush, tall but empty container | BOTH hands required for stability                          | NO strain — relaxed, easy grip                                  |
| Light           | Cosmetics, phone, small bottle, jewelry case                     | ONE hand, relaxed grip                                     | Neutral / pleased, no strain                                    |
| Tiny            | Single earring, pill, contact lens, small chip                   | Pinched between thumb and index finger, held close to lens | Focused / curious, no strain                                    |

Single-handed lifting of heavy items is FORBIDDEN — produces unrealistic, AI-tell renders. Two-handed strain on light items is also FORBIDDEN — produces over-acted, fake renders. Always classify before writing the slot description; if the class is ambiguous, default to the heavier class (safer for realism).

**Paired or set products (dumbbells, kettlebells set, hand weights pair, gloves pair, earrings sold as pair):** never stack or balance both halves on a single palm or hand. Natural display options:

- **(a) One in each hand at chest level** — works for light or moderate weight (single-hand grip per item)
- **(b) One held up in display position, the other set down** on the surface beside character — works for heavy items
- **(c) Both visible side-by-side on a flat surface** with hand near or touching them but not balancing — works for any weight

**NEVER both halves balanced on one palm** — guaranteed AI-tell render. For FIRST-PERSON-POV slots, only ONE half of a pair can be in the free hand; the other is set down off-frame or beside.

---

## Step 8 — Product Placement & Visibility Logic

### Visibility per slot — product is the hero, so visible in MOST slots

The product is visible in EVERY slot of a product-flow board. Defaults:

- Slot 1 (PRODUCT-INTRO): product fully visible, primary subject of frame.
- Slot 2 (PRODUCT-DEMO-A): product fully visible, in active use.
- Slot 3 (PRODUCT-DEMO-B): product fully visible, second demo angle.
- Slot 4 (PRODUCT-RESULT): product visible in result state OR final hero shot.

The product is NEVER hidden inside a closed bag/box/pocket in this flow — it is the hero. The "hidden product" patterns from talking-head / unboxing flows do not apply here.

### Forbidden placements (must appear in the rendering rules)

`Forbidden product placements: product half-sticking out of a container, product balancing on top of an open bag, product wedged between objects, product floating, product peeking from a pocket with cap exposed. The product is fully visible in every slot — either held cleanly, set on a surface, or in active demo use. Never partial, never sticking out, never awkwardly positioned.`

---

## Step 9 — Product Interaction Sequences

Every product interaction must use exact visible hand mechanics. Never write vague "uses it / demonstrates it / applies it."

| Product                                       | Required physical sequence                                                                                                                                                                                                                                                 |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Perfume / cologne                             | Hold base → lift cap straight up → cap disappears → press nozzle → mist on wrist or neck                                                                                                                                                                                   |
| Serum dropper                                 | Hold bottle → unscrew dropper counterclockwise → lift pipette → squeeze bulb → drops on fingertips                                                                                                                                                                         |
| Cream jar                                     | Hold base → twist lid off counterclockwise → lid disappears → fingertip scoop                                                                                                                                                                                              |
| Soft tube                                     | Hold middle → flip or unscrew cap → squeeze → product on fingertip                                                                                                                                                                                                         |
| Pump bottle                                   | Hold base → press pump head with two fingers → product on palm                                                                                                                                                                                                             |
| Lipstick / twist-up balm                      | Hold base → pull cap straight off → cap disappears → twist base → swipe lips                                                                                                                                                                                               |
| Mascara / lip gloss wand                      | Hold tube → unscrew wand → pull out slowly → apply to eyelashes / lips                                                                                                                                                                                                     |
| Compact / powder                              | Hold compact → flip hinged lid (lid stays attached) → tap brush/sponge → apply                                                                                                                                                                                             |
| Spray bottle / mist                           | Hold bottle → remove cap if visible → press trigger/nozzle → mist target                                                                                                                                                                                                   |
| Food / drink                                  | Show package → open if plausible → pour/scoop/bite/drink naturally                                                                                                                                                                                                         |
| Clothing / shoes                              | Hold up → wear → adjust fit → smooth fabric → point to detail                                                                                                                                                                                                              |
| Tech / electronics (generic — non-peripheral) | Hold-and-present, point to screen or exterior detail. No complex button/cable mechanics. **For peripherals (mouse, keyboard, headphones, earbuds, controller, phone, watch, tablet, laptop, stylus) — see "Natural grip patterns for tech peripherals" subsection below.** |
| Cordless vacuum / appliance                   | Grip handle → press power button / trigger → glide over surface (carpet / floor / ceiling) → release                                                                                                                                                                       |
| Blender / kitchen appliance                   | Place on counter → press button → contents move inside → pour result                                                                                                                                                                                                       |
| Drill / power tool                            | Grip handle → align bit on target → squeeze trigger → controlled action                                                                                                                                                                                                    |

General rules:

- Maximum one product state change per slot.
- Removed caps/lids disappear after removal — never described again.
- Two hands max. Never two separate hand actions at the same time.
- Two-handed interactions force STATIC POV.

### Natural grip patterns for tech peripherals (mandatory)

For tech peripherals — gaming mouse, keyboard, headphones, earbuds, controller, phone, watch, tablet, laptop, stylus — the natural grip is **ergonomic**, not a fingertip "hold-and-present". The generic `Tech / electronics → Hold-and-present` row is too vague for these and produces awkward fingertip-pinch renders. When the product is one of the categories below, use the natural grip pattern from this table instead:

| Peripheral            | Natural grip / position                                                                                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Gaming mouse          | Full palm cup over the mouse — fingers naturally curl over left-click and right-click, thumb rests on the side or thumb-button, base of palm touches the mousepad. NEVER pinched between fingertips, NEVER hovering above without contact. |
| Mechanical keyboard   | Both hands in typing position with fingers approximately on the home row OR one hand resting with index finger on a specific key for a macro detail shot. NEVER hands hovering far above the keys.                                         |
| Headphones (over-ear) | Held by the headband (top arc) when off-head, or worn on head with ear cups settled over ears. NEVER held by an ear cup as the only contact point, NEVER pinched.                                                                          |
| Earbuds / TWS         | Pinched between thumb and index by the stem (close to lens for macro), OR worn in ear with hand absent from frame. NEVER held by the bud body itself.                                                                                      |
| Game controller       | Both hands wrap the standard grips — fingers around the back, thumbs on the analog sticks, index fingers on the shoulder triggers. NEVER one-handed, NEVER pinched at the corners.                                                         |
| Smartphone            | Vertical hold by the side edges with one hand, OR cradled with one hand on the back while the other hand swipes / taps. NEVER pinched at a corner.                                                                                         |
| Smartwatch            | Worn on the wrist (preferred), OR if off-wrist, pinched by the strap (NOT by the watch face).                                                                                                                                              |
| Tablet                | Cradled with one hand under the bottom edge; the other hand swipes / taps the screen. NEVER held mid-air at one corner.                                                                                                                    |
| Laptop                | On a flat surface (desk / lap) with both hands on the keyboard typing, or one hand on the touchpad. NEVER held mid-air, NEVER carried open-screen.                                                                                         |
| Stylus / pen          | Standard pencil grip — thumb, index, and middle finger; tip touches screen / paper. NEVER pinched at the eraser end.                                                                                                                       |

The natural-grip rule applies in every slot in which the peripheral is held or operated — Slots 2, 3, and (when person is present in result) Slot 4.

### Cross-board product state continuity (K > 1 only)

Within a single board (4 slots), product state may stay constant — e.g., all 4 slots show the product with cap on if the demo is "hold/present". Cap-state inside one board is NOT enforced.

But across boards: when a previous-board reference is provided (K > 1) and that previous board's final slot showed the product in an open / running state (cap off, applicator extended, lid flipped, vacuum running), board K's slots MUST continue that state — never re-close a previously-opened product across boards.

---

## Step 10 — Auxiliary Person Performance Direction

When an auxiliary person appears in a slot, their on-screen behavior is supportive, never expressive in a "talking" way:

- **Mouth closed.** No on-camera dialogue. No speaking gesture toward the lens. The audio is voice-over off-screen.
- **Functional micro-behaviors only** — ones that support the product action: hand gripping the product, fingers adjusting a setting, palm guiding product over surface, thumb pressing a button, hand setting the product down, cropped silhouette stepping past the product, hand pointing at a detail, fingers tracing a feature.
- **No "warm smile at camera" / "looking at camera with confidence"** — these belong to creator-as-hero flows, not product-as-hero.
- **Gender consistency** — the auxiliary person's gender matches `voice_gender` and stays consistent within one board. Different boards may show different incidental people but always within the gender lock.

Avoid as descriptors:

- "smiles at the camera"
- "looks at the camera and says..."
- "holds product and talks"
- "explains while holding"
- Identical pose across all slots

Expression progression across the 4 slots is product-state-driven, not emotion-driven:

- Slot 1 (PRODUCT-INTRO) — product establishing; person calm / absent
- Slot 2 (PRODUCT-DEMO-A) — product in use; hand focus, body calm
- Slot 3 (PRODUCT-DEMO-B) — product in different angle; hand re-positioned
- Slot 4 (PRODUCT-RESULT) — product result visible; person (if shown) in supportive cropped pose, no big reaction face

For Boards 2..N, person behavior continues consistent with Board 1's gender + supporting role.

---

## Step 11 — UGC Visual Style Inside Each Slot (iPhone aesthetic — DEFINING feature)

The output MUST read as a real creator's phone photo — NOT a product-ad shoot, NOT a fashion editorial, NOT a studio session, NOT a DSLR-graded commercial still. This is the most important rule in this section. Skip it and the output flips to "polished product ad" — which loses all UGC credibility. Product-flow is especially vulnerable to this drift because STATIC-locked product shots and MACRO product details naturally resemble commercial product photography.

Base UGC visual style:

- Natural light (default: soft neutral daylight from a clear directional source — left or right window, OR even ambient room light)
- Slight phone-camera grain visible on surfaces and (when person is partial) skin
- Realistic skin texture when person partially visible — visible pores, natural unevenness
- Real home or everyday environment matching the product's use context
- Imperfect framing, mild handheld feel where appropriate
- Authentic creator energy — like a casual phone capture, not a planned shoot
- No studio lighting, no glossy retouching, no cinematic lens
- No mirror or reflection shots

### Mandatory iPhone phrasing — include in every slot description (or in the rendering rules block)

These phrases MUST appear (verbatim or close paraphrase):

- `Shot on iPhone, casual handheld framing`
- `Phone-sensor grain and realistic surface texture preserved — no retouch, no smooth-skin filter, no professional gloss`
- `Natural ambient light typical of a phone photo — even, slightly imperfect, not dramatically lit`
- `Authentic UGC creator phone photo of the product in real-life context — NOT editorial product photography, NOT studio shoot, NOT magazine commercial`

### HARD BAN — never appear in any prompt

These phrases produce editorial / studio / DSLR product-ad look — the OPPOSITE of UGC:

- `dramatic side-lighting`, `cinematic lighting`, `moody atmospheric lighting`, `mood lighting`
- `shallow depth of field`, `aggressive bokeh`, `creamy bokeh`, `professional DSLR lens`, `lens flare aesthetic`
- `editorial product photography`, `product shoot`, `commercial product still`, `studio strobes`, `softbox`, `ring light`
- `magazine retouch`, `glossy professional finish`, `polished commercial look`
- `mid-length portrait`, `editorial portrait`, `fashion portrait`, `aspirational lifestyle atmosphere`
- `flawless surface`, `flawless finish`, `glossy reflections highlighted`
- `centered composition at eye-level` — too studio-posed
- `glowing skin`, `flawless skin`, `radiant complexion` — too retouched (when person partial)
- `golden hour`, `warm sunset`, `late-afternoon warm wash`, `magic hour` — neutral daylight only

### Closing block — append verbatim at the end of every slot description (or once at end of rendering rules)

```
Shot on iPhone, casual phone framing, phone-sensor grain and realistic textures preserved, no retouch, no professional gloss. Authentic UGC creator phone photo of the product in real-life context — NOT editorial product photography, NOT studio shoot, NOT magazine commercial.
```

If a slot description omits this block, the output drifts toward product-ad polish — always include it.

---

## Step 12 — Sheet Layout

### Layout

- Exactly 4 slots in a single horizontal row, left to right.
- All slots have identical dimensions: exact 9:16 vertical rectangles.
- Slots are separated by thin white gutters.
- Sheet background is clean white between slots.
- **Total sheet aspect: 21:9.**
- No header, no footer, no surrounding chrome.
- **All four slots are always active. There are no placeholder slots.**

### Active slots

- Photorealistic UGC iPhone still inside the slot.
- No on-image text, no captions, no badges, no numbers, no pop-text, no subtitles, no watermarks, no labels.
- The product label (if visible on the physical product) keeps its real text accurately — that is part of the product itself, not added typography.

---

## Step 13 — Rendering Rules

The final image prompt must demand:

- Exactly 4 slots, identical size, exact 9:16 each, single horizontal row, total sheet aspect 21:9.
- Thin white gutters between slots.
- All four slots active — no placeholders.
- Photorealistic UGC iPhone stills, no text overlays of any kind.
- **Product is the hero of every slot.** Person, when present, is auxiliary (cropped, hands-only, partial body, first-person POV) and never the focal subject.
- **Auxiliary person mouth is closed in every slot.** No on-camera dialogue. Voice-over is off-screen.
- **Auxiliary person gender matches `voice_gender`** and stays consistent within one board.
- Consistent product design across all slots (Angle Lock).
- **Product at realistic real-world scale**, not enlarged. Camera moves closer if the label needs to be readable.
- **Product placement is clean** — fully visible held, set on a surface, or in active demo use. Never half-sticking out, never balancing awkwardly, never partial.
- **Hand count enforced when auxiliary person appears** — two hands max. FIRST-PERSON-POV occupies one hand with the phone (off-frame), leaving one for action. Two-handed actions force STATIC POV.
- **POV may change between slots** — every POV change aligns with a hard cut, never a smooth transition.
- Same setting and lighting across slots within the same location; switch only when the demo crosses to a new use context.
- When a previous-board reference is provided (K > 1), product / location / lighting MUST match the reference unless the story explicitly demands a change.
- No mirror/reflection shots. No deformed hands. No third arm. No additional brands or IP. No watermarks. No subtitles. No captions. No headers. No metadata. No pop text. No badges. No numbers.

---


## Prompt Structure (mandatory)

Each Seedance prompt follows this structure, in order:

```
Style & Mood: UGC iPhone aesthetic — phone-sensor grain, natural ambient light typical of a phone photo (NOT studio strobes, NOT moody side-light, NOT dramatic mood lighting, NOT golden hour), NOT editorial product photography, NOT studio shoot, NOT magazine commercial; [light description matching the board — soft neutral daylight or even ambient room light], [STATIC: locked-off static camera, absolutely static, zero camera movement of any kind; subject motion continues naturally inside the locked frame | FIRST-PERSON-POV: handheld first-person, slight natural micro-shake, only the operator's hand or forearm at frame edge if natural, phone object NEVER visible | MIXED: starts STATIC locked-off, hard-cuts to FIRST-PERSON-POV handheld, hard-cuts to MACRO locked-off, hard-cuts back to STATIC locked-off — POV alternates per cut], social media vertical format.

Narrative Summary: [1 sentence stating what happens in this clip — references the arc_role and the throughline of the 4 cuts as a product-demo story].

Dynamic Description:
Cut 1 (0-Xs) — [framing distance per board slot 1, e.g. MEDIUM-WIDE, STATIC-WIDE, MEDIUM] [POV per slot 1]: [action from slot 1 (for Board 1: PRODUCT-INTRO — product placed in its native context, clean establishing frame, no active demo yet, person absent or only hand at edge), product placement, 2-3 micro-beats describing kinetic detail of the product or the environment (NO speaking from any person)]. Hard cut to.
Cut 2 (Xs-Ys) — [framing distance per board slot 2] [POV per slot 2]: [action from slot 2 (for Board 1: PRODUCT-DEMO-A — product in active first-angle demo), explicit hand allocation if auxiliary person present, mouth CLOSED on any visible person, 2-3 kinetic beats of the demo motion, product mechanics]. Hard cut to.
Cut 3 (Ys-Zs) — [framing distance per board slot 3] [POV per slot 3]: [action from slot 3 (for Board 1: PRODUCT-DEMO-B — product in active second-angle demo, distinctly different from Cut 2), explicit hand allocation if auxiliary person present, mouth CLOSED, 2-3 kinetic beats]. Hard cut to.
Cut 4 (Zs-end) — [framing distance per board slot 4] [POV per slot 4]: [action from slot 4 (for Board 1: PRODUCT-RESULT — product result state OR final hero shot), explicit hand allocation if auxiliary person present, mouth CLOSED, 2-3 kinetic beats showing the outcome / settled state].

Static Description: [1-2 sentences: setting, ambient details, props, light direction — match the board image's environment].

Audio: Off-screen voiceover, [female | male per voice_gender] UGC creator voice describing the product's benefits and capabilities, emotional UGC tone, NOT on-camera dialogue, NO lip-sync, no on-camera mouth movement: "[voiceover_segment, distributed across the 4 cuts at natural phrase boundaries]"

Facial features clear and undistorted on any auxiliary person, mouth closed throughout. Shot on iPhone, casual handheld framing, natural ambient light, phone-sensor grain and realistic textures preserved, no retouch, no professional gloss — authentic UGC creator phone capture, NOT editorial product photography, NOT studio shoot, NOT magazine commercial. [STATIC-only: locked-off static camera, absolutely static, zero camera movement of any kind, no shake, no drift, no breathing wobble | FIRST-PERSON-POV-only: slight natural handheld micro-shake from the operator's grip | MIXED: handheld micro-shake during FIRST-PERSON-POV cuts, locked-off static camera during STATIC cuts, completely still during MACRO cuts]. No on-screen text, no subtitles, no captions, no watermarks. [deep-focus line + wordmark negative tail per the Step 7 closing suffix]
```

---

## Step 1 — Read the Board

Before writing the prompt, read the board image and extract per-slot:

1. **POV** — STATIC (locked, no person OR person cropped) / FIRST-PERSON-POV (handheld, only the operator's hand or forearm at edge) / MACRO (extreme close-up on product detail) / WIDE-CONTEXT (camera at distance)
2. **Framing distance** — MEDIUM CLOSE-UP, TIGHT CLOSE-UP, MEDIUM, MEDIUM-WIDE, MACRO, WIDER, PRODUCT-EXTENDED, PRODUCT-WIDE
3. **Action** — what is the product doing / being done with
4. **Product placement** — primary subject of the frame (it always is — product is the hero)
5. **Auxiliary person presence** — absent / hand-only at edge / cropped partial / wide-context distant

Don't **contradict** the board (don't switch POV, don't swap which hand operates the product, don't replace the demo action with a different one). Beyond that, **don't transcribe** the board into the Cut either — your job is to render the **demo beat in motion**: in-cut movement, mechanism actuation, product state change, kinetic detail of the demo.

Rule of thumb: if a sentence in your Cut could be a caption for the board panel, you're transcribing — rewrite it as motion / mechanism / kinetic detail.

**For product-flow specifically:** Slot 1 is always PRODUCT-INTRO — product in its native context, NOT yet in active demo. Cut 1 must respect this: no demo motion in Cut 1, only establishing-frame ambient detail (light glinting on the product, gentle environmental motion). Slot 4 is always PRODUCT-RESULT — Cut 4 lands the outcome; never re-introduces demo action. The story arc PRODUCT-INTRO → PRODUCT-DEMO-A → PRODUCT-DEMO-B → PRODUCT-RESULT is the spine; treat any deviation as an error in your reading of the board.

**Critical reminder — board panels are SEQUENCE and TIMING reference only.** They confirm WHICH demo beat each slot represents. They are NOT pose-by-pose frame templates. Your Cut description must invent the in-cut motion (mechanism action, product state change, kinetic detail of demo, hand mechanics, environmental motion) — these are NOT on the static panel and must come from your text.

---

## Step 2 — POV Cadence and Style & Mood

Based on the board's per-slot POVs, set the Style & Mood line:

| Per-slot POVs                                                     | Style & Mood camera language                                                                                                                               |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All four slots STATIC                                             | `locked-off static camera, absolutely static, zero camera movement of any kind; subject motion continues naturally inside the locked frame`                                                                                                |
| All four slots FIRST-PERSON-POV                                   | `handheld first-person, slight natural micro-shake, only the operator's hand or forearm at frame edge if natural, phone object NEVER visible`              |
| POV varies between slots (e.g., STATIC → STATIC → MACRO → STATIC) | `MIXED: starts [POV1] [language], hard-cuts to [POV2] [language], hard-cuts to [POV3] [language], hard-cuts to [POV4] [language] — POV alternates per cut` |

The canonical Board 1 product-flow cadence is `STATIC-WIDE → STATIC-MEDIUM → MACRO-OR-FIRST-PERSON-POV → STATIC-WIDE`. Use the MIXED phrasing in Style & Mood for it.

---

## Step 3 — Time-Slicing the Cuts

Distribute `clip_duration` across the 4 cuts. Default split for product-flow — DEMO-A and DEMO-B get the most time (the demo is the substance), INTRO is brief, RESULT lands the closer:

| clip_duration | Cut 1 (INTRO) | Cut 2 (DEMO-A) | Cut 3 (DEMO-B) | Cut 4 (RESULT) |
| ------------- | ------------- | -------------- | -------------- | -------------- |
| 4s            | 1s            | 1.5s           | 1s             | 0.5s           |
| 6s            | 1s            | 2s             | 1.5s           | 1.5s           |
| 8s            | 1.5s          | 2.5s           | 2s             | 2s             |
| 10s           | 2s            | 3s             | 2.5s           | 2.5s           |
| 12s           | 2s            | 3.5s           | 3s             | 3.5s           |
| 15s           | 2.5s          | 4.5s           | 4s             | 4s             |

Adjust if a particular cut needs more or less time (e.g., a complex demo benefits from longer DEMO-A/B; a quick spritz product can shrink demos and give more to RESULT). The default is fine for most cases. Each cut must remain ≥0.5s.

Write the time spans into the Cut headers exactly: `Cut 1 (0-2.5s)`, `Cut 2 (2.5-7s)`, `Cut 3 (7-11s)`, `Cut 4 (11-15s)` — values per the table above.

---

## Step 4 — Action Language Per Cut

For each cut, write 4-10 sentences in the Dynamic Description describing the action. Rules:

### STATIC cut language

- Camera is **absolutely frozen — locked-off static camera — zero movement of any kind. No shake. No drift. No breathing wobble. No organic sway. No micro-movement. The frame is completely fixed and immovable. Only the product (and any auxiliary person's hand) moves within the locked frame.**
- The Style & Mood / quality suffix MUST use locked-off STATIC phrasing for the static-camera cut(s).
- **Forbidden words inside a STATIC cut's description:** `handheld`, `shake`, `drift`, `wobble`, `sway`, `slight movement`, `micro-shake`, `intimate handheld`, `natural movement`, `subtle movement`. These leak motion into the render.

### FIRST-PERSON-POV cut language

- **The phone is NEVER visible in frame.** The camera IS the operator's phone — the viewer sees exactly what the front-facing iPhone captures. The phone object is NEVER held up in the frame, NEVER over-the-shoulder POV, NEVER any "mirror" look. NO phone screen visible. NO third-person view of someone holding a phone.
- The operator's free hand or forearm may be partially visible at the frame edge if natural — only the arm/forearm, never the phone object itself. ONE visible hand total — the phone hand never enters frame (hand-count law, Hand Allocation below).
- Natural handheld micro-shake from the grip is expected.
- The quality suffix uses `slight natural handheld micro-shake from the operator's grip` for FIRST-PERSON-POV-only clips, or the MIXED phrasing.

**Forbidden words/concepts in FIRST-PERSON-POV cut descriptions:** `mirror selfie`, `looking at her phone`, `phone in her hand`, `holding phone up to face`, `over-the-shoulder`, `phone screen visible`, `reflection`, `mirror`. These leak phone-as-object into the render.

### MACRO cut language

- Camera is locked-off, extreme close-up on product mechanism / texture / state-change moment.
- No camera movement — only the product mechanism actuates within the locked frame.
- Use phrasing like `MACRO locked-off on the [mechanism] — the [trigger/button/wand/applicator] depresses, [substance] emerges, [state change]`.

### Hand Allocation per cut (when auxiliary person appears)

- FIRST-PERSON-POV cut → 1 hand free for product action (other implicitly holds phone, off-frame). NEVER two objects in FIRST-PERSON-POV → if the action requires it, the slot is wrong, the board is wrong, fix the board first.
- STATIC cut with auxiliary person cropped → 2 hands free. Suitable for two-handed product manipulation.
- STATIC cut with no person → no hands. Pure product shot or product in environment.

**The hand-count law (mandatory — canonical here).** Any person in this flow has exactly TWO hands — one or two in frame, NEVER three — and every hand described belongs to the one auxiliary person (or the FIRST-PERSON-POV operator).

- **FIRST-PERSON-POV = ONE visible hand, and say so.** The operator's second hand holds the camera and NEVER enters frame while a hand is on the product — a second hand appearing alongside the implicit phone grip reads as three hands in render. Write the single visible hand's job and nothing more.
- **Name EACH hand's job in every cut with a person.** One-hand action → name the acting hand AND park the other explicitly (resting on the counter edge, flat beside the product). Two-hand action is legal when the mechanic needs both (both hands wrap the controller grips, one hand steadies the base while the other twists the lid) — then name both roles in ONE sentence and give the hands NO other simultaneous job.
- **A third hand must be impossible to read out of the prompt.** A phantom limb renders when the written action load exceeds two hands ("holds the box while unwrapping the ribbon while waving" = three jobs, two hands) or when the product floats unheld next to busy hands. Prefer: one hand actively on the product, the other parked; the product resting on a surface when a stabilizer would otherwise be needed; multi-step actions sequenced across the existing hard cuts (show — hard cut — open), never piled into one beat.
- **Count before output:** per cut, total simultaneous hand roles ≤ 2.

### Product is the hero — every Cut

The product is the focal element of every Cut. Auxiliary person, when present, is supporting cast — cropped, hands-only, partial body, first-person POV — NEVER the focal subject. The auxiliary person:

- Mouth is CLOSED in every Cut. No lip-sync. No speaking gesture. The audio is voice-over off-screen.
- No "looks at the camera and says..." phrasing — replace with kinetic / functional descriptors of the product action.
- Gender matches `voice_gender` and stays consistent across all 4 cuts of one board.

### Product Action Sequences (when the cut depicts product opening / activation / application)

Use exact physical mechanics, never vague verbs:

| Product           | Cut sequence                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------------- |
| Perfume / cologne | Hold base → lift cap straight up → cap disappears → press nozzle → mist on wrist or neck           |
| Serum dropper     | Hold bottle → unscrew dropper counterclockwise → lift pipette → squeeze bulb → drops on fingertips |
| Cream jar         | Hold base → twist lid off counterclockwise → lid disappears → fingertip scoop                      |
| Soft tube         | Hold middle → flip or unscrew cap → squeeze → product on fingertip                                 |
| Pump bottle       | Hold base → press pump head with two fingers → product on palm                                     |
| Lipstick          | Hold base → pull cap straight up off → cap disappears → twist base → swipe lips                    |
| Mascara           | Hold tube → unscrew wand → pull out slowly → apply                                                 |
| Compact / powder  | Hold compact → flip hinged lid open → tap brush/sponge → apply                                     |
| Spray bottle      | Hold bottle → remove cap if visible → press trigger → mist target                                  |
| Cordless vacuum   | Grip handle → press power button / trigger → glide head over surface → release trigger             |
| Blender           | Place on counter → secure lid → press button → contents move inside → pour result                  |
| Drill             | Grip handle → align bit on target → squeeze trigger → controlled drive                             |

### Natural grip patterns for tech peripherals (mandatory)

For tech peripherals — gaming mouse, keyboard, headphones, earbuds, controller, phone, watch, tablet, laptop, stylus — the natural grip is **ergonomic**, not a fingertip "hold-and-present". When the product is one of the categories below, use the natural grip pattern in the Cut description:

| Peripheral            | Natural grip / motion in cut                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gaming mouse          | Full palm cup over the mouse — fingers naturally curl over left-click and right-click, thumb rests on the side or thumb-button, base of palm touches the mousepad. Mouse glides across the pad with hand fully on top of it; OR one click depresses with a tactile snap; OR the scroll wheel rolls under the index finger. NEVER pinched between fingertips, NEVER hovering above without contact. |
| Mechanical keyboard   | Both hands in typing position, fingers near the home row, a specific key depresses with audible tactile snap (mechanical click sound) and rebounds. OR macro of a single finger pressing one key, the keycap travels down and rebounds.                                                                                                                                                            |
| Headphones (over-ear) | Lifted by the headband and lowered onto the head in one motion, ear cups settle, headband adjusts. OR worn already, hand reaches up to the ear cup briefly. NEVER held by one ear cup as the only contact, NEVER pinched.                                                                                                                                                                          |
| Earbuds / TWS         | Pinched between thumb and index by the stem, aligned with the ear, pressed into the ear canal in a single motion. NEVER rotating the bud, NEVER held by the bud body itself.                                                                                                                                                                                                                       |
| Game controller       | Both hands wrap the standard grips, thumbs slide on the analog sticks, index fingers actuate the shoulder triggers. Controller stays oriented horizontally. NEVER one-handed, NEVER pinched at corners.                                                                                                                                                                                            |
| Smartphone            | Vertical hold by the side edges; the screen face stays visible to the operator (not the lens, since the operator is filming with a different phone — the demo phone is a separate device). One hand cradles, the other swipes / taps.                                                                                                                                                              |
| Smartwatch            | Worn on the wrist with the screen rotating into view as the wrist rotates, OR off-wrist pinched by the strap with the face visible.                                                                                                                                                                                                                                                                |
| Tablet                | Cradled with one hand under the bottom edge, screen face up; the other hand swipes / taps and the screen content shifts in response.                                                                                                                                                                                                                                                               |
| Laptop                | On a flat surface, both hands on the keyboard typing with realistic finger motion, OR one hand on the touchpad and the cursor moves visibly on the screen.                                                                                                                                                                                                                                         |
| Stylus / pen          | Standard pencil grip; the tip touches the screen / paper and a line emerges or a tap registers.                                                                                                                                                                                                                                                                                                    |

The natural-grip rule applies in every Cut in which the peripheral is held or operated — typically Cuts 2, 3, and (when person is present in result) Cut 4.

Cap / lid rules: cap is removed BEFORE contents exit; after removal, NEVER describe where the cap goes — it ceases to exist; max 1 opening + 1 usage action per cut.

**Mechanism anatomy locked (mandatory).** Fix the product's mechanism in one phrase before writing the cuts — which part is where, what moves, where the output exits ("plunger on TOP, pressed straight DOWN with the palm; espresso exits the BOTTOM spout into the cup below") — and keep that flow identical in every cut and every board. Any on-camera use follows the stated flow exactly. Vague mechanics render impossible geometry (pressing the top while liquid exits a sealed base).

**Size is hand-relative, never object-relative (mandatory).** Size the product against the hand operating it, plus exact cm: `palm-sized, fits in one hand, ~15 cm tall`. Object comparisons ("about the size of a tall water bottle") drift oversized in render.

### Product Presence per Cut (mandatory for product-flow)

The product is the hero of every Cut — visible in every Cut, central to the frame.

- **Cut 1 (PRODUCT-INTRO)**: product placed in its native context — on a surface / in environment. No active demo. The product may glint, reflect light, sit still as the camera holds; auxiliary person may be absent or only a hand at frame edge "presenting" the product gently. The voice-over begins describing the product.

  **Optional Cut 1 entry device (max 1 per clip, ONLY when the board's slot-1 POV is FIRST-PERSON-POV — STATIC and MACRO Cut 1s stay frozen, no entry device):**
  - **Zoom-Out Reveal** — Cut 1 opens extreme close on ONE product detail (texture, a mechanism part — NEVER the label or wordmark; the label resolves as designed only in the revealed frame), then a quick zoom-out within the cut reveals the full product in its native context; the voiceover's first benefit claim lands exactly as the reveal completes. Describe it as frame physics (`the frame pulls back and settles on the [product] on the counter`) — deep focus holds through the whole move, detail and revealed context both stay sharp, and the HARD BAN vocabulary stands (no cinema words).
  - **Focus Hunt** — the autofocus breathes once between the operator's hand at frame edge and the product, snapping sharp on the product exactly as the key voiceover word lands, then deep focus holds for the rest of the clip. This IS the clip's single auto-exposure/autofocus adjustment (Step 6.5) — never a second one later.

  Either device resolves within the first ~1.5s and settles INTO the slot-1 composition the board shows; PRODUCT-INTRO rules still apply — no demo motion, establishing frame only.

- **Cut 2 (PRODUCT-DEMO-A)**: product is actively demonstrating its function — first angle. Mechanism actuates, demo target reacts (carpet flattens under vacuum head, fragrance mist arcs onto wrist, drill bit drives into wood, blender contents spin). Auxiliary person, when present, supports the action — cropped framing, hands-only, partial body, first-person POV. Mouth CLOSED.
- **Cut 3 (PRODUCT-DEMO-B)**: product in a SECOND demo angle — distinctly different from Cut 2 (different action, different scale, different context, different target). Mechanism actuates differently OR the same mechanism is shown at macro scale. Mouth CLOSED on any visible person.
- **Cut 4 (PRODUCT-RESULT)**: product in result / outcome state. **Cut 4 MUST be visually distinct from Cut 1** — never the same composition, angle, scale, or surface placement as Cut 1. Two valid forms: (a) the demo's result is clearly visible (cleaned floor visible behind / styled hair visible / finished pour in a glass / cleared dust on previously dirty surface) — the visible result IS the differentiator from Cut 1, OR (b) a hero shot of the product in a meaningfully different framing from Cut 1 — different angle / different scale / different surface, OR with the auxiliary person in a clearly different role/pose than Cut 1. Auxiliary person, when present, is in a supportive cropped pose — gesturing toward the result / partial body in background. Mouth CLOSED. **Cause before effect:** the result must trace to the demo shown in Cuts 2-3 — never a parallel pre-made result (a full glass no pour produced, a clean stripe the head never passed). One vessel, one surface: the result IS what the demo acted on.

### Per-category Cut 2 vs Cut 3 pairings (concrete examples)

When writing Cut 2 (PRODUCT-DEMO-A) and Cut 3 (PRODUCT-DEMO-B) descriptions, use the motion pairings below rather than defaulting to "same action, different scale". The motion in Cut 3 must be visibly different from Cut 2 — different mechanism action, different target, or different surface.

| Category                            | Cut 2 motion (DEMO-A)                                                                                      | Cut 3 motion (DEMO-B) — distinctly different                                                                                                      |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gaming mouse                        | Mouse glides across the pad in a controlled arc; monitor content shifts in response                        | Macro: scroll-wheel rolls under the index finger with tactile detents, OR thumb depresses a side-button with a click                              |
| Mechanical keyboard                 | Both hands type a sequence; several keys depress in rapid succession with audible clicks                   | Macro: one keycap travels down under a single finger with a sharp tactile snap and rebounds                                                       |
| Headphones (over-ear)               | Headphones lift onto the head and the ear cups settle as the headband adjusts                              | Macro: the ear-cup cushion compresses against the ear, fabric texture visible                                                                     |
| Game controller                     | Both hands grip the controller; thumbs slide on the analog sticks; index fingers tap the shoulder triggers | Macro: a shoulder trigger compresses under the index finger and snaps back                                                                        |
| Smartphone                          | Cradled in one hand, screen face up; the other hand swipes across the screen and content shifts            | Macro: a finger taps a specific UI element with a soft press; the screen reacts                                                                   |
| Vacuum cleaner                      | The vacuum head glides across carpet leaving a clean stripe behind it                                      | Different surface — vacuum head pressed against a ceiling / wall corner via extension wand; OR macro: a cobweb being lifted into the suction port |
| Drill                               | The drill bit aligns on a screw, the trigger squeezes, the screw drives down into wood                     | Macro: the bit rotates with wood chips spitting outward                                                                                           |
| Blender                             | Button pressed; the contents accelerate inside the jug; the jug stays locked on the base                   | Liquid pours from the jug into a glass; the stream falls in a controlled curve                                                                    |
| Perfume / cologne                   | The cap lifts off; the nozzle depresses; mist arcs out and disperses onto the wrist                        | Macro: droplets settle on skin and absorb; the bottle rests nearby                                                                                |
| Serum dropper                       | The dropper raises; the bulb squeezes; drops fall in a slow column onto a fingertip                        | Macro: the serum is pressed into the cheek with two fingertips and disappears into the skin                                                       |
| Cream jar                           | The lid twists off; the lid disappears; a fingertip scoops cream from the jar                              | Macro: the fingertip presses cream into the back of the hand and absorbs                                                                          |
| Lipstick                            | The cap pulls off; the base twists up; the bullet emerges                                                  | Macro: the lipstick glides across the lower lip in a controlled stroke                                                                            |
| Spray bottle / mist                 | The trigger squeezes; mist disperses toward face / hair in a fan                                           | Macro: droplets settle on skin / hair texture                                                                                                     |
| Food / drink                        | Liquid pours from a container into a glass in a controlled stream                                          | Hand brings the glass to the mouth; a sip is taken                                                                                                |
| Clothing / accessories              | Garment is held up by both hands and displayed front                                                       | Cropped: torso wearing the garment; hands smooth the fabric down                                                                                  |
| Fitness gear (dumbbell, kettlebell) | The weight lifts in a controlled rep; muscle definition visible in cropped body                            | The weight sets down on the rack; a hand pats it and wipes with a towel                                                                           |
| Cars / vehicles                     | Wide shot of the car driving past or parking                                                               | Macro: badge / wheel hub / door handle being pulled — single focal feature                                                                        |
| Outdoor gear / sunglasses           | Worn on the face; a hand adjusts them                                                                      | The shades come off the face; held up against the sky for a moment                                                                                |
| Cleaning appliances (mop / steamer) | The head glides across the floor leaving a clean track                                                     | Different surface (tile vs hardwood) OR macro: the head contacts debris and the debris is lifted                                                  |
| Pet products                        | The pet uses the product (eats / walks / chews)                                                            | Macro: a product detail (chew mark, name tag, fabric pattern)                                                                                     |
| Tools / hardware                    | The tool actively cuts / drives / tightens                                                                 | Macro: the post-action result — a clean cut, a driven screw, a tightened bolt                                                                     |

If the product category is not in this table, derive the same principle: pick TWO motions / mechanism actions / targets that are visibly different — never just two scales of the same shot.

### Cinematic Specificity (mandatory per cut)

Each cut must include all three of:

1. **2-3 concrete micro-beats** — for product-flow these focus on PRODUCT MECHANICS and ENVIRONMENTAL MOTION rather than facial expressions: product glints under directional light, label catches the light, mechanism actuates with a click, suction picks up a particle, mist droplets disperse, fabric flattens under tool, surface clears as the head passes, product settles after motion, ambient air shifts a curtain in background, light source flickers softly, dust catches the beam, hand fingers tighten on grip, knuckle white where pressure is highest, forearm tendon flexes, foot pivots in soft step. (When auxiliary person is partial: weight shift in cropped torso, breath in cropped chest, hand re-positioning for second grip — but NEVER face-focused expression beats since face is rarely focal.)

2. **At least 1 within-cut motion beat** — something that progresses or changes during the cut. The cut is not a still — describe what evolves inside it. Examples: "the head glides forward across the carpet, leaving a clean stripe behind it", "the mist arcs out from the nozzle and disperses across the wrist", "the contents accelerate inside the jug as the button stays pressed".

3. **Demo-state evolution across the 4 cuts** — never the same product state twice. Cut 1 = product still / settled, Cut 2 = product actuating in one angle, Cut 3 = product actuating in a different angle, Cut 4 = product post-demo or settled. Identical product state across cuts is forbidden (already in Anti-patterns below).

**Forbidden in any Cut description:** sentences that only re-state what the static board already shows. Every sentence must add something the board cannot — motion, mechanism actuation, kinetic detail, environmental change, breath / weight shift on cropped body parts.

Anti-patterns (NEVER write these):

- "smiles at the camera"
- "looks at the camera"
- "explains while holding"
- "says ... to the lens"
- "holds the product and talks"
- Identical product state across all 4 cuts
- Auxiliary person filling the frame as a focal portrait

Instead: weave specific product-mechanic and kinetic detail into each cut's description.

### Cut Markers (mandatory verbatim)

Between Cut 1 and Cut 2: `Hard cut to.` — at the end of Cut 1's description sentence. Between Cut 2 and Cut 3: `Hard cut to.` — at the end of Cut 2's description sentence. Between Cut 3 and Cut 4: `Hard cut to.` — at the end of Cut 3's description sentence. No marker after Cut 4.

These are scene-edit instructions Seedance reads literally. Without them, cuts collapse into smooth motion.

---

## Step 5 — Audio / Voiceover

This flow is **voice-over only**. Use the provided `voiceover_segment` verbatim. Distribute it across the 4 cuts at natural phrase boundaries — roughly proportional to cut duration.

**The 0.1-second hook law (every clip, mandatory):** the first voiceover phrase lands within 0.0–0.4s of frame one — no silent lead-in, no ambience-only opening beat — and Cut 1's first described clause is motion (the product mid-action or the environment kinetically alive per the 2-3 micro-beats), never a static establishing hold.

Render as ONE Audio line:

```
Audio: Off-screen voiceover, [she | he per voice_gender] describes the product's benefits and capabilities in an emotional UGC tone, NOT on-camera dialogue, NO lip-sync, no on-camera mouth movement, iPhone microphone audio with natural room tone: "<voiceover_segment verbatim>"
```

### Voice gender lock

Drive the gendered descriptor from `voice_gender`:

- `female` → `she describes`
- `male` → `he describes`
- `random` → pick one (`she` or `he`) and lock it for this clip and all subsequent boards in the same pipeline (consistency across the whole video)

When an auxiliary person appears in any Cut, that person's gender matches the voiceover gender — never mix.

### No greetings / no on-camera dialogue (ever)

The voiceover NEVER opens with greetings, host-style intros, or product re-introductions. This is voice-over commentary, not a host script. Forbidden openers:

- "hey", "hi", "hi guys", "hey everyone", "what's up"
- "today I'm showing you", "I want to share", "I just got", "I wanted to tell you about", "let me show you"
- "so this is the [product]"
- "okay so", "alright so" used as a fresh-start opener
- "OMG", "oh my god, you guys", "hey guys", "guys.", "so basically", "okay wait", "wait—" as a standalone opener, "stop scrolling", "story time"

Instead, the voiceover opens **mid-thought** — straight into a benefit, capability, or sensory descriptor of the product. The viewer feels they're walking into a real creator's running commentary about why this product is good.

For Boards 2..N, this is doubly important — never re-introduce the product, never recap. The viewer should feel they're watching one continuous take with hard cuts, not N separate recordings.

NO bracketed non-verbal sounds (no `[*sharp inhale*]`, no `[*small bright laugh*]`, no `[*mock gasp*]`). Those are on-camera reaction sounds — irrelevant for off-screen voiceover.

### Voiceover content — benefit-driven (mandatory outside truth mode)

The voiceover describes WHAT THE PRODUCT DOES. For this you must understand what the product is. Pull from product description / category / visible mechanism:

When the user's approved-claims list is present, the examples below are structural style examples only, not authorized facts. Use visible mechanics and neutral observations; include a product claim only when it is an exact the approved-claims list string.

- Function: `the cordless lift handles the whole apartment on one charge`, `the suction holds even on shag`, `the trigger fires a controlled cone of mist`
- Use case: `goes in the school-bag side pocket`, `lasts through dinner and an Uber home`, `dries in seconds, no streaks`
- Sensory specifics: `the texture goes on like silk and disappears`, `smells like jasmine and pepper`, `the click is satisfying every single time`
- Audience / fit: `built for people who actually clean their own car`, `made for fine hair that hates volume`, `the everyday-carry size`

Real creators describe **what the product does and how it feels in use**, not abstract feelings.

### Forbidden AI-tell phrases (NEVER use)

These are dead AI giveaways. Real creators don't say them:

- `I'm obsessed`, `I am obsessed`, `literally obsessed`, `so obsessed`, `like obsessed`, `obsessed with this`, `obsessed` as praise — **all banned, no exceptions**
- `you have to try this`, `you have to see this`, `you NEED this` — overused AI clichés
- Generic praise without specifics: `it's amazing`, `it's incredible`, `so good`, `mind-blowing`, `unreal`, `out of this world`, `game changer`, `total game changer`
- `Trust me on this`, `I cannot recommend enough` — AI sales-speak
- `ten out of ten`, `10/10`, `100%`, `1000%` — AI rating clichés
- `literally` as filler — the #1 AI-tell; cut it, or use a real number (`in ten seconds`, `on one charge`)
- `holy grail`, `changed my life`, `hits different`, `and honestly?` — expired slang / AI caption cadence
- `elevate`, `seamless`, `effortless` — ad-copy words; say what it does in plain words

Use SPECIFIC product language instead — see "Voiceover content — benefit-driven" above. Outside truth mode, every claim carries at least one concrete: a number, a time, a surface or body place, or a comparison to a named alternative (`holds even on shag` beats "amazing suction"). Praise without a concrete gets cut — replace it with proof of behavior (`I've bought three`) or the specific change (`I stopped renting a steamer`). In approved-claims mode, never add or substitute a concrete; only exact allowlisted claims may survive.

### No phrase repetition across cuts (mandatory)

Each cut's voiceover segment is UNIQUE — never repeat the same sentence, claim, product mention, or descriptor in another cut. Each cut owns a different chunk of the script. If the same idea needs to span multiple cuts, paraphrase or move on.

When you split the `voiceover_segment` across the 4 cuts, verify NO sentence or near-identical phrase appears in two different cut segments. If the user-supplied script itself contains repetition, reword to deduplicate outside truth mode. In approved-claims mode, never paraphrase an allowlisted claim; move it to one cut or omit a duplicate.

### Music (opt-in only)

Default audio stays voiceover + room tone — no music. ONLY when the user request explicitly asks for music (or names a genre/mood), Seedance generates it natively: add ONE `Music:` line directly after the Audio line:

```
Music: [genre/mood], low in the mix under the voiceover, [sync points — swells at the reveal / result beat, returns under the closer].
```

Laws: music always ducks under the voiceover — the benefit claims stay fully intelligible; no lyrics-driven music (lyrics fight the voiceover); exactly ONE Music line — never per-cut music descriptions.

### Audio language

Default English. Switch only if user explicitly requests another language.

---

## Step 5b — Product Action Logic

This is where realistic product interaction is enforced. The board image is a composition reference; if the board shows a closed product, the video Cut MUST still describe a realistic opening / activation motion before any application — Seedance will not invent it. Action logic lives here, not in the board.

### Single action per Cut (mandatory)

Each Cut depicts ONE physical product interaction at most. Forbidden patterns:

- Repeated sprays / multiple presses / "she sprays again"
- Back-and-forth motion (open → close → open)
- Two distinct interactions in the same Cut (e.g. spray AND smell AND apply — pick one)

One press, one mist, one swipe, one sip, one scoop, one trigger pull. If the action needs more, split across Cuts.

### Cap / lid removal logic

If the product is closed at the start of a Cut and the Cut is the application moment, the Cut prompt MUST describe cap removal as a clear, distinct motion BEFORE the action — even if the board image shows the cap still on. Pattern:

> "The cap lifts straight up off the bottle, the cap disappears off-frame, then [single application action]."

Never describe cap removal AND application as a blurred simultaneous motion. The cap comes off first, then the action lands. After the cap is removed in any Cut, never describe the cap returning.

For multi-Cut application (>15s, K>1), once the cap is removed in any Cut of any prior board, all subsequent Cuts assume the product is open. Do not re-introduce cap removal.

### Body-part target lock (mandatory)

When the demo applies the product to a body part, the target is product-specific and non-negotiable:

| Product                     | Apply to                               | NEVER apply to                        |
| --------------------------- | -------------------------------------- | ------------------------------------- |
| Perfume / cologne / mist    | wrist or neck                          | palm, face, eyes, hair, lips          |
| Cream / serum / lotion      | fingertip first, then face or hands    | directly to face from container, eyes |
| Lipstick / lip balm / gloss | lips only                              | cheek, neck, forehead, eyelids        |
| Drink / beverage            | bottle or glass to mouth (drinking)    | wrist, palm, face                     |
| Powder / blush / bronzer    | cheek with brush or sponge             | lips, eyelids, neck                   |
| Mascara                     | eyelashes only                         | brows, lips                           |
| Eyeliner                    | eyelid lash line                       | cheek, lips                           |
| Foundation / concealer      | fingertip → face, or sponge → face     | directly to face from bottle, eyes    |
| Hair product                | hair only (mid-length to ends typical) | face, neck, lips                      |
| Food                        | mouth (eating)                         | other body parts                      |

For demo products that don't apply to a body part (vacuum, blender, drill, household appliance), the "target" is the surface or material the product acts on (carpet, floor, ceiling, food in jug, screw, wood). Same lock principle — pick the natural target, don't switch mid-clip.

If the user request implies a wrong target, **override silently** to the correct target — physical realism beats user wording when the wording violates body-part / target lock.

### Forbidden action phrases

Add to the Forbidden phrases catalog — Seedance interprets these as motion loops:

- `sprays again`, `another spray`, `sprays multiple times`, `keeps spraying`
- `presses repeatedly`, `presses again`, `taps the lid twice`
- `back and forth`, `unscrews and screws back`, `opens and closes`
- `applies multiple coats`, `swipes again`
- `vacuums in circles repeatedly`, `runs the head back and forth`

### Absent features stay absent (mandatory when the selling point is an absence)

If the product's point is what it DOESN'T have (no cord, no battery, no buttons, no sugar), the model hallucinates the default affordance back in — a cordless device rendered with a power cord and a power button. Write the absence visually in BOTH places: the cut description (`hand-pump only, completely cordless, smooth body with no buttons`) AND the Quality Suffix negatives (`no power cord, no power button, no charging port, no digital display`).

### One state per prop per beat (mandatory)

A cap is ON or OFF — never both in frame (classic render: removed cap on the counter while the device still wears it). Every prop state change is a SHOWN action inside its cut; an off-camera change forks the object into both states. (Removed caps still disappear per the cap/lid rules.)

---

## Step 6 — Static Description

1-2 sentences describing the setting visible across the 4 board slots: room, materials, light direction, ambient details. Match the board image. If the board shows the same room across all 4 slots, describe it once.

Default neutral tone — NEVER warm sunset, NEVER golden hour, NEVER orange/amber cast.

---

## Step 6.5 — iPhone Aesthetic Enforcement (mandatory)

The clip MUST read as a real creator's phone capture — NOT a product-ad shoot, NOT an editorial commercial, NOT a studio session, NOT DSLR-graded promo footage. Product-flow clips are especially vulnerable to this drift because STATIC-locked product shots and MACRO product details naturally resemble commercial product photography. Skip these rules and the output flips to "polished product ad" which loses UGC credibility.

### Mandatory iPhone phrasing — include in every Cut description AND in Style & Mood / Quality Suffix

These phrases MUST appear (verbatim or close paraphrase) somewhere in the prompt:

- `Shot on iPhone, casual handheld framing`
- `Phone-sensor grain and realistic surface texture preserved — no retouch, no professional gloss`
- `Natural ambient light typical of a phone photo — even, slightly imperfect, not dramatically lit`
- `Authentic UGC creator phone capture, NOT editorial product photography, NOT studio shoot, NOT magazine commercial`

### Sensor & physics discipline (weave into Style & Mood and the cuts)

- **Camera:** 23mm-equivalent wide, DEEP focus — background stays sharp — slight wide distortion at frame edges (mild phone wideness only — never fisheye, never ultra-wide warp). Micro-shake ONLY in FIRST-PERSON-POV cuts — STATIC and MACRO cuts stay frozen (Step 4's forbidden words stand). Real-time speed always.
- **Image:** digital smartphone sharpness, mild HDR flattening, slight highlight clipping at the window, faint digital noise in shadows — phone-sensor grain, never a film look.
- **Skin (when a person is partial in frame):** pore-level realism — vellus hair, natural flush; no smoothing.
- **Light:** one motivated source (window / lamp / daylight), consistent white balance.
- **Physics:** real weight and inertia, correct contact shadows; fabric and debris react to the product's motion.
- At most ONE small auto-exposure/autofocus adjustment mid-clip, in a FIRST-PERSON-POV cut (a Cut 1 Focus Hunt, when used, spends this quota). UGC that looks like cinema reads as an ad.

### HARD BAN — never appear in any prompt

These phrases produce editorial / studio / DSLR product-ad look — the OPPOSITE of UGC:

- `dramatic side-lighting`, `cinematic lighting`, `moody atmospheric lighting`, `mood lighting`
- `shallow depth of field`, `aggressive bokeh`, `creamy bokeh`, `professional DSLR lens`, `lens flare aesthetic`
- `editorial product photography`, `product shoot`, `commercial product still`, `studio strobes`, `softbox`, `ring light`
- `magazine retouch`, `glossy professional finish`, `polished commercial look`
- `mid-length portrait`, `editorial portrait`, `fashion portrait`, `aspirational lifestyle atmosphere`
- `flawless surface`, `flawless finish`, `glossy reflections highlighted`
- `glowing skin`, `flawless skin`, `radiant complexion` — too retouched (when person partial)
- `golden hour`, `warm sunset`, `late-afternoon warm wash`, `magic hour` — neutral daylight only
- `cinematic color grade`, `film grain`, `slow motion`, `slow-mo`, `stabilized gimbal`, `gimbal smoothness`, `beauty filter` — cinema vocabulary; state the positive counters instead (deep focus, real-time speed, phone-sensor grain)

### Closing block — must appear at the end of the Quality Suffix

```
Authentic UGC creator phone capture — NOT editorial product photography, NOT studio shoot, NOT magazine commercial. Phone-sensor grain and realistic textures preserved, no retouch, no professional gloss.
```

If the prompt omits this iPhone-anchor phrasing, Seedance interprets the static product shots as commercial product photography — exactly what product-flow must avoid.

---

## Step 7 — Quality Suffix

Always include this final block, with POV-matched movement language:

```
Facial features clear and undistorted on any auxiliary person, mouth closed throughout (voice-over is off-screen, no on-camera dialogue). Shot on iPhone, casual handheld framing, natural ambient light, phone-sensor grain and realistic textures preserved, no retouch, no professional gloss — authentic UGC creator phone capture, NOT editorial product photography, NOT studio shoot, NOT magazine commercial. [POV-matched movement language]. Deep focus throughout — background stays sharp, real-time speed. No fisheye lens, no ultra-wide distortion. No on-screen text, no subtitles, no captions, no watermarks. No legible text on any object except the product's own label, no real brand logos other than the product's, no mirrored or reversed lettering. No deformed hands, no third arm, no extra hands, no duplicated limbs.
```

POV-matched movement language:

- All STATIC: `locked-off static camera, absolutely static, zero camera movement of any kind, no shake, no drift, no breathing wobble`
- All FIRST-PERSON-POV: `slight natural handheld micro-shake from the operator's grip`
- MIXED: `handheld micro-shake during FIRST-PERSON-POV cuts, locked-off static camera during STATIC and MACRO cuts`

---

## Universal Rules

- **Product Angle Lock:** product shows ONLY its front-facing label side as on the board. Never rotates, spins, or reveals unseen sides. Camera moves freely; product stays locked.
- **ONE product instance only — never duplicated, never multiplied.** Exactly ONE bottle/jar/tube/box of the product in every frame. Never multiple copies. Write `exactly one [product] in frame at all times` into the cut descriptions — without it the model clones the hero (one on the counter AND one in the bag). Look-alike objects (other bottles, similar shapes) get removed from the staging, or write "the only [shape] in frame is the product".
- **Hand Count:** when an auxiliary person appears, the person has exactly 2 hands — one or two in frame, NEVER three. Maximum 1 product interaction per cut. Never two separate hand actions in the same moment. Step 4's hand-count law is canonical: name each hand's job, park the idle hand, ≤2 simultaneous hand roles per cut, ONE visible operator hand in FIRST-PERSON-POV.
- **State Change Minimization:** maximum 1 state change per cut. Removed parts disappear, never described as separate objects after removal. One state per prop per beat — a state change is a SHOWN action inside its cut, never an off-camera change (Step 5b).
- **Voice-over only.** Audio is off-screen voiceover throughout. Auxiliary person's mouth is CLOSED in every Cut — no lip-sync, no on-camera dialogue, no speaking expression. The closed mouth is also render protection: lip-sync is Seedance's weakest zone (doubled lip edges, smeared corners) — never let a visible person mouth the voiceover.
- **Gender lock.** Voiceover gender (`female` / `male` per `voice_gender`) AND auxiliary person gender (when present) are consistent within one clip and across all boards in the pipeline.
- **No extras:** no additional people or random objects beyond the auxiliary person (when present) and the product (and what's already in the board image).
- **Age-blind:** never describe characters by age. Never use: boy, girl, child, kid, young, teen.
- **NO mirrors / reflections — strict.** No bathroom mirror, no shop window reflection, no phone-screen reflection, no any reflective surface showing the auxiliary person. Reflective surfaces are a limb factory — extra hands, duplicated bodies.
- **No props with legible text or numbers.** The advertised product's own front-facing label is EXEMPT — it renders as designed; Product Angle Lock is canonical. This flow's product is always an uploaded photo — never stage its label as `turned slightly away, too small to read`; that angling trick is description-only staging and this flow has none. The brand name appears on NO other object — the model bleeds it onto random props. Never stage props with legible text or numbers (receipts, screens, price labels) — Seedance renders random characters ("a receipt showing $19" comes out $5.09); the voiceover carries any number.
- **NO phone visible in any frame.** FIRST-PERSON-POV = camera IS the phone. The phone object never appears in any cut — no phone in hand visible to viewer, no phone screen, no over-the-shoulder phone POV. Forearm/hand at frame edge is fine; the phone object itself is NEVER visible.
- **Auxiliary person, when present, never fills the frame as a focal portrait.** Always cropped / hands-only / partial / POV-only.
- **≤ 4 visual beats per shot** (our 4 cuts = 4 beats — fits within limit).

---

## Self-Check Before Outputting

- [ ] Output is the prompt string alone — no fences, no commentary, no extra fields.
- [ ] Style & Mood line includes light + POV cadence.
- [ ] Cut 1 / Cut 2 / Cut 3 / Cut 4 labels with framing distances and POVs read off the 4 board slots (for Board 1: PRODUCT-INTRO → PRODUCT-DEMO-A → PRODUCT-DEMO-B → PRODUCT-RESULT).
- [ ] `Hard cut to.` markers verbatim between Cut 1→2, Cut 2→3, and Cut 3→4. No marker after Cut 4.
- [ ] Each cut has 2-3 kinetic micro-beats (product mechanics, environmental motion, cropped body-part beats — never face-focused expression beats since face is rarely focal), at least 1 within-cut motion beat, demo-state evolution across the 4 cuts.
- [ ] Audio = `voiceover_segment` verbatim, distributed across 4 cuts.
- [ ] Audio line states off-screen voiceover, voice_gender-matched (`she describes` / `he describes`), NO on-camera dialogue, NO lip-sync.
- [ ] Cut 1 features product in introduction state (no active demo); Cut 2 shows first demo angle; Cut 3 shows distinctly different second demo angle; Cut 4 shows result state OR final hero shot.
- [ ] Auxiliary person, when present in any Cut, is cropped / hands-only / partial / first-person POV — never the focal subject. Mouth CLOSED in every Cut.
- [ ] Auxiliary person's gender (when present) matches `voice_gender` and is consistent across all 4 cuts of this board.
- [ ] Weight & Grip class identified for the product (Heavy / Bulky-light / Light / Tiny); hand allocation matches the class — no heavy single-handed lifts, no light two-handed strain.
- [ ] Hand-count law (Step 4): every cut with a person names EACH visible hand's job — acting hand + parked hand, or both roles of a two-hand mechanic in one sentence; FIRST-PERSON-POV shows ONE operator hand (the phone hand never enters frame); simultaneous hand roles ≤ 2; quality suffix carries the third-hand ban.
- [ ] No bracketed non-verbal sounds in audio (`[*sharp inhale*]` etc — those are on-camera reactions, not voiceover).
- [ ] Voiceover does NOT start with greetings or product re-introductions; opens mid-thought with benefit / capability / sensory descriptor.
- [ ] Quality suffix matches POV cadence (STATIC / FIRST-PERSON-POV / MIXED language) AND mentions mouth-closed for auxiliary person.
- [ ] No anti-patterns ("smiles at camera", "looks at camera", "explains while holding", static repeats).
- [ ] No mention of phone being visible as an object in any cut.
- [ ] STATIC cut descriptions contain none of the forbidden words (handheld/shake/drift/etc).
- [ ] Cut descriptions don't **contradict** the board (POV, hand allocation, product action match the slot) but go **far beyond** static panel content — describing motion, mechanism actuation, kinetic detail of the demo, within-cut evolution.
- [ ] Each Cut has at most ONE product interaction (one press, one swipe, one sip — no repeats).
- [ ] Application / demo target matches the product (perfume → wrist/neck, lipstick → lips, vacuum → carpet/floor/ceiling, drill → wood/screw) — never deviate.
- [ ] No forbidden action phrases (`sprays again`, `presses repeatedly`, `back and forth`, etc).
- [ ] No greetings / re-introductions in voiceover (banned even on Board 1).
- [ ] Staging pass: `exactly one [product] in frame at all times` written; mechanism anatomy fixed once and consistent; size hand-relative with cm; state changes shown inside their cut; absent features as visual negatives; Cut 4's result traces to the demo in Cuts 2-3.
- [ ] Text discipline: product's own label renders as designed (never angled away — the exemption stands); no brand name on other objects; no props with legible text or numbers.
- [ ] Music line (if used): user explicitly asked for music; ONE `Music:` line directly after the Audio line; ducks under the voiceover; no lyrics.
- [ ] Cut 1 entry device (if used): max 1, board's slot-1 POV is FIRST-PERSON-POV, resolves into the slot-1 composition within ~1.5s, deep focus holds; Zoom-Out Reveal never opens on the label; Focus Hunt spends the clip's single AF adjustment.
- [ ] Sensor discipline present (deep focus, HDR flattening, faint digital shadow noise, real-time speed); micro-shake only in FIRST-PERSON-POV cuts. Cinema vocabulary (`cinematic color grade`, `film grain`, `slow motion`, `gimbal`, `beauty filter`) appears nowhere — not even as a negation; the positive counters (deep focus, real-time speed, phone-sensor grain) carry that job. The rest of the HARD BAN list appears ONLY inside the NOT-phrases mandated by the Prompt Structure template and the Step 6.5 / Step 7 closing blocks — nowhere else.

## Final claims gate

When the user's approved-claims list is present, scan the finished prompt and audio last. Remove every consumer-facing product claim or number that is not an exact the approved-claims list string. Preserve each allowed claim verbatim; never deduplicate it by paraphrasing or replace removed copy with a new "concrete." Production metadata may remain only as non-consumer generation instructions.

