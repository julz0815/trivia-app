import { Request } from 'express';

// User types
export interface User {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  role: 'user' | 'admin';
  created_at: string;
  updated_at: string;
}

export interface CreateUserRequest {
  username: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface UpdateUserRequest {
  username?: string;
  email?: string;
  current_password?: string;
  new_password?: string;
}

// Team types
export interface Team {
  id: number;
  name: string;
  description?: string;
  captain_id: number;
  created_at: string;
  updated_at: string;
}

export interface TeamMember {
  id: number;
  team_id: number;
  user_id: number;
  joined_at: string;
  role: 'captain' | 'member';
}

export interface CreateTeamRequest {
  name: string;
  description?: string;
}

export interface TeamInvitation {
  id: number;
  team_id: number;
  invited_user_id: number;
  invited_by_user_id: number;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  responded_at?: string;
}

// Game types
export interface Game {
  id: number;
  title: string;
  description?: string;
  start_time: string;
  end_time: string;
  status: 'scheduled' | 'active' | 'completed' | 'cancelled';
  created_by: number;
  created_at: string;
  updated_at: string;
}

export interface CreateGameRequest {
  title?: string;
  name?: string;
  description?: string;
  start_time: string;
  end_time: string;
}

export interface GameAnswer {
  text: string;
  points: number;
}

export interface GameAnswerData {
  main?: GameAnswer;
  bonus?: GameAnswer;
  answers?: GameAnswer[];
}

export interface SubmitGameAnswersRequest {
  team_id: number;
  answers: Record<string, GameAnswerData>;
}

// Question types
export interface Question {
  id: number;
  game_id: number;
  text: string;
  max_points: number;
  order_index: number;
  time_limit_seconds?: number;
  created_at: string;
  updated_at: string;
}

export interface CreateQuestionRequest {
  text: string;
  max_points: number;
  order_index: number;
  time_limit_seconds?: number;
}

// Answer types
export interface CorrectAnswer {
  id: number;
  question_id: number;
  answer_text: string;
  points_awarded: number;
  is_exact_match: boolean;
  created_at: string;
}

export interface CreateCorrectAnswerRequest {
  answer_text: string;
  points_awarded: number;
  is_exact_match: boolean;
}

export interface TeamAnswer {
  id: number;
  team_id: number;
  question_id: number;
  answer_text: string;
  points_awarded: number;
  is_reviewed: boolean;
  reviewed_by?: number;
  reviewed_at?: string;
  submitted_at: string;
}

export interface SubmitAnswerRequest {
  answer_text: string;
}

export interface ReviewAnswerRequest {
  points_awarded: number;
}

// Game participation types
export interface GameParticipation {
  id: number;
  game_id: number;
  team_id: number;
  joined_at: string;
}

// Score types
export interface TeamScore {
  team_id: number;
  team_name: string;
  total_points: number;
  questions_answered: number;
  questions_correct: number;
}

export interface QuestionAnalytics {
  question_id: number;
  question_text: string;
  total_teams: number;
  teams_answered: number;
  teams_correct: number;
  average_points: number;
  max_points: number;
}

// API Response types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

// JWT Payload
export interface JwtPayload {
  userId: number;
  username: string;
  role: string;
  iat: number;
  exp: number;
}

// Request with user context
export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}
