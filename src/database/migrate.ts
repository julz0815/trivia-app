import database from './connection';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

async function migrate() {
  try {
    console.log('Starting database migration...');
    
    // Create tables one by one
    const tables = [
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username VARCHAR(50) UNIQUE NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) DEFAULT 'user' CHECK (role IN ('user', 'admin')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      `CREATE TABLE IF NOT EXISTS teams (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name VARCHAR(100) NOT NULL,
        description TEXT,
        captain_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (captain_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      
      `CREATE TABLE IF NOT EXISTS team_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        team_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        is_captain BOOLEAN DEFAULT FALSE,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(team_id, user_id)
      )`,
      
      `CREATE TABLE IF NOT EXISTS team_invitations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        team_id INTEGER NOT NULL,
        invited_user_id INTEGER NOT NULL,
        invited_by_user_id INTEGER NOT NULL,
        status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        responded_at DATETIME,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (invited_user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (invited_by_user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      
      `CREATE TABLE IF NOT EXISTS games (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        start_time DATETIME NOT NULL,
        end_time DATETIME NOT NULL,
        status VARCHAR(20) DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'active', 'completed', 'cancelled')),
        created_by INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
      )`,
      
      `CREATE TABLE IF NOT EXISTS game_participations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game_id INTEGER NOT NULL,
        team_id INTEGER NOT NULL,
        joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        UNIQUE(game_id, team_id)
      )`,
      
      `CREATE TABLE IF NOT EXISTS questions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game_id INTEGER NOT NULL,
        text TEXT NOT NULL,
        max_points INTEGER NOT NULL DEFAULT 1,
        order_index INTEGER NOT NULL,
        time_limit_seconds INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
      )`,
      
      `CREATE TABLE IF NOT EXISTS correct_answers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        question_id INTEGER NOT NULL,
        answer_text TEXT NOT NULL,
        points_awarded INTEGER NOT NULL,
        is_exact_match BOOLEAN DEFAULT TRUE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
      )`,
      
      `CREATE TABLE IF NOT EXISTS team_answers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        team_id INTEGER NOT NULL,
        question_id INTEGER NOT NULL,
        answer_text TEXT NOT NULL,
        points_awarded INTEGER DEFAULT 0,
        is_reviewed BOOLEAN DEFAULT FALSE,
        reviewed_by INTEGER,
        reviewed_at DATETIME,
        submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
        FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
        UNIQUE(team_id, question_id)
      )`
    ];

    // Create indexes
    const indexes = [
      'CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)',
      'CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)',
      'CREATE INDEX IF NOT EXISTS idx_teams_captain ON teams(captain_id)',
      'CREATE INDEX IF NOT EXISTS idx_team_members_team ON team_members(team_id)',
      'CREATE INDEX IF NOT EXISTS idx_team_members_user ON team_members(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_games_status ON games(status)',
      'CREATE INDEX IF NOT EXISTS idx_games_start_time ON games(start_time)',
      'CREATE INDEX IF NOT EXISTS idx_questions_game ON questions(game_id)',
      'CREATE INDEX IF NOT EXISTS idx_questions_order ON questions(game_id, order_index)',
      'CREATE INDEX IF NOT EXISTS idx_correct_answers_question ON correct_answers(question_id)',
      'CREATE INDEX IF NOT EXISTS idx_team_answers_team ON team_answers(team_id)',
      'CREATE INDEX IF NOT EXISTS idx_team_answers_question ON team_answers(question_id)',
      'CREATE INDEX IF NOT EXISTS idx_team_answers_reviewed ON team_answers(is_reviewed)'
    ];

    // Create triggers
    const triggers = [
      `CREATE TRIGGER IF NOT EXISTS update_users_timestamp 
       AFTER UPDATE ON users
       BEGIN
           UPDATE users SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
       END;`,
      
      `CREATE TRIGGER IF NOT EXISTS update_teams_timestamp 
       AFTER UPDATE ON teams
       BEGIN
           UPDATE teams SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
       END;`,
      
      `CREATE TRIGGER IF NOT EXISTS update_games_timestamp 
       AFTER UPDATE ON games
       BEGIN
           UPDATE games SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
       END;`,
      
      `CREATE TRIGGER IF NOT EXISTS update_questions_timestamp 
       AFTER UPDATE ON questions
       BEGIN
           UPDATE questions SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
       END;`
    ];

    // Execute all statements
    for (const table of tables) {
      await database.run(table);
    }

    for (const index of indexes) {
      await database.run(index);
    }

    for (const trigger of triggers) {
      await database.run(trigger);
    }

    console.log('Database migration completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

// Run migration if this file is executed directly
if (require.main === module) {
  migrate();
}

export default migrate;