CREATE TABLE IF NOT EXISTS "WorkspaceCuratedVideo" (
  "id" TEXT NOT NULL,
  "siteId" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "creator" TEXT NOT NULL,
  "coverPath" TEXT NOT NULL,
  "videoPath" TEXT,
  "durationSeconds" INTEGER,
  "aspect" TEXT NOT NULL DEFAULT '9:16',
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "promptTemplate" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'published',
  "sortOrder" INTEGER NOT NULL DEFAULT 100,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkspaceCuratedVideo_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WorkspaceCuratedVideo_siteId_slug_key" ON "WorkspaceCuratedVideo"("siteId","slug");
CREATE INDEX IF NOT EXISTS "WorkspaceCuratedVideo_siteId_status_sortOrder_idx" ON "WorkspaceCuratedVideo"("siteId","status","sortOrder");
