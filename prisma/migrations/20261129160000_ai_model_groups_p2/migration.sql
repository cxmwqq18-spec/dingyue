-- Model families, P2: scope a family to one capability type and let admins
-- lock a channel's group so the rule-based reassignment never moves it.
--
-- P1 keyed a family by `key` alone. A model name can exist for two capabilities
-- (for example an image and a video model under the same vendor name), so the
-- identity becomes (providerType, key). Existing rows default to "video" —
-- the only capability with families on record — and can be re-typed in the
-- admin once a group is edited.

ALTER TABLE "PlatformAiModelGroup" ADD COLUMN IF NOT EXISTS "providerType" TEXT NOT NULL DEFAULT 'video';
ALTER TABLE "PlatformAiProvider" ADD COLUMN IF NOT EXISTS "familyOverride" BOOLEAN NOT NULL DEFAULT false;

-- P1 created the uniqueness as a plain index, so the constraint drop alone
-- leaves it in place; remove both shapes before adding the composite one.
DROP INDEX IF EXISTS "PlatformAiModelGroup_key_key";

DO $$ BEGIN
  ALTER TABLE "PlatformAiModelGroup" DROP CONSTRAINT IF EXISTS "PlatformAiModelGroup_key_key";
EXCEPTION WHEN undefined_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "PlatformAiModelGroup" DROP CONSTRAINT IF EXISTS "PlatformAiModelGroup_providerType_key_key";
EXCEPTION WHEN undefined_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "PlatformAiModelGroup_providerType_key_key" ON "PlatformAiModelGroup"("providerType", "key");
