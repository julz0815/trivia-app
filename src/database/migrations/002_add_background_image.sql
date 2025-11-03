-- Migration to add background_image column to games table
ALTER TABLE games ADD COLUMN background_image VARCHAR(255);
