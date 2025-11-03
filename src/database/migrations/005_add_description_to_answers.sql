-- Migration: Add description field to question_answers table
-- This allows admins to provide hints/instructions for each answer option
-- which will be displayed to users on the game play page

ALTER TABLE question_answers ADD COLUMN description TEXT;

