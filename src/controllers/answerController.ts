import { Request, Response } from 'express';
import database from '../database/connection';
import { ScoringUtils } from '../utils/scoring';
import { SubmitAnswerRequest, ReviewAnswerRequest, TeamAnswer, ApiResponse } from '../types';

export class AnswerController {
  /**
   * Submit answer for a question
   */
  static async submitAnswer(req: Request, res: Response): Promise<void> {
    try {
      const questionId = parseInt(req.params.questionId);
      const userId = (req as any).user.userId;
      const { answer_text }: SubmitAnswerRequest = req.body;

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

      // Get question and game info with calculated status
      const question = await database.get(
        `SELECT q.*, g.start_time, g.end_time,
                CASE 
                  WHEN datetime('now') < g.start_time THEN 'scheduled'
                  WHEN datetime('now') BETWEEN g.start_time AND g.end_time THEN 'active'
                  WHEN datetime('now') > g.end_time THEN 'completed'
                  ELSE 'scheduled'
                END as game_status
         FROM questions q
         JOIN games g ON q.game_id = g.id
         WHERE q.id = ?`,
        [questionId]
      );

      if (!question) {
        res.status(404).json({
          success: false,
          error: 'Question not found'
        });
        return;
      }

      // Check if game is active (based on calculated status)
      if (question.game_status !== 'active') {
        res.status(400).json({
          success: false,
          error: 'Game is not currently active'
        });
        return;
      }

      // Check if game is within time limits
      const now = new Date();
      const startTime = new Date(question.start_time);
      const endTime = new Date(question.end_time);

      if (now < startTime || now > endTime) {
        res.status(400).json({
          success: false,
          error: 'Game is not currently accepting answers'
        });
        return;
      }

      // Get user's team for this game
      const team = await database.get(
        `SELECT t.id, t.name
         FROM teams t
         JOIN team_members tm ON t.id = tm.team_id
         JOIN game_participations gp ON t.id = gp.team_id
         WHERE tm.user_id = ? AND gp.game_id = ?`,
        [userId, question.game_id]
      );

      if (!team) {
        res.status(404).json({
          success: false,
          error: 'You are not a member of any team participating in this game'
        });
        return;
      }

      // Check if answer already exists
      const existingAnswer = await database.get<TeamAnswer>(
        'SELECT * FROM team_answers WHERE team_id = ? AND question_id = ?',
        [team.id, questionId]
      );

      if (existingAnswer) {
        res.status(409).json({
          success: false,
          error: 'Answer already submitted for this question'
        });
        return;
      }

      // Submit and auto-score the answer
      const teamAnswer = await ScoringUtils.submitAnswer(team.id, questionId, answer_text);

      res.status(201).json({
        success: true,
        data: teamAnswer,
        message: 'Answer submitted successfully'
      });
    } catch (error) {
      console.error('Submit answer error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * Get team's answer for a question
   */
  static async getTeamAnswer(req: Request, res: Response): Promise<void> {
    try {
      const questionId = parseInt(req.params.questionId);
      const userId = (req as any).user.userId;

      if (isNaN(questionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid question ID'
        });
        return;
      }

      // Get question and game info
      const question = await database.get(
        `SELECT q.*, g.id as game_id
         FROM questions q
         JOIN games g ON q.game_id = g.id
         WHERE q.id = ?`,
        [questionId]
      );

      if (!question) {
        res.status(404).json({
          success: false,
          error: 'Question not found'
        });
        return;
      }

      // Get user's team for this game
      const team = await database.get(
        `SELECT t.id, t.name
         FROM teams t
         JOIN team_members tm ON t.id = tm.team_id
         JOIN game_participations gp ON t.id = gp.team_id
         WHERE tm.user_id = ? AND gp.game_id = ?`,
        [userId, question.game_id]
      );

      if (!team) {
        res.status(404).json({
          success: false,
          error: 'You are not a member of any team participating in this game'
        });
        return;
      }

      // Get team's answer
      const teamAnswer = await database.get<TeamAnswer>(
        'SELECT * FROM team_answers WHERE team_id = ? AND question_id = ?',
        [team.id, questionId]
      );

      res.json({
        success: true,
        data: teamAnswer || null
      });
    } catch (error) {
      console.error('Get team answer error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get all answers for a question (admin only)
   */
  static async getQuestionAnswers(req: Request, res: Response): Promise<void> {
    try {
      const questionId = parseInt(req.params.questionId);

      if (isNaN(questionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid question ID'
        });
        return;
      }

      // Get all team answers for this question
      const answers = await database.all(
        `SELECT ta.*, t.name as team_name, u.username as reviewed_by_username
         FROM team_answers ta
         JOIN teams t ON ta.team_id = t.id
         LEFT JOIN users u ON ta.reviewed_by = u.id
         WHERE ta.question_id = ?
         ORDER BY ta.submitted_at ASC`,
        [questionId]
      );

      res.json({
        success: true,
        data: answers
      });
    } catch (error) {
      console.error('Get question answers error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Review and adjust answer score (admin only)
   */
  static async reviewAnswer(req: Request, res: Response): Promise<void> {
    try {
      const answerId = parseInt(req.params.answerId);
      const userId = (req as any).user.userId;
      const { points_awarded }: ReviewAnswerRequest = req.body;

      if (isNaN(answerId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid answer ID'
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

      // Check if answer exists
      const answer = await database.get<TeamAnswer>(
        'SELECT * FROM team_answers WHERE id = ?',
        [answerId]
      );

      if (!answer) {
        res.status(404).json({
          success: false,
          error: 'Answer not found'
        });
        return;
      }

      // Get question to check max points
      const question = await database.get(
        'SELECT max_points FROM questions WHERE id = ?',
        [answer.question_id]
      );

      if (question && points_awarded > question.max_points) {
        res.status(400).json({
          success: false,
          error: 'Points awarded cannot exceed maximum points for the question'
        });
        return;
      }

      // Update answer
      await database.run(
        'UPDATE team_answers SET points_awarded = ?, is_reviewed = TRUE, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?',
        [points_awarded, userId, answerId]
      );

      // Get updated answer
      const updatedAnswer = await database.get<TeamAnswer>(
        'SELECT * FROM team_answers WHERE id = ?',
        [answerId]
      );

      res.json({
        success: true,
        data: updatedAnswer,
        message: 'Answer reviewed successfully'
      });
    } catch (error) {
      console.error('Review answer error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get game leaderboard
   */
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

      const leaderboard = await ScoringUtils.getGameLeaderboard(gameId);

      res.json({
        success: true,
        data: leaderboard
      });
    } catch (error) {
      console.error('Get game leaderboard error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get question analytics (admin only)
   */
  static async getQuestionAnalytics(req: Request, res: Response): Promise<void> {
    try {
      const questionId = parseInt(req.params.questionId);

      if (isNaN(questionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid question ID'
        });
        return;
      }

      const analytics = await ScoringUtils.getQuestionAnalytics(questionId);

      res.json({
        success: true,
        data: analytics
      });
    } catch (error) {
      console.error('Get question analytics error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Recalculate scores for a question (admin only)
   */
  static async recalculateQuestionScores(req: Request, res: Response): Promise<void> {
    try {
      const questionId = parseInt(req.params.questionId);

      if (isNaN(questionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid question ID'
        });
        return;
      }

      await ScoringUtils.recalculateQuestionScores(questionId);

      res.json({
        success: true,
        message: 'Question scores recalculated successfully'
      });
    } catch (error) {
      console.error('Recalculate question scores error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get team's game answers
   */
  static async getTeamGameAnswers(req: Request, res: Response): Promise<void> {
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

      // Get user's team for this game
      const team = await database.get(
        `SELECT t.id, t.name
         FROM teams t
         JOIN team_members tm ON t.id = tm.team_id
         JOIN game_participations gp ON t.id = gp.team_id
         WHERE tm.user_id = ? AND gp.game_id = ?`,
        [userId, gameId]
      );

      if (!team) {
        res.status(404).json({
          success: false,
          error: 'You are not a member of any team participating in this game'
        });
        return;
      }

      // Get team's answers for all questions in the game
      const answers = await database.all(
        `SELECT ta.*, q.text as question_text, q.order_index, q.max_points
         FROM team_answers ta
         JOIN questions q ON ta.question_id = q.id
         WHERE ta.team_id = ? AND q.game_id = ?
         ORDER BY q.order_index ASC`,
        [team.id, gameId]
      );

      res.json({
        success: true,
        data: answers
      });
    } catch (error) {
      console.error('Get team game answers error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
}
