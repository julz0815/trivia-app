import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';

// Import routes
import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import teamRoutes from './routes/teams';
import gameRoutes from './routes/games';
import answerRoutes from './routes/answers';

// Import middleware
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import requestLogger from './middleware/requestLogger';
import { basicAuth } from './middleware/basicAuth';

// Import database
import database from './database/connection';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware - Configured for local development
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https:"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      upgradeInsecureRequests: null, // Disable HTTPS upgrade for local development
    },
  },
  hsts: false, // Disable HSTS for local development
}));

// CORS configuration
app.use(cors({
  origin: process.env.NODE_ENV === 'production' 
    ? ['http://yourdomain.com'] // Replace with your production domain
    : ['http://localhost:3000', 'http://localhost:3001'],
  credentials: true
}));

// Rate limiting - More generous for development
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '300000'), // 5 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '1000'), // limit each IP to 1000 requests per windowMs
  message: {
    success: false,
    error: 'Too many requests from this IP, please try again later.'
  }
});

app.use(limiter);

// Body parsing middleware (must come before request logger to capture body)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging middleware (logs all requests to file)
app.use(requestLogger);

// Basic Authentication (optional - enable via BASIC_AUTH_ENABLED=true)
// Apply to all routes except health check
app.use((req, res, next) => {
  // Skip basic auth for health check endpoint
  if (req.path === '/health') {
    next();
    return;
  }
  basicAuth(req, res, next);
});

// Health check endpoint (no auth required)
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Trivia App API is running',
    timestamp: new Date().toISOString(),
    database: database.isDbConnected() ? 'connected' : 'disconnected'
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/games', gameRoutes);
app.use('/api/answers', answerRoutes);

// Serve static files
app.use(express.static(path.join(__dirname, '../public')));

// Serve specific admin pages
app.get('/admin.html', (req, res): void => {
  res.sendFile(path.join(__dirname, '../public/admin.html'));
});

// Serve leaderboard page
app.get('/leaderboard.html', (req, res): void => {
  res.sendFile(path.join(__dirname, '../public/leaderboard.html'));
});

app.get('/admin-users.html', (req, res): void => {
  res.sendFile(path.join(__dirname, '../public/admin-users.html'));
});

app.get('/admin-games.html', (req, res): void => {
  res.sendFile(path.join(__dirname, '../public/admin-games.html'));
});

app.get('/admin-teams.html', (req, res): void => {
  res.sendFile(path.join(__dirname, '../public/admin-teams.html'));
});

app.get('/admin-game-editor.html', (req, res): void => {
  res.sendFile(path.join(__dirname, '../public/admin-game-editor.html'));
});

// Serve localStorage cleanup page
app.get('/clear_localStorage.html', (req, res): void => {
  res.sendFile(path.join(__dirname, '../clear_localStorage.html'));
});

// Serve the main HTML file for all other non-API routes
app.get('*', (req, res): void => {
  // Don't serve HTML for API routes
  if (req.path.startsWith('/api')) {
    res.status(404).json({
      success: false,
      error: `Route ${req.originalUrl} not found`
    });
    return;
  }
  
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Error handling middleware
app.use(notFoundHandler);
app.use(errorHandler);

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully');
  await database.close();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully');
  await database.close();
  process.exit(0);
});

// Start server
const startServer = async () => {
  try {
    // Wait a moment for database connection to establish
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Check database connection
    if (!database.isDbConnected()) {
      throw new Error('Database not connected');
    }
    console.log('Database connected successfully');

    // Start listening on all interfaces
    const portNumber = typeof PORT === 'string' ? parseInt(PORT) : PORT;
    app.listen(portNumber, '0.0.0.0', () => {
      const host = process.env.HOST || '192.168.178.169';
      console.log(`🚀 Trivia App server running on port ${portNumber}`);
      console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`🔗 Health check: http://${host}:${portNumber}/health`);
      console.log(`📚 API docs: http://${host}:${portNumber}/api`);
      console.log(`\n🎮 Test the app at: http://${host}:${portNumber}`);
      console.log(`\n📝 Sample accounts:`);
      console.log(`   Admin: admin / admin123`);
      console.log(`   User: testuser / user123`);
      console.log(`   User: player2 / user123`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Start the server
startServer();

export default app;
