-- Continuous clip length for per-second video channels.
--
-- `videoDurations` stays the discrete tier list (what a per-request channel
-- sells, and the price anchors of a per-second channel). A per-second channel
-- additionally declares the integer window its vendor really renders, so the
-- customer can pick any second inside it instead of only the tiers.
-- Both columns NULL means "tiers only" — the pre-existing behaviour.

ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "minDuration" INTEGER;
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "maxDuration" INTEGER;
