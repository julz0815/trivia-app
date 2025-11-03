import { Request, Response } from 'express';
import database from '../database/connection';
import { Team, TeamMember, TeamInvitation, CreateTeamRequest, ApiResponse, PaginatedResponse } from '../types';

export class TeamController {
  /**
   * Create a new team
   */
  static async createTeam(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user.userId;
      const { name, description, captain_id }: CreateTeamRequest & { captain_id?: number } = req.body;

      if (!name || name.trim().length === 0) {
        res.status(400).json({
          success: false,
          error: 'Team name is required'
        });
        return;
      }

      if (name.length > 100) {
        res.status(400).json({
          success: false,
          error: 'Team name must be 100 characters or less'
        });
        return;
      }

      // Check if team name already exists
      const existingTeam = await database.get<Team>(
        'SELECT id FROM teams WHERE name = ?',
        [name.trim()]
      );

      if (existingTeam) {
        res.status(409).json({
          success: false,
          error: 'Team name already exists'
        });
        return;
      }

      // Use provided captain_id or default to current user
      const teamCaptainId = captain_id || userId;

      // Check if captain is already a captain of another team
      const existingCaptain = await database.get<Team>(
        'SELECT id FROM teams WHERE captain_id = ?',
        [teamCaptainId]
      );

      if (existingCaptain) {
        res.status(400).json({
          success: false,
          error: 'Selected captain is already a captain of another team'
        });
        return;
      }

      // Create team
      const result = await database.run(
        'INSERT INTO teams (name, description, captain_id) VALUES (?, ?, ?)',
        [name.trim(), description?.trim() || null, teamCaptainId]
      );

      // Add captain as team member
      await database.run(
        'INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)',
        [result.lastID!, teamCaptainId, 'captain']
      );

      // Get created team
      const team = await database.get<Team>(
        'SELECT * FROM teams WHERE id = ?',
        [result.lastID!]
      );

      res.status(201).json({
        success: true,
        data: team,
        message: 'Team created successfully'
      });
    } catch (error) {
      console.error('Create team error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get eligible users for team captain (not already captains)
   */
  static async getEligibleCaptains(req: Request, res: Response): Promise<void> {
    try {
      const eligibleUsers = await database.all(
        `SELECT u.id, u.username, u.email 
         FROM users u 
         LEFT JOIN teams t ON u.id = t.captain_id 
         WHERE t.captain_id IS NULL
         ORDER BY u.username ASC`
      );

      res.json({
        success: true,
        data: eligibleUsers
      });
    } catch (error) {
      console.error('Error fetching eligible captains:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get eligible users for team membership (not in any team)
   */
  static async getEligibleMembers(req: Request, res: Response): Promise<void> {
    try {
      const eligibleUsers = await database.all(
        `SELECT u.id, u.username, u.email 
         FROM users u 
         LEFT JOIN team_members tm ON u.id = tm.user_id 
         WHERE tm.user_id IS NULL
         ORDER BY u.username ASC`
      );

      res.json({
        success: true,
        data: eligibleUsers
      });
    } catch (error) {
      console.error('Error fetching eligible members:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get all teams
   */
  static async getAllTeams(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      const offset = (page - 1) * limit;

      let whereClause = '';
      let params: any[] = [];

      if (search) {
        whereClause = 'WHERE t.name LIKE ? OR t.description LIKE ?';
        params = [`%${search}%`, `%${search}%`];
      }

      // Get total count
      const countResult = await database.get<{ count: number }>(
        `SELECT COUNT(*) as count FROM teams t ${whereClause}`,
        params
      );
      const total = countResult?.count || 0;

      // Get teams with captain info
      const teams = await database.all(
        `SELECT t.*, u.username as captain_username, u.email as captain_email,
                (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id) as member_count
         FROM teams t
         JOIN users u ON t.captain_id = u.id
         ${whereClause}
         ORDER BY t.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      // Get members for each team
      for (const team of teams) {
        const members = await database.all(
          `SELECT tm.*, u.username, u.email
           FROM team_members tm
           JOIN users u ON tm.user_id = u.id
           WHERE tm.team_id = ?
           ORDER BY tm.role DESC, tm.joined_at ASC`,
          [team.id]
        );
        team.members = members;
      }

      const totalPages = Math.ceil(total / limit);

      const response: PaginatedResponse<any> = {
        success: true,
        data: teams,
        pagination: {
          page,
          limit,
          total,
          total_pages: totalPages
        }
      };

      res.json(response);
    } catch (error) {
      console.error('Get all teams error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get team by ID
   */
  static async getTeamById(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id);

      if (isNaN(teamId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid team ID'
        });
        return;
      }

      // Get team with captain info
      const team = await database.get(
        `SELECT t.*, u.username as captain_username, u.email as captain_email
         FROM teams t
         JOIN users u ON t.captain_id = u.id
         WHERE t.id = ?`,
        [teamId]
      );

      if (!team) {
        res.status(404).json({
          success: false,
          error: 'Team not found'
        });
        return;
      }

      // Get team members
      const members = await database.all(
        `SELECT tm.*, u.username, u.email
         FROM team_members tm
         JOIN users u ON tm.user_id = u.id
         WHERE tm.team_id = ?
         ORDER BY tm.role DESC, tm.joined_at ASC`,
        [teamId]
      );

      res.json({
        success: true,
        data: {
          ...team,
          members
        }
      });
    } catch (error) {
      console.error('Get team by ID error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Update team (captain only)
   */
  static async updateTeam(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id);
      const userId = (req as any).user.userId;
      const { name, description, captain_id } = req.body;

      if (isNaN(teamId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid team ID'
        });
        return;
      }

      // Check if team exists
      const team = await database.get<Team>(
        'SELECT * FROM teams WHERE id = ?',
        [teamId]
      );

      if (!team) {
        res.status(404).json({
          success: false,
          error: 'Team not found'
        });
        return;
      }

      // Check if user is captain or admin
      const user = await database.get(
        'SELECT role FROM users WHERE id = ?',
        [userId]
      );

      if (team.captain_id !== userId && user?.role !== 'admin') {
        res.status(403).json({
          success: false,
          error: 'Only the team captain or admin can update this team'
        });
        return;
      }

      const updates: string[] = [];
      const params: any[] = [];

      if (name !== undefined) {
        if (!name || name.trim().length === 0) {
          res.status(400).json({
            success: false,
            error: 'Team name is required'
          });
          return;
        }

        if (name.length > 100) {
          res.status(400).json({
            success: false,
            error: 'Team name must be 100 characters or less'
          });
          return;
        }

        // Check if name is already taken by another team
        const existingTeam = await database.get<Team>(
          'SELECT id FROM teams WHERE name = ? AND id != ?',
          [name.trim(), teamId]
        );

        if (existingTeam) {
          res.status(409).json({
            success: false,
            error: 'Team name already exists'
          });
          return;
        }

        updates.push('name = ?');
        params.push(name.trim());
      }

      if (description !== undefined) {
        updates.push('description = ?');
        params.push(description?.trim() || null);
      }

      if (captain_id !== undefined) {
        // Validate that the new captain is a member of the team
        const member = await database.get(
          'SELECT * FROM team_members WHERE team_id = ? AND user_id = ?',
          [teamId, captain_id]
        );

        if (!member) {
          res.status(400).json({
            success: false,
            error: 'New captain must be a member of the team'
          });
          return;
        }

        updates.push('captain_id = ?');
        params.push(captain_id);
      }

      if (updates.length === 0) {
        res.status(400).json({
          success: false,
          error: 'No fields to update'
        });
        return;
      }

      params.push(teamId);

      // Handle captain change if needed
      if (captain_id !== undefined && captain_id !== team.captain_id) {
        // Update old captain to member
        await database.run(
          'UPDATE team_members SET role = ? WHERE team_id = ? AND user_id = ?',
          ['member', teamId, team.captain_id]
        );

        // Update new captain role
        await database.run(
          'UPDATE team_members SET role = ? WHERE team_id = ? AND user_id = ?',
          ['captain', teamId, captain_id]
        );
      }

      await database.run(
        `UPDATE teams SET ${updates.join(', ')} WHERE id = ?`,
        params
      );

      // Get updated team
      const updatedTeam = await database.get<Team>(
        'SELECT * FROM teams WHERE id = ?',
        [teamId]
      );

      res.json({
        success: true,
        data: updatedTeam,
        message: 'Team updated successfully'
      });
    } catch (error) {
      console.error('Update team error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Delete team (captain only)
   */
  static async deleteTeam(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id);
      const userId = (req as any).user.userId;

      if (isNaN(teamId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid team ID'
        });
        return;
      }

      // Check if team exists
      const team = await database.get<Team>(
        'SELECT * FROM teams WHERE id = ?',
        [teamId]
      );

      if (!team) {
        res.status(404).json({
          success: false,
          error: 'Team not found'
        });
        return;
      }

      // Check if user is captain or admin
      const user = await database.get(
        'SELECT role FROM users WHERE id = ?',
        [userId]
      );

      if (team.captain_id !== userId && user?.role !== 'admin') {
        res.status(403).json({
          success: false,
          error: 'Only the team captain or admin can delete this team'
        });
        return;
      }

      // Check if team is participating in any active games
      const activeGames = await database.all(
        'SELECT g.id, g.title FROM games g JOIN game_participations gp ON g.id = gp.game_id WHERE gp.team_id = ? AND g.status IN ("scheduled", "active")',
        [teamId]
      );

      if (activeGames.length > 0) {
        res.status(400).json({
          success: false,
          error: 'Cannot delete team that is participating in active or scheduled games'
        });
        return;
      }

      // Delete team (cascade will handle related records)
      await database.run('DELETE FROM teams WHERE id = ?', [teamId]);

      res.json({
        success: true,
        message: 'Team deleted successfully'
      });
    } catch (error) {
      console.error('Delete team error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Leave team
   */
  static async leaveTeam(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id);
      const userId = (req as any).user.userId;

      if (isNaN(teamId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid team ID'
        });
        return;
      }

      // Check if user is a member of the team
      const membership = await database.get<TeamMember>(
        'SELECT * FROM team_members WHERE team_id = ? AND user_id = ?',
        [teamId, userId]
      );

      if (!membership) {
        res.status(404).json({
          success: false,
          error: 'You are not a member of this team'
        });
        return;
      }

      // Check if user is the captain
      if (membership.role === 'captain') {
        res.status(400).json({
          success: false,
          error: 'Captain cannot leave the team. Please transfer captaincy or delete the team.'
        });
        return;
      }

      // Note: Users can always leave teams, regardless of game participation
      // This allows for flexibility in team management

      // Remove user from team
      await database.run(
        'DELETE FROM team_members WHERE team_id = ? AND user_id = ?',
        [teamId, userId]
      );

      res.json({
        success: true,
        message: 'Left team successfully'
      });
    } catch (error) {
      console.error('Leave team error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get user's teams
   */
  static async getUserTeams(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user.userId;

      const teams = await database.all(
        `SELECT t.*, tm.role, tm.joined_at,
                (SELECT COUNT(*) FROM team_members tm2 WHERE tm2.team_id = t.id) as member_count
         FROM teams t
         JOIN team_members tm ON t.id = tm.team_id
         WHERE tm.user_id = ?
         ORDER BY tm.joined_at DESC`,
        [userId]
      );

      res.json({
        success: true,
        data: teams
      });
    } catch (error) {
      console.error('Get user teams error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get team members
   */
  static async getTeamMembers(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id);

      if (isNaN(teamId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid team ID'
        });
        return;
      }

      // Get team members with user details
      const members = await database.all(`
        SELECT 
          tm.user_id,
          tm.role,
          tm.joined_at,
          u.username,
          u.email
        FROM team_members tm
        JOIN users u ON tm.user_id = u.id
        WHERE tm.team_id = ?
        ORDER BY tm.joined_at ASC
      `, [teamId]);

      res.json({
        success: true,
        data: members
      });
    } catch (error) {
      console.error('Get team members error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Add team member (admin only)
   */
  static async addTeamMember(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id);
      const { user_id } = req.body;

      if (isNaN(teamId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid team ID'
        });
        return;
      }

      if (!user_id) {
        res.status(400).json({
          success: false,
          error: 'User ID is required'
        });
        return;
      }

      // Check if team exists
      const team = await database.get<Team>('SELECT * FROM teams WHERE id = ?', [teamId]);
      if (!team) {
        res.status(404).json({
          success: false,
          error: 'Team not found'
        });
        return;
      }

      // Check if user exists
      const user = await database.get('SELECT id FROM users WHERE id = ?', [user_id]);
      if (!user) {
        res.status(404).json({
          success: false,
          error: 'User not found'
        });
        return;
      }

      // Check if user is already a member
      const existingMember = await database.get(
        'SELECT id FROM team_members WHERE team_id = ? AND user_id = ?',
        [teamId, user_id]
      );

      if (existingMember) {
        res.status(409).json({
          success: false,
          error: 'User is already a member of this team'
        });
        return;
      }

      // Add user to team
      await database.run(
        'INSERT INTO team_members (team_id, user_id, role, joined_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)',
        [teamId, user_id, 'member']
      );

      res.json({
        success: true,
        message: 'Member added successfully'
      });
    } catch (error) {
      console.error('Add team member error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Remove team member (admin only)
   */
  static async removeTeamMember(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id);
      const userId = parseInt(req.params.userId);

      if (isNaN(teamId) || isNaN(userId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid team ID or user ID'
        });
        return;
      }

      // Check if team exists
      const team = await database.get<Team>('SELECT * FROM teams WHERE id = ?', [teamId]);
      if (!team) {
        res.status(404).json({
          success: false,
          error: 'Team not found'
        });
        return;
      }

      // Check if user is a member
      const member = await database.get(
        'SELECT * FROM team_members WHERE team_id = ? AND user_id = ?',
        [teamId, userId]
      );

      if (!member) {
        res.status(404).json({
          success: false,
          error: 'User is not a member of this team'
        });
        return;
      }

      // Don't allow removing the captain
      if (member.role === 'captain') {
        res.status(400).json({
          success: false,
          error: 'Cannot remove team captain'
        });
        return;
      }

      // Remove user from team
      await database.run(
        'DELETE FROM team_members WHERE team_id = ? AND user_id = ?',
        [teamId, userId]
      );

      res.json({
        success: true,
        message: 'Member removed successfully'
      });
    } catch (error) {
      console.error('Remove team member error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
}
