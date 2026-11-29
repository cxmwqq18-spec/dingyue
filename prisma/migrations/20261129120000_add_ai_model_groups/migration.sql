-- AI model families (Seedance 2.0, Wan 3.0 …).
--
-- The workspace lists families instead of every upstream model id. This is
-- additive and nullable: existing provider rows keep working ungrouped until
-- scripts/group-ai-model-families.mjs assigns them, and deleting a group only
-- detaches its channels (ON DELETE SET NULL) instead of deleting them.

CREATE TABLE IF NOT EXISTS "PlatformAiModelGroup" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "vendor" TEXT,
  "subtitle" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 100,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "defaultAspect" TEXT,
  "defaultDuration" INTEGER,
  "defaultResolution" TEXT,
  "priceMode" TEXT NOT NULL DEFAULT 'inherit',
  "priceMarkupPct" INTEGER NOT NULL DEFAULT 0,
  "priceCredits" INTEGER,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "PlatformAiModelGroup_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PlatformAiModelGroup_key_key" ON "PlatformAiModelGroup"("key");
CREATE INDEX IF NOT EXISTS "PlatformAiModelGroup_enabled_sortOrder_idx" ON "PlatformAiModelGroup"("enabled", "sortOrder");

ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "groupId" TEXT;
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "variantLabel" TEXT;
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "isDefaultVariant" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "PlatformAiProvider_groupId_enabled_idx" ON "PlatformAiProvider"("groupId", "enabled");

DO $$ BEGIN
  ALTER TABLE "PlatformAiProvider" ADD CONSTRAINT "PlatformAiProvider_groupId_fkey"
    FOREIGN KEY ("groupId") REFERENCES "PlatformAiModelGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
