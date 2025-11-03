# Hackathon Trivia App - User Guide

Welcome to the Hackathon Trivia App! This guide will help you understand how to play the game as a user and how to manage it as an administrator.

## Table of Contents

1. [Getting Started](#getting-started)
2. [User Guide](#user-guide)
   - [Registration & Login](#registration--login)
   - [Creating a Team](#creating-a-team)
   - [Joining a Game](#joining-a-game)
   - [Playing the Game](#playing-the-game)
   - [Viewing Scores](#viewing-scores)
3. [Admin Guide](#admin-guide)
   - [User Management](#user-management)
   - [Team Management](#team-management)
   - [Game Creation](#game-creation)
   - [Answer Review & Scoring](#answer-review--scoring)
4. [Round Types](#round-types)
5. [Scoring System](#scoring-system)

---

## Getting Started

### Accessing the App

1. Open your web browser and navigate to the app URL
2. If you don't have an account, click "Register" to create one
3. If you already have an account, click "Login"

### First Steps

1. **Create or Join a Team**: You need to be part of a team to participate in games
2. **Wait for Games**: Admins will create trivia games that teams can join
3. **Play and Compete**: Once a game is active, join it and start answering questions!

---

## User Guide

### Registration & Login

#### Creating an Account

1. Click the "Register" button on the home page
2. Fill in the required information:
   - **Username**: Choose a unique username (3-50 characters, letters, numbers, underscores, and hyphens only)
   - **Email**: Enter a valid email address
   - **Password**: Must be at least 8 characters with:
     - One uppercase letter
     - One lowercase letter
     - One number
3. Click "Register" to create your account
4. You'll be automatically logged in after registration

#### Logging In

1. Click the "Login" button
2. Enter your username and password
3. Click "Login"
4. You'll be redirected to the home page

**Note**: Your session will remain active for 24 hours. You'll need to log in again after your token expires.

### Creating a Team

Teams are essential for participating in trivia games. Only team captains can submit answers.

#### Create Your Own Team

1. Navigate to the "Teams" page
2. Click "Create Team"
3. Fill in the team details:
   - **Team Name**: Choose a memorable name for your team
   - **Description** (optional): Add a description of your team
4. Click "Create"
5. You'll automatically become the team captain

#### Inviting Members

1. Go to your team's page
2. Click "Invite Member"
3. Search for users by username
4. Select the user you want to invite
5. They'll receive a notification and can accept or decline

#### Joining a Team via Invitation

1. If you've been invited to a team, go to the "Teams" page
2. You'll see pending invitations
3. Click "Accept" to join the team or "Decline" to reject the invitation

#### Leaving a Team

1. Go to the "Teams" page
2. Find the team you want to leave
3. Click "Leave Team"
4. **Note**: If you're the captain, you'll need to transfer captaincy or delete the team

### Joining a Game

1. Navigate to the "Games" page
2. You'll see a list of available games:
   - **Scheduled**: Games that haven't started yet
   - **Active**: Games currently in progress (you can join these)
   - **Completed**: Games that have finished
3. Click on an active game to view details
4. Click "Join Game" to participate
5. **Important**: Only team captains can join games on behalf of their team

### Playing the Game

#### Game Interface

Once you've joined a game, you'll see:

- **Round List**: All available rounds for the game
- **Round Information**: Each round shows:
  - Round name and description
  - Round type (Text, Picture, or Media)
  - Number of questions
  - Status (enabled/disabled)

#### Answering Questions

**Important**: Only team captains can submit answers for their team.

1. **Navigate to a Round**: Click on a round to expand it and see all questions
2. **Answer Questions**: 
   - For **Text Questions**: Type your answer in the text field
   - For **Picture Rounds**: Identify items in images and provide answers
   - For **Media Rounds**: Listen/watch media and provide answers
3. **Bonus Questions**: Some questions have bonus parts - look for the "Bonus" label
4. **Submit Your Round**: 
   - Fill in all answers for a round
   - Click "Submit Round [Round Name]" button
   - **Warning**: Once submitted, you cannot change your answers!

#### Answer Submission Rules

- You can submit answers for each round separately
- You can only submit each round once
- Make sure all team members have agreed on answers before submitting
- Answers are automatically scored, but admins can review and adjust

### Viewing Scores

#### During the Game

1. Navigate to the "Leaderboard" page
2. Select the game you're interested in
3. View the current rankings:
   - Team names
   - Total points
   - Number of questions answered
   - Number of correct answers

#### After the Game

1. Go to the game details page
2. View the final leaderboard
3. See detailed statistics for your team

---

## Admin Guide

### Accessing Admin Features

To access admin features:

1. Log in with an admin account
2. Navigate to the "Admin Panel" from the navigation menu
3. You'll see different sections:
   - Users
   - Teams
   - Games
   - Game Editor

### User Management

#### Viewing All Users

1. Go to Admin Panel → Users
2. You'll see a list of all registered users with:
   - Username
   - Email
   - Role (user/admin)
   - Account creation date

#### Modifying Users

1. Click on a user to view details
2. You can:
   - **Change Role**: Make a user an admin or remove admin privileges
   - **Reset Password**: Generate a new password for the user
   - **Delete User**: Remove a user account (use with caution!)

### Team Management

#### Viewing Teams

1. Go to Admin Panel → Teams
2. See all teams with:
   - Team name
   - Captain information
   - Member count
   - Creation date

#### Managing Teams

1. Click on a team to see details
2. View team members
3. **Note**: Teams are self-managed by captains, but admins can view all information

### Game Creation

Creating a game is the core admin function. Here's how to do it:

#### Step 1: Create the Game

1. Go to Admin Panel → Games
2. Click "Create New Game"
3. Fill in game details:
   - **Title**: Name of the trivia game
   - **Description**: Optional description for players
   - **Start Time**: When the game becomes active
   - **End Time**: When the game ends (teams can still submit until this time)
4. Click "Create Game"

#### Step 2: Add Rounds

1. Click on the game you just created
2. Click "Edit Game" to open the Game Editor
3. Go to "Rounds & Questions" tab
4. Click "Add Round"
5. Configure each round:
   - **Round Name**: e.g., "Round 1", "Picture Round", "Video Round"
   - **Description**: Optional description (useful for picture/media rounds)
   - **Round Type**: 
     - **Text Questions**: Standard text-based questions
     - **Picture Round**: Questions based on images (multiple answers per image)
     - **Media Round**: Questions based on audio/video (multiple answers per media)

#### Step 3: Add Questions

For each round:

1. Click "Add Question/Media" 
2. Configure the question:
   - **Question Text**: The question itself (optional for picture/media rounds)
   - **Answer**: The correct answer(s)
   - **Points**: Points awarded for correct answer
   - **Media** (for picture/media rounds): Upload image or media file

3. **Multiple Answers** (Picture/Media rounds):
   - Click "Add Answer" for each correct answer
   - Provide answer text, points, and optional description

4. **Bonus Questions**:
   - Enable "Bonus Question" checkbox
   - Add bonus question text
   - Add bonus answer
   - Set bonus points

#### Step 4: Enable Rounds

1. After creating all rounds and questions:
2. Use the "Enabled/Disabled" dropdown for each round
3. Only enabled rounds are visible to players
4. You can enable rounds during the game (useful for timed releases)

#### Step 5: Save the Game

1. Click "Save Game" in the top right
2. All changes are saved to the database
3. The game becomes available once the start time is reached

### Answer Review & Scoring

#### Accessing Submissions

1. Go to the Game Editor
2. Click on the "Answers" tab
3. You'll see:
   - Answers organized by round, then by team
   - Each answer shows:
     - Team name
     - Question text
     - Team's submitted answer
     - Correct answer
     - Current points
     - Suggested points (auto-scored)

#### Reviewing Answers

1. **Automatic Scoring**: 
   - The system automatically scores answers using fuzzy matching
   - Similarity-based scoring awards full or partial points

2. **Manual Review**:
   - Click on any answer to review it
   - Compare team answer with correct answer
   - Adjust points using the points input field
   - Click "Update Points" to save

3. **Bulk Updates**:
   - Use "Update All Points" to save all changes for a round at once
   - Use "AI Score" for automatic re-scoring (if available)

#### Picture/Media Round Matching

For rounds with multiple answers (picture/media):

1. The system tries to automatically match team answers to correct answers
2. If matching is unclear, use the dropdown to manually select the correct answer
3. The system shows:
   - "Auto-matched": System found a match automatically
   - "Manually selected": Admin chose the match
   - "No match found": No answer selected yet

#### Answer Status Indicators

- **Green background**: Correct answer (points > 0)
- **Red background**: Incorrect answer (points = 0)
- **Yellow border**: Team is missing some answers

---

## Round Types

### Text Questions

- Standard trivia questions
- One question per item
- One answer per question
- Can have bonus questions

**Example:**
- Question: "What is the capital of France?"
- Answer: "Paris"
- Points: 1

### Picture Rounds

- Questions based on images
- Multiple items to identify per image
- Multiple answers required
- Each answer can have different point values

**Example:**
- Image: Photo with 4 landmarks
- Answers: "Eiffel Tower" (1pt), "Notre-Dame" (1pt), "Louvre" (1pt), "Arc de Triomphe" (1pt)

### Media Rounds (Audio/Video)

- Questions based on audio or video clips
- Similar to picture rounds
- Multiple items to identify
- Each answer scored separately

**Example:**
- Audio: Movie quotes
- Answers: "The Godfather" (1pt), "Casablanca" (1pt), "Pulp Fiction" (1pt)

---

## Scoring System

### Automatic Scoring

The app uses intelligent fuzzy matching:

1. **Exact Match**: 100% similarity → Full points
2. **Close Match**: ≥70% similarity → Full points
3. **Partial Match**: 50-69% similarity → Half points
4. **No Match**: <50% similarity → 0 points

**Examples:**
- Team answer: "Paris" → Correct: "Paris" → ✅ Full points
- Team answer: "Paris" → Correct: "paris" → ✅ Full points (case-insensitive)
- Team answer: "Allentown PA" → Correct: "Allentown PA" → ✅ Full points
- Team answer: "Allen town" → Correct: "Allentown PA" → ✅ Full points (fuzzy match)

### Manual Scoring

Admins can override automatic scores:

1. Review the answer
2. Enter custom points (0 to max points)
3. Save the changes

### Final Scores

- Total points = Sum of all round scores
- Leaderboard sorted by total points (descending)
- Ties are possible (teams with same total points)

---

## Tips & Best Practices

### For Players

- **Team Communication**: Discuss answers with team members before submitting
- **Check Spelling**: The system is forgiving, but correct spelling helps
- **Read Carefully**: Pay attention to bonus questions
- **Submit on Time**: Once a round is submitted, you can't change it

### For Admins

- **Test Games**: Create a test game first to verify everything works
- **Enable Rounds Gradually**: Use the enable/disable feature to control round availability
- **Review Answers**: Always review picture/media round matches, especially early submissions
- **Backup Data**: Regularly backup your database
- **Monitor Logs**: Check request logs for any issues

---

## Troubleshooting

### Common Issues

**Q: I can't submit answers**
- A: Only team captains can submit answers. Check if you're the captain.

**Q: I can't join a game**
- A: Only team captains can join games. Make sure you're the captain of your team.

**Q: My answers aren't showing correct scores**
- A: Answers are auto-scored, but admins can review and adjust. Contact an admin.

**Q: I can't see a round**
- A: Rounds need to be enabled by an admin. The round might not be active yet.

**Q: As an admin, I can't enable a round**
- A: Make sure you've saved the game first. Try refreshing the page.

---

## Support

If you encounter issues not covered in this guide:

1. Check the troubleshooting section above
2. Review server logs (for admins)
3. Contact your system administrator

---

**Last Updated**: October 2025
**App Version**: 1.0

