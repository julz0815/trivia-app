import database from './connection';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

async function seed() {
  try {
    console.log('Starting database seeding...');

    // Create admin user
    const adminPassword = await bcrypt.hash('admin123', 12);
    await database.run(
      'INSERT OR IGNORE INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)',
      ['admin', 'admin@trivia.com', adminPassword, 'admin']
    );

    // Create test user
    const userPassword = await bcrypt.hash('user123', 12);
    await database.run(
      'INSERT OR IGNORE INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)',
      ['testuser', 'user@trivia.com', userPassword, 'user']
    );

    // Create another test user
    await database.run(
      'INSERT OR IGNORE INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)',
      ['player2', 'player2@trivia.com', userPassword, 'user']
    );

    // Get user IDs
    const admin = await database.get('SELECT id FROM users WHERE username = ?', ['admin']);
    const testUser = await database.get('SELECT id FROM users WHERE username = ?', ['testuser']);
    const player2 = await database.get('SELECT id FROM users WHERE username = ?', ['player2']);

    if (admin && testUser && player2) {
      // Create test team
      await database.run(
        'INSERT OR IGNORE INTO teams (name, description, captain_id) VALUES (?, ?, ?)',
        ['Test Team', 'A test team for development', testUser.id]
      );

      const team = await database.get('SELECT id FROM teams WHERE name = ?', ['Test Team']);

      if (team) {
        // Add team members
        await database.run(
          'INSERT OR IGNORE INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)',
          [team.id, testUser.id, 'captain']
        );

        await database.run(
          'INSERT OR IGNORE INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)',
          [team.id, player2.id, 'member']
        );

        // Create a sample game
        const startTime = new Date();
        const endTime = new Date(startTime.getTime() + 2 * 60 * 60 * 1000); // 2 hours later

        await database.run(
          'INSERT OR IGNORE INTO games (title, description, start_time, end_time, created_by) VALUES (?, ?, ?, ?, ?)',
          [
            'Sample Trivia Game',
            'A sample trivia game for testing',
            startTime.toISOString(),
            endTime.toISOString(),
            admin.id
          ]
        );

        const game = await database.get('SELECT id FROM games WHERE title = ?', ['Sample Trivia Game']);

        if (game) {
          // Add team to game
          await database.run(
            'INSERT OR IGNORE INTO game_participations (game_id, team_id) VALUES (?, ?)',
            [game.id, team.id]
          );

          // Create sample questions
          const questions = [
            {
              text: 'What is the capital of France?',
              max_points: 10,
              order_index: 1,
              time_limit_seconds: 30
            },
            {
              text: 'Who wrote "Romeo and Juliet"?',
              max_points: 15,
              order_index: 2,
              time_limit_seconds: 45
            },
            {
              text: 'What is 2 + 2?',
              max_points: 5,
              order_index: 3,
              time_limit_seconds: 15
            }
          ];

          for (const question of questions) {
            await database.run(
              'INSERT OR IGNORE INTO questions (game_id, text, max_points, order_index, time_limit_seconds) VALUES (?, ?, ?, ?, ?)',
              [game.id, question.text, question.max_points, question.order_index, question.time_limit_seconds]
            );
          }

          // Get question IDs and add correct answers
          const question1 = await database.get('SELECT id FROM questions WHERE text = ?', ['What is the capital of France?']);
          const question2 = await database.get('SELECT id FROM questions WHERE text = ?', ['Who wrote "Romeo and Juliet"?']);
          const question3 = await database.get('SELECT id FROM questions WHERE text = ?', ['What is 2 + 2?']);

          if (question1) {
            await database.run(
              'INSERT OR IGNORE INTO correct_answers (question_id, answer_text, points_awarded, is_exact_match) VALUES (?, ?, ?, ?)',
              [question1.id, 'Paris', 10, true]
            );
            await database.run(
              'INSERT OR IGNORE INTO correct_answers (question_id, answer_text, points_awarded, is_exact_match) VALUES (?, ?, ?, ?)',
              [question1.id, 'paris', 8, false]
            );
          }

          if (question2) {
            await database.run(
              'INSERT OR IGNORE INTO correct_answers (question_id, answer_text, points_awarded, is_exact_match) VALUES (?, ?, ?, ?)',
              [question2.id, 'William Shakespeare', 15, true]
            );
            await database.run(
              'INSERT OR IGNORE INTO correct_answers (question_id, answer_text, points_awarded, is_exact_match) VALUES (?, ?, ?, ?)',
              [question2.id, 'Shakespeare', 12, false]
            );
          }

          if (question3) {
            await database.run(
              'INSERT OR IGNORE INTO correct_answers (question_id, answer_text, points_awarded, is_exact_match) VALUES (?, ?, ?, ?)',
              [question3.id, '4', 5, true]
            );
            await database.run(
              'INSERT OR IGNORE INTO correct_answers (question_id, answer_text, points_awarded, is_exact_match) VALUES (?, ?, ?, ?)',
              [question3.id, 'four', 5, false]
            );
          }
        }
      }
    }

    console.log('Database seeding completed successfully!');
    console.log('Created users:');
    console.log('- admin / admin123 (admin role)');
    console.log('- testuser / user123 (user role)');
    console.log('- player2 / user123 (user role)');
    console.log('Created sample team and game with questions');
    process.exit(0);
  } catch (error) {
    console.error('Seeding failed:', error);
    process.exit(1);
  }
}

// Run seeding if this file is executed directly
if (require.main === module) {
  seed();
}

export default seed;
