import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';

// Validation schemas
const schemas = {
  register: Joi.object({
    username: Joi.string().min(3).max(50).alphanum().required(),
    email: Joi.string().email().required(),
    password: Joi.string().min(8).pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)')).required()
  }),

  login: Joi.object({
    username: Joi.string().required(),
    password: Joi.string().required()
  }),

  updateProfile: Joi.object({
    username: Joi.string().min(3).max(50).alphanum(),
    email: Joi.string().email(),
    current_password: Joi.string(),
    new_password: Joi.string().min(8).pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)'))
  }),

  createTeam: Joi.object({
    name: Joi.string().min(1).max(100).required(),
    description: Joi.string().max(500)
  }),

  updateTeam: Joi.object({
    name: Joi.string().min(1).max(100),
    description: Joi.string().max(500)
  }),

  sendInvitation: Joi.object({
    username: Joi.string().required()
  }),

  respondToInvitation: Joi.object({
    response: Joi.string().valid('accepted', 'declined').required()
  }),

  createGame: Joi.object({
    title: Joi.string().min(1).max(200).required(),
    description: Joi.string().max(1000),
    start_time: Joi.date().iso().greater('now').required(),
    end_time: Joi.date().iso().greater(Joi.ref('start_time')).required()
  }),

  updateGame: Joi.object({
    title: Joi.string().min(1).max(200),
    description: Joi.string().max(1000),
    start_time: Joi.date().iso(),
    end_time: Joi.date().iso()
    // status field is deprecated - status is calculated from start_time and end_time
  }),

  createQuestion: Joi.object({
    text: Joi.string().min(1).required(),
    max_points: Joi.number().integer().min(1).required(),
    order_index: Joi.number().integer().min(0).required(),
    time_limit_seconds: Joi.number().integer().min(1)
  }),

  updateQuestion: Joi.object({
    text: Joi.string().min(1),
    max_points: Joi.number().integer().min(1),
    order_index: Joi.number().integer().min(0),
    time_limit_seconds: Joi.number().integer().min(1)
  }),

  addCorrectAnswer: Joi.object({
    answer_text: Joi.string().min(1).required(),
    points_awarded: Joi.number().integer().min(0).required(),
    is_exact_match: Joi.boolean()
  }),

  updateCorrectAnswer: Joi.object({
    answer_text: Joi.string().min(1),
    points_awarded: Joi.number().integer().min(0),
    is_exact_match: Joi.boolean()
  }),

  submitAnswer: Joi.object({
    answer_text: Joi.string().min(1).required()
  }),

  reviewAnswer: Joi.object({
    points_awarded: Joi.number().integer().min(0).required()
  }),

  joinGame: Joi.object({
    team_id: Joi.number().integer().required()
  }),

  leaveGame: Joi.object({
    team_id: Joi.number().integer().required()
  }),

  updateUserRole: Joi.object({
    role: Joi.string().valid('user', 'admin').required()
  }),

  resetUserPassword: Joi.object({
    new_password: Joi.string().min(8).pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)')).required()
  })
};

/**
 * Validation middleware factory
 */
export const validate = (schema: keyof typeof schemas) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error } = schemas[schema].validate(req.body);
    
    if (error) {
      res.status(400).json({
        success: false,
        error: 'Validation error',
        details: error.details.map(detail => detail.message)
      });
      return;
    }
    
    next();
  };
};

/**
 * Validate query parameters
 */
export const validateQuery = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error } = schema.validate(req.query);
    
    if (error) {
      res.status(400).json({
        success: false,
        error: 'Query validation error',
        details: error.details.map(detail => detail.message)
      });
      return;
    }
    
    next();
  };
};

/**
 * Validate URL parameters
 */
export const validateParams = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error } = schema.validate(req.params);
    
    if (error) {
      res.status(400).json({
        success: false,
        error: 'Parameter validation error',
        details: error.details.map(detail => detail.message)
      });
      return;
    }
    
    next();
  };
};
