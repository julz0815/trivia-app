# Hackathon Trivia App - Technical Documentation

Complete technical documentation for developers and system administrators.

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Technology Stack](#technology-stack)
3. [Project Structure](#project-structure)
4. [Database Schema](#database-schema)
5. [API Documentation](#api-documentation)
6. [Authentication & Security](#authentication--security)
7. [Scoring Algorithm](#scoring-algorithm)
8. [Request Logging](#request-logging)
9. [Development Setup](#development-setup)
10. [Deployment](#deployment)
11. [Configuration](#configuration)
12. [Error Handling](#error-handling)
13. [Performance Considerations](#performance-considerations)

---

## Architecture Overview

### System Architecture

The application follows a **three-tier architecture**:

```
┌─────────────────┐
│  Frontend (Web) │
│  HTML/JS/CSS    │
└────────┬────────┘
         │ HTTP/REST API
┌────────▼────────┐
│  Backend (API)  │
│  Express/TS     │
└────────┬────────┘
         │ SQL
┌────────▼────────┐
│   Database      │
│   SQLite        │
└─────────────────┘
```

### Request Flow

1. **Client Request** → Express middleware stack
2. **Authentication** → JWT token validation
3. **Route Handler** → Controller method
4. **Business Logic** → Database operations
5. **Response** → JSON formatted data

---

## Technology Stack

### Backend

- **Runtime**: Node.js (v14+)
- **Framework**: Express.js 4.x
- **Language**: TypeScript 4.x
- **Database**: SQLite 3
- **Authentication**: JWT (jsonwebtoken)
- **Password Hashing**: bcryptjs
- **Validation**: Joi (internal validation)

### Frontend

- **HTML5**: Semantic markup
- **CSS3**: Custom styling with responsive design
- **JavaScript (ES6+)**: Vanilla JavaScript (no frameworks)
- **Icons**: Font Awesome 6.0
- **Storage**: LocalStorage for session management

### Security

- **Helmet.js**: Security headers
- **CORS**: Cross-origin resource sharing
- **Rate Limiting**: express-rate-limit
- **Input Validation**: Custom validation middleware

### Development Tools

- **TypeScript Compiler**: tsc
- **Build Tool**: npm scripts
- **Package Manager**: npm

---

## Project Structure

```
Trivia App 2/
├── src/
│   ├── controllers/          # Request handlers
│   │   ├── answerController.ts
│   │   ├── authController.ts
│   │   ├── gameController.ts
│   │   ├── questionController.ts
│   │   ├── teamController.ts
│   │   ├── teamInvitationController.ts
│   │   └── userController.ts
│   ├── database/
│   │   ├── connection.ts     # Database connection wrapper
│   │   ├── migrate.ts        # Migration script
│   │   ├── schema.sql        # Database schema
│   │   └── seed.ts           # Seed data script
│   ├── middleware/
│   │   ├── auth.ts           # Authentication middleware
│   │   ├── errorHandler.ts   # Error handling
│   │   ├── requestLogger.ts  # Request logging
│   │   └── validation.ts     # Input validation
│   ├── models/               # Data models (if any)
│   ├── routes/
│   │   ├── answers.ts
│   │   ├── auth.ts
│   │   ├── games.ts
│   │   ├── teams.ts
│   │   └── users.ts
│   ├── types/
│   │   └── index.ts          # TypeScript type definitions
│   ├── utils/
│   │   ├── auth.ts           # Authentication utilities
│   │   └── scoring.ts        # Scoring algorithms
│   └── server.ts             # Main server file
├── public/
│   ├── css/
│   │   └── style.css         # Main stylesheet
│   ├── js/
│   │   ├── admin-game-editor.js
│   │   ├── admin-games.js
│   │   ├── admin-teams.js
│   │   ├── admin-users.js
│   │   ├── app.js            # Main frontend app
│   │   ├── game-details.js
│   │   ├── game-play.js
│   │   └── leaderboard.js
│   └── *.html                # HTML pages
├── dist/                     # Compiled JavaScript (generated)
├── data/
│   └── trivia.db             # SQLite database
├── logs/                     # Request logs (generated)
├── node_modules/             # Dependencies
├── .env                      # Environment variables
├── package.json
├── tsconfig.json
└── README.md
```

---

## Database Schema

### Tables Overview

#### `users`
Stores user accounts and authentication data.

```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

**Indexes**: `username`, `email`

#### `teams`
Stores team information.

```sql
CREATE TABLE teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    captain_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (captain_id) REFERENCES users(id) ON DELETE CASCADE
);
```

**Indexes**: `captain_id`

#### `team_members`
Junction table for team membership.

```sql
CREATE TABLE team_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('captain', 'member')),
    joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(team_id, user_id)
);
```

**Indexes**: `team_id`, `user_id`, `(team_id, user_id)` unique

#### `team_invitations`
Tracks team invitations.

```sql
CREATE TABLE team_invitations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id INTEGER NOT NULL,
    invited_user_id INTEGER NOT NULL,
    invited_by_user_id INTEGER NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    responded_at DATETIME,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (invited_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (invited_by_user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

#### `games`
Stores game information.

```sql
CREATE TABLE games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    start_time DATETIME NOT NULL,
    end_time DATETIME NOT NULL,
    status VARCHAR(20) DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'active', 'completed', 'cancelled')),
    created_by INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
);
```

#### `game_participations`
Tracks which teams joined which games.

```sql
CREATE TABLE game_participations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    team_id INTEGER NOT NULL,
    joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    UNIQUE(game_id, team_id)
);
```

#### `rounds`
Stores game rounds.

```sql
CREATE TABLE rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    type VARCHAR(20) NOT NULL CHECK (type IN ('text', 'picture', 'audio')),
    order_index INTEGER NOT NULL,
    enabled BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
);
```

**Indexes**: `game_id`, `order_index`

#### `questions`
Stores questions within rounds.

```sql
CREATE TABLE questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    round_id INTEGER NOT NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('text', 'picture', 'audio')),
    text TEXT,
    answer TEXT,
    points INTEGER DEFAULT 1,
    has_bonus BOOLEAN DEFAULT FALSE,
    bonus_question TEXT,
    bonus_answer TEXT,
    bonus_points INTEGER DEFAULT 1,
    image_url TEXT,
    audio_url TEXT,
    media_data BLOB,
    order_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE,
    FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
);
```

#### `question_answers`
Multiple correct answers for picture/media rounds.

```sql
CREATE TABLE question_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question_id INTEGER NOT NULL,
    answer_text TEXT NOT NULL,
    points INTEGER DEFAULT 1,
    order_index INTEGER NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);
```

#### `game_submissions`
Tracks when teams submit answers for a round.

```sql
CREATE TABLE game_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id INTEGER NOT NULL,
    team_id INTEGER NOT NULL,
    round_id INTEGER NOT NULL,
    submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE,
    UNIQUE(game_id, team_id, round_id)
);
```

#### `game_answers`
Stores team-submitted answers.

```sql
CREATE TABLE game_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    submission_id INTEGER NOT NULL,
    question_id INTEGER NOT NULL,
    answer_text TEXT,
    points INTEGER DEFAULT 0,
    is_bonus BOOLEAN DEFAULT FALSE,
    answer_index INTEGER,
    awarded_points INTEGER DEFAULT 0,
    FOREIGN KEY (submission_id) REFERENCES game_submissions(id) ON DELETE CASCADE,
    FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);
```

### Relationships

```
users (1) ──< (N) team_members ──< (1) teams
users (1) ──< (N) team_invitations
users (1) ──< (N) games (created_by)
games (1) ──< (N) rounds
rounds (1) ──< (N) questions
questions (1) ──< (N) question_answers
questions (1) ──< (N) game_answers ──< (1) game_submissions
games (1) ──< (N) game_participations ──< (1) teams
```

---

## API Documentation

### Base URL

All API endpoints are prefixed with `/api`

### Authentication

Most endpoints require authentication via JWT token in the Authorization header:

```
Authorization: Bearer <token>
```

### Response Format

Standard response format:

```json
{
  "success": true,
  "data": { ... },
  "message": "Optional message"
}
```

Error response:

```json
{
  "success": false,
  "error": "Error message"
}
```

### Endpoints

#### Authentication (`/api/auth`)

**POST `/api/auth/register`**
- Register a new user
- Body: `{ username, email, password }`
- Response: User data + JWT token

**POST `/api/auth/login`**
- Login user
- Body: `{ username, password }`
- Response: User data + JWT token

**GET `/api/auth/profile`**
- Get current user profile
- Requires: Authentication
- Response: User data

**PUT `/api/auth/profile`**
- Update user profile
- Requires: Authentication
- Body: `{ username?, email? }`
- Response: Updated user data

**PUT `/api/auth/change-password`**
- Change user password
- Requires: Authentication
- Body: `{ current_password, new_password }`
- Response: Success message

**GET `/api/auth/verify`**
- Verify JWT token validity
- Requires: Authentication
- Response: Token validity status

#### Users (`/api/users`) - Admin Only

**GET `/api/users`**
- Get all users
- Query params: `page?`, `limit?`
- Response: Paginated user list

**GET `/api/users/stats`**
- Get user statistics
- Response: Stats object

**GET `/api/users/:id`**
- Get user by ID
- Response: User data

**PUT `/api/users/:id/role`**
- Update user role
- Body: `{ role: 'user' | 'admin' }`
- Response: Updated user data

**PUT `/api/users/:id/reset-password`**
- Reset user password (admin)
- Body: `{ new_password }`
- Response: Success message

**DELETE `/api/users/:id`**
- Delete user account
- Response: Success message

#### Teams (`/api/teams`)

**POST `/api/teams`**
- Create a new team
- Requires: Authentication
- Body: `{ name, description? }`
- Response: Team data

**GET `/api/teams`**
- Get all teams
- Response: Team list

**GET `/api/teams/my-teams`**
- Get current user's teams
- Requires: Authentication
- Response: Team list

**GET `/api/teams/:id`**
- Get team by ID
- Response: Team data with members

**PUT `/api/teams/:id`**
- Update team (captain only)
- Requires: Authentication
- Body: `{ name?, description? }`
- Response: Updated team data

**DELETE `/api/teams/:id`**
- Delete team (captain only)
- Requires: Authentication
- Response: Success message

**POST `/api/teams/:id/leave`**
- Leave a team
- Requires: Authentication
- Response: Success message

#### Team Invitations (`/api/teams/:teamId/invite`)

**POST `/api/teams/:teamId/invite`**
- Send team invitation
- Requires: Authentication (captain)
- Body: `{ invited_user_id }`
- Response: Invitation data

**GET `/api/teams/:teamId/invitations`**
- Get team invitations
- Requires: Authentication (team member)
- Response: Invitation list

**GET `/api/teams/invitations/my`**
- Get user's invitations
- Requires: Authentication
- Response: Invitation list

**PUT `/api/teams/invitations/:invitationId/respond`**
- Respond to invitation
- Requires: Authentication
- Body: `{ status: 'accepted' | 'declined' }`
- Response: Updated invitation

**DELETE `/api/teams/invitations/:invitationId`**
- Cancel invitation
- Requires: Authentication (inviter)
- Response: Success message

#### Games (`/api/games`)

**GET `/api/games/active`**
- Get active games (public)
- Response: Active game list

**POST `/api/games`**
- Create game (admin only)
- Requires: Admin authentication
- Body: `{ title, description?, start_time, end_time }`
- Response: Game data

**GET `/api/games`**
- Get all games (admin sees all, users see active/completed)
- Requires: Authentication
- Response: Game list

**GET `/api/games/:id`**
- Get game by ID
- Response: Game data

**PUT `/api/games/:id`**
- Update game (admin only)
- Requires: Admin authentication
- Body: `{ title?, description?, start_time?, end_time?, status? }`
- Response: Updated game data

**DELETE `/api/games/:id`**
- Delete game (admin only)
- Requires: Admin authentication
- Response: Success message
- **Note**: Cascades delete all related data (rounds, questions, answers, submissions)

**POST `/api/games/:id/join`**
- Join game as team
- Requires: Authentication (captain)
- Body: `{ team_id }`
- Response: Participation data

**POST `/api/games/:id/leave`**
- Leave game
- Requires: Authentication (captain)
- Body: `{ team_id }`
- Response: Success message

**GET `/api/games/:id/rounds`**
- Get game rounds
- Requires: Authentication
- Query params: `enabled_only?` (admin can see all)
- Response: Round list with questions

**PUT `/api/games/:gameId/rounds/:roundId`**
- Update round
- Requires: Admin authentication
- Body: `{ name?, description?, type?, enabled? }`
- Response: Updated round data

**POST `/api/games/:gameId/submit`**
- Submit answers for a round
- Requires: Authentication (captain)
- Body: `{ team_id, round_id, answers: { [questionId]: { main?, bonus?, answers? } } }`
- Response: Submission data

#### Answers (`/api/games/:gameId/answers`)

**GET `/api/games/:gameId/answers`**
- Get all answers for a game (admin)
- Requires: Admin authentication
- Response: Answer list with scoring data

**PUT `/api/games/:gameId/answers/:answerId`**
- Update answer points
- Requires: Admin authentication
- Body: `{ points }`
- Response: Updated answer data

**POST `/api/games/:gameId/answers/:answerId/ai-score`**
- AI score an answer
- Requires: Admin authentication
- Response: Scoring result

**POST `/api/games/:gameId/answers/ai-score-all`**
- AI score all unscored answers
- Requires: Admin authentication
- Response: Scoring summary

**PUT `/api/games/:gameId/answers/round/:roundId/submission/:submissionId`**
- Update all points for a round submission
- Requires: Admin authentication
- Body: `{ updates: [{ answerId, points }] }`
- Response: Success message

**GET `/api/games/:gameId/leaderboard`**
- Get game leaderboard
- Response: Sorted team scores

---

## Authentication & Security

### JWT Token Structure

```json
{
  "userId": 1,
  "username": "admin",
  "role": "admin",
  "iat": 1234567890,
  "exp": 1234654290
}
```

### Token Generation

- **Algorithm**: HS256
- **Expiration**: 24 hours
- **Issuer**: 'trivia-app'
- **Secret**: From `JWT_SECRET` environment variable

### Password Hashing

- **Algorithm**: bcrypt
- **Rounds**: 12 (configurable via `BCRYPT_ROUNDS`)
- **Storage**: Only hashed passwords stored in database

### Security Headers (Helmet)

- Content Security Policy
- XSS Protection
- Frame Options
- MIME Type Sniffing Protection

### Rate Limiting

- **Window**: 5 minutes (configurable)
- **Max Requests**: 1000 per window (configurable)
- **Applied to**: All routes

### CORS Configuration

- Development: Allows specific IPs
- Production: Configure allowed origins

---

## Scoring Algorithm

### Fuzzy Matching

Uses Levenshtein distance algorithm:

```typescript
similarity = (maxLen - distance) / maxLen
```

### Scoring Thresholds

- **≥70% similarity**: Full points
- **50-69% similarity**: Half points
- **<50% similarity**: 0 points

### Multi-Answer Scoring

For picture/media rounds with multiple correct answers:

1. Split team answer by delimiters (commas, semicolons, etc.)
2. For each correct answer, find best match in team answers
3. Award points based on similarity thresholds
4. Sum all matched points

### Normalization

- Case-insensitive comparison
- Whitespace trimming
- Special character handling

---

## Request Logging

### Log File Location

`logs/requests-YYYY-MM-DD.log`

### Log Format

Each line is a JSON object:

```json
{
  "timestamp": "2025-10-31T12:34:56.789Z",
  "method": "POST",
  "url": "/api/games/5/submit",
  "path": "/api/games/5/submit",
  "ip": "192.168.1.100",
  "user": "testuser",
  "queryParams": null,
  "body": { "team_id": 1, "answers": {...} },
  "statusCode": 200,
  "error": null,
  "responseTime": 45
}
```

### Logged Information

- Timestamp (ISO 8601)
- HTTP method
- Full URL
- Route path
- Client IP address
- Authenticated user (if any)
- GET query parameters
- POST request body (sensitive fields redacted)
- HTTP response status code
- Error messages (if any)
- Response time (milliseconds)

### Security

- Passwords and sensitive fields are redacted as `[REDACTED]`
- Invalid tokens don't cause errors (user set to null)
- Logging failures don't affect request processing

---

## Development Setup

### Prerequisites

- Node.js v14 or higher
- npm v6 or higher
- Git

### Installation Steps

1. **Clone repository**
   ```bash
   git clone <repository-url>
   cd "Trivia App 2"
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment**
   ```bash
   cp env.example .env
   # Edit .env with your settings
   ```

4. **Initialize database**
   ```bash
   npm run db:migrate
   npm run db:seed
   ```

5. **Build TypeScript**
   ```bash
   npm run build
   ```

6. **Start development server**
   ```bash
   npm run dev
   ```

### NPM Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Compile TypeScript to JavaScript
- `npm start` - Start production server
- `npm run db:migrate` - Run database migrations
- `npm run db:seed` - Seed database with sample data

### Development Workflow

1. Make changes in `src/` directory
2. TypeScript files are automatically compiled to `dist/`
3. Frontend files in `public/` are served directly
4. Restart server to see backend changes (or use nodemon in dev mode)

---

## Deployment

### Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Configure strong `JWT_SECRET`
- [ ] Set appropriate `BCRYPT_ROUNDS` (12 is recommended)
- [ ] Configure CORS for production domain
- [ ] Set up SSL/TLS certificates
- [ ] Configure reverse proxy (nginx/Apache)
- [ ] Set up database backups
- [ ] Configure log rotation
- [ ] Set up monitoring

### Environment Variables

Required variables:

```env
NODE_ENV=production
PORT=3000
DATABASE_PATH=./data/trivia.db
JWT_SECRET=<strong-random-secret>
BCRYPT_ROUNDS=12
RATE_LIMIT_WINDOW_MS=300000
RATE_LIMIT_MAX_REQUESTS=100
```

Optional:

```env
HOST=yourdomain.com
```

### Reverse Proxy (nginx example)

```nginx
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### Database Backup

```bash
# Backup
cp data/trivia.db data/trivia.db.backup

# Restore
cp data/trivia.db.backup data/trivia.db
```

---

## Configuration

### Server Configuration

See `src/server.ts` for server setup:

- Port configuration
- CORS settings
- Rate limiting
- Security headers
- Static file serving

### Database Configuration

See `src/database/connection.ts`:

- Database path
- Connection options
- Error handling

### Frontend Configuration

- API base URL: Hardcoded to `/api`
- Token storage: `localStorage.getItem('token')`
- Session management: Client-side only

---

## Error Handling

### Error Types

1. **Authentication Errors** (401)
   - Invalid token
   - Expired token
   - Missing authentication

2. **Authorization Errors** (403)
   - Insufficient permissions
   - Resource ownership violations

3. **Validation Errors** (400)
   - Invalid input data
   - Missing required fields

4. **Not Found Errors** (404)
   - Resource doesn't exist
   - Route not found

5. **Server Errors** (500)
   - Database errors
   - Unexpected exceptions

### Error Response Format

```json
{
  "success": false,
  "error": "Error message"
}
```

### Error Logging

- All errors logged to console
- Request errors logged to request log file
- Stack traces in development mode only

---

## Performance Considerations

### Database Optimization

- Indexes on foreign keys
- Indexes on frequently queried columns
- Efficient JOIN queries
- Transaction management for bulk operations

### API Optimization

- Pagination for large datasets
- Selective field queries
- Caching considerations (not implemented)
- Connection pooling (SQLite limitations)

### Frontend Optimization

- Minimal JavaScript bundles
- No framework overhead
- Efficient DOM manipulation
- LocalStorage for session data

### Scalability Notes

**Current Limitations:**
- SQLite is file-based (single writer)
- No horizontal scaling support
- Single server deployment

**For Production Scale:**
- Consider PostgreSQL/MySQL for database
- Implement Redis for caching
- Add load balancing for multiple servers
- Implement WebSocket for real-time updates

---

## Security Considerations

### Implemented

✅ JWT authentication
✅ Password hashing (bcrypt)
✅ SQL injection protection (parameterized queries)
✅ XSS protection (Helmet)
✅ CORS configuration
✅ Rate limiting
✅ Input validation
✅ Sensitive data redaction in logs

### Recommendations

- Implement HTTPS in production
- Regular security audits
- Database encryption at rest
- Regular dependency updates
- Security monitoring

---

## Troubleshooting

### Common Issues

**Database locked**
- Solution: Ensure only one process accesses database

**Port already in use**
- Solution: Change PORT in .env or kill process on port

**Token expired**
- Solution: User must re-login (24 hour expiration)

**CORS errors**
- Solution: Update CORS configuration in server.ts

**Build errors**
- Solution: Check TypeScript version, run `npm install`

---

## Contributing

### Code Style

- TypeScript strict mode
- ES6+ features
- Async/await preferred over promises
- Consistent naming conventions

### Testing

- Manual testing recommended
- Test all user flows
- Test admin functionality
- Verify error handling

---

## License

This project is licensed under the MIT License.

---

**Last Updated**: October 2025
**Version**: 1.0

