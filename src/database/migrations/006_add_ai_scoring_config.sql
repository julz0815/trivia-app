-- Migration to add AI scoring configuration to games table

-- Add columns for AI auto-scoring configuration
ALTER TABLE games ADD COLUMN enable_ai_scoring BOOLEAN DEFAULT 0;
ALTER TABLE games ADD COLUMN openai_api_key VARCHAR(500);

