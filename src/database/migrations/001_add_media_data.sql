-- Migration: Add media_data column to questions table
-- This allows storing audio/video files directly in the database

ALTER TABLE questions ADD COLUMN media_data BLOB;
