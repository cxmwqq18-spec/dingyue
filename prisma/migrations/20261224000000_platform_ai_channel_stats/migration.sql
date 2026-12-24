-- Hourly per-channel outcome stats for smart channel selection.
CREATE TABLE IF NOT EXISTS "PlatformAiChannelStat" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "providerType" TEXT NOT NULL DEFAULT 'video',
    "hourStart" TIMESTAMPTZ(6) NOT NULL,
    "durationBand" TEXT NOT NULL DEFAULT 'all',
    "ok" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "fallbackIn" INTEGER NOT NULL DEFAULT 0,
    "latencySamples" INTEGER NOT NULL DEFAULT 0,
    "latencyMaxMs" INTEGER NOT NULL DEFAULT 0,
    "latencyBucket" JSONB,
    "lastErrorCode" TEXT,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "PlatformAiChannelStat_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PlatformAiChannelStat_providerId_hourStart_durationBand_key"
    ON "PlatformAiChannelStat"("providerId", "hourStart", "durationBand");
CREATE INDEX IF NOT EXISTS "PlatformAiChannelStat_providerId_hourStart_idx"
    ON "PlatformAiChannelStat"("providerId", "hourStart");
CREATE INDEX IF NOT EXISTS "PlatformAiChannelStat_providerType_hourStart_idx"
    ON "PlatformAiChannelStat"("providerType", "hourStart");
