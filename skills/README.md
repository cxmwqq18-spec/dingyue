# Full local prompt skills

This directory bundles the complete offline skill packages copied from
`~/.agents/skills/higgsfield-*` so the production optimizer can read the real
`SKILL.md` and `references/craft.md` files from the release package.

- **17** complete skill directories are bundled here.
- **10** are active in the AI Video workspace (`skills/manifest.json` marks
  `activeInWorkspace: true`); the other **7** are the marketing workflow skills
  that are kept for the complete local skill library.
- **7** of the active skills include a `references/craft.md` reference file:
  product, review, try-on, tutorial, unboxing, website and brand-film.
- The three active operations (ad-multiplier, marketing-adapt-video,
  marketing-hook-variants) only have `SKILL.md` (plus their local helper
  scripts where present).

The database `PromptSkill` rows still control activation, default style and
display order. At runtime `src/lib/prompt-skills.ts` resolves the active slug
to the full files here; `src/lib/prompt-skill-files.ts` injects the complete
`SKILL.md` plus `references/craft.md` into the optimizer system message.

`manifest.json` records the source file hashes and total character counts for
verification.
