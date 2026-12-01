-- Channel health, phase 2: availability follows real dispatch outcomes and
-- probes instead of "the row exists".

ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "healthState" TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "consecutiveFailures" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "cooldownUntil" TIMESTAMPTZ(6);
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "lastProbeAt" TIMESTAMPTZ(6);
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "lastProbeError" TEXT;

CREATE INDEX IF NOT EXISTS "PlatformAiProvider_healthState_idx" ON "PlatformAiProvider"("healthState");
