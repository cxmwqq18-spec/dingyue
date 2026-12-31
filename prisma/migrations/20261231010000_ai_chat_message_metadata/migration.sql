-- Structured prompt-skill results on AI assistant chat messages.
ALTER TABLE "AiChatMessage" ADD COLUMN IF NOT EXISTS "metadata" JSONB;
