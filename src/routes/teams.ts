import { Router } from 'express';
import { TeamController } from '../controllers/teamController';
import { TeamInvitationController } from '../controllers/teamInvitationController';
import { UserController } from '../controllers/userController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// Team routes
router.post('/', TeamController.createTeam);
router.get('/', TeamController.getAllTeams);
router.get('/eligible-captains', TeamController.getEligibleCaptains);
router.get('/eligible-members', TeamController.getEligibleMembers);
router.get('/my-teams', TeamController.getUserTeams);
router.get('/users', UserController.getUsersForTeams);
router.get('/:id', TeamController.getTeamById);
router.put('/:id', TeamController.updateTeam);
router.delete('/:id/leave', TeamController.leaveTeam);
router.delete('/:id', TeamController.deleteTeam);

// Team member management routes
router.get('/:id/members', TeamController.getTeamMembers);
router.post('/:id/members', TeamController.addTeamMember);
router.delete('/:id/members/:userId', TeamController.removeTeamMember);

// Team invitation routes
router.post('/:teamId/invite', TeamInvitationController.sendInvitation);
router.get('/:teamId/invitations', TeamInvitationController.getTeamInvitations);
router.get('/invitations/my', TeamInvitationController.getUserInvitations);
router.put('/invitations/:invitationId/respond', TeamInvitationController.respondToInvitation);
router.delete('/invitations/:invitationId', TeamInvitationController.cancelInvitation);

export default router;
