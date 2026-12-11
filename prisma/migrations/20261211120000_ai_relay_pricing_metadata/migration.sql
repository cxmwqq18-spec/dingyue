-- Relay pricing metadata: the upstream (New API) /api/pricing catalogue tells us
-- whether a model bills per request or per second. The token that reads it lives
-- in the admin backend, not in an env var.

ALTER TABLE "PlatformAiRelay" ADD COLUMN IF NOT EXISTS "pricingApiToken" TEXT;

ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "billingMode" TEXT NOT NULL DEFAULT 'per_request';
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "billingExpr" TEXT;
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "upstreamPricingSyncedAt" TIMESTAMPTZ(6);
