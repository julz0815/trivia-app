# Trivia App

A comprehensive trivia application built with TypeScript, Express.js, and SQLite. This application provides a complete trivia game experience with team play, automated scoring, and administrative management.

## Features

### User Features
- **User Registration & Authentication**: Secure user accounts with JWT tokens
- **Profile Management**: Update user information and change passwords
- **Team Creation & Management**: Create teams, invite members, and manage team settings
- **Game Participation**: Join active trivia games and submit answers
- **Score Tracking**: View team scores and leaderboards

### Admin Features
- **User Management**: View, modify, and manage user accounts
- **Team Management**: Oversee teams and handle team-related issues
- **Game Creation**: Create trivia games with custom questions and timing
- **Question Management**: Add questions with multiple correct answers and point values
- **Answer Review**: Review submitted answers and adjust scores manually
- **Analytics**: View detailed game and question analytics

### Scoring System
- **Automated Scoring**: Intelligent answer matching with partial credit
- **Flexible Answer Matching**: Supports exact matches, partial matches, and keyword matching
- **Manual Review**: Admins can review and adjust scores as needed
- **Real-time Updates**: Scores update automatically when answers are reviewed

## Technology Stack

- **Backend**: Node.js, Express.js, TypeScript
- **Database**: SQLite with comprehensive schema
- **Authentication**: JWT tokens with bcrypt password hashing
- **Validation**: Joi schema validation
- **Security**: Helmet, CORS, rate limiting

## Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd trivia-app
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp env.example .env
   ```
   
   Edit `.env` file with your configuration:
   ```env
   PORT=3000
   NODE_ENV=development
   DATABASE_PATH=./data/trivia.db
   JWT_SECRET=your-super-secret-jwt-key
   BCRYPT_ROUNDS=12
   RATE_LIMIT_WINDOW_MS=900000
   RATE_LIMIT_MAX_REQUESTS=100
   ```

4. **Initialize the database**
   ```bash
   npm run db:migrate
   npm run db:seed
   ```

5. **Start the development server**
   ```bash
   npm run dev
   ```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register a new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/profile` - Get user profile
- `PUT /api/auth/profile` - Update user profile
- `GET /api/auth/verify` - Verify JWT token

### Users (Admin only)
- `GET /api/users` - Get all users
- `GET /api/users/stats` - Get user statistics
- `GET /api/users/:id` - Get user by ID
- `PUT /api/users/:id/role` - Update user role
- `PUT /api/users/:id/reset-password` - Reset user password
- `DELETE /api/users/:id` - Delete user

### Teams
- `POST /api/teams` - Create a new team
- `GET /api/teams` - Get all teams
- `GET /api/teams/my-teams` - Get user's teams
- `GET /api/teams/:id` - Get team by ID
- `PUT /api/teams/:id` - Update team (captain only)
- `DELETE /api/teams/:id` - Delete team (captain only)
- `DELETE /api/teams/:id/leave` - Leave team

### Team Invitations
- `POST /api/teams/:teamId/invite` - Send team invitation
- `GET /api/teams/:teamId/invitations` - Get team invitations
- `GET /api/teams/invitations/my` - Get user's invitations
- `PUT /api/teams/invitations/:invitationId/respond` - Respond to invitation
- `DELETE /api/teams/invitations/:invitationId` - Cancel invitation

### Games
- `GET /api/games/active` - Get active games (public)
- `POST /api/games` - Create game (admin only)
- `GET /api/games` - Get all games
- `GET /api/games/:id` - Get game by ID
- `PUT /api/games/:id` - Update game (admin only)
- `DELETE /api/games/:id` - Delete game (admin only)
- `POST /api/games/:id/join` - Join game
- `POST /api/games/:id/leave` - Leave game

### Questions (Admin only)
- `POST /api/games/:gameId/questions` - Create question
- `GET /api/games/:gameId/questions` - Get game questions
- `GET /api/games/questions/:questionId` - Get question by ID
- `PUT /api/games/questions/:questionId` - Update question
- `DELETE /api/games/questions/:questionId` - Delete question

### Correct Answers (Admin only)
- `POST /api/games/questions/:questionId/answers` - Add correct answer
- `PUT /api/games/answers/:answerId` - Update correct answer
- `DELETE /api/games/answers/:answerId` - Delete correct answer

### Answers
- `POST /api/answers/questions/:questionId/submit` - Submit answer
- `GET /api/answers/questions/:questionId/team-answer` - Get team's answer
- `GET /api/answers/games/:gameId/team-answers` - Get team's game answers
- `GET /api/answers/games/:gameId/leaderboard` - Get game leaderboard

### Answer Review (Admin only)
- `GET /api/answers/questions/:questionId/all` - Get all answers for question
- `PUT /api/answers/:answerId/review` - Review and adjust answer score
- `GET /api/answers/questions/:questionId/analytics` - Get question analytics
- `POST /api/answers/questions/:questionId/recalculate` - Recalculate question scores

## Database Schema

The application uses SQLite with the following main tables:

- **users**: User accounts and authentication
- **teams**: Team information and captains
- **team_members**: Team membership relationships
- **team_invitations**: Team invitation system
- **games**: Trivia games with timing and status
- **game_participations**: Teams participating in games
- **questions**: Game questions with point values
- **correct_answers**: Multiple correct answers per question
- **team_answers**: Team submissions and scores

## Scoring System

The scoring system provides intelligent answer matching:

1. **Exact Match**: Full points for identical answers
2. **Similarity Matching**: Partial points based on string similarity
3. **Keyword Matching**: Points for answers containing key words
4. **Manual Review**: Admins can override automatic scores

## Development

### Available Scripts
- `npm run dev` - Start development server with hot reload
- `npm run build` - Build TypeScript to JavaScript
- `npm start` - Start production server
- `npm run db:migrate` - Run database migrations
- `npm run db:seed` - Seed database with sample data

### Project Structure
```
src/
├── controllers/     # Request handlers
├── database/        # Database connection and migrations
├── middleware/      # Express middleware
├── routes/          # API route definitions
├── types/           # TypeScript type definitions
├── utils/           # Utility functions
└── server.ts        # Main server file
```

## Security Features

- JWT-based authentication
- Password hashing with bcrypt
- Rate limiting to prevent abuse
- Input validation with Joi
- SQL injection protection
- CORS configuration
- Helmet security headers

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License.
