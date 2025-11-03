import { Router } from 'express';
import { UserController } from '../controllers/userController';
import { authenticateToken, requireAdmin } from '../middleware/auth';

const router = Router();

// All routes require authentication and admin access
router.use(authenticateToken);
router.use(requireAdmin);

// User management routes
router.get('/', UserController.getAllUsers);
router.get('/stats', UserController.getUserStats);
router.get('/:id', UserController.getUserById);
router.post('/', UserController.createUser);
router.put('/:id', UserController.updateUser);
router.put('/:id/role', UserController.updateUserRole);
router.put('/:id/change-password', UserController.changeUserPassword);
router.put('/:id/reset-password', UserController.resetUserPassword);
router.delete('/:id', UserController.deleteUser);

export default router;
