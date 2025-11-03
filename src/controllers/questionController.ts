import { Request, Response } from 'express';
import database from '../database/connection';
import { Question, CreateQuestionRequest, CreateCorrectAnswerRequest, ApiResponse } from '../types';

export class QuestionController {
  /**
   * Create a question for a game (admin only)
   */
  static async createQuestion(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);
      const { text, max_points, order_index, time_limit_seconds }: CreateQuestionRequest = req.body;

      if (isNaN(gameId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid game ID'
        });
        return;
      }

      if (!text || text.trim().length === 0) {
        res.status(400).json({
          success: false,
          error: 'Question text is required'
        });
        return;
      }

      if (!max_points || max_points <= 0) {
        res.status(400).json({
          success: false,
          error: 'Max points must be greater than 0'
        });
        return;
      }

      if (order_index === undefined || order_index < 0) {
        res.status(400).json({
          success: false,
          error: 'Order index must be 0 or greater'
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

      // Check if order index is already taken
      const existingQuestion = await database.get(
        'SELECT id FROM questions WHERE game_id = ? AND order_index = ?',
        [gameId, order_index]
      );

      if (existingQuestion) {
        res.status(409).json({
          success: false,
          error: 'A question with this order index already exists'
        });
        return;
      }

      // Create question
      const result = await database.run(
        'INSERT INTO questions (game_id, text, max_points, order_index, time_limit_seconds) VALUES (?, ?, ?, ?, ?)',
        [gameId, text.trim(), max_points, order_index, time_limit_seconds || null]
      );

      // Get created question
      const question = await database.get<Question>(
        'SELECT * FROM questions WHERE id = ?',
        [result.lastID!]
      );

      res.status(201).json({
        success: true,
        data: question,
        message: 'Question created successfully'
      });
    } catch (error) {
      console.error('Create question error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get questions for a game
   */
  static async getGameQuestions(req: Request, res: Response): Promise<void> {
    try {
      const gameId = parseInt(req.params.gameId);

      if (isNaN(gameId)) {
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

      // Get questions with correct answers
      const questions = await database.all(
        `SELECT q.*, 
                (SELECT COUNT(*) FROM correct_answers ca WHERE ca.question_id = q.id) as answer_count
         FROM questions q
         WHERE q.game_id = ?
         ORDER BY q.order_index ASC`,
        [gameId]
      );

      // Get correct answers for each question
      for (const question of questions) {
        const correctAnswers = await database.all(
          'SELECT * FROM correct_answers WHERE question_id = ? ORDER BY points_awarded DESC',
          [question.id]
        );
        question.correct_answers = correctAnswers;
      }

      res.json({
        success: true,
        data: questions
      });
    } catch (error) {
      console.error('Get game questions error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get question by ID
   */
  static async getQuestionById(req: Request, res: Response): Promise<void> {
    try {
      const questionId = parseInt(req.params.questionId);

      if (isNaN(questionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid question ID'
        });
        return;
      }

      // Get question
      const question = await database.get<Question>(
        'SELECT * FROM questions WHERE id = ?',
        [questionId]
      );

      if (!question) {
        res.status(404).json({
          success: false,
          error: 'Question not found'
        });
        return;
      }

      // Get correct answers
      const correctAnswers = await database.all(
        'SELECT * FROM correct_answers WHERE question_id = ? ORDER BY points_awarded DESC',
        [questionId]
      );

      res.json({
        success: true,
        data: {
          ...question,
          correct_answers: correctAnswers
        }
      });
    } catch (error) {
      console.error('Get question by ID error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Update question (admin only)
   */
  static async updateQuestion(req: Request, res: Response): Promise<void> {
    try {
      const questionId = parseInt(req.params.questionId);
      const { text, max_points, order_index, time_limit_seconds } = req.body;

      if (isNaN(questionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid question ID'
        });
        return;
      }

      // Check if question exists
      const question = await database.get<Question>('SELECT * FROM questions WHERE id = ?', [questionId]);
      if (!question) {
        res.status(404).json({
          success: false,
          error: 'Question not found'
        });
        return;
      }

      const updates: string[] = [];
      const params: any[] = [];

      if (text !== undefined) {
        if (!text || text.trim().length === 0) {
          res.status(400).json({
            success: false,
            error: 'Question text is required'
          });
          return;
        }

        updates.push('text = ?');
        params.push(text.trim());
      }

      if (max_points !== undefined) {
        if (max_points <= 0) {
          res.status(400).json({
            success: false,
            error: 'Max points must be greater than 0'
          });
          return;
        }

        updates.push('max_points = ?');
        params.push(max_points);
      }

      if (order_index !== undefined) {
        if (order_index < 0) {
          res.status(400).json({
            success: false,
            error: 'Order index must be 0 or greater'
          });
          return;
        }

        // Check if order index is already taken by another question
        const existingQuestion = await database.get(
          'SELECT id FROM questions WHERE game_id = ? AND order_index = ? AND id != ?',
          [question.game_id, order_index, questionId]
        );

        if (existingQuestion) {
          res.status(409).json({
            success: false,
            error: 'A question with this order index already exists'
          });
          return;
        }

        updates.push('order_index = ?');
        params.push(order_index);
      }

      if (time_limit_seconds !== undefined) {
        updates.push('time_limit_seconds = ?');
        params.push(time_limit_seconds || null);
      }

      if (updates.length === 0) {
        res.status(400).json({
          success: false,
          error: 'No fields to update'
        });
        return;
      }

      params.push(questionId);

      await database.run(
        `UPDATE questions SET ${updates.join(', ')} WHERE id = ?`,
        params
      );

      // Get updated question
      const updatedQuestion = await database.get<Question>(
        'SELECT * FROM questions WHERE id = ?',
        [questionId]
      );

      res.json({
        success: true,
        data: updatedQuestion,
        message: 'Question updated successfully'
      });
    } catch (error) {
      console.error('Update question error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Delete question (admin only)
   */
  static async deleteQuestion(req: Request, res: Response): Promise<void> {
    try {
      const questionId = parseInt(req.params.questionId);

      if (isNaN(questionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid question ID'
        });
        return;
      }

      // Check if question exists
      const question = await database.get<Question>('SELECT * FROM questions WHERE id = ?', [questionId]);
      if (!question) {
        res.status(404).json({
          success: false,
          error: 'Question not found'
        });
        return;
      }

      // Check if game is active (based on calculated status)
      const game = await database.get(
        `SELECT CASE 
                  WHEN datetime('now') < start_time THEN 'scheduled'
                  WHEN datetime('now') BETWEEN start_time AND end_time THEN 'active'
                  WHEN datetime('now') > end_time THEN 'completed'
                  ELSE 'scheduled'
                END as status
         FROM games WHERE id = ?`, 
        [question.game_id]
      );
      
      if (game?.status === 'active') {
        res.status(400).json({
          success: false,
          error: 'Cannot delete question from an active game'
        });
        return;
      }

      // Delete question (cascade will handle related records)
      await database.run('DELETE FROM questions WHERE id = ?', [questionId]);

      res.json({
        success: true,
        message: 'Question deleted successfully'
      });
    } catch (error) {
      console.error('Delete question error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Add correct answer to question (admin only)
   */
  static async addCorrectAnswer(req: Request, res: Response): Promise<void> {
    try {
      const questionId = parseInt(req.params.questionId);
      const { answer_text, points_awarded, is_exact_match }: CreateCorrectAnswerRequest = req.body;

      if (isNaN(questionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid question ID'
        });
        return;
      }

      if (!answer_text || answer_text.trim().length === 0) {
        res.status(400).json({
          success: false,
          error: 'Answer text is required'
        });
        return;
      }

      if (points_awarded === undefined || points_awarded < 0) {
        res.status(400).json({
          success: false,
          error: 'Points awarded must be 0 or greater'
        });
        return;
      }

      // Check if question exists
      const question = await database.get<Question>('SELECT * FROM questions WHERE id = ?', [questionId]);
      if (!question) {
        res.status(404).json({
          success: false,
          error: 'Question not found'
        });
        return;
      }

      // Check if points awarded exceeds max points
      if (points_awarded > question.max_points) {
        res.status(400).json({
          success: false,
          error: 'Points awarded cannot exceed maximum points for the question'
        });
        return;
      }

      // Create correct answer
      const result = await database.run(
        'INSERT INTO correct_answers (question_id, answer_text, points_awarded, is_exact_match) VALUES (?, ?, ?, ?)',
        [questionId, answer_text.trim(), points_awarded, is_exact_match || false]
      );

      // Get created answer
      const answer = await database.get(
        'SELECT * FROM correct_answers WHERE id = ?',
        [result.lastID!]
      );

      res.status(201).json({
        success: true,
        data: answer,
        message: 'Correct answer added successfully'
      });
    } catch (error) {
      console.error('Add correct answer error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Update correct answer (admin only)
   */
  static async updateCorrectAnswer(req: Request, res: Response): Promise<void> {
    try {
      const answerId = parseInt(req.params.answerId);
      const { answer_text, points_awarded, is_exact_match } = req.body;

      if (isNaN(answerId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid answer ID'
        });
        return;
      }

      // Check if answer exists
      const answer = await database.get('SELECT * FROM correct_answers WHERE id = ?', [answerId]);
      if (!answer) {
        res.status(404).json({
          success: false,
          error: 'Answer not found'
        });
        return;
      }

      const updates: string[] = [];
      const params: any[] = [];

      if (answer_text !== undefined) {
        if (!answer_text || answer_text.trim().length === 0) {
          res.status(400).json({
            success: false,
            error: 'Answer text is required'
          });
          return;
        }

        updates.push('answer_text = ?');
        params.push(answer_text.trim());
      }

      if (points_awarded !== undefined) {
        if (points_awarded < 0) {
          res.status(400).json({
            success: false,
            error: 'Points awarded must be 0 or greater'
          });
          return;
        }

        // Check if points awarded exceeds max points for the question
        const question = await database.get('SELECT max_points FROM questions WHERE id = ?', [answer.question_id]);
        if (question && points_awarded > question.max_points) {
          res.status(400).json({
            success: false,
            error: 'Points awarded cannot exceed maximum points for the question'
          });
          return;
        }

        updates.push('points_awarded = ?');
        params.push(points_awarded);
      }

      if (is_exact_match !== undefined) {
        updates.push('is_exact_match = ?');
        params.push(is_exact_match);
      }

      if (updates.length === 0) {
        res.status(400).json({
          success: false,
          error: 'No fields to update'
        });
        return;
      }

      params.push(answerId);

      await database.run(
        `UPDATE correct_answers SET ${updates.join(', ')} WHERE id = ?`,
        params
      );

      // Get updated answer
      const updatedAnswer = await database.get(
        'SELECT * FROM correct_answers WHERE id = ?',
        [answerId]
      );

      res.json({
        success: true,
        data: updatedAnswer,
        message: 'Answer updated successfully'
      });
    } catch (error) {
      console.error('Update correct answer error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Delete correct answer (admin only)
   */
  static async deleteCorrectAnswer(req: Request, res: Response): Promise<void> {
    try {
      const answerId = parseInt(req.params.answerId);

      if (isNaN(answerId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid answer ID'
        });
        return;
      }

      // Check if answer exists
      const answer = await database.get('SELECT * FROM correct_answers WHERE id = ?', [answerId]);
      if (!answer) {
        res.status(404).json({
          success: false,
          error: 'Answer not found'
        });
        return;
      }

      // Delete answer
      await database.run('DELETE FROM correct_answers WHERE id = ?', [answerId]);

      res.json({
        success: true,
        message: 'Answer deleted successfully'
      });
    } catch (error) {
      console.error('Delete correct answer error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
}
