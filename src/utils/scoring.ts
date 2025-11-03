import database from '../database/connection';
import { TeamAnswer, CorrectAnswer } from '../types';

export class ScoringUtils {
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
   * Check if answer contains key words from correct answer
   */
  static containsKeyWords(answer: string, correctAnswer: string): boolean {
    const answerWords = answer.toLowerCase().split(/\s+/);
    const correctWords = correctAnswer.toLowerCase().split(/\s+/);
    
    // Remove common words
    const commonWords = ['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by'];
    const filteredCorrectWords = correctWords.filter(word => 
      word.length > 2 && !commonWords.includes(word)
    );

    if (filteredCorrectWords.length === 0) return false;

    // Check if at least 50% of key words are present
    const matchingWords = filteredCorrectWords.filter(word => 
      answerWords.some(answerWord => 
        answerWord.includes(word) || word.includes(answerWord)
      )
    );

    return matchingWords.length / filteredCorrectWords.length >= 0.5;
  }

  /**
   * Normalize answer text for comparison
   */
  static normalizeAnswer(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s]/g, '') // Remove punctuation
      .replace(/\s+/g, ' ')    // Normalize whitespace
      .trim();
  }

  /**
   * Automatically score a team's answer
   */
  static async scoreAnswer(teamId: number, questionId: number, answerText: string): Promise<number> {
    try {
      // Get all correct answers for the question
      const correctAnswers = await database.all<CorrectAnswer>(
        'SELECT * FROM correct_answers WHERE question_id = ? ORDER BY points_awarded DESC',
        [questionId]
      );

      if (correctAnswers.length === 0) {
        return 0;
      }

      const normalizedAnswer = this.normalizeAnswer(answerText);
      let bestScore = 0;

      for (const correctAnswer of correctAnswers) {
        const normalizedCorrect = this.normalizeAnswer(correctAnswer.answer_text);
        
        // Exact match
        if (normalizedAnswer === normalizedCorrect) {
          return correctAnswer.points_awarded;
        }

        // Check for exact match if required
        if (correctAnswer.is_exact_match) {
          continue;
        }

        // Calculate similarity
        const similarity = this.calculateSimilarity(normalizedAnswer, normalizedCorrect);
        
        // If similarity is high enough, award points proportionally
        if (similarity >= 0.8) {
          const proportionalScore = Math.round(correctAnswer.points_awarded * similarity);
          bestScore = Math.max(bestScore, proportionalScore);
        }

        // Check for keyword match
        if (this.containsKeyWords(normalizedAnswer, normalizedCorrect)) {
          const keywordScore = Math.round(correctAnswer.points_awarded * 0.7);
          bestScore = Math.max(bestScore, keywordScore);
        }
      }

      return bestScore;
    } catch (error) {
      console.error('Error scoring answer:', error);
      return 0;
    }
  }

  /**
   * Submit team answer and auto-score
   */
  static async submitAnswer(teamId: number, questionId: number, answerText: string): Promise<TeamAnswer> {
    try {
      // Check if answer already exists
      const existingAnswer = await database.get<TeamAnswer>(
        'SELECT * FROM team_answers WHERE team_id = ? AND question_id = ?',
        [teamId, questionId]
      );

      if (existingAnswer) {
        throw new Error('Answer already submitted for this question');
      }

      // Auto-score the answer
      const pointsAwarded = await this.scoreAnswer(teamId, questionId, answerText);

      // Insert the answer
      const result = await database.run(
        'INSERT INTO team_answers (team_id, question_id, answer_text, points_awarded, is_reviewed) VALUES (?, ?, ?, ?, ?)',
        [teamId, questionId, answerText.trim(), pointsAwarded, pointsAwarded > 0] // Auto-review if points > 0
      );

      // Get the created answer
      const teamAnswer = await database.get<TeamAnswer>(
        'SELECT * FROM team_answers WHERE id = ?',
        [result.lastID!]
      );

      return teamAnswer!;
    } catch (error) {
      console.error('Error submitting answer:', error);
      throw error;
    }
  }

  /**
   * Recalculate scores for a question (useful when correct answers are updated)
   */
  static async recalculateQuestionScores(questionId: number): Promise<void> {
    try {
      // Get all team answers for this question
      const teamAnswers = await database.all<TeamAnswer>(
        'SELECT * FROM team_answers WHERE question_id = ?',
        [questionId]
      );

      for (const teamAnswer of teamAnswers) {
        // Only recalculate if not manually reviewed
        if (!teamAnswer.is_reviewed) {
          const newScore = await this.scoreAnswer(teamAnswer.team_id, questionId, teamAnswer.answer_text);
          
          await database.run(
            'UPDATE team_answers SET points_awarded = ? WHERE id = ?',
            [newScore, teamAnswer.id]
          );
        }
      }
    } catch (error) {
      console.error('Error recalculating question scores:', error);
      throw error;
    }
  }

  /**
   * Get team score for a game
   */
  static async getTeamGameScore(teamId: number, gameId: number): Promise<number> {
    try {
      const result = await database.get<{ total: number }>(
        `SELECT COALESCE(SUM(ta.points_awarded), 0) as total
         FROM team_answers ta
         JOIN questions q ON ta.question_id = q.id
         WHERE ta.team_id = ? AND q.game_id = ?`,
        [teamId, gameId]
      );

      return result?.total || 0;
    } catch (error) {
      console.error('Error getting team game score:', error);
      return 0;
    }
  }

  /**
   * Get leaderboard for a game
   */
  static async getGameLeaderboard(gameId: number): Promise<any[]> {
    try {
      const leaderboard = await database.all(
        `SELECT t.id as team_id, t.name as team_name,
                COALESCE(SUM(ta.points_awarded), 0) as total_points,
                COUNT(ta.id) as questions_answered,
                COUNT(CASE WHEN ta.points_awarded > 0 THEN 1 END) as questions_correct
         FROM teams t
         JOIN game_participations gp ON t.id = gp.team_id
         LEFT JOIN team_answers ta ON t.id = ta.team_id
         LEFT JOIN questions q ON ta.question_id = q.id AND q.game_id = ?
         WHERE gp.game_id = ?
         GROUP BY t.id, t.name
         ORDER BY total_points DESC, questions_correct DESC, questions_answered ASC`,
        [gameId, gameId]
      );

      return leaderboard;
    } catch (error) {
      console.error('Error getting game leaderboard:', error);
      return [];
    }
  }

  /**
   * Get question analytics
   */
  static async getQuestionAnalytics(questionId: number): Promise<any> {
    try {
      const question = await database.get(
        'SELECT * FROM questions WHERE id = ?',
        [questionId]
      );

      if (!question) {
        throw new Error('Question not found');
      }

      const analytics = await database.get(
        `SELECT 
           COUNT(DISTINCT gp.team_id) as total_teams,
           COUNT(ta.id) as teams_answered,
           COUNT(CASE WHEN ta.points_awarded > 0 THEN 1 END) as teams_correct,
           COALESCE(AVG(ta.points_awarded), 0) as average_points,
           COALESCE(MAX(ta.points_awarded), 0) as max_points_awarded
         FROM game_participations gp
         LEFT JOIN team_answers ta ON gp.team_id = ta.team_id AND ta.question_id = ?
         WHERE gp.game_id = ?`,
        [questionId, question.game_id]
      );

      return {
        question_id: questionId,
        question_text: question.text,
        max_points: question.max_points,
        ...analytics
      };
    } catch (error) {
      console.error('Error getting question analytics:', error);
      throw error;
    }
  }
}
