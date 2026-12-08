-- Curated video templates (site scope, published only served to customers).
CREATE TABLE IF NOT EXISTS "WorkspaceVideoTemplate" (
  "id" TEXT NOT NULL,
  "siteId" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "aspect" TEXT,
  "duration" INTEGER,
  "coverPath" TEXT NOT NULL,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" TEXT NOT NULL DEFAULT 'draft',
  "sortOrder" INTEGER NOT NULL DEFAULT 100,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkspaceVideoTemplate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WorkspaceVideoTemplate_siteId_slug_key" ON "WorkspaceVideoTemplate"("siteId", "slug");
CREATE INDEX IF NOT EXISTS "WorkspaceVideoTemplate_siteId_status_sortOrder_idx" ON "WorkspaceVideoTemplate"("siteId", "status", "sortOrder");
