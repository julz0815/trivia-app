// Admin Games Page JavaScript
class AdminGamesApp {
    constructor() {
        this.currentUser = null;
        this.init();
    }

    async init() {
        await this.checkAuth();
        await this.loadGames();
    }

    async checkAuth() {
        const token = localStorage.getItem('token');
        if (!token) {
            window.location.href = '/';
            return;
        }

        try {
            const response = await fetch('/api/auth/profile', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) {
                throw new Error('Authentication failed');
            }

            const result = await response.json();
            this.currentUser = result.data;
            
            // Security: backend enforces admin checks via 403 response

            document.getElementById('navUser').textContent = this.currentUser.username;
        } catch (error) {
            console.error('Auth check failed:', error);
            localStorage.removeItem('token');
            window.location.href = '/';
        }
    }

    async loadGames() {
        const container = document.getElementById('gamesList');
        const spinner = document.getElementById('loadingSpinner');
        
        try {
            if (spinner) {
                spinner.style.display = 'block';
            }
            container.innerHTML = '';

            const response = await fetch('/api/games', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (!response.ok) {
                throw new Error('Failed to load games');
            }

            const result = await response.json();
            if (spinner) {
                spinner.style.display = 'none';
            }

            // Handle different response formats
            const games = result.data || result;
            
            // Debug: Log the games data to see what we're getting
            console.log('Games API response:', result);
            console.log('Games data:', games);
            
            if (!Array.isArray(games)) {
                console.error('Games data is not an array:', games);
                container.innerHTML = '<p class="text-center text-danger">Error: Invalid data format received from server.</p>';
                return;
            }

            if (games.length === 0) {
                container.innerHTML = '<p class="text-center">No games found.</p>';
                return;
            }

            container.innerHTML = games.map(game => `
                <div class="admin-item">
                    <div class="admin-item-info">
                        <h4>${game.title || 'Unnamed Game'}</h4>
                        <p>${game.description || 'No description'}</p>
                        <p><small>${new Date(game.start_time).toLocaleString()} - ${new Date(game.end_time).toLocaleString()}</small></p>
                    </div>
                    <div class="admin-item-actions">
                        <button class="btn btn-primary btn-sm edit-game-btn" data-game-id="${game.id}">Edit</button>
                        <button class="btn btn-danger btn-sm delete-game-btn" data-game-id="${game.id}">Delete</button>
                    </div>
                </div>
            `).join('');

            // Add event listeners
            container.querySelectorAll('.edit-game-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const gameId = e.target.getAttribute('data-game-id');
                    this.editGame(gameId);
                });
            });


            container.querySelectorAll('.delete-game-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const gameId = e.target.getAttribute('data-game-id');
                    this.deleteGame(gameId);
                });
            });

        } catch (error) {
            console.error('Error loading games:', error);
            if (spinner) {
                spinner.style.display = 'none';
            }
            container.innerHTML = '<p class="text-center text-danger">Error loading games. Please try again.</p>';
        }
    }

    editGame(gameId) {
        // Navigate to game editor page
        window.location.href = `/admin-game-editor.html?id=${gameId}`;
    }

    viewGame(gameId) {
        // For now, show an alert with game details
        const gameElement = document.querySelector(`[data-game-id="${gameId}"]`).closest('.admin-item');
        const name = gameElement.querySelector('h4').textContent;
        const description = gameElement.querySelector('p').textContent;
        const timeInfo = gameElement.querySelector('small').textContent;
        
        alert(`Game Details:\n\nName: ${name}\nDescription: ${description}\nTime: ${timeInfo}\n\nDetailed view functionality will be implemented in a future update.`);
    }

    async handleUpdateGame() {
        const form = document.getElementById('editGameForm');
        const formData = new FormData(form);
        const gameData = Object.fromEntries(formData);

        try {
            const response = await fetch(`/api/games/${gameData.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify(gameData)
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to update game');
            }

            closeModal('editGameModal');
            await this.loadGames();
            alert('Game updated successfully!');
        } catch (error) {
            console.error('Error updating game:', error);
            alert('Error updating game: ' + error.message);
        }
    }

    async deleteGame(gameId) {
        if (!confirm('Are you sure you want to delete this game? This action cannot be undone.')) {
            return;
        }

        try {
            const response = await fetch(`/api/games/${gameId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to delete game');
            }

            await this.loadGames();
            alert('Game deleted successfully!');
        } catch (error) {
            console.error('Error deleting game:', error);
            alert('Error deleting game: ' + error.message);
        }
    }
}

// Global functions
function showAddGameModal() {
    document.getElementById('addGameModal').style.display = 'flex';
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

async function handleAddGame() {
    const form = document.getElementById('addGameForm');
    const formData = new FormData(form);
    const gameData = Object.fromEntries(formData);

    try {
        const response = await fetch('/api/games', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify(gameData)
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to create game');
        }

        closeModal('addGameModal');
        form.reset();
        await app.loadGames();
        alert('Game created successfully!');
    } catch (error) {
        console.error('Error creating game:', error);
        alert('Error creating game: ' + error.message);
    }
}

function logout() {
    localStorage.removeItem('token');
    window.location.href = '/';
}

// Initialize app when DOM is loaded
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new AdminGamesApp();
    
    // Add event listeners for modal controls
    document.getElementById('showAddGameBtn').addEventListener('click', showAddGameModal);
    document.getElementById('logoutBtn').addEventListener('click', logout);
    
    // Modal close buttons
    document.getElementById('closeAddGameModal').addEventListener('click', () => closeModal('addGameModal'));
    document.getElementById('closeEditGameModal').addEventListener('click', () => closeModal('editGameModal'));
    
    // Modal action buttons
    document.getElementById('cancelAddGame').addEventListener('click', () => closeModal('addGameModal'));
    document.getElementById('submitAddGame').addEventListener('click', handleAddGame);
    document.getElementById('cancelEditGame').addEventListener('click', () => closeModal('editGameModal'));
    document.getElementById('submitEditGame').addEventListener('click', () => app.handleUpdateGame());
});
