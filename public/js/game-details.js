class GameDetailsApp {
    constructor() {
        this.gameId = null;
        this.gameData = null;
        this.userTeams = [];
        this.participatingTeams = [];
        this.token = localStorage.getItem('token');
    }

    async init() {
        await this.checkAuth();
        this.getGameIdFromUrl();
        this.setupEventListeners();
        await this.loadUserProfile();
        await this.loadGameDetails();
    }

    getGameIdFromUrl() {
        const urlParams = new URLSearchParams(window.location.search);
        this.gameId = urlParams.get('id');
        
        if (!this.gameId) {
            this.showError('No game ID provided');
            return;
        }
    }

    async checkAuth() {
        if (!this.token) {
            window.location.href = '/';
            return;
        }

        try {
            const response = await fetch('/api/auth/verify', {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (!response.ok) {
                localStorage.removeItem('token');
                window.location.href = '/';
                return;
            }
        } catch (error) {
            console.error('Auth check failed:', error);
            localStorage.removeItem('token');
            window.location.href = '/';
        }
    }

    async loadUserProfile() {
        try {
            const response = await fetch('/api/auth/profile', {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (response.ok) {
                const result = await response.json();
                this.user = result.data;
                
                // Show user navigation and hide auth navigation
                document.getElementById('navAuth').style.display = 'none';
                document.getElementById('navUser').style.display = 'flex';
                document.getElementById('userName').textContent = this.user.username;
                
                // Show admin link if user is admin
                if (this.user.role === 'admin') {
                    document.getElementById('adminLink').style.display = 'block';
                }
            }
        } catch (error) {
            console.error('Error loading user profile:', error);
        }
    }

    setupEventListeners() {
        // Navigation links
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const page = e.target.getAttribute('data-page');
                if (page) this.navigateToPage(page);
            });
        });

        // Back button
        document.getElementById('backBtn').addEventListener('click', () => {
            window.location.href = '/#games';
        });

        // Back to games button (error state)
        document.getElementById('backToGamesBtn').addEventListener('click', () => {
            window.location.href = '/#games';
        });

        // Logout button
        document.getElementById('logoutBtn').addEventListener('click', () => {
            localStorage.removeItem('token');
            window.location.href = '/';
        });
    }

    navigateToPage(page) {
        // Navigate to the main app and let it handle the page routing
        if (page === 'admin') {
            window.location.href = '/admin.html';
        } else {
            // For all other pages, go to the main app with the page as a hash
            window.location.href = `/#${page}`;
        }
    }

    async loadGameDetails() {
        try {
            this.showLoading();

            // Load game details
            const gameResponse = await fetch(`/api/games/${this.gameId}`, {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (!gameResponse.ok) {
                if (gameResponse.status === 404) {
                    this.showError('Game not found');
                    return;
                }
                throw new Error('Failed to load game details');
            }

            const gameResult = await gameResponse.json();
            this.gameData = gameResult.data;

            // Load user's teams
            await this.loadUserTeams();

            // Load participating teams
            await this.loadParticipatingTeams();

            // Display the game details
            this.displayGameDetails();

        } catch (error) {
            console.error('Error loading game details:', error);
            this.showError('Failed to load game details');
        }
    }

    async loadUserTeams() {
        try {
            const response = await fetch('/api/teams/my-teams', {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (response.ok) {
                const result = await response.json();
                this.userTeams = result.data || [];
            }
        } catch (error) {
            console.error('Error loading user teams:', error);
        }
    }

    async loadParticipatingTeams() {
        try {
            const response = await fetch(`/api/games/${this.gameId}/participants`, {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (response.ok) {
                const result = await response.json();
                this.participatingTeams = result.data || [];
            }
        } catch (error) {
            console.error('Error loading participating teams:', error);
        }
    }

    displayGameDetails() {
        this.hideLoading();

        // Update page title
        document.title = `${this.gameData.title} - Hackathon Trivia App`;

        // Update game information
        document.getElementById('gameTitle').textContent = this.gameData.title;
        document.getElementById('gameDescription').textContent = this.gameData.description || 'No description provided';
        document.getElementById('gameStartTime').textContent = this.formatDateTime(this.gameData.start_time);
        document.getElementById('gameEndTime').textContent = this.formatDateTime(this.gameData.end_time);
        document.getElementById('gameCreator').textContent = this.gameData.created_by_username || 'Unknown';

        // Update game status
        const statusElement = document.getElementById('gameStatus');
        const isActive = this.isGameActive();
        statusElement.textContent = isActive ? 'active' : 'inactive';
        statusElement.className = `game-status ${isActive ? 'active' : 'inactive'}`;

        // Update duration
        const duration = this.calculateDuration();
        document.getElementById('gameDuration').textContent = `Duration: ${duration}`;

        // Display action buttons (Play and Leaderboard buttons)
        this.displayActionButtons();

        // Display team actions if user has teams
        this.displayTeamActions();

        // Display participating teams
        this.displayParticipatingTeams();

        // Show the game details
        document.getElementById('gameDetails').style.display = 'block';
    }

    displayActionButtons() {
        const actionButtonsContainer = document.getElementById('actionButtons');
        const isActive = this.isGameActive();

        let actionButtons = [];

        // Always show Leaderboard button for all users
        actionButtons.push(`
            <button class="btn-leaderboard" id="leaderboardBtn">
                <i class="fas fa-trophy"></i>
                View Leaderboard
            </button>
        `);

        // Show Play button only if game is active and user is logged in
        if (isActive && this.user) {
            // Check if user is a captain of any participating team
            const captainTeams = this.userTeams.filter(team => team.role === 'captain');
            const participatingTeamIds = this.participatingTeams.map(team => team.id);
            const hasParticipatingTeam = captainTeams.some(team => participatingTeamIds.includes(team.id));

            if (hasParticipatingTeam) {
                actionButtons.push(`
                    <button class="btn-play" id="playBtn">
                        <i class="fas fa-play"></i>
                        Play Game
                    </button>
                `);
            }
        }

        if (actionButtons.length > 0) {
            actionButtonsContainer.innerHTML = actionButtons.join('');
            actionButtonsContainer.style.display = 'flex';
            
            // Add event listeners
            this.setupActionButtonListeners();
        } else {
            actionButtonsContainer.style.display = 'none';
        }
    }

    setupActionButtonListeners() {
        // Leaderboard button
        const leaderboardBtn = document.getElementById('leaderboardBtn');
        if (leaderboardBtn) {
            leaderboardBtn.addEventListener('click', () => this.viewLeaderboard());
        }

        // Play button
        const playBtn = document.getElementById('playBtn');
        if (playBtn) {
            playBtn.addEventListener('click', () => this.startGame());
        }
    }

    viewLeaderboard() {
        // Navigate to leaderboard page
        window.location.href = `/leaderboard.html?gameId=${this.gameId}`;
    }

    startGame() {
        // Find the participating team for this user
        const captainTeams = this.userTeams.filter(team => team.role === 'captain');
        const participatingTeamIds = this.participatingTeams.map(team => team.id);
        const userParticipatingTeam = captainTeams.find(team => participatingTeamIds.includes(team.id));
        
        if (!userParticipatingTeam) {
            this.showToast('You must be a captain of a participating team to play', 'error');
            return;
        }
        
        // Open game play page in new window
        const gamePlayUrl = `/game-play.html?gameId=${this.gameId}&teamId=${userParticipatingTeam.id}`;
        window.open(gamePlayUrl, '_blank', 'width=1200,height=800,scrollbars=yes,resizable=yes');
    }

    isGameActive() {
        const now = new Date();
        const startTime = new Date(this.gameData.start_time);
        const endTime = new Date(this.gameData.end_time);
        
        return now >= startTime && now <= endTime;
    }

    calculateDuration() {
        const startTime = new Date(this.gameData.start_time);
        const endTime = new Date(this.gameData.end_time);
        const diffMs = endTime - startTime;
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        
        if (diffDays === 1) {
            return '1 day';
        } else if (diffDays < 7) {
            return `${diffDays} days`;
        } else {
            const weeks = Math.ceil(diffDays / 7);
            return weeks === 1 ? '1 week' : `${weeks} weeks`;
        }
    }

    displayTeamActions() {
        const teamActionsSection = document.getElementById('teamActions');
        const teamActionContent = document.getElementById('teamActionContent');

        if (this.userTeams.length === 0) {
            teamActionsSection.style.display = 'none';
            return;
        }

        // Check if user is captain of any team
        const captainTeams = this.userTeams.filter(team => team.role === 'captain');
        
        if (captainTeams.length === 0) {
            teamActionsSection.style.display = 'none';
            return;
        }

        // Check which teams are already participating
        const participatingTeamIds = this.participatingTeams.map(team => team.id);
        const availableTeams = captainTeams.filter(team => !participatingTeamIds.includes(team.id));

        if (availableTeams.length > 0) {
            teamActionContent.innerHTML = `
                <p>As a team captain, you can register your teams for this game:</p>
                <div class="team-list">
                    ${availableTeams.map(team => `
                        <div class="team-item">
                            <div class="team-info">
                                <h4>${team.name}</h4>
                                <p>${team.description || 'No description'}</p>
                            </div>
                            <button class="btn btn-primary join-game-btn" data-team-id="${team.id}">
                                My team will attend
                            </button>
                        </div>
                    `).join('')}
                </div>
            `;

            // Add event listeners for join buttons
            teamActionContent.querySelectorAll('.join-game-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const teamId = e.target.getAttribute('data-team-id');
                    this.joinGame(teamId);
                });
            });

            teamActionsSection.style.display = 'block';
        } else {
            // Hide the team actions section if no teams can join
            teamActionsSection.style.display = 'none';
        }
    }

    async joinGame(teamId) {
        try {
            const response = await fetch(`/api/games/${this.gameId}/join`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify({ team_id: parseInt(teamId) })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to join game');
            }

            this.showToast('Team successfully registered for the game!', 'success');
            
            // Reload the page to update the display
            setTimeout(() => {
                window.location.reload();
            }, 1500);

        } catch (error) {
            console.error('Error joining game:', error);
            this.showToast(`Failed to join game: ${error.message}`, 'error');
        }
    }

    async removeTeamFromGame(teamId) {
        if (!confirm('Are you sure you want to remove your team from this game?')) {
            return;
        }

        console.log('Removing team from game:', { teamId, gameId: this.gameId });
        const requestBody = { team_id: parseInt(teamId) };
        console.log('Request body:', requestBody);

        try {
            const response = await fetch(`/api/games/${this.gameId}/leave`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify(requestBody)
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to remove team from game');
            }

            this.showToast('Team successfully removed from the game!', 'success');
            
            // Reload the page to update the display
            setTimeout(() => {
                window.location.reload();
            }, 1500);

        } catch (error) {
            console.error('Error removing team from game:', error);
            this.showToast(`Failed to remove team: ${error.message}`, 'error');
        }
    }

    displayParticipatingTeams() {
        const container = document.getElementById('participatingTeams');

        if (this.participatingTeams.length === 0) {
            container.innerHTML = `
                <p class="no-teams">No teams have registered for this game yet.</p>
            `;
            return;
        }

        // Get user's captain teams to check if they can remove teams
        const captainTeams = this.userTeams.filter(team => team.role === 'captain');
        const captainTeamIds = captainTeams.map(team => team.id);

        container.innerHTML = `
            <div class="teams-grid">
                ${this.participatingTeams.map(team => {
                    const canRemove = captainTeamIds.includes(team.id);
                    return `
                        <div class="team-card">
                            <h4>${team.name}</h4>
                            <p>${team.description || 'No description'}</p>
                            <div class="team-meta">
                                <span><i class="fas fa-users"></i> ${team.member_count || 0} members</span>
                                <span><i class="fas fa-crown"></i> ${team.captain_name || 'Unknown captain'}</span>
                            </div>
                            ${canRemove ? `
                                <div class="team-actions">
                                    <button class="btn btn-danger remove-team-btn" data-team-id="${team.id}">
                                        Remove Team
                                    </button>
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;

        // Add event listeners for remove team buttons
        container.querySelectorAll('.remove-team-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const teamId = e.target.getAttribute('data-team-id');
                this.removeTeamFromGame(teamId);
            });
        });
    }

    formatDateTime(dateString) {
        const date = new Date(dateString);
        return date.toLocaleString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    showLoading() {
        document.getElementById('loading').style.display = 'block';
        document.getElementById('gameDetails').style.display = 'none';
        document.getElementById('errorState').style.display = 'none';
    }

    hideLoading() {
        document.getElementById('loading').style.display = 'none';
    }

    showError(message) {
        this.hideLoading();
        document.getElementById('gameDetails').style.display = 'none';
        document.getElementById('errorState').style.display = 'block';
        
        const errorElement = document.querySelector('#errorState h2');
        if (errorElement) {
            errorElement.textContent = message;
        }
    }

    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        
        document.getElementById('toastContainer').appendChild(toast);
        
        // Auto remove after 3 seconds
        setTimeout(() => {
            toast.remove();
        }, 3000);
    }
}

// Initialize the app when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new GameDetailsApp().init();
});
