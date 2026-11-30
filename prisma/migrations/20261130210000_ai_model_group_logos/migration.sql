-- Brand mark for each model family. A plain key (seedance/kling/openai/…)
-- rather than a URL: the workspace renders a local SVG, so a family never
-- depends on a third-party asset host or a per-environment upload.
ALTER TABLE "PlatformAiModelGroup" ADD COLUMN IF NOT EXISTS "logo" TEXT;
