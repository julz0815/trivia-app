class Leaderboard {
    constructor() {
        this.gameId = this.getGameIdFromUrl();
        this.token = localStorage.getItem('token');
        console.log('Leaderboard constructor - gameId:', this.gameId, 'URL:', window.location.href);
        this.init();
    }

    getGameIdFromUrl() {
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.get('gameId');
    }

    async init() {
        if (!this.gameId) {
            this.showError('Game ID not found in URL');
            return;
        }

        if (!this.token) {
            this.showError('Authentication required');
            return;
        }

        // Setup navigation and user profile
        await this.setupNavigation();
        
        try {
            await this.loadLeaderboard();
        } catch (error) {
            console.error('Error initializing leaderboard:', error);
            this.showError('Failed to load leaderboard');
        }
    }

    async setupNavigation() {
        // Load user profile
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

        // Setup navigation event listeners
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const page = e.target.getAttribute('data-page');
                if (page) this.navigateToPage(page);
            });
        });

        // Setup logout button
        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => {
                localStorage.removeItem('token');
                window.location.href = '/';
            });
        }

        // Setup back to game details button
        const backBtn = document.getElementById('backToGameDetailsBtn');
        if (backBtn) {
            backBtn.addEventListener('click', () => {
                this.goBack();
            });
        }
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

    async loadLeaderboard() {
        try {
            const response = await fetch(`/api/games/${this.gameId}/leaderboard`, {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (!response.ok) {
                throw new Error('Failed to load leaderboard');
            }

            const result = await response.json();
            if (result.success) {
                this.displayLeaderboard(result.data);
            } else {
                throw new Error(result.error || 'Failed to load leaderboard');
            }
        } catch (error) {
            console.error('Error loading leaderboard:', error);
            this.showError('Failed to load leaderboard: ' + error.message);
        }
    }

    displayLeaderboard(data) {
        const { game, rounds, leaderboard, stats } = data;

        // Update game info
        this.updateGameInfo(game);
        
        // Update stats
        this.updateStats(stats);

        // Display leaderboard
        this.displayTeamRankings(leaderboard);

        // Display round breakdown if there are teams
        if (leaderboard.length > 0) {
            this.displayRoundBreakdown(leaderboard, rounds);
        }
    }

    updateGameInfo(game) {
        document.getElementById('gameTitle').textContent = game.title;
        
        const statusElement = document.getElementById('gameStatus');
        statusElement.textContent = game.status;
        statusElement.className = `status-badge ${game.status.toLowerCase()}`;

        // Calculate duration
        const startDate = new Date(game.start_time);
        const endDate = new Date(game.end_time);
        const durationMs = endDate - startDate;
        const durationDays = Math.ceil(durationMs / (1000 * 60 * 60 * 24));
        const durationWeeks = Math.ceil(durationDays / 7);
        
        document.getElementById('gameDuration').textContent = `Duration: ${durationWeeks} week${durationWeeks !== 1 ? 's' : ''}`;
    }

    updateStats(stats) {
        document.getElementById('totalTeams').textContent = `${stats.totalTeams} team${stats.totalTeams !== 1 ? 's' : ''}`;
        document.getElementById('totalRounds').textContent = `${stats.totalRounds} round${stats.totalRounds !== 1 ? 's' : ''}`;
    }

    displayTeamRankings(leaderboard) {
        const container = document.getElementById('leaderboardList');
        
        if (leaderboard.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-users"></i>
                    <h3>No Teams Participating</h3>
                    <p>No teams have joined this game yet.</p>
                </div>
            `;
            return;
        }

        let html = '';
        
        leaderboard.forEach((team, index) => {
            const rankClass = this.getRankClass(team.rank);
            const medalIcon = this.getMedalIcon(team.rank);
            
            html += `
                <div class="team-rank-item ${rankClass}">
                    <div class="rank-number ${rankClass}">
                        ${medalIcon}${team.rank}
                    </div>
                    <div class="team-info">
                        <div class="team-name">${team.teamName}</div>
                        <div class="team-members">
                            <i class="fas fa-users"></i> ${team.memberCount} member${team.memberCount !== 1 ? 's' : ''}
                        </div>
                    </div>
                    <div class="team-score">
                        <div class="total-points">${team.totalPoints}</div>
                        <div class="points-label">points</div>
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;
    }

    displayRoundBreakdown(leaderboard, rounds) {
        const container = document.getElementById('roundBreakdown');
        const content = document.getElementById('roundBreakdownContent');
        
        container.style.display = 'block';
        
        let html = '';
        
        // Show breakdown for top 3 teams
        const topTeams = leaderboard.slice(0, 3);
        
        topTeams.forEach(team => {
            html += `
                <div style="margin-bottom: 1.5rem;">
                    <h4 style="color: #333; margin-bottom: 0.5rem;">
                        ${this.getMedalIcon(team.rank)} ${team.teamName} (${team.totalPoints} pts)
                    </h4>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.5rem;">
            `;
            
            team.roundScores.forEach(roundScore => {
                html += `
                    <div class="round-breakdown-item">
                        <span class="round-name">${roundScore.roundName}</span>
                        <span class="round-points">${roundScore.points} pts</span>
                    </div>
                `;
            });
            
            html += `
                    </div>
                </div>
            `;
        });

        content.innerHTML = html;
    }

    getRankClass(rank) {
        if (rank === 1) return 'first';
        if (rank === 2) return 'second';
        if (rank === 3) return 'third';
        return '';
    }

    getMedalIcon(rank) {
        if (rank === 1) return '🥇 ';
        if (rank === 2) return '🥈 ';
        if (rank === 3) return '🥉 ';
        return '';
    }

    showError(message) {
        const container = document.getElementById('leaderboardList');
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Error</h3>
                <p>${message}</p>
            </div>
        `;
    }

    goBack() {
        console.log('goBack() called with gameId:', this.gameId);
        // Go back to game details page (game details page uses 'id' parameter, not 'gameId')
        window.location.href = `/game-details.html?id=${this.gameId}`;
    }
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', () => {
    window.leaderboard = new Leaderboard();
});
