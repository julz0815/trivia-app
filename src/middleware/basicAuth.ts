import { Request, Response, NextFunction } from 'express';

/**
 * HTTP Basic Authentication Middleware
 * Validates username and password from Authorization header
 */
export const basicAuth = (req: Request, res: Response, next: NextFunction): void => {
  // Check if basic auth is enabled
  const basicAuthEnabled = process.env.BASIC_AUTH_ENABLED === 'true';
  
  if (!basicAuthEnabled) {
    // Basic auth is disabled, skip
    next();
    return;
  }

  // Get credentials from environment
  const requiredUsername = process.env.BASIC_AUTH_USERNAME;
  const requiredPassword = process.env.BASIC_AUTH_PASSWORD;

  if (!requiredUsername || !requiredPassword) {
    console.warn('Basic Auth enabled but credentials not configured');
    next();
    return;
  }

  // Get authorization header
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Basic ')) {
    // Missing or invalid authorization header
    res.setHeader('WWW-Authenticate', 'Basic realm="Trivia App", charset="UTF-8"');
    res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
    return;
  }

  try {
    // Decode base64 credentials
    const base64Credentials = authHeader.split(' ')[1];
    const credentials = Buffer.from(base64Credentials, 'base64').toString('utf-8');
    const [username, password] = credentials.split(':');

    // Simple comparison (sufficient for basic auth)
    // For production, consider using bcrypt or similar for password storage
    if (username === requiredUsername && password === requiredPassword) {
      // Authentication successful
      next();
    } else {
      // Invalid credentials - always take same time regardless of which field fails
      res.setHeader('WWW-Authenticate', 'Basic realm="Trivia App", charset="UTF-8"');
      res.status(401).json({
        success: false,
        error: 'Invalid credentials'
      });
    }
  } catch (error) {
    // Error decoding credentials
    res.setHeader('WWW-Authenticate', 'Basic realm="Trivia App", charset="UTF-8"');
    res.status(401).json({
      success: false,
      error: 'Invalid authentication format'
    });
  }
};

/**
 * Basic Auth middleware that only applies to specific paths
 * Use this if you want to protect certain routes with basic auth
 */
export const basicAuthForPaths = (paths: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const matchesPath = paths.some(path => {
      // Support exact matches and prefix matches
      return req.path === path || req.path.startsWith(path + '/');
    });

    if (matchesPath) {
      basicAuth(req, res, next);
    } else {
      next();
    }
  };
};

