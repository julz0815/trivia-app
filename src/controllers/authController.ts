import { Request, Response } from 'express';
import database from '../database/connection';
import { AuthUtils } from '../utils/auth';
import { CreateUserRequest, LoginRequest, UpdateUserRequest, User, ApiResponse } from '../types';

export class AuthController {
  /**
   * Register a new user
   */
  static async register(req: Request, res: Response): Promise<void> {
    try {
      const { username, email, password }: CreateUserRequest = req.body;

      // Validate input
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
        [username, email, passwordHash, 'user']
      );

      // Generate token
      const token = AuthUtils.generateToken({
        userId: result.lastID!,
        username,
        role: 'user'
      });

      res.status(201).json({
        success: true,
        data: {
          token,
          user: {
            id: result.lastID,
            username,
            email,
            role: 'user'
          }
        },
        message: 'User registered successfully'
      });
    } catch (error) {
      console.error('Registration error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Login user
   */
  static async login(req: Request, res: Response): Promise<void> {
    try {
      const { username, password }: LoginRequest = req.body;

      if (!username || !password) {
        res.status(400).json({
          success: false,
          error: 'Username and password are required'
        });
        return;
      }

      // Find user by username or email
      const user = await database.get<User>(
        'SELECT * FROM users WHERE username = ? OR email = ?',
        [username, username]
      );

      if (!user) {
        res.status(401).json({
          success: false,
          error: 'Invalid credentials'
        });
        return;
      }

      // Verify password
      console.log('Login attempt for user:', username);
      console.log('User found:', user.username, user.email);
      console.log('Password hash in DB:', user.password_hash);
      console.log('Password being verified:', password);
      
      const isValidPassword = await AuthUtils.comparePassword(password, user.password_hash);
      console.log('Password verification result:', isValidPassword);
      
      if (!isValidPassword) {
        res.status(401).json({
          success: false,
          error: 'Invalid credentials'
        });
        return;
      }

      // Generate token
      const token = AuthUtils.generateToken({
        userId: user.id,
        username: user.username,
        role: user.role
      });

      res.json({
        success: true,
        data: {
          token,
          user: {
            id: user.id,
            username: user.username,
            email: user.email
          }
        },
        message: 'Login successful'
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get current user profile
   */
  static async getProfile(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user.userId;

      const user = await database.get<User>(
        'SELECT id, username, email, created_at, updated_at FROM users WHERE id = ?',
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
        data: {
          id: user.id,
          username: user.username,
          email: user.email,
          created_at: user.created_at,
          updated_at: user.updated_at
        }
      });
    } catch (error) {
      console.error('Get profile error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Update user profile
   */
  static async updateProfile(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user.userId;
      const { username, email, current_password, new_password }: UpdateUserRequest = req.body;

      // Get current user
      const currentUser = await database.get<User>('SELECT * FROM users WHERE id = ?', [userId]);
      if (!currentUser) {
        res.status(404).json({
          success: false,
          error: 'User not found'
        });
        return;
      }

      // Validate current password if changing password
      if (new_password) {
        if (!current_password) {
          res.status(400).json({
            success: false,
            error: 'Current password is required to change password'
          });
          return;
        }

        const isValidPassword = await AuthUtils.comparePassword(current_password, currentUser.password_hash);
        if (!isValidPassword) {
          res.status(401).json({
            success: false,
            error: 'Current password is incorrect'
          });
          return;
        }

        const passwordValidation = AuthUtils.validatePassword(new_password);
        if (!passwordValidation.isValid) {
          res.status(400).json({
            success: false,
            error: 'Invalid new password',
            details: passwordValidation.errors
          });
          return;
        }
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

        // Check if username is already taken
        const existingUser = await database.get<User>(
          'SELECT id FROM users WHERE username = ? AND id != ?',
          [username, userId]
        );

        if (existingUser) {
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

        // Check if email is already taken
        const existingUser = await database.get<User>(
          'SELECT id FROM users WHERE email = ? AND id != ?',
          [email, userId]
        );

        if (existingUser) {
          res.status(409).json({
            success: false,
            error: 'Email already taken'
          });
          return;
        }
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

      if (new_password) {
        const passwordHash = await AuthUtils.hashPassword(new_password);
        updates.push('password_hash = ?');
        params.push(passwordHash);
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
        `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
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
        message: 'Profile updated successfully'
      });
    } catch (error) {
      console.error('Update profile error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Verify token endpoint
   */
  static async verifyToken(req: Request, res: Response): Promise<void> {
    try {
      const user = (req as any).user;
      res.json({
        success: true,
        data: {
          valid: true,
          user: {
            id: user.userId,
            username: user.username,
            role: user.role
          }
        }
      });
    } catch (error) {
      console.error('Verify token error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
}
