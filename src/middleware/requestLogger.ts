import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { AuthUtils } from '../utils/auth';
import fs from 'fs';
import path from 'path';

interface LogEntry {
  timestamp: string;
  method: string;
  url: string;
  path: string;
  ip: string;
  user: string | null;
  queryParams: Record<string, any> | null;
  body: any;
  statusCode: number;
  error: string | null;
  responseTime?: number;
}

// Extend Request to store log entry
interface RequestWithLog extends Request {
  logEntry?: Partial<LogEntry>;
  startTime?: number;
}

class RequestLogger {
  private logDirectory: string;
  private logFileName: string;
  private logPath: string;

  constructor() {
    // Create logs directory if it doesn't exist
    this.logDirectory = path.join(process.cwd(), 'logs');
    if (!fs.existsSync(this.logDirectory)) {
      fs.mkdirSync(this.logDirectory, { recursive: true });
    }

    // Use date-based log file naming (one file per day)
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    this.logFileName = `requests-${today}.log`;
    this.logPath = path.join(this.logDirectory, this.logFileName);
  }

  /**
   * Get user info from request token if available
   */
  private getUserFromRequest(req: Request): string | null {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader) {
        return null;
      }

      const token = AuthUtils.extractTokenFromHeader(authHeader);
      if (!token) {
        return null;
      }

      const payload = AuthUtils.verifyToken(token);
      if (payload && payload.userId) {
        // Use username if available, otherwise userId
        return payload.username || `user_id:${payload.userId}`;
      }
    } catch (error) {
      // Token invalid or expired - that's okay, just return null
    }
    return null;
  }

  /**
   * Sanitize sensitive data from request body
   */
  private sanitizeBody(body: any): any {
    if (!body || typeof body !== 'object') {
      return body;
    }

    const sensitiveFields = ['password', 'password_hash', 'current_password', 'new_password', 'token'];
    const sanitized = { ...body };

    for (const field of sensitiveFields) {
      if (sanitized[field]) {
        sanitized[field] = '[REDACTED]';
      }
    }

    // Handle nested objects (like in registration/login)
    if (sanitized.password_hash) {
      sanitized.password_hash = '[REDACTED]';
    }

    return sanitized;
  }

  /**
   * Write log entry to file
   */
  private writeLog(entry: LogEntry): void {
    try {
      const logLine = JSON.stringify(entry) + '\n';
      fs.appendFileSync(this.logPath, logLine, 'utf8');
    } catch (error) {
      // Fallback to console if file write fails
      console.error('Failed to write to log file:', error);
      console.log('Log entry:', entry);
    }
  }

  /**
   * Main logging middleware
   */
  public middleware() {
    return (req: RequestWithLog, res: Response, next: NextFunction): void => {
      req.startTime = Date.now();
      req.logEntry = {
        timestamp: new Date().toISOString(),
        method: req.method,
        url: req.originalUrl || req.url,
        path: req.path,
        ip: req.ip || req.socket.remoteAddress || (req.headers['x-forwarded-for'] as string)?.split(',')[0] || 'unknown',
        user: this.getUserFromRequest(req),
        queryParams: Object.keys(req.query).length > 0 ? req.query : null,
        body: null,
        statusCode: 0,
        error: null
      };

      // Capture request body for POST, PUT, PATCH requests
      if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
        if (req.body && Object.keys(req.body).length > 0) {
          req.logEntry.body = this.sanitizeBody(req.body);
        }
      }

      // Capture response when it finishes
      res.on('finish', () => {
        if (req.logEntry && req.startTime) {
          req.logEntry.statusCode = res.statusCode;
          req.logEntry.responseTime = Date.now() - req.startTime;
          this.writeLog(req.logEntry as LogEntry);
        }
      });

      // Capture errors
      res.on('error', (error: Error) => {
        if (req.logEntry && req.startTime) {
          req.logEntry.error = error.message || String(error);
          req.logEntry.statusCode = res.statusCode || 500;
          req.logEntry.responseTime = Date.now() - req.startTime;
          this.writeLog(req.logEntry as LogEntry);
        }
      });

      next();
    };
  }
}

// Export singleton instance
const requestLogger = new RequestLogger();
export default requestLogger.middleware();

