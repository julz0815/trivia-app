import { Router } from 'express';
import { GameController } from '../controllers/gameController';
import { QuestionController } from '../controllers/questionController';
import { authenticateToken, requireAdmin } from '../middleware/auth';
import { uploadSingleImage } from '../middleware/upload';

const router = Router();

// Public routes (no authentication required)
router.get('/active', GameController.getActiveGames);

// Media file serving route (public - no auth required)
router.get('/:gameId/rounds/:roundId/questions/:questionId/media', 
  GameController.getQuestionMedia
);

// Protected routes (authentication required)
router.use(authenticateToken);

// Game routes
router.post('/', requireAdmin, GameController.createGame);
router.get('/', GameController.getAllGames);
router.get('/:id', GameController.getGameById);
router.put('/:id', requireAdmin, GameController.updateGame);
router.delete('/:id', requireAdmin, GameController.deleteGame);
router.get('/:id/participants', GameController.getGameParticipants);
router.post('/:id/join', GameController.joinGame);
router.post('/:id/leave', GameController.leaveGame);
router.post('/:id/submit', GameController.submitGameAnswers);
router.get('/:gameId/submissions/:roundId', GameController.checkRoundSubmission);

// Answer review routes (admin only)
router.get('/:gameId/answers', requireAdmin, GameController.getGameAnswers);
router.put('/:gameId/answers/:answerId', requireAdmin, GameController.updateAnswerPoints);
router.put('/:gameId/answers/round/:roundId/submission/:submissionId', requireAdmin, GameController.updateRoundPoints);
router.post('/:gameId/answers/:answerId/ai-score', requireAdmin, GameController.aiScoreAnswer);
router.post('/:gameId/answers/ai-score-all', requireAdmin, GameController.aiScoreAllAnswers);

// Leaderboard route (public - no admin required)
router.get('/:gameId/leaderboard', GameController.getGameLeaderboard);

// Rounds routes
router.get('/:gameId/rounds', GameController.getGameRounds);
router.post('/:gameId/rounds', requireAdmin, GameController.createGameRound);
router.put('/:gameId/rounds/:roundId', requireAdmin, GameController.updateGameRound);
router.delete('/:gameId/rounds/:roundId', requireAdmin, GameController.deleteGameRound);

// Question routes
router.post('/:gameId/questions', requireAdmin, QuestionController.createQuestion);
router.get('/:gameId/questions', QuestionController.getGameQuestions);
router.get('/questions/:questionId', QuestionController.getQuestionById);
router.put('/questions/:questionId', requireAdmin, QuestionController.updateQuestion);
router.delete('/questions/:questionId', requireAdmin, QuestionController.deleteQuestion);

// Correct answer routes
router.post('/questions/:questionId/answers', requireAdmin, QuestionController.addCorrectAnswer);
router.put('/answers/:answerId', requireAdmin, QuestionController.updateCorrectAnswer);
router.delete('/answers/:answerId', requireAdmin, QuestionController.deleteCorrectAnswer);

// Image upload route
router.post('/:gameId/rounds/:roundId/questions/:questionId/upload-image', 
  requireAdmin, 
  uploadSingleImage, 
  GameController.uploadQuestionImage
);

// Media upload route
router.post('/:gameId/rounds/:roundId/questions/:questionId/upload-media', 
  requireAdmin, 
  uploadSingleImage, 
  GameController.uploadQuestionMedia
);

// Background image upload route
router.post('/:gameId/upload-background', 
  requireAdmin, 
  uploadSingleImage, 
  GameController.uploadGameBackground
);

export default router;
