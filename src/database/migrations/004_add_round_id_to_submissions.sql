-- Migration to add round_id to game_submissions table

-- Add round_id column to game_submissions table
ALTER TABLE game_submissions ADD COLUMN round_id INTEGER;

-- Add foreign key constraint
-- Note: SQLite doesn't support adding foreign key constraints to existing tables
-- The constraint will be enforced at the application level

-- Update the unique constraint to include round_id
-- First, drop the existing unique constraint (if it exists)
-- Note: SQLite doesn't support dropping constraints directly
-- We'll need to recreate the table with the new constraint

-- Create new table with proper constraints
CREATE TABLE IF NOT EXISTS game_submissions_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    team_id INTEGER NOT NULL,
    round_id INTEGER NOT NULL,
    submitted_by INTEGER NOT NULL,
    submitted_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE,
    FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(game_id, team_id, round_id)
);

-- Copy data from old table to new table (if any exists)
INSERT INTO game_submissions_new (id, game_id, team_id, round_id, submitted_by, submitted_at, created_at)
SELECT id, game_id, team_id, 1, submitted_by, submitted_at, created_at FROM game_submissions;

-- Drop old table
DROP TABLE game_submissions;

-- Rename new table
ALTER TABLE game_submissions_new RENAME TO game_submissions;

-- Recreate indexes
CREATE INDEX IF NOT EXISTS idx_game_submissions_game_team_round ON game_submissions(game_id, team_id, round_id);
CREATE INDEX IF NOT EXISTS idx_game_submissions_game_team ON game_submissions(game_id, team_id);
