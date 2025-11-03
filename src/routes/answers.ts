import { Router } from 'express';
import { AnswerController } from '../controllers/answerController';
import { authenticateToken, requireAdmin } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// Answer submission routes (players)
router.post('/questions/:questionId/submit', AnswerController.submitAnswer);
router.get('/questions/:questionId/team-answer', AnswerController.getTeamAnswer);
router.get('/games/:gameId/team-answers', AnswerController.getTeamGameAnswers);
router.get('/games/:gameId/leaderboard', AnswerController.getGameLeaderboard);

// Admin routes
router.get('/questions/:questionId/all', requireAdmin, AnswerController.getQuestionAnswers);
router.put('/:answerId/review', requireAdmin, AnswerController.reviewAnswer);
router.get('/questions/:questionId/analytics', requireAdmin, AnswerController.getQuestionAnalytics);
router.post('/questions/:questionId/recalculate', requireAdmin, AnswerController.recalculateQuestionScores);

export default router;
