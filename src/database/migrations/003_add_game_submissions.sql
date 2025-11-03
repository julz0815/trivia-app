-- Migration to add game submissions and answers tables

-- Game submissions table
CREATE TABLE IF NOT EXISTS game_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    team_id INTEGER NOT NULL,
    submitted_by INTEGER NOT NULL,
    submitted_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(game_id, team_id)
);

-- Game answers table
CREATE TABLE IF NOT EXISTS game_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    submission_id INTEGER NOT NULL,
    question_id INTEGER NOT NULL,
    answer_text TEXT NOT NULL,
    points INTEGER NOT NULL,
    is_bonus BOOLEAN DEFAULT 0,
    answer_index INTEGER DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (submission_id) REFERENCES game_submissions(id) ON DELETE CASCADE,
    FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

-- Indexes for better performance
CREATE INDEX IF NOT EXISTS idx_game_submissions_game_team ON game_submissions(game_id, team_id);
CREATE INDEX IF NOT EXISTS idx_game_answers_submission ON game_answers(submission_id);
CREATE INDEX IF NOT EXISTS idx_game_answers_question ON game_answers(question_id);
