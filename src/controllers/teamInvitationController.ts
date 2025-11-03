import { Request, Response } from 'express';
import database from '../database/connection';
import { TeamInvitation, ApiResponse, PaginatedResponse } from '../types';

export class TeamInvitationController {
  /**
   * Send team invitation (captain only)
   */
  static async sendInvitation(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.teamId);
      const userId = (req as any).user.userId;
      const { username } = req.body;

      if (isNaN(teamId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid team ID'
        });
        return;
      }

      if (!username) {
        res.status(400).json({
          success: false,
          error: 'Username is required'
        });
        return;
      }

      // Check if user is captain of the team
      const team = await database.get(
        'SELECT * FROM teams WHERE id = ? AND captain_id = ?',
        [teamId, userId]
      );

      if (!team) {
        res.status(404).json({
          success: false,
          error: 'Team not found or you are not the captain'
        });
        return;
      }

      // Find the user to invite
      const invitedUser = await database.get(
        'SELECT id, username FROM users WHERE username = ?',
        [username]
      );

      if (!invitedUser) {
        res.status(404).json({
          success: false,
          error: 'User not found'
        });
        return;
      }

      // Check if user is already a member
      const existingMember = await database.get(
        'SELECT id FROM team_members WHERE team_id = ? AND user_id = ?',
        [teamId, invitedUser.id]
      );

      if (existingMember) {
        res.status(409).json({
          success: false,
          error: 'User is already a member of this team'
        });
        return;
      }

      // Check if there's already a pending invitation
      const existingInvitation = await database.get(
        'SELECT id FROM team_invitations WHERE team_id = ? AND invited_user_id = ? AND status = "pending"',
        [teamId, invitedUser.id]
      );

      if (existingInvitation) {
        res.status(409).json({
          success: false,
          error: 'User already has a pending invitation to this team'
        });
        return;
      }

      // Create invitation
      const result = await database.run(
        'INSERT INTO team_invitations (team_id, invited_user_id, invited_by_user_id, status) VALUES (?, ?, ?, ?)',
        [teamId, invitedUser.id, userId, 'pending']
      );

      // Get created invitation with user details
      const invitation = await database.get(
        `SELECT ti.*, u.username as invited_username, u2.username as invited_by_username, t.name as team_name
         FROM team_invitations ti
         JOIN users u ON ti.invited_user_id = u.id
         JOIN users u2 ON ti.invited_by_user_id = u2.id
         JOIN teams t ON ti.team_id = t.id
         WHERE ti.id = ?`,
        [result.lastID!]
      );

      res.status(201).json({
        success: true,
        data: invitation,
        message: 'Invitation sent successfully'
      });
    } catch (error) {
      console.error('Send invitation error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get user's invitations
   */
  static async getUserInvitations(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user.userId;
      const status = req.query.status as string;

      let whereClause = 'WHERE ti.invited_user_id = ?';
      let params: any[] = [userId];

      if (status && ['pending', 'accepted', 'declined'].includes(status)) {
        whereClause += ' AND ti.status = ?';
        params.push(status);
      }

      const invitations = await database.all(
        `SELECT ti.*, u.username as invited_by_username, t.name as team_name, t.description as team_description
         FROM team_invitations ti
         JOIN users u ON ti.invited_by_user_id = u.id
         JOIN teams t ON ti.team_id = t.id
         ${whereClause}
         ORDER BY ti.created_at DESC`,
        params
      );

      res.json({
        success: true,
        data: invitations
      });
    } catch (error) {
      console.error('Get user invitations error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Respond to invitation
   */
  static async respondToInvitation(req: Request, res: Response): Promise<void> {
    try {
      const invitationId = parseInt(req.params.invitationId);
      const userId = (req as any).user.userId;
      const { response } = req.body; // 'accepted' or 'declined'

      if (isNaN(invitationId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid invitation ID'
        });
        return;
      }

      if (!response || !['accepted', 'declined'].includes(response)) {
        res.status(400).json({
          success: false,
          error: 'Response must be "accepted" or "declined"'
        });
        return;
      }

      // Check if invitation exists and belongs to user
      const invitation = await database.get<TeamInvitation>(
        'SELECT * FROM team_invitations WHERE id = ? AND invited_user_id = ? AND status = "pending"',
        [invitationId, userId]
      );

      if (!invitation) {
        res.status(404).json({
          success: false,
          error: 'Invitation not found or already responded to'
        });
        return;
      }

      // Update invitation status
      await database.run(
        'UPDATE team_invitations SET status = ?, responded_at = CURRENT_TIMESTAMP WHERE id = ?',
        [response, invitationId]
      );

      // If accepted, add user to team
      if (response === 'accepted') {
        await database.run(
          'INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)',
          [invitation.team_id, userId, 'member']
        );
      }

      // Get updated invitation
      const updatedInvitation = await database.get(
        `SELECT ti.*, u.username as invited_username, u2.username as invited_by_username, t.name as team_name
         FROM team_invitations ti
         JOIN users u ON ti.invited_user_id = u.id
         JOIN users u2 ON ti.invited_by_user_id = u2.id
         JOIN teams t ON ti.team_id = t.id
         WHERE ti.id = ?`,
        [invitationId]
      );

      res.json({
        success: true,
        data: updatedInvitation,
        message: `Invitation ${response} successfully`
      });
    } catch (error) {
      console.error('Respond to invitation error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Cancel invitation (captain only)
   */
  static async cancelInvitation(req: Request, res: Response): Promise<void> {
    try {
      const invitationId = parseInt(req.params.invitationId);
      const userId = (req as any).user.userId;

      if (isNaN(invitationId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid invitation ID'
        });
        return;
      }

      // Check if invitation exists and user is captain of the team
      const invitation = await database.get(
        `SELECT ti.*, t.captain_id
         FROM team_invitations ti
         JOIN teams t ON ti.team_id = t.id
         WHERE ti.id = ? AND ti.status = "pending"`,
        [invitationId]
      );

      if (!invitation) {
        res.status(404).json({
          success: false,
          error: 'Invitation not found or already responded to'
        });
        return;
      }

      if (invitation.captain_id !== userId) {
        res.status(403).json({
          success: false,
          error: 'Only the team captain can cancel invitations'
        });
        return;
      }

      // Delete invitation
      await database.run('DELETE FROM team_invitations WHERE id = ?', [invitationId]);

      res.json({
        success: true,
        message: 'Invitation cancelled successfully'
      });
    } catch (error) {
      console.error('Cancel invitation error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get team invitations (captain only)
   */
  static async getTeamInvitations(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.teamId);
      const userId = (req as any).user.userId;

      if (isNaN(teamId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid team ID'
        });
        return;
      }

      // Check if user is captain of the team
      const team = await database.get(
        'SELECT * FROM teams WHERE id = ? AND captain_id = ?',
        [teamId, userId]
      );

      if (!team) {
        res.status(404).json({
          success: false,
          error: 'Team not found or you are not the captain'
        });
        return;
      }

      const invitations = await database.all(
        `SELECT ti.*, u.username as invited_username, u.email as invited_email
         FROM team_invitations ti
         JOIN users u ON ti.invited_user_id = u.id
         WHERE ti.team_id = ?
         ORDER BY ti.created_at DESC`,
        [teamId]
      );

      res.json({
        success: true,
        data: invitations
      });
    } catch (error) {
      console.error('Get team invitations error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
}
