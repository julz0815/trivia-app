import { Request, Response } from 'express';
import database from '../database/connection';
import { AuthUtils } from '../utils/auth';
import { User, ApiResponse, PaginatedResponse } from '../types';

export class UserController {
  /**
   * Get all users for team management (accessible to all authenticated users)
   */
  static async getUsersForTeams(req: Request, res: Response): Promise<void> {
    try {
      const users = await database.all(
        'SELECT id, username, email, role, created_at FROM users ORDER BY username ASC'
      );

      res.json({
        success: true,
        data: users
      });
    } catch (error) {
      console.error('Error fetching users for teams:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get all users (admin only)
   */
  static async getAllUsers(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;
      const role = req.query.role as string;

      const offset = (page - 1) * limit;

      // Build query conditions
      let whereConditions = [];
      let params: any[] = [];

      if (search) {
        whereConditions.push('(username LIKE ? OR email LIKE ?)');
        params.push(`%${search}%`, `%${search}%`);
      }

      if (role) {
        whereConditions.push('role = ?');
        params.push(role);
      }

      const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

      // Get total count
      const countResult = await database.get<{ count: number }>(
        `SELECT COUNT(*) as count FROM users ${whereClause}`,
        params
      );
      const total = countResult?.count || 0;

      // Get users
      const users = await database.all<User>(
        `SELECT id, username, email, role, created_at, updated_at 
         FROM users ${whereClause} 
         ORDER BY created_at DESC 
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      const totalPages = Math.ceil(total / limit);

      const response: PaginatedResponse<User> = {
        success: true,
        data: users,
        pagination: {
          page,
          limit,
          total,
          total_pages: totalPages
        }
      };

      res.json(response);
    } catch (error) {
      console.error('Get all users error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get user by ID (admin only)
   */
  static async getUserById(req: Request, res: Response): Promise<void> {
    try {
      const userId = parseInt(req.params.id);

      if (isNaN(userId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid user ID'
        });
        return;
      }

      const user = await database.get<User>(
        'SELECT id, username, email, role, created_at, updated_at FROM users WHERE id = ?',
        [userId]
      );

      if (!user) {
        res.status(404).json({
          success: false,
          error: 'User not found'
        });
        return;
      }

      res.json({
        success: true,
        data: user
      });
    } catch (error) {
      console.error('Get user by ID error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Update user role (admin only)
   */
  static async updateUserRole(req: Request, res: Response): Promise<void> {
    try {
      const userId = parseInt(req.params.id);
      const { role } = req.body;

      if (isNaN(userId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid user ID'
        });
        return;
      }

      if (!role || !['user', 'admin'].includes(role)) {
        res.status(400).json({
          success: false,
          error: 'Invalid role. Must be "user" or "admin"'
        });
        return;
      }

      // Check if user exists
      const user = await database.get<User>('SELECT id FROM users WHERE id = ?', [userId]);
      if (!user) {
        res.status(404).json({
          success: false,
          error: 'User not found'
        });
        return;
      }

      // Prevent admin from changing their own role
      const currentUserId = (req as any).user.userId;
      if (currentUserId === userId) {
        res.status(400).json({
          success: false,
          error: 'Cannot change your own role'
        });
        return;
      }

      await database.run(
        'UPDATE users SET role = ? WHERE id = ?',
        [role, userId]
      );

      // Get updated user
      const updatedUser = await database.get<User>(
        'SELECT id, username, email, role, created_at, updated_at FROM users WHERE id = ?',
        [userId]
      );

      res.json({
        success: true,
        data: updatedUser,
        message: 'User role updated successfully'
      });
    } catch (error) {
      console.error('Update user role error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Create new user (admin only)
   */
  static async createUser(req: Request, res: Response): Promise<void> {
    try {
      const { username, email, password, role } = req.body;

      // Validate input
      if (!username || !email || !password) {
        res.status(400).json({
          success: false,
          error: 'Username, email, and password are required'
        });
        return;
      }

      const usernameValidation = AuthUtils.validateUsername(username);
      if (!usernameValidation.isValid) {
        res.status(400).json({
          success: false,
          error: 'Invalid username',
          details: usernameValidation.errors
        });
        return;
      }

      if (!AuthUtils.validateEmail(email)) {
        res.status(400).json({
          success: false,
          error: 'Invalid email format'
        });
        return;
      }

      const passwordValidation = AuthUtils.validatePassword(password);
      if (!passwordValidation.isValid) {
        res.status(400).json({
          success: false,
          error: 'Invalid password',
          details: passwordValidation.errors
        });
        return;
      }

      const userRole = role || 'user';
      if (!['user', 'admin'].includes(userRole)) {
        res.status(400).json({
          success: false,
          error: 'Invalid role. Must be "user" or "admin"'
        });
        return;
      }

      // Check if user already exists
      const existingUser = await database.get<User>(
        'SELECT id FROM users WHERE username = ? OR email = ?',
        [username, email]
      );

      if (existingUser) {
        res.status(409).json({
          success: false,
          error: 'Username or email already exists'
        });
        return;
      }

      // Hash password and create user
      const passwordHash = await AuthUtils.hashPassword(password);
      const result = await database.run(
        'INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)',
        [username, email, passwordHash, userRole]
      );

      // Get created user
      const newUser = await database.get<User>(
        'SELECT id, username, email, role, created_at, updated_at FROM users WHERE id = ?',
        [result.lastID]
      );

      res.status(201).json({
        success: true,
        data: newUser,
        message: 'User created successfully'
      });
    } catch (error) {
      console.error('Create user error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Update user details (admin only)
   */
  static async updateUser(req: Request, res: Response): Promise<void> {
    try {
      const userId = parseInt(req.params.id);
      const { username, email, role } = req.body;

      if (isNaN(userId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid user ID'
        });
        return;
      }

      // Check if user exists
      const existingUser = await database.get<User>('SELECT * FROM users WHERE id = ?', [userId]);
      if (!existingUser) {
        res.status(404).json({
          success: false,
          error: 'User not found'
        });
        return;
      }

      // Validate username if provided
      if (username) {
        const usernameValidation = AuthUtils.validateUsername(username);
        if (!usernameValidation.isValid) {
          res.status(400).json({
            success: false,
            error: 'Invalid username',
            details: usernameValidation.errors
          });
          return;
        }

        // Check if username is already taken by another user
        const usernameExists = await database.get<User>(
          'SELECT id FROM users WHERE username = ? AND id != ?',
          [username, userId]
        );
        if (usernameExists) {
          res.status(409).json({
            success: false,
            error: 'Username already taken'
          });
          return;
        }
      }

      // Validate email if provided
      if (email) {
        if (!AuthUtils.validateEmail(email)) {
          res.status(400).json({
            success: false,
            error: 'Invalid email format'
          });
          return;
        }

        // Check if email is already taken by another user
        const emailExists = await database.get<User>(
          'SELECT id FROM users WHERE email = ? AND id != ?',
          [email, userId]
        );
        if (emailExists) {
          res.status(409).json({
            success: false,
            error: 'Email already taken'
          });
          return;
        }
      }

      // Validate role if provided
      if (role && !['user', 'admin'].includes(role)) {
        res.status(400).json({
          success: false,
          error: 'Invalid role. Must be "user" or "admin"'
        });
        return;
      }

      // Build update query
      const updates: string[] = [];
      const params: any[] = [];

      if (username) {
        updates.push('username = ?');
        params.push(username);
      }

      if (email) {
        updates.push('email = ?');
        params.push(email);
      }

      if (role) {
        updates.push('role = ?');
        params.push(role);
      }

      if (updates.length === 0) {
        res.status(400).json({
          success: false,
          error: 'No fields to update'
        });
        return;
      }

      params.push(userId);

      await database.run(
        `UPDATE users SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        params
      );

      // Get updated user
      const updatedUser = await database.get<User>(
        'SELECT id, username, email, role, created_at, updated_at FROM users WHERE id = ?',
        [userId]
      );

      res.json({
        success: true,
        data: updatedUser,
        message: 'User updated successfully'
      });
    } catch (error) {
      console.error('Update user error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Change user password (admin only - requires current password)
   */
  static async changeUserPassword(req: Request, res: Response): Promise<void> {
    try {
      const userId = parseInt(req.params.id);
      const { current_password, new_password } = req.body;
      
      console.log('Change password request - userId:', userId);
      console.log('Change password request - body:', req.body);
      console.log('Change password request - current_password:', current_password);
      console.log('Change password request - new_password:', new_password);

      if (isNaN(userId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid user ID'
        });
        return;
      }

      if (!current_password || !new_password) {
        res.status(400).json({
          success: false,
          error: 'Current password and new password are required'
        });
        return;
      }

      // Get user with current password
      const user = await database.get<User>('SELECT * FROM users WHERE id = ?', [userId]);
      if (!user) {
        res.status(404).json({
          success: false,
          error: 'User not found'
        });
        return;
      }

      // Verify current password
      const isValidCurrentPassword = await AuthUtils.comparePassword(current_password, user.password_hash);
      if (!isValidCurrentPassword) {
        res.status(401).json({
          success: false,
          error: 'Current password is incorrect'
        });
        return;
      }

      // Validate new password
      const passwordValidation = AuthUtils.validatePassword(new_password);
      console.log('Password validation result:', passwordValidation);
      if (!passwordValidation.isValid) {
        console.log('Password validation failed:', passwordValidation.errors);
        res.status(400).json({
          success: false,
          error: 'Invalid new password',
          details: passwordValidation.errors
        });
        return;
      }

      // Hash new password and update
      const newPasswordHash = await AuthUtils.hashPassword(new_password);
      console.log('New password hash generated:', newPasswordHash);
      
      await database.run(
        'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [newPasswordHash, userId]
      );
      
      console.log('Password updated in database for user ID:', userId);

      res.json({
        success: true,
        message: 'Password changed successfully'
      });
    } catch (error) {
      console.error('Change password error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Reset user password (admin only)
   */
  static async resetUserPassword(req: Request, res: Response): Promise<void> {
    try {
      const userId = parseInt(req.params.id);
      const { new_password } = req.body;
      
      console.log('Reset password request - userId:', userId);
      console.log('Reset password request - body:', req.body);
      console.log('Reset password request - new_password:', new_password);

      if (isNaN(userId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid user ID'
        });
        return;
      }

      if (!new_password) {
        res.status(400).json({
          success: false,
          error: 'New password is required'
        });
        return;
      }

      // Validate password
      const passwordValidation = AuthUtils.validatePassword(new_password);
      if (!passwordValidation.isValid) {
        res.status(400).json({
          success: false,
          error: 'Invalid password',
          details: passwordValidation.errors
        });
        return;
      }

      // Check if user exists
      const user = await database.get<User>('SELECT id FROM users WHERE id = ?', [userId]);
      if (!user) {
        res.status(404).json({
          success: false,
          error: 'User not found'
        });
        return;
      }

      // Hash new password
      const passwordHash = await AuthUtils.hashPassword(new_password);

      await database.run(
        'UPDATE users SET password_hash = ? WHERE id = ?',
        [passwordHash, userId]
      );

      res.json({
        success: true,
        message: 'Password reset successfully'
      });
    } catch (error) {
      console.error('Reset user password error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Delete user (admin only)
   */
  static async deleteUser(req: Request, res: Response): Promise<void> {
    try {
      const userId = parseInt(req.params.id);

      if (isNaN(userId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid user ID'
        });
        return;
      }

      // Check if user exists
      const user = await database.get<User>('SELECT id FROM users WHERE id = ?', [userId]);
      if (!user) {
        res.status(404).json({
          success: false,
          error: 'User not found'
        });
        return;
      }

      // Prevent admin from deleting themselves
      const currentUserId = (req as any).user.userId;
      if (currentUserId === userId) {
        res.status(400).json({
          success: false,
          error: 'Cannot delete your own account'
        });
        return;
      }

      // Check if user is captain of any teams
      const captainTeams = await database.all(
        'SELECT id FROM teams WHERE captain_id = ?',
        [userId]
      );

      if (captainTeams.length > 0) {
        res.status(400).json({
          success: false,
          error: 'Cannot delete user who is captain of teams. Please reassign team captains first.'
        });
        return;
      }

      // Check if user has created any games
      const createdGames = await database.all(
        'SELECT id FROM games WHERE created_by = ?',
        [userId]
      );

      if (createdGames.length > 0) {
        res.status(400).json({
          success: false,
          error: 'Cannot delete user who has created games. Please reassign game ownership first.'
        });
        return;
      }

      // Delete user (cascade will handle related records)
      await database.run('DELETE FROM users WHERE id = ?', [userId]);

      res.json({
        success: true,
        message: 'User deleted successfully'
      });
    } catch (error) {
      console.error('Delete user error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get user statistics (admin only)
   */
  static async getUserStats(req: Request, res: Response): Promise<void> {
    try {
      const totalUsers = await database.get<{ count: number }>('SELECT COUNT(*) as count FROM users');
      const totalAdmins = await database.get<{ count: number }>('SELECT COUNT(*) as count FROM users WHERE role = "admin"');
      const totalRegularUsers = await database.get<{ count: number }>('SELECT COUNT(*) as count FROM users WHERE role = "user"');
      
      const recentUsers = await database.all<User>(
        'SELECT id, username, email, role, created_at FROM users ORDER BY created_at DESC LIMIT 5'
      );

      res.json({
        success: true,
        data: {
          total_users: totalUsers?.count || 0,
          total_admins: totalAdmins?.count || 0,
          total_regular_users: totalRegularUsers?.count || 0,
          recent_users: recentUsers
        }
      });
    } catch (error) {
      console.error('Get user stats error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
}
