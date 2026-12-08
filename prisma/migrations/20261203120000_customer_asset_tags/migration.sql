-- Customer asset tags: the Assets library shows images only, paginates, and
-- filters by tag; tags live on the asset row so filtering stays index-backed.
ALTER TABLE "AssetUpload" ADD COLUMN IF NOT EXISTS "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE INDEX IF NOT EXISTS "AssetUpload_tags_idx" ON "AssetUpload" USING GIN ("tags");
