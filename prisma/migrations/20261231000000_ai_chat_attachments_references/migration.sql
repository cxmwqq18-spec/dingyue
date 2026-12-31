-- Attachments and website reference cards for the workspace AI assistant.
ALTER TABLE "AiChatMessage" ADD COLUMN IF NOT EXISTS "attachments" JSONB;
ALTER TABLE "AiChatMessage" ADD COLUMN IF NOT EXISTS "references" JSONB;
