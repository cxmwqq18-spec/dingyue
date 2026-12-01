-- Price review bookkeeping: a package must be re-confirmed periodically so a
-- stale rate card cannot silently under/over-charge.
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "priceReviewedAt" TIMESTAMPTZ(6);
