-- Channel churn resilience, phase 1: keep removed channels instead of deleting
-- them, remember renamed upstream ids, and log every lifecycle change.

CREATE TABLE IF NOT EXISTS "PlatformAiChannelAlias" (
  "id" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "relayId" TEXT,
  "modelId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "PlatformAiChannelAlias_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PlatformAiChannelAlias_relayId_modelId_key"
  ON "PlatformAiChannelAlias"("relayId", "modelId");
CREATE INDEX IF NOT EXISTS "PlatformAiChannelAlias_providerId_idx"
  ON "PlatformAiChannelAlias"("providerId");

CREATE TABLE IF NOT EXISTS "PlatformAiChannelEvent" (
  "id" TEXT NOT NULL,
  "providerId" TEXT,
  "relayId" TEXT,
  "kind" TEXT NOT NULL,
  "detail" JSONB,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "PlatformAiChannelEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PlatformAiChannelEvent_createdAt_idx"
  ON "PlatformAiChannelEvent"("createdAt");
CREATE INDEX IF NOT EXISTS "PlatformAiChannelEvent_kind_createdAt_idx"
  ON "PlatformAiChannelEvent"("kind", "createdAt");

ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMPTZ(6);
