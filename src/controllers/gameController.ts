import { Request, Response } from 'express';
import database from '../database/connection';
import { Game, CreateGameRequest, ApiResponse, PaginatedResponse } from '../types';
import path from 'path';
import OpenAI from 'openai';

export class GameController {
  /**
   * Create a new game (admin only)
   */
  static async createGame(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user.userId;
      const { title, name, description, start_time, end_time }: CreateGameRequest = req.body;
      
      // Support both 'title' and 'name' field names for backward compatibility
      const gameTitle = title || name;

      if (!gameTitle || gameTitle.trim().length === 0) {
        res.status(400).json({
          success: false,
          error: 'Game title is required'
        });
        return;
      }

      if (gameTitle.length > 200) {
        res.status(400).json({
          success: false,
          error: 'Game title must be 200 characters or less'
        });
        return;
      }

      if (!start_time || !end_time) {
        res.status(400).json({
          success: false,
          error: 'Start time and end time are required'
        });
        return;
      }

      const startTime = new Date(start_time);
      const endTime = new Date(end_time);

      if (isNaN(startTime.getTime()) || isNaN(endTime.getTime())) {
        res.status(400).json({
          success: false,
          error: 'Invalid date format'
        });
        return;
      }

      if (startTime >= endTime) {
        res.status(400).json({
          success: false,
          error: 'End time must be after start time'
        });
        return;
      }

      // Create game (status field is deprecated, will be calculated from dates)
      const result = await database.run(
        'INSERT INTO games (title, description, start_time, end_time, created_by, status) VALUES (?, ?, ?, ?, ?, ?)',
        [gameTitle.trim(), description?.trim() || null, startTime.toISOString(), endTime.toISOString(), userId, 'scheduled']
      );

      // Get created game
      const game = await database.get<Game>(
        'SELECT * FROM games WHERE id = ?',
        [result.lastID!]
      );

      res.status(201).json({
        success: true,
        data: game,
        message: 'Game created successfully'
      });
    } catch (error) {
      console.error('Create game error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get all games
   */
  static async getAllGames(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const status = req.query.status as string;
      const search = req.query.search as string;

      const offset = (page - 1) * limit;

      let whereConditions = [];
      let params: any[] = [];

      if (status && ['scheduled', 'active', 'completed', 'cancelled'].includes(status)) {
        whereConditions.push('g.status = ?');
        params.push(status);
      }

      if (search) {
        whereConditions.push('(g.title LIKE ? OR g.description LIKE ?)');
        params.push(`%${search}%`, `%${search}%`);
      }

      const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

      // Get total count
      const countResult = await database.get<{ count: number }>(
        `SELECT COUNT(*) as count FROM games g ${whereClause}`,
        params
      );
      const total = countResult?.count || 0;

      // Get games with creator info
      const games = await database.all(
        `SELECT g.*, u.username as created_by_username,
                (SELECT COUNT(*) FROM game_participations gp WHERE gp.game_id = g.id) as participant_count,
                (SELECT COUNT(*) FROM questions q WHERE q.game_id = g.id) as question_count
         FROM games g
         JOIN users u ON g.created_by = u.id
         ${whereClause}
         ORDER BY g.start_time DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      const totalPages = Math.ceil(total / limit);

      const response: PaginatedResponse<any> = {
        success: true,
        data: games,
        pagination: {
          page,
          limit,
          total,
          total_pages: totalPages
        }
      };

      res.json(response);
    } catch (error) {
      console.error('Get all games error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get game by ID
   */
  static async getGameById(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.id);

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      // Get game with creator info and calculated status (status field is deprecated)
      const game = await database.get(
        `SELECT g.id, g.title, g.description, g.start_time, g.end_time, g.created_by, g.created_at, g.updated_at, g.background_image,
                u.username as created_by_username,
                CASE 
                  WHEN datetime('now') < g.start_time THEN 'scheduled'
                  WHEN datetime('now') BETWEEN g.start_time AND g.end_time THEN 'active'
                  WHEN datetime('now') > g.end_time THEN 'completed'
                  ELSE 'scheduled'
                END as status
         FROM games g
         JOIN users u ON g.created_by = u.id
         WHERE g.id = ?`,
        [gameId]
      );

      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found'
        });
        return;
      }

      // Get participating teams
      const participants = await database.all(
        `SELECT t.id, t.name, t.description, gp.joined_at
         FROM game_participations gp
         JOIN teams t ON gp.team_id = t.id
         WHERE gp.game_id = ?
         ORDER BY gp.joined_at ASC`,
        [gameId]
      );

      res.json({
        success: true,
        data: {
          ...game,
          participants
        }
      });
    } catch (error) {
      console.error('Get game by ID error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Update game (admin only)
   */
  static async updateGame(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.id);
      const { title, description, start_time, end_time, enable_ai_scoring, openai_api_key } = req.body;

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      // Check if game exists
      const game = await database.get<Game>('SELECT * FROM games WHERE id = ?', [gameId]);
      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found'
        });
        return;
      }

      const updates: string[] = [];
      const params: any[] = [];

      if (title !== undefined) {
        if (!title || title.trim().length === 0) {
          res.status(400).json({
            success: false,
            error: 'Game title is required'
          });
          return;
        }

        if (title.length > 200) {
          res.status(400).json({
            success: false,
            error: 'Game title must be 200 characters or less'
          });
          return;
        }

        updates.push('title = ?');
        params.push(title.trim());
      }

      if (description !== undefined) {
        updates.push('description = ?');
        params.push(description?.trim() || null);
      }

      if (start_time !== undefined) {
        const startTime = new Date(start_time);
        if (isNaN(startTime.getTime())) {
          res.status(400).json({
            success: false,
            error: 'Invalid start time format'
          });
          return;
        }

        updates.push('start_time = ?');
        params.push(startTime.toISOString());
      }

      if (end_time !== undefined) {
        const endTime = new Date(end_time);
        if (isNaN(endTime.getTime())) {
          res.status(400).json({
            success: false,
            error: 'Invalid end time format'
          });
          return;
        }

        updates.push('end_time = ?');
        params.push(endTime.toISOString());
      }

      // Status field is deprecated - status is now calculated from start_time and end_time

      if (enable_ai_scoring !== undefined) {
        updates.push('enable_ai_scoring = ?');
        params.push(enable_ai_scoring ? 1 : 0);
      }

      if (openai_api_key !== undefined) {
        updates.push('openai_api_key = ?');
        params.push(openai_api_key?.trim() || null);
      }

      if (updates.length === 0) {
        res.status(400).json({
          success: false,
          error: 'No fields to update'
        });
        return;
      }

      params.push(gameId);

      await database.run(
        `UPDATE games SET ${updates.join(', ')} WHERE id = ?`,
        params
      );

      // Get updated game
      const updatedGame = await database.get<Game>(
        'SELECT * FROM games WHERE id = ?',
        [gameId]
      );

      res.json({
        success: true,
        data: updatedGame,
        message: 'Game updated successfully'
      });
    } catch (error) {
      console.error('Update game error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Delete game (admin only)
   */
  static async deleteGame(req: Request, res: Response): Promise<void> {
    try {
      console.log('Delete game called with params:', req.params);
      const gameId = parseInt(req.params.id);
      console.log('Parsed game ID:', gameId);

      if (isNaN(gameId)) {
        console.log('Invalid game ID provided');
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      // Check if game exists
      const game = await database.get('SELECT * FROM games WHERE id = ?', [gameId]);
      
      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found'
        });
        return;
      }

      console.log(`Deleting game ${gameId}: "${game.title}"`);

      // Start transaction to ensure all deletions succeed or none do
      await database.run('BEGIN TRANSACTION');

      try {
        // Delete in proper order to respect foreign key constraints
        // 1. Delete game answers (references submissions and questions)
        const deletedAnswers = await database.run('DELETE FROM game_answers WHERE submission_id IN (SELECT id FROM game_submissions WHERE game_id = ?)', [gameId]);
        console.log(`Deleted ${deletedAnswers.changes} game answers`);

        // 2. Delete game submissions (references game, team, round, user)
        const deletedSubmissions = await database.run('DELETE FROM game_submissions WHERE game_id = ?', [gameId]);
        console.log(`Deleted ${deletedSubmissions.changes} game submissions`);

        // 3. Delete question answers (references questions)
        const deletedQuestionAnswers = await database.run('DELETE FROM question_answers WHERE question_id IN (SELECT id FROM questions WHERE game_id = ?)', [gameId]);
        console.log(`Deleted ${deletedQuestionAnswers.changes} question answers`);

        // 4. Delete questions (references game)
        const deletedQuestions = await database.run('DELETE FROM questions WHERE game_id = ?', [gameId]);
        console.log(`Deleted ${deletedQuestions.changes} questions`);

        // 5. Delete rounds (references game)
        const deletedRounds = await database.run('DELETE FROM rounds WHERE game_id = ?', [gameId]);
        console.log(`Deleted ${deletedRounds.changes} rounds`);

        // 6. Delete game participations (references game and team)
        const deletedParticipations = await database.run('DELETE FROM game_participations WHERE game_id = ?', [gameId]);
        console.log(`Deleted ${deletedParticipations.changes} game participations`);

        // 7. Finally delete the game itself
        const deletedGame = await database.run('DELETE FROM games WHERE id = ?', [gameId]);
        console.log(`Deleted game: ${deletedGame.changes} record`);

        // Commit transaction
        await database.run('COMMIT');

        res.json({
          success: true,
          message: 'Game and all related data deleted successfully',
          data: {
            gameId,
            deletedCounts: {
              answers: deletedAnswers.changes,
              submissions: deletedSubmissions.changes,
              questionAnswers: deletedQuestionAnswers.changes,
              questions: deletedQuestions.changes,
              rounds: deletedRounds.changes,
              participations: deletedParticipations.changes
            }
          }
        });

      } catch (error) {
        // Rollback transaction on any error
        await database.run('ROLLBACK');
        throw error;
      }
    } catch (error) {
      console.error('Delete game error:', error);
      console.error('Error details:', {
        message: (error as Error).message,
        stack: (error as Error).stack,
        gameId: req.params.id
      });
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: (error as Error).message
      });
    }
  }

  /**
   * Get active games (for players)
   */
  static async getActiveGames(req: Request, res: Response): Promise<void> {
    try {
      const games = await database.all(
        `SELECT g.id, g.title, g.description, g.start_time, g.end_time, g.created_by, g.created_at, g.updated_at, g.background_image,
                u.username as created_by_username,
                (SELECT COUNT(*) FROM game_participations gp WHERE gp.game_id = g.id) as participant_count,
                (SELECT COUNT(*) FROM questions q JOIN rounds r ON q.round_id = r.id WHERE r.game_id = g.id) as question_count,
                CASE 
                  WHEN datetime('now') < g.start_time THEN 'scheduled'
                  WHEN datetime('now') BETWEEN g.start_time AND g.end_time THEN 'active'
                  WHEN datetime('now') > g.end_time THEN 'completed'
                  ELSE 'scheduled'
                END as status
         FROM games g
         JOIN users u ON g.created_by = u.id
         WHERE datetime('now') >= g.start_time AND datetime('now') <= g.end_time
         ORDER BY g.start_time ASC`,
        []
      );

      res.json({
        success: true,
        data: games
      });
    } catch (error) {
      console.error('Get active games error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Join game (team captain only)
   */
  static async joinGame(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.id);
      const userId = (req as any).user.userId;
      const { team_id } = req.body;

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      if (!team_id) {
        res.status(400).json({
          success: false,
          error: 'Team ID is required'
        });
        return;
      }

      // Check if game exists and is joinable
      const game = await database.get<Game>(
        'SELECT * FROM games WHERE id = ? AND status IN ("scheduled", "active")',
        [gameId]
      );

      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found or not available for joining'
        });
        return;
      }

      // Check if user is captain of the team
      const team = await database.get(
        'SELECT * FROM teams WHERE id = ? AND captain_id = ?',
        [team_id, userId]
      );

      if (!team) {
        res.status(404).json({
          success: false,
          error: 'Team not found or you are not the captain'
        });
        return;
      }

      // Check if team is already participating
      const existingParticipation = await database.get(
        'SELECT id FROM game_participations WHERE game_id = ? AND team_id = ?',
        [gameId, team_id]
      );

      if (existingParticipation) {
        res.status(409).json({
          success: false,
          error: 'Team is already participating in this game'
        });
        return;
      }

      // Add team to game
      await database.run(
        'INSERT INTO game_participations (game_id, team_id) VALUES (?, ?)',
        [gameId, team_id]
      );

      res.json({
        success: true,
        message: 'Team joined game successfully'
      });
    } catch (error) {
      console.error('Join game error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Leave game (team captain only)
   */
  static async leaveGame(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.id);
      const userId = (req as any).user.userId;
      const { team_id } = req.body;

      console.log('Leave game request:', { gameId, userId, team_id, body: req.body });

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      if (!team_id) {
        res.status(400).json({
          success: false,
          error: 'Team ID is required'
        });
        return;
      }

      // Check if game exists
      const game = await database.get<Game>('SELECT * FROM games WHERE id = ?', [gameId]);
      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found'
        });
        return;
      }

      // Allow teams to leave games regardless of status (as per user request)

      // Check if user is captain of the team
      const team = await database.get(
        'SELECT * FROM teams WHERE id = ? AND captain_id = ?',
        [team_id, userId]
      );

      if (!team) {
        res.status(404).json({
          success: false,
          error: 'Team not found or you are not the captain'
        });
        return;
      }

      // Check if team is participating
      const participation = await database.get(
        'SELECT id FROM game_participations WHERE game_id = ? AND team_id = ?',
        [gameId, team_id]
      );

      if (!participation) {
        res.status(404).json({
          success: false,
          error: 'Team is not participating in this game'
        });
        return;
      }

      // Remove team from game
      await database.run(
        'DELETE FROM game_participations WHERE game_id = ? AND team_id = ?',
        [gameId, team_id]
      );

      res.json({
        success: true,
        message: 'Team left game successfully'
      });
    } catch (error) {
      console.error('Leave game error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get rounds for a specific game
   */
  static async getGameRounds(req: Request, res: Response): Promise<void> {
    try {
      console.log('=== getGameRounds called ===');
      const gameId = parseInt(req.params.gameId);
      const user = (req as any).user;
      const isAdmin = user && user.role === 'admin';
      
      console.log('getGameRounds - userId:', user?.userId, 'isAdmin:', isAdmin);
      console.log('getGameRounds - user role:', user?.role);

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      // Check if game exists
      const game = await database.get<Game>('SELECT * FROM games WHERE id = ?', [gameId]);
      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found'
        });
        return;
      }

      // Get rounds with their questions and answers (only enabled rounds for non-admins)
      const enabledFilter = !isAdmin ? 'AND r.enabled = 1' : '';
      const query = `
          SELECT r.*, 
                 COUNT(q.id) as question_count
          FROM rounds r
          LEFT JOIN questions q ON r.id = q.round_id
          WHERE r.game_id = ? ${enabledFilter}
          GROUP BY r.id
          ORDER BY r.order_index
      `;
      
      console.log('getGameRounds - SQL query:', query);
      console.log('getGameRounds - enabled filter:', enabledFilter);
      
      const rounds = await database.all(query, [gameId]);
      console.log('getGameRounds - returned rounds count:', rounds.length);

      // Get questions for each round
      for (const round of rounds) {
          const questions = await database.all(`
              SELECT q.id, q.round_id, q.type, q.text, q.answer, q.points, q.has_bonus, q.bonus_question, q.bonus_answer, q.bonus_points, q.image_url, q.audio_url, q.order_index, q.created_at, q.updated_at,
                     COUNT(qa.id) as answer_count
              FROM questions q
              LEFT JOIN question_answers qa ON q.id = qa.question_id
              WHERE q.round_id = ?
              GROUP BY q.id
              ORDER BY q.order_index
          `, [round.id]);

          // Handle answers based on user role
          for (const question of questions) {
              if (question.type === 'picture' || question.type === 'audio') {
                  const answerData = await database.all(`
                      SELECT answer_text, points, order_index, description FROM question_answers 
                      WHERE question_id = ? 
                      ORDER BY order_index
                  `, [question.id]);
                  
                  if (isAdmin) {
                      // For admins, include full answer data for editing
                      question.answers = answerData.map(answer => ({
                          answer_text: answer.answer_text,
                          text: answer.answer_text, // Keep both for compatibility
                          points: answer.points,
                          description: answer.description || '',
                          order_index: answer.order_index
                      }));
                  } else {
                      // For regular users, include description for display
                      console.log('Processing question', question.id, 'for non-admin user. answerData:', answerData);
                      question.answer_points = answerData.map(ap => ap.points);
                      question.answer_descriptions = answerData.map(ad => ad.description || '');
                      console.log('Question', question.id, 'after mapping - answer_descriptions:', question.answer_descriptions);
                      // Explicitly remove answer_text and text to prevent cheating
                      delete question.answers;
                  }
              } else if (question.type === 'text') {
                  if (isAdmin) {
                      // For text questions, include the answer for admins
                      const textAnswer = await database.get(`
                          SELECT answer, bonus_answer FROM questions WHERE id = ?
                      `, [question.id]);
                      
                      if (textAnswer) {
                          question.answer = textAnswer.answer;
                          question.bonus_answer = textAnswer.bonus_answer;
                      }
                  } else {
                      // For non-admin users, remove answers to prevent cheating
                      delete question.answer;
                      delete question.bonus_answer;
                  }
              }
          }

          round.questions = questions;
      }

      res.json({
          success: true,
          data: rounds
      });
    } catch (error) {
      console.error('Get game rounds error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Create a new round for a game (admin only)
   */
  static async createGameRound(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);
      const { name, description, type, questions } = req.body;

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      // Check if game exists
      const game = await database.get<Game>('SELECT * FROM games WHERE id = ?', [gameId]);
      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found'
        });
        return;
      }

      // Get the next order index for this game
      const lastRound = await database.get(`
          SELECT order_index FROM rounds 
          WHERE game_id = ? 
          ORDER BY order_index DESC 
          LIMIT 1
      `, [gameId]);
      
      const orderIndex = lastRound ? lastRound.order_index + 1 : 1;

      // Create the round
      const roundResult = await database.run(`
          INSERT INTO rounds (game_id, name, description, type, order_index, enabled)
          VALUES (?, ?, ?, ?, ?, ?)
      `, [gameId, name || 'Untitled Round', description || '', type || 'text', orderIndex, false]);

      const roundId = roundResult.lastID;

        // Create questions if provided
        const createdQuestions = [];
        if (questions && Array.isArray(questions)) {
            for (let i = 0; i < questions.length; i++) {
                const question = questions[i];
                
                const questionResult = await database.run(`
                    INSERT INTO questions (game_id, round_id, type, text, answer, points, has_bonus, bonus_question, bonus_answer, bonus_points, image_url, audio_url, media_data, order_index)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    gameId,
                    roundId,
                    question.type || type || 'text',
                    question.text || '',
                    question.answer || '',
                    question.points || 1,
                    question.has_bonus || false,
                    question.bonus_question || '',
                    question.bonus_answer || '',
                    question.bonus_points || 1,
                    question.image_url || null,
                    question.audio_url || null,
                    question.media_data || null,
                    i + 1
                ]);

              const questionId = questionResult.lastID;

              // Create answers if provided
              if (question.answers && Array.isArray(question.answers)) {
                  for (let j = 0; j < question.answers.length; j++) {
                      const answer = question.answers[j];
                      
                      await database.run(`
                          INSERT INTO question_answers (question_id, answer_text, points, order_index, description)
                          VALUES (?, ?, ?, ?, ?)
                      `, [questionId, answer.text || '', answer.points || 1, j + 1, answer.description || '']);
                  }
              }

              // Add the created question with its database ID
              createdQuestions.push({
                ...question,
                id: questionId,
                round_id: roundId
              });
          }
      }

      res.json({
          success: true,
          message: 'Round created successfully',
          data: {
              id: roundId,
              game_id: gameId,
              name: name || 'Untitled Round',
              type: type || 'text',
              order_index: orderIndex,
              enabled: false,
              questions: createdQuestions
          }
      });
    } catch (error) {
      console.error('Create game round error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Update a game round (admin only)
   */
  static async updateGameRound(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);
      const roundId = req.params.roundId;
      const { name, description, type, enabled, questions } = req.body;

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      // Check if game exists
      const game = await database.get<Game>('SELECT * FROM games WHERE id = ?', [gameId]);
      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found'
        });
        return;
      }

      // Read current round to preserve fields when not provided
      const currentRound = await database.get<any>('SELECT * FROM rounds WHERE id = ? AND game_id = ?', [roundId, gameId]);
      const newName = (name !== undefined ? name : (currentRound?.name ?? 'Untitled Round'));
      const newDescription = (description !== undefined ? description : (currentRound?.description ?? ''));
      const newType = (type !== undefined ? type : (currentRound?.type ?? 'text'));
      const newEnabled = (enabled !== undefined ? enabled : (currentRound?.enabled ?? 0));

      // Update the round (preserving existing values if not supplied)
      await database.run(`
          UPDATE rounds 
          SET name = ?, description = ?, type = ?, enabled = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND game_id = ?
      `, [newName, newDescription, newType, newEnabled, roundId, gameId]);

      // Update questions if provided (update-in-place to preserve existing answers/submissions)
      const updatedQuestions = [];
      if (questions && Array.isArray(questions)) {
          // Fetch existing questions for this round
          const existingQuestionsRows = await database.all(
            'SELECT id FROM questions WHERE round_id = ? ORDER BY order_index',
            [roundId]
          );
          const existingQuestionIds = new Set(existingQuestionsRows.map((q: any) => Number(q.id)));

          // Track ids seen in payload to remove others later
          const payloadIds: number[] = [];

          for (let i = 0; i < questions.length; i++) {
              const question = questions[i] as any;
              const orderIndex = i + 1;

              const incomingId = question.id != null ? Number(question.id) : undefined;
              if (incomingId && existingQuestionIds.has(incomingId)) {
                  // Update existing question
                  await database.run(
                    `UPDATE questions
                     SET type = ?, text = ?, answer = ?, points = ?, has_bonus = ?, bonus_question = ?, bonus_answer = ?, bonus_points = ?, image_url = ?, audio_url = ?, media_data = ?, order_index = ?, updated_at = CURRENT_TIMESTAMP
                     WHERE id = ? AND round_id = ?`,
                    [
                      question.type || type || 'text',
                      question.text || '',
                      question.answer || '',
                      question.points || 1,
                      question.has_bonus || false,
                      question.bonus_question || '',
                      question.bonus_answer || '',
                      question.bonus_points || 1,
                      question.image_url || null,
                      question.audio_url || null,
                      question.media_data || null,
                      orderIndex,
                      incomingId,
                      roundId,
                    ]
                  );

                  // Replace question_answers for media/picture rounds (safe - keeps game_answers)
                  await database.run('DELETE FROM question_answers WHERE question_id = ?', [incomingId]);
                  if (question.answers && Array.isArray(question.answers)) {
                      for (let j = 0; j < question.answers.length; j++) {
                          const ans = question.answers[j];
                          await database.run(
                            `INSERT INTO question_answers (question_id, answer_text, points, order_index, description)
                             VALUES (?, ?, ?, ?, ?)`,
                            [incomingId, ans.answer_text || ans.text || '', ans.points || 1, j + 1, ans.description || '']
                          );
                      }
                  }

                  updatedQuestions.push({ ...question, id: incomingId, round_id: roundId });
                  payloadIds.push(incomingId);
              } else {
                  // Insert new question
                  const insertRes = await database.run(
                    `INSERT INTO questions (game_id, round_id, type, text, answer, points, has_bonus, bonus_question, bonus_answer, bonus_points, image_url, audio_url, media_data, order_index)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                      gameId,
                      roundId,
                      question.type || type || 'text',
                      question.text || '',
                      question.answer || '',
                      question.points || 1,
                      question.has_bonus || false,
                      question.bonus_question || '',
                      question.bonus_answer || '',
                      question.bonus_points || 1,
                      question.image_url || null,
                      question.audio_url || null,
                      question.media_data || null,
                      orderIndex,
                    ]
                  );
                  const newQuestionId = insertRes.lastID as number;

                  if (question.answers && Array.isArray(question.answers)) {
                      for (let j = 0; j < question.answers.length; j++) {
                          const ans = question.answers[j];
                          await database.run(
                            `INSERT INTO question_answers (question_id, answer_text, points, order_index, description)
                             VALUES (?, ?, ?, ?, ?)`,
                            [newQuestionId, ans.answer_text || ans.text || '', ans.points || 1, j + 1, ans.description || '']
                          );
                      }
                  }

                  updatedQuestions.push({ ...question, id: newQuestionId, round_id: roundId });
                  payloadIds.push(newQuestionId);
              }
          }

          // Safety: do NOT delete existing questions implicitly.
          // We only update existing questions by id or insert new ones.
      }

      res.json({
          success: true,
          message: 'Round updated successfully',
          data: {
              questions: updatedQuestions
          }
      });
    } catch (error) {
      console.error('Update game round error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Delete a game round (admin only)
   */
  static async deleteGameRound(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);
      const roundId = req.params.roundId;

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      // Check if game exists
      const game = await database.get<Game>('SELECT * FROM games WHERE id = ?', [gameId]);
      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found'
        });
        return;
      }

      // Delete the round (cascade will handle questions and answers)
      await database.run('DELETE FROM rounds WHERE id = ? AND game_id = ?', [roundId, gameId]);

      res.json({
        success: true,
        message: 'Round deleted successfully'
      });
    } catch (error) {
      console.error('Delete game round error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Upload media file (audio/video) for a question (admin only)
   */
  static async uploadQuestionMedia(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);
      const roundId = parseInt(req.params.roundId);
      const questionId = parseInt(req.params.questionId);

      if (isNaN(gameId) || isNaN(roundId) || isNaN(questionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game, round, or question ID'
        });
        return;
      }

      // Check if the file was uploaded
      if (!req.file) {
        res.status(400).json({
          success: false,
          error: 'No media file provided'
        });
        return;
      }

      // Verify the question exists and belongs to the specified game and round
      const question = await database.get(`
        SELECT q.* FROM questions q
        JOIN rounds r ON q.round_id = r.id
        WHERE q.id = ? AND q.round_id = ? AND r.game_id = ?
      `, [questionId, roundId, gameId]);

      if (!question) {
        res.status(404).json({
          success: false,
          error: 'Question not found'
        });
        return;
      }

      // Read the file data
      const fs = require('fs');
      console.log('Reading file from path:', req.file.path);
      console.log('File size:', req.file.size);
      console.log('File mimetype:', req.file.mimetype);
      
      const mediaData = fs.readFileSync(req.file.path);
      const mediaType = req.file.mimetype;
      
      console.log('Media data length:', mediaData.length);

      // Update the question with the media data
      const result = await database.run(`
        UPDATE questions 
        SET media_data = ?, audio_url = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [mediaData, mediaType, questionId]);
      
      console.log('Database update result:', result);

      // Clean up the temporary file
      fs.unlinkSync(req.file.path);

      res.json({
        success: true,
        data: {
          media_type: mediaType,
          filename: req.file.filename
        },
        message: 'Media file uploaded successfully'
      });

    } catch (error) {
      console.error('Upload question media error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Upload image for a question (admin only)
   */
  static async uploadQuestionImage(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);
      const roundId = parseInt(req.params.roundId);
      const questionId = parseInt(req.params.questionId);

      if (isNaN(gameId) || isNaN(roundId) || isNaN(questionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game, round, or question ID'
        });
        return;
      }

      // Check if the file was uploaded
      if (!req.file) {
        res.status(400).json({
          success: false,
          error: 'No image file provided'
        });
        return;
      }

      // Verify the question exists and belongs to the specified game and round
      const question = await database.get(`
        SELECT q.* FROM questions q
        JOIN rounds r ON q.round_id = r.id
        WHERE q.id = ? AND q.round_id = ? AND r.game_id = ?
      `, [questionId, roundId, gameId]);

      if (!question) {
        res.status(404).json({
          success: false,
          error: 'Question not found'
        });
        return;
      }

      // Generate the URL for the uploaded image
      const imageUrl = `/uploads/${req.file.filename}`;

      // Update the question with the new image URL
      await database.run(`
        UPDATE questions 
        SET image_url = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [imageUrl, questionId]);

      res.json({
        success: true,
        data: {
          image_url: imageUrl,
          filename: req.file.filename
        },
        message: 'Image uploaded successfully'
      });

    } catch (error) {
      console.error('Upload question image error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Upload background image for a game
   */
  static async uploadGameBackground(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      if (!req.file) {
        res.status(400).json({
          success: false,
          error: 'No file uploaded'
        });
        return;
      }

      // Check if game exists
      const game = await database.get('SELECT * FROM games WHERE id = ?', [gameId]);
      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found'
        });
        return;
      }

      // Update the game with the background image URL
      const imageUrl = `/uploads/${req.file.filename}`;
      await database.run(`
        UPDATE games 
        SET background_image = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [imageUrl, gameId]);

      res.json({
        success: true,
        data: {
          image_url: imageUrl,
          filename: req.file.filename
        }
      });

    } catch (error) {
      console.error('Upload game background error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get media file for a question
   */
  static async getQuestionMedia(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);
      const roundId = parseInt(req.params.roundId);
      const questionId = parseInt(req.params.questionId);

      if (isNaN(gameId) || isNaN(roundId) || isNaN(questionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game, round, or question ID'
        });
        return;
      }

      // Get the question with media data
      const question = await database.get(`
        SELECT q.media_data, q.audio_url FROM questions q
        JOIN rounds r ON q.round_id = r.id
        WHERE q.id = ? AND q.round_id = ? AND r.game_id = ?
      `, [questionId, roundId, gameId]);

      if (!question || !question.audio_url) {
        res.status(404).json({
          success: false,
          error: 'Media file not found'
        });
        return;
      }

      // Set appropriate headers
      res.setHeader('Content-Type', question.audio_url || 'application/octet-stream');
      res.setHeader('Cache-Control', 'public, max-age=3600'); // Cache for 1 hour
      
      // Send the media data as buffer (only if media_data exists)
      if (question.media_data) {
        res.setHeader('Content-Length', question.media_data.length);
        res.send(Buffer.from(question.media_data));
      } else {
        res.status(404).json({
          success: false,
          error: 'Media file data not found'
        });
      }

    } catch (error) {
      console.error('Get question media error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Submit game answers
   */
  static async submitGameAnswers(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.id);
      const { team_id, answers, round_id } = req.body;
      const userId = (req as any).user.userId;

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      if (!team_id || !answers) {
        res.status(400).json({
          success: false,
          error: 'Team ID and answers are required'
        });
        return;
      }

      // Verify game is active
      const game = await database.get(
        `SELECT *, 
                CASE 
                  WHEN datetime('now') < start_time THEN 'scheduled'
                  WHEN datetime('now') BETWEEN start_time AND end_time THEN 'active'
                  WHEN datetime('now') > end_time THEN 'completed'
                  ELSE 'scheduled'
                END as status
         FROM games WHERE id = ?`, 
        [gameId]
      );

      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found'
        });
        return;
      }

      if (game.status !== 'active') {
        res.status(400).json({
          success: false,
          error: 'Game is not currently active'
        });
        return;
      }

      // Verify user is captain of the team
      const teamMember = await database.get(
        'SELECT role FROM team_members WHERE team_id = ? AND user_id = ?',
        [team_id, userId]
      );

      console.log('Team member check:', { team_id, userId, teamMember });

      if (!teamMember || teamMember.role !== 'captain') {
        console.log('User is not captain:', { teamMember, requiredRole: 'captain' });
        res.status(403).json({
          success: false,
          error: 'Only team captains can submit answers'
        });
        return;
      }

      // Verify team is participating in the game
      const participation = await database.get(
        'SELECT id FROM game_participations WHERE game_id = ? AND team_id = ?',
        [gameId, team_id]
      );

      if (!participation) {
        res.status(400).json({
          success: false,
          error: 'Team is not participating in this game'
        });
        return;
      }

      // Check if a submission already exists for this round
      const existingSubmission = await database.get<{ id: number }>(
        'SELECT id FROM game_submissions WHERE game_id = ? AND team_id = ? AND round_id = ?',
        [gameId, team_id, round_id]
      );

      let submissionId: number | undefined;
      if (existingSubmission) {
        // If a submission exists but has no answers (e.g., they were removed during an edit),
        // allow resubmission by reusing the existing submission id
        const answerCountRow = await database.get<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM game_answers WHERE submission_id = ?',
          [existingSubmission.id]
        );
        const answerCount = answerCountRow ? answerCountRow.cnt : 0;

        if (answerCount > 0) {
          res.status(400).json({
            success: false,
            error: 'Answers have already been submitted for this round'
          });
          return;
        } else {
          submissionId = existingSubmission.id;
        }
      }

      // Start transaction
      await database.run('BEGIN TRANSACTION');

      try {
        // Create submission record only if we are not reusing an empty one
        if (!submissionId) {
          const submissionResult = await database.run(
            'INSERT INTO game_submissions (game_id, team_id, round_id, submitted_by, submitted_at) VALUES (?, ?, ?, ?, datetime("now"))',
            [gameId, team_id, round_id, userId]
          );
          submissionId = submissionResult.lastID as number;
        }

      // Process answers
      const questionEntryCount = Object.keys(answers).length;
      
      let answersInserted = 0;
      
      for (const [questionId, answerData] of Object.entries(answers)) {
        const questionIdNum = parseInt(questionId);
        const typedAnswerData = answerData as any; // Type assertion for dynamic data
        
        // Main answer
        if (typedAnswerData.main && typedAnswerData.main.text && typedAnswerData.main.text.trim()) {
          await database.run(
            'INSERT INTO game_answers (submission_id, question_id, answer_text, points, is_bonus) VALUES (?, ?, ?, ?, ?)',
            [submissionId, questionIdNum, typedAnswerData.main.text.trim(), 0, 0] // Points will be calculated later
          );
          answersInserted++;
        }

        // Bonus answer
        if (typedAnswerData.bonus && typedAnswerData.bonus.text && typedAnswerData.bonus.text.trim()) {
          await database.run(
            'INSERT INTO game_answers (submission_id, question_id, answer_text, points, is_bonus) VALUES (?, ?, ?, ?, ?)',
            [submissionId, questionIdNum, typedAnswerData.bonus.text.trim(), 0, 1] // Points will be calculated later
          );
          answersInserted++;
        }

        // Multiple answers (for picture/media questions)
        if (typedAnswerData.answers && Array.isArray(typedAnswerData.answers)) {
          for (let i = 0; i < typedAnswerData.answers.length; i++) {
            const answer = typedAnswerData.answers[i];
            if (answer && answer.text && answer.text.trim()) {
              await database.run(
                'INSERT INTO game_answers (submission_id, question_id, answer_text, points, is_bonus, answer_index) VALUES (?, ?, ?, ?, ?, ?)',
                [submissionId, questionIdNum, answer.text.trim(), 0, 0, i] // Points will be calculated later
              );
              answersInserted++;
            }
          }
        }
      }

      // If no answers were inserted, rollback and return error
      if (answersInserted === 0) {
        console.error('No answers were inserted for submission:', submissionId);
        try {
          await database.run('ROLLBACK');
          console.log('Transaction rolled back successfully');
        } catch (rollbackError) {
          console.error('Error during rollback:', rollbackError);
          // Force delete the submission if rollback fails
          try {
            await database.run('DELETE FROM game_submissions WHERE id = ?', [submissionId]);
            console.log('Manually deleted orphaned submission:', submissionId);
          } catch (deleteError) {
            console.error('Error deleting orphaned submission:', deleteError);
          }
        }
        res.status(400).json({
          success: false,
          error: 'No valid answers provided. Please fill in at least one answer before submitting.'
        });
        return;
      }

        // Commit transaction
        await database.run('COMMIT');

        res.json({
          success: true,
          message: 'Answers submitted successfully',
          data: {
            submission_id: submissionId,
            answers_count: Object.keys(answers).length
          }
        });

      } catch (error) {
        // Rollback transaction
        await database.run('ROLLBACK');
        throw error;
      }

    } catch (error) {
      console.error('Submit game answers error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to submit answers'
      });
    }
  }

  /**
   * Check if a team has submitted answers for a specific round
   */
  static async checkRoundSubmission(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);
      const roundId = parseInt(req.params.roundId);
      const userId = (req as any).user.userId;

      if (isNaN(gameId) || isNaN(roundId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID or round ID'
        });
        return;
      }

      // Get user's team for this game
      const teamMember = await database.get(`
        SELECT tm.team_id, tm.role
        FROM team_members tm
        JOIN game_participations gp ON tm.team_id = gp.team_id
        WHERE tm.user_id = ? AND gp.game_id = ?
      `, [userId, gameId]);

      if (!teamMember) {
        res.status(404).json({
          success: false,
          error: 'User is not a member of any team participating in this game'
        });
        return;
      }

      // Check if user is a captain (required to submit/check submission status)
      if (teamMember.role !== 'captain') {
        res.status(403).json({
          success: false,
          error: 'Only team captains can check submission status'
        });
        return;
      }

      // Check if submission exists
      const submission = await database.get(
        'SELECT id FROM game_submissions WHERE game_id = ? AND team_id = ? AND round_id = ?',
        [gameId, teamMember.team_id, roundId]
      );

      res.json({
        success: true,
        data: {
          submitted: !!submission
        }
      });

    } catch (error) {
      console.error('Check round submission error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to check submission status'
      });
    }
  }

  /**
   * Get all teams participating in a game
   */
  static async getGameParticipants(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.id);

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      // Get participating teams with their details
      const participants = await database.all(`
        SELECT 
          t.id,
          t.name,
          t.description,
          t.created_at,
          u.username as captain_name,
          (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id) as member_count
        FROM game_participations gp
        JOIN teams t ON gp.team_id = t.id
        JOIN team_members tm ON t.id = tm.team_id AND tm.role = 'captain'
        JOIN users u ON tm.user_id = u.id
        WHERE gp.game_id = ?
        ORDER BY t.name ASC
      `, [gameId]);

      res.json({
        success: true,
        data: participants
      });

    } catch (error) {
      console.error('Get game participants error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve game participants'
      });
    }
  }

  /**
   * Calculate fuzzy score for an answer
   */
  static async calculateFuzzyScore(answerText: string, questionId: number, isBonus: boolean): Promise<number> {
    try {
      // Get correct answers for the question
      let correctAnswers: any[] = [];
      
      if (isBonus) {
        // For bonus questions, get from questions table
        const question = await database.get(
          'SELECT bonus_answer, bonus_points FROM questions WHERE id = ?',
          [questionId]
        );
        if (question && question.bonus_answer) {
          correctAnswers = [{
            answer_text: question.bonus_answer,
            points: question.bonus_points || 1
          }];
        }
      } else {
        // For regular questions, check question type
        const question = await database.get(
          'SELECT type, answer, points FROM questions WHERE id = ?',
          [questionId]
        );
        
        if (question) {
          if (question.type === 'text' && question.answer) {
            correctAnswers = [{
              answer_text: question.answer,
              points: question.points || 1
            }];
          } else if (question.type === 'picture' || question.type === 'audio') {
            // For picture/media questions, get from question_answers table
            correctAnswers = await database.all(
              'SELECT answer_text, points FROM question_answers WHERE question_id = ? ORDER BY order_index',
              [questionId]
            );
          }
        }
      }
      
      if (correctAnswers.length === 0) {
        return 0;
      }
      
      // For multi-answer questions (picture/media), use set-based comparison
      if (correctAnswers.length > 1) {
        return this.calculateMultiAnswerScore(answerText, correctAnswers);
      }
      
      // For single answer questions, use direct comparison
      let maxSimilarity = 0;
      let bestMatch = null;
      
      for (const correctAnswer of correctAnswers) {
        const similarity = this.calculateSimilarity(answerText, correctAnswer.answer_text);
        if (similarity > maxSimilarity) {
          maxSimilarity = similarity;
          bestMatch = correctAnswer;
        }
      }
      
      // Return points if similarity is above threshold (0.7 for exact match, 0.5 for fuzzy match)
      if (maxSimilarity >= 0.7) {
        return bestMatch.points; // Full points for close match (including missing spaces)
      } else if (maxSimilarity >= 0.5) {
        return Math.floor(bestMatch.points * 0.5); // Half points for fuzzy match
      }
      
      return 0;
    } catch (error) {
      console.error('Error calculating fuzzy score:', error);
      return 0;
    }
  }

  // Helper method for multi-answer questions (picture/media rounds)
  static calculateMultiAnswerScore(answerText: string, correctAnswers: any[]): number {
    // Split the team answer by common delimiters and normalize
    const teamAnswerComponents = this.normalizeAnswerComponents(answerText);
    
    let totalPossiblePoints = correctAnswers.reduce((sum, ca) => sum + ca.points, 0);
    let awardedPoints = 0;
    
    // For each correct answer, find the best match in team answers
    for (const correctAnswer of correctAnswers) {
      const correctComponents = this.normalizeAnswerComponents(correctAnswer.answer_text);
      
      let bestMatchScore = 0;
      
      // Check each team answer component against this correct answer
      for (const teamComponent of teamAnswerComponents) {
        for (const correctComponent of correctComponents) {
          const similarity = this.calculateSimilarity(teamComponent, correctComponent);
          if (similarity > bestMatchScore) {
            bestMatchScore = similarity;
          }
        }
      }
      
      if (bestMatchScore >= 0.7) {
        awardedPoints += correctAnswer.points; // Full points for high similarity
      } else if (bestMatchScore >= 0.5) {
        awardedPoints += Math.floor(correctAnswer.points * 0.5); // Half points for medium similarity
      }
    }
    
    return awardedPoints;
  }

  // Helper method to normalize answer components
  static normalizeAnswerComponents(answerText: string): string[] {
    if (!answerText || answerText.trim() === '') {
      return [];
    }
    
    // Split by common delimiters: comma, semicolon, newline, pipe
    const components = answerText
      .split(/[,;|\n\r]+/)
      .map(component => component.trim().toLowerCase())
      .filter(component => component.length > 0);
    
    return components;
  }

  /**
   * Calculate similarity between two strings using Levenshtein distance
   */
  static calculateSimilarity(str1: string, str2: string): number {
    const s1 = str1.toLowerCase().trim();
    const s2 = str2.toLowerCase().trim();

    if (s1 === s2) return 1.0;

    const matrix: number[][] = [];
    const len1 = s1.length;
    const len2 = s2.length;

    // Initialize matrix
    for (let i = 0; i <= len1; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= len2; j++) {
      matrix[0][j] = j;
    }

    // Fill matrix
    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,      // deletion
          matrix[i][j - 1] + 1,      // insertion
          matrix[i - 1][j - 1] + cost // substitution
        );
      }
    }

    const maxLen = Math.max(len1, len2);
    return maxLen === 0 ? 1.0 : (maxLen - matrix[len1][len2]) / maxLen;
  }

  /**
   * Get all team answers for a game (admin review)
   */
  static async getGameAnswers(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);
      const userId = (req as any).user.userId;

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      // Verify user is admin (already enforced by route middleware, but double-check)
      const user = await database.get<{ role: string }>(
        'SELECT role FROM users WHERE id = ?',
        [userId]
      );

      if (!user || user.role !== 'admin') {
        res.status(403).json({
          success: false,
          error: 'Admin access required'
        });
        return;
      }

      // Get all submissions for this game with team info and round names
      const submissions = await database.all(`
        SELECT 
          gs.id as submission_id,
          gs.team_id,
          gs.round_id,
          gs.submitted_at,
          t.name as team_name,
          u.username as submitted_by_username,
          r.name as round_name,
          r.order_index as round_order
        FROM game_submissions gs
        JOIN teams t ON gs.team_id = t.id
        JOIN users u ON gs.submitted_by = u.id
        LEFT JOIN rounds r ON gs.round_id = r.id
        WHERE gs.game_id = ?
        ORDER BY gs.submitted_at DESC
      `, [gameId]);

      // Get all answers with question context and fuzzy scoring
      const allAnswers = await database.all(`
        SELECT 
          ga.id as answer_id,
          ga.submission_id,
          ga.question_id,
          ga.answer_text,
          ga.points as awarded_points,
          ga.is_bonus,
          ga.answer_index,
          q.text as question_text,
          q.type as question_type,
          q.points as max_points,
          q.bonus_question,
          q.has_bonus,
          r.name as round_name,
          r.order_index as round_order,
          q.order_index as question_order
        FROM game_answers ga
        JOIN questions q ON ga.question_id = q.id
        JOIN rounds r ON q.round_id = r.id
        WHERE ga.submission_id IN (
          SELECT id FROM game_submissions WHERE game_id = ?
        )
        ORDER BY r.order_index, q.order_index, ga.answer_index
      `, [gameId]);


      // Apply fuzzy scoring to all answers for color coding (independent of existing points)
      for (const answer of allAnswers) {
        try {
          const suggestedPoints = await GameController.calculateFuzzyScore(answer.answer_text, answer.question_id, answer.is_bonus);
          answer.suggested_points = suggestedPoints;
          answer.is_correct = suggestedPoints > 0;
          
          // Only update awarded_points if it's currently 0 (unscored)
          if (answer.awarded_points === 0) {
            answer.awarded_points = suggestedPoints;
          }
        } catch (error) {
          console.error('Error processing answer:', answer.answer_id, error);
          answer.suggested_points = 0;
          answer.is_correct = false;
        }
      }

      // Get correct answers for comparison
      const correctAnswers = await database.all(`
        SELECT 
          q.id as question_id,
          q.type,
          q.answer as text_answer,
          q.bonus_answer,
          qa.answer_text as picture_answer,
          qa.points,
          qa.description,
          qa.order_index
        FROM questions q
        LEFT JOIN question_answers qa ON q.id = qa.question_id
        WHERE q.round_id IN (
          SELECT id FROM rounds WHERE game_id = ?
        )
        ORDER BY q.order_index, qa.order_index
      `, [gameId]);

      res.json({
        success: true,
        data: {
          submissions,
          answers: allAnswers,
          correctAnswers
        }
      });
    } catch (error) {
      console.error('Get game answers error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Update points for an answer
   */
  static async updateAnswerPoints(req: Request, res: Response): Promise<void> {
    try {
      const { answerId } = req.params;
      const { points } = req.body;
      const userId = (req as any).user.userId;

      if (points == null || typeof points !== 'number' || points < 0) {
        res.status(400).json({
          success: false,
          error: 'Invalid points value'
        });
        return;
      }

      // Verify user is admin
      const user = await database.get<{ role: string }>(
        'SELECT role FROM users WHERE id = ?',
        [userId]
      );

      if (!user || user.role !== 'admin') {
        res.status(403).json({
          success: false,
          error: 'Admin access required'
        });
        return;
      }

      // Update points
      await database.run(
        'UPDATE game_answers SET points = ? WHERE id = ?',
        [points, answerId]
      );

      res.json({
        success: true,
        message: 'Points updated successfully'
      });
    } catch (error) {
      console.error('Update answer points error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * AI-powered auto-score for a single answer
   */
  static async aiScoreAnswer(req: Request, res: Response): Promise<void> {
    try {
      const { answerId } = req.params;
      const gameId = parseInt(req.params.gameId);
      const userId = (req as any).user.userId;

      // Verify user is admin
      const user = await database.get<{ role: string }>(
        'SELECT role FROM users WHERE id = ?',
        [userId]
      );

      if (!user || user.role !== 'admin') {
        res.status(403).json({
          success: false,
          error: 'Admin access required'
        });
        return;
      }

      // Get game info to check AI settings
      const game = await database.get<{ enable_ai_scoring: boolean; openai_api_key: string }>(
        'SELECT enable_ai_scoring, openai_api_key FROM games WHERE id = ?',
        [gameId]
      );

      if (!game || !game.enable_ai_scoring || !game.openai_api_key) {
        res.status(400).json({
          success: false,
          error: 'AI scoring is not enabled for this game or API key is missing'
        });
        return;
      }

      // Get the answer with question context
      const answerData = await database.get(`
        SELECT 
          ga.id,
          ga.answer_text,
          ga.question_id,
          ga.is_bonus,
          q.text as question_text,
          q.type,
          q.points,
          q.answer as correct_answer,
          q.bonus_question,
          q.bonus_answer
        FROM game_answers ga
        JOIN questions q ON ga.question_id = q.id
        WHERE ga.id = ?
      `, [answerId]);

      if (!answerData) {
        res.status(404).json({
          success: false,
          error: 'Answer not found'
        });
        return;
      }

      // Determine correct answer
      const correctAnswer = answerData.is_bonus ? answerData.bonus_answer : answerData.correct_answer;

      if (!correctAnswer) {
        res.status(400).json({
          success: false,
          error: 'No correct answer found for this question'
        });
        return;
      }

      // Use OpenAI to score the answer
      const openai = new OpenAI({ apiKey: game.openai_api_key });
      
      const prompt = `You are a trivia quiz answer grader. Compare the following answer and determine if it's correct.

Question: "${answerData.question_text}"
Expected Answer: "${correctAnswer}"
Student Answer: "${answerData.answer_text}"
Maximum Points: ${answerData.points}

Consider the following:
- Exact matches: full points
- Minor typos or case differences: full points
- Different word order but same meaning: full points  
- Partial matches with similar words: partial points (50% of max)
- Completely wrong: 0 points

Return ONLY a JSON object with this exact structure:
{
  "score": <number between 0 and max_points>,
  "confidence": "high|medium|low",
  "reason": "<brief explanation in one sentence>"
}`;

      const completion = await openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        response_format: { type: 'json_object' }
      });

      const scoringResult = JSON.parse(completion.choices[0].message.content || '{}');
      
      // Update the answer with scored points
      await database.run(
        'UPDATE game_answers SET points = ? WHERE id = ?',
        [scoringResult.score || 0, answerId]
      );

      res.json({
        success: true,
        data: {
          answerId,
          points: scoringResult.score || 0,
          confidence: scoringResult.confidence || 'low',
          reason: scoringResult.reason || 'No reason provided'
        }
      });
    } catch (error) {
      console.error('AI score answer error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to score answer using AI'
      });
    }
  }

  /**
   * Bulk AI-score all answers for a game
   */
  static async aiScoreAllAnswers(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);
      const userId = (req as any).user.userId;

      // Verify user is admin
      const user = await database.get<{ role: string }>(
        'SELECT role FROM users WHERE id = ?',
        [userId]
      );

      if (!user || user.role !== 'admin') {
        res.status(403).json({
          success: false,
          error: 'Admin access required'
        });
        return;
      }

      // Get game settings
      const game = await database.get<{ enable_ai_scoring: boolean; openai_api_key: string }>(
        'SELECT enable_ai_scoring, openai_api_key FROM games WHERE id = ?',
        [gameId]
      );

      if (!game || !game.enable_ai_scoring || !game.openai_api_key) {
        res.status(400).json({
          success: false,
          error: 'AI scoring is not enabled for this game'
        });
        return;
      }

      // Get all unscored answers for this game
      const unscoredAnswers = await database.all(`
        SELECT 
          ga.id,
          ga.answer_text,
          ga.question_id,
          ga.is_bonus,
          q.text as question_text,
          q.type,
          q.points,
          q.answer as correct_answer,
          q.bonus_answer
        FROM game_answers ga
        JOIN questions q ON ga.question_id = q.id
        JOIN rounds r ON q.round_id = r.id
        WHERE r.game_id = ? AND ga.points = 0
      `, [gameId]);

      if (unscoredAnswers.length === 0) {
        res.json({
          success: true,
          message: 'No unscored answers found',
          scored: 0
        });
        return;
      }

      const openai = new OpenAI({ apiKey: game.openai_api_key });
      let scoredCount = 0;

      // Score each answer
      for (const answer of unscoredAnswers) {
        try {
          const correctAnswer = answer.is_bonus ? answer.bonus_answer : answer.correct_answer;

          if (!correctAnswer) continue;

          const prompt = `You are a trivia quiz answer grader. Compare the following answer and determine if it's correct.

Question: "${answer.question_text}"
Expected Answer: "${correctAnswer}"
Student Answer: "${answer.answer_text}"
Maximum Points: ${answer.points}

Consider the following:
- Exact matches: full points
- Minor typos or case differences: full points
- Different word order but same meaning: full points  
- Partial matches with similar words: partial points (50% of max)
- Completely wrong: 0 points

Return ONLY a JSON object with this exact structure:
{
  "score": <number between 0 and max_points>,
  "confidence": "high|medium|low",
  "reason": "<brief explanation in one sentence>"
}`;

          const completion = await openai.chat.completions.create({
            model: 'gpt-3.5-turbo',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.3,
            response_format: { type: 'json_object' }
          });

          const scoringResult = JSON.parse(completion.choices[0].message.content || '{}');
          
          await database.run(
            'UPDATE game_answers SET points = ? WHERE id = ?',
            [scoringResult.score || 0, answer.id]
          );

          scoredCount++;
        } catch (error) {
          console.error(`Error scoring answer ${answer.id}:`, error);
        }
      }

      res.json({
        success: true,
        message: `Successfully scored ${scoredCount} of ${unscoredAnswers.length} answers`,
        scored: scoredCount,
        total: unscoredAnswers.length
      });
    } catch (error) {
      console.error('AI score all answers error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to score answers using AI'
      });
    }
  }

  // Update all points for a round submission
  static async updateRoundPoints(req: Request, res: Response): Promise<void> {
    try {
      const { gameId, roundId, submissionId } = req.params;
      const { updates } = req.body;

      if (!updates || !Array.isArray(updates)) {
        res.status(400).json({
          success: false,
          error: 'Updates array is required'
        });
        return;
      }

      // Validate that all answers belong to this submission
      const submission = await database.get(
        'SELECT * FROM game_submissions WHERE id = ? AND game_id = ? AND round_id = ?',
        [submissionId, gameId, roundId]
      );

      if (!submission) {
        res.status(404).json({
          success: false,
          error: 'Submission not found'
        });
        return;
      }

      // Update each answer
      for (const update of updates) {
        const { answerId, points } = update;
        
        if (typeof points !== 'number' || points < 0) {
          res.status(400).json({
            success: false,
            error: `Invalid points value for answer ${answerId}`
          });
          return;
        }

        await database.run(
          'UPDATE game_answers SET points = ? WHERE id = ? AND submission_id = ?',
          [points, answerId, submissionId]
        );
      }

      res.json({
        success: true,
        message: `Updated ${updates.length} answers successfully`
      });
    } catch (error) {
      console.error('Update round points error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update round points'
      });
    }
  }

  // Get leaderboard for a game
  static async getGameLeaderboard(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      // Get game info
      const game = await database.get(
        `SELECT g.*, u.username as created_by_username 
         FROM games g 
         LEFT JOIN users u ON g.created_by = u.id 
         WHERE g.id = ?`,
        [gameId]
      );

      if (!game) {
        res.status(404).json({
          success: false,
          error: 'Game not found'
        });
        return;
      }

      // Get all participating teams
      const teams = await database.all(
        `SELECT DISTINCT t.id, t.name, t.description,
                (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id) as member_count
         FROM teams t
         INNER JOIN game_participations gp ON t.id = gp.team_id
         WHERE gp.game_id = ?
         ORDER BY t.name`,
        [gameId]
      );

      // Get all rounds for the game
      const rounds = await database.all(
        `SELECT id, name, order_index FROM rounds WHERE game_id = ? ORDER BY order_index`,
        [gameId]
      );

      // Calculate scores for each team
      const leaderboard = [];
      
      for (const team of teams) {
        let totalPoints = 0;
        const roundScores = [];

        for (const round of rounds) {
          // Get all submissions for this team and round
          const submissions = await database.all(
            `SELECT id FROM game_submissions 
             WHERE game_id = ? AND team_id = ? AND round_id = ?`,
            [gameId, team.id, round.id]
          );

          let roundPoints = 0;
          
          for (const submission of submissions) {
            // Get all answers for this submission
            const answers = await database.all(
              `SELECT points FROM game_answers WHERE submission_id = ?`,
              [submission.id]
            );
            
            // Sum up points for this submission
            const submissionPoints = answers.reduce((sum, answer) => sum + (answer.points || 0), 0);
            roundPoints += submissionPoints;
          }

          roundScores.push({
            roundId: round.id,
            roundName: round.name,
            points: roundPoints
          });

          totalPoints += roundPoints;
        }

        leaderboard.push({
          teamId: team.id,
          teamName: team.name,
          teamDescription: team.description,
          memberCount: team.member_count,
          totalPoints,
          roundScores,
          rank: 0 // Will be set after sorting
        });
      }

      // Sort by total points (descending)
      leaderboard.sort((a, b) => b.totalPoints - a.totalPoints);

      // Add rank to each team
      leaderboard.forEach((team, index) => {
        team.rank = index + 1;
      });

      res.json({
        success: true,
        data: {
          game: {
            id: game.id,
            title: game.title,
            description: game.description,
            start_time: game.start_time,
            end_time: game.end_time,
            created_by_username: game.created_by_username,
            status: (() => {
              const now = new Date();
              const startTime = new Date(game.start_time);
              const endTime = new Date(game.end_time);
              
              if (now < startTime) return 'SCHEDULED';
              if (now >= startTime && now <= endTime) return 'ACTIVE';
              if (now > endTime) return 'COMPLETED';
              return 'SCHEDULED';
            })()
          },
          rounds: rounds.map(round => ({
            id: round.id,
            name: round.name,
            order_index: round.order_index
          })),
          leaderboard,
          stats: {
            totalTeams: teams.length,
            totalRounds: rounds.length,
            totalPossiblePoints: rounds.length * 10 // Assuming 10 points per round average
          }
        }
      });
    } catch (error) {
      console.error('Get game leaderboard error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get leaderboard'
      });
    }
  }
}

