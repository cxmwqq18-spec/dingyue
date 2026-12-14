-- Per-image-channel output tiers from the upstream `/api/pricing` payload.
--
-- `image_settings` publishes the resolutions, qualities, aspect ratios and
-- reference-photo limit a model really accepts. The sync stores them on the
-- channel so the composer can offer exactly what the upstream sells and the
-- quote can reject a combination the chosen channel does not publish.
-- Empty arrays mean "upstream publishes nothing" (the channel keeps its single
-- configured `imageResolution` / `imageQuality` defaults).

ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "imageResolutions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "imageQualities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "imageAspectRatios" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
