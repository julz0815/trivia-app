// Trivia App Frontend JavaScript

class TriviaApp {
    constructor() {
        this.apiBase = '/api';
        this.token = localStorage.getItem('token');
        this.user = null;
        this.currentPage = 'home';
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.checkAuth();
        
        // Check for hash-based routing
        const hash = window.location.hash.substring(1); // Remove the # symbol
        const page = hash || 'home';
        this.showPage(page);
    }

    setupEventListeners() {
        // Navigation
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const page = e.target.getAttribute('data-page');
                if (page) this.showPage(page);
            });
        });

        // Auth buttons
        document.getElementById('loginBtn').addEventListener('click', () => this.showPage('login'));
        document.getElementById('registerBtn').addEventListener('click', () => this.showPage('register'));
        document.getElementById('logoutBtn').addEventListener('click', () => this.logout());
        document.getElementById('showLogin').addEventListener('click', (e) => {
            e.preventDefault();
            this.showPage('login');
        });
        document.getElementById('showRegister').addEventListener('click', (e) => {
            e.preventDefault();
            this.showPage('register');
        });

        // Forms
        document.getElementById('loginForm').addEventListener('submit', (e) => this.handleLogin(e));
        document.getElementById('registerForm').addEventListener('submit', (e) => this.handleRegister(e));
        document.getElementById('profileForm').addEventListener('submit', (e) => this.handleUpdateProfile(e));
        document.getElementById('passwordForm').addEventListener('submit', (e) => this.handleChangePassword(e));

        // Buttons
        document.getElementById('refreshGames').addEventListener('click', () => this.loadGames());
        document.getElementById('createTeamBtn').addEventListener('click', () => this.showCreateTeamModal());
        document.getElementById('refreshUsers').addEventListener('click', () => this.loadUsers());
        document.getElementById('createGameBtn').addEventListener('click', () => this.showCreateGameModal());
        document.getElementById('refreshGamesAdmin').addEventListener('click', () => this.loadAdminGames());
        document.getElementById('refreshTeamsAdmin').addEventListener('click', () => this.loadAdminTeams());

        // Admin tabs
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.switchAdminTab(e.target.getAttribute('data-tab')));
        });

        // Modal
        document.getElementById('modalClose').addEventListener('click', () => this.hideModal());
        document.getElementById('modalOverlay').addEventListener('click', (e) => {
            if (e.target === e.currentTarget) this.hideModal();
        });

        // Mobile menu
        document.getElementById('navToggle').addEventListener('click', () => this.toggleMobileMenu());
    }

    async checkAuth() {
        if (!this.token) {
            this.showAuthButtons();
            return;
        }

        try {
            const response = await this.apiCall('/auth/verify', 'GET');
            if (response.success) {
                this.user = response.data.user;
                this.showUserInfo();
            } else {
                this.logout();
            }
        } catch (error) {
            console.error('Auth check failed:', error);
            this.logout();
        }
    }

    showAuthButtons() {
        document.getElementById('navAuth').style.display = 'flex';
        document.getElementById('navUser').style.display = 'none';
        document.getElementById('adminLink').style.display = 'none';
    }

    showUserInfo() {
        document.getElementById('navAuth').style.display = 'none';
        document.getElementById('navUser').style.display = 'flex';
        document.getElementById('userName').textContent = this.user.username;
        
        // Security: Check if user is admin by trying to access admin endpoint
        // Hide admin link if user doesn't have admin privileges
        this.checkAdminAccess();
    }
    
    async checkAdminAccess() {
        try {
            // Try to access admin endpoint to verify permissions
            const response = await fetch('/api/users/stats', {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });
            
            // If user can access admin endpoints (200), show admin link
            // If user gets 403, hide admin link
            const adminLinkEl = document.getElementById('adminLink');
            if (!adminLinkEl) return; // Safety check
            
            if (response.ok) {
                adminLinkEl.style.display = 'block';
            } else if (response.status === 403) {
                adminLinkEl.style.display = 'none';
            } else {
                adminLinkEl.style.display = 'none';
            }
        } catch (error) {
            // On error, hide admin link to be safe
            const adminLinkEl = document.getElementById('adminLink');
            if (adminLinkEl) {
                adminLinkEl.style.display = 'none';
            }
        }
    }

    async apiCall(endpoint, method = 'GET', data = null) {
        const options = {
            method,
            headers: {
                'Content-Type': 'application/json',
            }
        };

        if (this.token) {
            options.headers.Authorization = `Bearer ${this.token}`;
        }

        if (data) {
            options.body = JSON.stringify(data);
        }

        const response = await fetch(`${this.apiBase}${endpoint}`, options);
        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || 'API call failed');
        }

        return result;
    }

    showPage(pageName) {
        console.log('showPage called with:', pageName);
        // Hide all pages
        document.querySelectorAll('.page').forEach(page => {
            page.classList.remove('active');
        });

        // Show selected page
        const page = document.getElementById(`${pageName}Page`);
        console.log('Page element:', page);
        if (page) {
            page.classList.add('active');
            this.currentPage = pageName;
            console.log('Page set as active, loading data...');

            // Load page-specific data
            this.loadPageData(pageName);
        } else {
            console.error('Page not found:', pageName);
        }

        // Close mobile menu
        this.closeMobileMenu();
    }

    loadPageData(pageName) {
        switch (pageName) {
            case 'games':
                this.loadGames();
                break;
            case 'teams':
                this.loadTeams();
                break;
            case 'profile':
                this.loadProfile();
                break;
            case 'admin':
                // Redirect to admin.html instead of showing admin page in main app
                window.location.href = '/admin.html';
                break;
        }
    }

    async handleLogin(e) {
        e.preventDefault();
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        try {
            this.showLoading();
            const response = await this.apiCall('/auth/login', 'POST', data);
            
            if (response.success) {
                this.token = response.data.token;
                this.user = response.data.user;
                localStorage.setItem('token', this.token);
                this.showUserInfo();
                this.showToast('Login successful!', 'success');
                this.showPage('home');
            }
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async handleRegister(e) {
        e.preventDefault();
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        // Validate that passwords match
        if (data.password !== data.confirm_password) {
            this.showToast('Passwords do not match. Please try again.', 'error');
            return;
        }

        // Validate password strength
        if (data.password && data.password.length < 6) {
            this.showToast('Password must be at least 6 characters long.', 'error');
            return;
        }

        try {
            this.showLoading();
            const response = await this.apiCall('/auth/register', 'POST', data);
            
            if (response.success) {
                this.token = response.data.token;
                this.user = response.data.user;
                localStorage.setItem('token', this.token);
                this.showUserInfo();
                this.showToast('Registration successful!', 'success');
                this.showPage('home');
            }
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    logout() {
        this.token = null;
        this.user = null;
        localStorage.removeItem('token');
        this.showAuthButtons();
        this.showPage('home');
        this.showToast('Logged out successfully', 'success');
    }

    async loadGames() {
        try {
            const response = await this.apiCall('/games/active');
            this.displayGames(response.data);
        } catch (error) {
            this.showToast('Failed to load games', 'error');
        }
    }

    displayGames(games) {
        const container = document.getElementById('gamesList');
        if (games.length === 0) {
            container.innerHTML = '<p class="text-center">No active games available.</p>';
            return;
        }

        container.innerHTML = games.map(game => `
            <div class="game-card">
                <h3>${game.title}</h3>
                <p>${game.description || 'No description'}</p>
                <div class="game-meta">
                    <span class="game-status ${game.status}">${game.status}</span>
                    <span>${game.participant_count} teams</span>
                </div>
                <div class="game-actions">
                    <button class="btn btn-primary view-game-btn" data-game-id="${game.id}">View Details</button>
                </div>
            </div>
        `).join('');

        // Add event listeners for the buttons
        container.querySelectorAll('.view-game-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const gameId = e.target.getAttribute('data-game-id');
                this.viewGame(parseInt(gameId));
            });
        });
    }

    async loadTeams() {
        try {
            const response = await this.apiCall('/teams');
            this.displayTeams(response.data);
        } catch (error) {
            this.showToast('Failed to load teams', 'error');
        }
    }

    displayTeams(teams) {
        const container = document.getElementById('teamsList');
        if (teams.length === 0) {
            container.innerHTML = '<p class="text-center">No teams available.</p>';
            return;
        }

        // Check if current user is already a member of ANY team
        const isInAnyTeam = teams.some(team => 
            team.members && team.members.some(member => member.user_id === this.user?.id)
        );

        container.innerHTML = teams.map(team => {
            // Check if current user is a member of this specific team
            const isMember = team.members && team.members.some(member => member.user_id === this.user?.id);
            // Note: member.role here refers to team role (captain/member), not user.role
            const isCaptain = team.members && team.members.some(member => member.user_id === this.user?.id && member.role === 'captain');
            
            return `
                <div class="team-card">
                    <h3>${team.name}</h3>
                    <p>${team.description || 'No description'}</p>
                    <div class="team-meta">
                        <span>${team.member_count || team.members?.length || 0} members</span>
                        <span>Captain: ${team.captain_username || 'Unknown'}</span>
                        ${isCaptain ? '<span class="badge">You are Captain</span>' : ''}
                        ${isMember && !isCaptain ? '<span class="badge">Member</span>' : ''}
                    </div>
                    <div class="team-actions">
                        <button class="btn btn-primary view-team-btn" data-team-id="${team.id}">View Team</button>
                        ${!isInAnyTeam ? `<button class="btn btn-outline join-team-btn" data-team-id="${team.id}">Join Team</button>` : ''}
                        ${isMember && !isCaptain ? `<button class="btn btn-danger leave-team-btn" data-team-id="${team.id}">Leave Team</button>` : ''}
                    </div>
                </div>
            `;
        }).join('');

        // Add event listeners for the buttons
        container.querySelectorAll('.view-team-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const teamId = e.target.getAttribute('data-team-id');
                this.viewTeam(parseInt(teamId));
            });
        });

        container.querySelectorAll('.join-team-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const teamId = e.target.getAttribute('data-team-id');
                this.joinTeam(parseInt(teamId));
            });
        });

        container.querySelectorAll('.leave-team-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const teamId = e.target.getAttribute('data-team-id');
                this.leaveTeam(parseInt(teamId));
            });
        });
    }

    async loadProfile() {
        try {
            const response = await this.apiCall('/auth/profile');
            const user = response.data;
            
            document.getElementById('profileUsername').value = user.username;
            document.getElementById('profileEmail').value = user.email;
        } catch (error) {
            this.showToast('Failed to load profile', 'error');
        }
    }

    async handleUpdateProfile(e) {
        e.preventDefault();
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        try {
            this.showLoading();
            const response = await this.apiCall('/auth/profile', 'PUT', data);
            
            // Update the user object with new data
            if (response.data) {
                this.user = { ...this.user, ...response.data };
                
                // Update the top-level menu username display
                const usernameDisplay = document.getElementById('userName');
                if (usernameDisplay && data.username) {
                    usernameDisplay.textContent = data.username;
                }
            }
            
            this.showToast('Profile updated successfully!', 'success');
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async handleChangePassword(e) {
        e.preventDefault();
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        // Validate that new passwords match
        if (data.new_password !== data.confirm_new_password) {
            this.showToast('New passwords do not match. Please try again.', 'error');
            return;
        }

        // Validate password strength
        if (data.new_password && data.new_password.length < 6) {
            this.showToast('New password must be at least 6 characters long.', 'error');
            return;
        }

        try {
            this.showLoading();
            const response = await this.apiCall('/auth/profile', 'PUT', data);
            this.showToast('Password changed successfully!', 'success');
            e.target.reset();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async loadAdminData() {
        // Security: Don't check role on frontend, backend will enforce via 403
        // Attempting to access admin functions without proper role will fail on backend

        // Load all admin data
        this.loadUsers();
        this.loadAdminGames();
        this.loadAdminTeams();
        
        // Set the default tab to users and ensure it's active
        this.switchAdminTab('users');
    }

    async loadUsers() {
        try {
            const response = await this.apiCall('/users');
            this.displayUsers(response.data);
        } catch (error) {
            console.error('Error loading users:', error);
            this.showToast('Failed to load users', 'error');
        }
    }

  displayUsers(users) {
    console.log('displayUsers called with:', users);
    const container = document.getElementById('usersList');
    console.log('usersList container:', container);
    if (!container) {
      console.error('usersList container not found!');
      return;
    }
    if (users.length === 0) {
      container.innerHTML = '<p class="text-center">No users found.</p>';
      return;
    }
    
    console.log('About to set innerHTML for users');
    
    const htmlContent = users.map(user => `
      <div class="admin-item">
        <div class="admin-item-info">
          <h4>${user.username}</h4>
          <p>${user.email}${user.role ? ` • ${user.role}` : ''}</p>
        </div>
        <div class="admin-item-actions">
          <button class="btn btn-secondary btn-sm edit-user-btn" data-user-id="${user.id}">Edit</button>
          <button class="btn btn-outline btn-sm delete-user-btn" data-user-id="${user.id}">Delete</button>
        </div>
      </div>
    `).join('');
    
    console.log('Generated HTML:', htmlContent);
    container.innerHTML = htmlContent;
    console.log('Container innerHTML after setting:', container.innerHTML);
    
    // Force container to have proper dimensions
    container.style.display = 'block';
    container.style.visibility = 'visible';
    container.style.opacity = '1';
    container.style.width = '100%';
    container.style.minHeight = '200px';
    container.style.border = '2px solid red';
    container.style.backgroundColor = '#fff';
    container.style.padding = '1rem';
    container.style.boxSizing = 'border-box';
    
    // Try creating a new container as a test
    const testContainer = document.createElement('div');
    testContainer.style.cssText = `
      display: block !important;
      width: 100% !important;
      min-height: 200px !important;
      border: 3px solid green !important;
      background: #f0f0f0 !important;
      padding: 1rem !important;
      margin: 1rem 0 !important;
    `;
    testContainer.innerHTML = '<h3>TEST CONTAINER - If you see this, the issue is with the original container</h3>' + htmlContent;
    
    // Insert test container after the original
    container.parentNode.insertBefore(testContainer, container.nextSibling);
    console.log('Container dimensions:', {
      width: container.offsetWidth,
      height: container.offsetHeight,
      clientWidth: container.clientWidth,
      clientHeight: container.clientHeight
    });
    
    // Check parent containers
    let parent = container.parentElement;
    let level = 0;
    while (parent && level < 5) {
      console.log(`Parent ${level}:`, {
        tagName: parent.tagName,
        className: parent.className,
        id: parent.id,
        width: parent.offsetWidth,
        height: parent.offsetHeight,
        display: getComputedStyle(parent).display,
        visibility: getComputedStyle(parent).visibility,
        opacity: getComputedStyle(parent).opacity
      });
      parent = parent.parentElement;
      level++;
    }
    
    // Check if admin-item elements exist
    const adminItems = container.querySelectorAll('.admin-item');
    console.log('Found admin-item elements:', adminItems.length);
    adminItems.forEach((item, index) => {
      console.log(`Admin item ${index}:`, {
        width: item.offsetWidth,
        height: item.offsetHeight,
        innerHTML: item.innerHTML
      });
      
      // Force visibility with inline styles
      item.style.display = 'flex';
      item.style.visibility = 'visible';
      item.style.opacity = '1';
      item.style.minHeight = '60px';
      item.style.width = '100%';
      item.style.border = '2px solid #007bff';
      item.style.padding = '1rem 1.5rem';
      item.style.backgroundColor = '#f8f9fa';
      item.style.marginBottom = '0.5rem';
      item.style.borderRadius = '5px';
      item.style.boxSizing = 'border-box';
      
      console.log(`After forcing styles - Admin item ${index}:`, {
        width: item.offsetWidth,
        height: item.offsetHeight
      });
    });

    // Add event listeners for the buttons
    container.querySelectorAll('.edit-user-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const userId = e.target.getAttribute('data-user-id');
        this.editUser(parseInt(userId));
      });
    });

    container.querySelectorAll('.delete-user-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const userId = e.target.getAttribute('data-user-id');
        this.deleteUser(parseInt(userId));
      });
    });
  }

    async loadAdminGames() {
        try {
            const response = await this.apiCall('/games');
            this.displayAdminGames(response.data);
        } catch (error) {
            console.error('Error loading games:', error);
            this.showToast('Failed to load games', 'error');
        }
    }

  displayAdminGames(games) {
    const container = document.getElementById('adminGamesList');
    if (!container) {
      console.error('adminGamesList container not found!');
      return;
    }
    if (games.length === 0) {
      container.innerHTML = '<p class="text-center">No games found.</p>';
      return;
    }

    container.innerHTML = games.map(game => `
      <div class="admin-item">
        <div class="admin-item-info">
          <h4>${game.title}</h4>
          <p>${game.status} • ${game.participant_count} teams • ${game.question_count} questions</p>
        </div>
        <div class="admin-item-actions">
          <button class="btn btn-primary btn-sm edit-game-btn" data-game-id="${game.id}">Edit</button>
          <button class="btn btn-outline btn-sm delete-game-btn" data-game-id="${game.id}">Delete</button>
        </div>
      </div>
    `).join('');

    // Add event listeners for the buttons
    container.querySelectorAll('.edit-game-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const gameId = e.target.getAttribute('data-game-id');
        this.editGame(parseInt(gameId));
      });
    });

    container.querySelectorAll('.delete-game-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const gameId = e.target.getAttribute('data-game-id');
        this.deleteGame(parseInt(gameId));
      });
    });
  }

    async loadAdminTeams() {
        try {
            const response = await this.apiCall('/teams');
            this.displayAdminTeams(response.data);
        } catch (error) {
            console.error('Error loading teams:', error);
            this.showToast('Failed to load teams', 'error');
        }
    }

  displayAdminTeams(teams) {
    const container = document.getElementById('adminTeamsList');
    if (!container) {
      console.error('adminTeamsList container not found!');
      return;
    }
    if (teams.length === 0) {
      container.innerHTML = '<p class="text-center">No teams found.</p>';
      return;
    }

    container.innerHTML = teams.map(team => `
      <div class="admin-item">
        <div class="admin-item-info">
          <h4>${team.name}</h4>
          <p>Captain: ${team.captain_username} • ${team.member_count} members</p>
        </div>
        <div class="admin-item-actions">
          <button class="btn btn-primary btn-sm view-team-btn" data-team-id="${team.id}">View</button>
          <button class="btn btn-outline btn-sm delete-team-btn" data-team-id="${team.id}">Delete</button>
        </div>
      </div>
    `).join('');

    // Add event listeners for the buttons
    container.querySelectorAll('.view-team-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const teamId = e.target.getAttribute('data-team-id');
        this.viewTeam(parseInt(teamId));
      });
    });

    container.querySelectorAll('.delete-team-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const teamId = e.target.getAttribute('data-team-id');
        this.deleteTeam(parseInt(teamId));
      });
    });
  }

    switchAdminTab(tabName) {
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        const activeTabBtn = document.querySelector(`[data-tab="${tabName}"]`);
        if (activeTabBtn) {
            activeTabBtn.classList.add('active');
        }

        // Update tab content
        document.querySelectorAll('.tab-pane').forEach(pane => {
            pane.classList.remove('active');
        });
        const activeTabPane = document.getElementById(`admin${tabName.charAt(0).toUpperCase() + tabName.slice(1)}`);
        if (activeTabPane) {
            activeTabPane.classList.add('active');
        }

        // Load data for the selected tab
        switch(tabName) {
            case 'users':
                this.loadUsers();
                break;
            case 'games':
                this.loadAdminGames();
                break;
            case 'teams':
                this.loadAdminTeams();
                break;
        }
    }

    async showCreateTeamModal() {
        try {
            // Load eligible members for team creation
            const response = await this.apiCall('/teams/eligible-members', 'GET');
            const members = response.data || [];

            this.showModal('Create Team', `
                <form id="createTeamForm">
                    <div class="form-group">
                        <label for="teamName">Team Name</label>
                        <input type="text" id="teamName" name="name" required>
                    </div>
                    <div class="form-group">
                        <label for="teamDescription">Description</label>
                        <textarea id="teamDescription" name="description" rows="3"></textarea>
                    </div>
                    <div class="form-group">
                        <label for="teamMembersSelect">Select Team Members</label>
                        <select id="teamMembersSelect" class="form-control" multiple size="4">
                            ${members.map(user => `<option value="${user.id}">${user.username} (${user.email})</option>`).join('')}
                        </select>
                        <small class="form-text text-muted">Hold Ctrl/Cmd to select multiple users. You will be the team captain.</small>
                    </div>
                    <div id="selectedMembersList" class="members-list">
                        <p class="text-muted">No members selected yet.</p>
                    </div>
                    <button type="submit" class="btn btn-primary btn-full">Create Team</button>
                </form>
            `);

            // Add event listener for multi-select changes
            document.getElementById('teamMembersSelect').addEventListener('change', () => {
                this.updateUserSelectedMembersDisplay();
            });

            document.getElementById('createTeamForm').addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleCreateTeam(e);
            });
        } catch (error) {
            this.showToast('Error loading users: ' + error.message, 'error');
        }
    }

    updateUserSelectedMembersDisplay() {
        const multiSelect = document.getElementById('teamMembersSelect');
        const membersList = document.getElementById('selectedMembersList');
        
        if (!multiSelect || !membersList) return;
        
        const selectedOptions = Array.from(multiSelect.selectedOptions);
        
        if (selectedOptions.length === 0) {
            membersList.innerHTML = '<p class="text-muted">No members selected yet.</p>';
            return;
        }
        
        membersList.innerHTML = selectedOptions.map(option => `
            <div class="member-item" data-user-id="${option.value}">
                <span class="member-name">${option.text}</span>
                <button class="btn btn-outline btn-sm remove-selected-member-btn" data-user-id="${option.value}">
                    Remove
                </button>
            </div>
        `).join('');
        
        // Add event listeners for remove buttons
        membersList.querySelectorAll('.remove-selected-member-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const userId = e.target.getAttribute('data-user-id');
                this.removeUserSelectedMember(userId);
            });
        });
    }

    removeUserSelectedMember(userId) {
        const multiSelect = document.getElementById('teamMembersSelect');
        if (!multiSelect) return;
        
        const option = multiSelect.querySelector(`option[value="${userId}"]`);
        if (option) {
            option.selected = false;
            this.updateUserSelectedMembersDisplay();
        }
    }

    async handleCreateTeam(e) {
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        // Get selected members from multi-select
        const multiSelect = document.getElementById('teamMembersSelect');
        const selectedMembers = Array.from(multiSelect.selectedOptions).map(option => parseInt(option.value));

        try {
            this.showLoading();
            
            // Create the team (current user will be captain)
            const response = await this.apiCall('/teams', 'POST', {
                name: data.name,
                description: data.description
            });

            const teamId = response.data.id;

            // Add selected members to the team
            for (const userId of selectedMembers) {
                await this.apiCall(`/teams/${teamId}/members`, 'POST', { user_id: userId });
            }

            this.showToast('Team created successfully!', 'success');
            this.hideModal();
            this.loadTeams();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    showCreateGameModal() {
        this.showModal('Create Game', `
            <form id="createGameForm">
                <div class="form-group">
                    <label for="gameTitle">Game Title</label>
                    <input type="text" id="gameTitle" name="title" required>
                </div>
                <div class="form-group">
                    <label for="gameDescription">Description</label>
                    <textarea id="gameDescription" name="description" rows="3"></textarea>
                </div>
                <div class="form-group">
                    <label for="gameStartTime">Start Time</label>
                    <input type="datetime-local" id="gameStartTime" name="start_time" required>
                </div>
                <div class="form-group">
                    <label for="gameEndTime">End Time</label>
                    <input type="datetime-local" id="gameEndTime" name="end_time" required>
                </div>
                <button type="submit" class="btn btn-primary btn-full">Create Game</button>
            </form>
        `);

        document.getElementById('createGameForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleCreateGame(e);
        });
    }

    async handleCreateGame(e) {
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        try {
            this.showLoading();
            const response = await this.apiCall('/games', 'POST', data);
            this.showToast('Game created successfully!', 'success');
            this.hideModal();
            this.loadAdminGames();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    showModal(title, content) {
        document.getElementById('modalTitle').textContent = title;
        document.getElementById('modalBody').innerHTML = content;
        document.getElementById('modalOverlay').classList.add('active');
    }

    hideModal() {
        document.getElementById('modalOverlay').classList.remove('active');
    }

    showLoading() {
        document.getElementById('loadingSpinner').style.display = 'flex';
    }

    hideLoading() {
        document.getElementById('loadingSpinner').style.display = 'none';
    }

    showToast(message, type = 'info') {
        const container = document.getElementById('toastContainer');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.remove();
        }, 5000);
    }

    toggleMobileMenu() {
        const menu = document.getElementById('navMenu');
        menu.classList.toggle('active');
    }

    closeMobileMenu() {
        const menu = document.getElementById('navMenu');
        menu.classList.remove('active');
    }

    // User management methods
    async editUser(userId) {
        try {
            // Get user details
            const response = await this.apiCall(`/users/${userId}`);
            const user = response.data;

            this.showModal('Edit User', `
                <form id="editUserForm">
                    <div class="form-group">
                        <label for="editUsername">Username</label>
                        <input type="text" id="editUsername" name="username" value="${user.username}" required>
                    </div>
                    <div class="form-group">
                        <label for="editEmail">Email</label>
                        <input type="email" id="editEmail" name="email" value="${user.email}" required>
                    </div>
                    <div class="form-group">
                        <label for="editRole">Role</label>
                        <select id="editRole" name="role" required>
                            <option value="user" ${user.role === 'user' ? 'selected' : ''}>User</option>
                            <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Admin</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <button type="button" class="btn btn-secondary reset-password-btn" data-user-id="${userId}">Reset Password</button>
                    </div>
                    <button type="submit" class="btn btn-primary btn-full">Update User</button>
                </form>
            `);

            document.getElementById('editUserForm').addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleUpdateUser(userId, e);
            });

            // Add event listener for reset password button
            document.querySelector('.reset-password-btn').addEventListener('click', (e) => {
                const userId = e.target.getAttribute('data-user-id');
                this.showResetPasswordModal(parseInt(userId));
            });
        } catch (error) {
            this.showToast('Failed to load user details', 'error');
        }
    }

    async handleUpdateUser(userId, e) {
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        try {
            this.showLoading();
            await this.apiCall(`/users/${userId}/role`, 'PUT', { role: data.role });
            this.showToast('User updated successfully!', 'success');
            this.hideModal();
            this.loadUsers();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    showResetPasswordModal(userId) {
        this.showModal('Reset Password', `
            <form id="resetPasswordForm">
                <div class="form-group">
                    <label for="newPassword">New Password</label>
                    <input type="password" id="newPassword" name="new_password" required>
                    <small>Must contain uppercase, lowercase, and number</small>
                </div>
                <button type="submit" class="btn btn-primary btn-full">Reset Password</button>
            </form>
        `);

        document.getElementById('resetPasswordForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleResetPassword(userId, e);
        });
    }

    async handleResetPassword(userId, e) {
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        try {
            this.showLoading();
            await this.apiCall(`/users/${userId}/reset-password`, 'PUT', data);
            this.showToast('Password reset successfully!', 'success');
            this.hideModal();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async deleteUser(userId) {
        if (!confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
            return;
        }

        try {
            this.showLoading();
            await this.apiCall(`/users/${userId}`, 'DELETE');
            this.showToast('User deleted successfully!', 'success');
            this.loadUsers();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    // Game management methods
    async editGame(gameId) {
        try {
            // Get game details and questions
            const [gameResponse, questionsResponse] = await Promise.all([
                this.apiCall(`/games/${gameId}`),
                this.apiCall(`/games/${gameId}/questions`)
            ]);
            
            const game = gameResponse.data;
            const questions = questionsResponse.data || [];

            this.showModal('Edit Game', `
                <div class="game-editor">
                    <div class="game-editor-tabs">
                        <button class="tab-btn active" data-tab="basic">Basic Info</button>
                        <button class="tab-btn" data-tab="questions">Questions (${questions.length})</button>
                        <button class="tab-btn" data-tab="analytics">Analytics</button>
                    </div>
                    
                    <div class="tab-content active" id="basic-tab">
                        <form id="editGameForm">
                            <div class="form-group">
                                <label for="editGameTitle">Game Title</label>
                                <input type="text" id="editGameTitle" name="title" value="${game.title}" required>
                            </div>
                            <div class="form-group">
                                <label for="editGameDescription">Description</label>
                                <textarea id="editGameDescription" name="description" rows="3">${game.description || ''}</textarea>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label for="editGameStartTime">Start Time</label>
                                    <input type="datetime-local" id="editGameStartTime" name="start_time" value="${new Date(game.start_time).toISOString().slice(0, 16)}" required>
                                </div>
                                <div class="form-group">
                                    <label for="editGameEndTime">End Time</label>
                                    <input type="datetime-local" id="editGameEndTime" name="end_time" value="${new Date(game.end_time).toISOString().slice(0, 16)}" required>
                                </div>
                            </div>
                            <div class="form-group">
                                <label>Current Status</label>
                                <div class="status-display">
                                    <span class="game-status ${game.status}">${game.status.toUpperCase()}</span>
                                    <small class="text-muted">Status is automatically calculated based on start and end times</small>
                                </div>
                            </div>
                            <button type="submit" class="btn btn-primary btn-full">Update Game</button>
                        </form>
                    </div>
                    
                    <div class="tab-content" id="questions-tab">
                        <div class="questions-header">
                            <h3>Questions Management</h3>
                            <button class="btn btn-primary" id="addQuestionBtn">Add Question</button>
                        </div>
                        <div class="questions-list" id="questionsList">
                            ${questions.length === 0 ? '<p class="text-center">No questions yet. Add your first question!</p>' : ''}
                        </div>
                    </div>
                    
                    <div class="tab-content" id="analytics-tab">
                        <div class="analytics-content">
                            <h3>Game Analytics</h3>
                            <div class="analytics-stats">
                                <div class="stat-card">
                                    <h4>${questions.length}</h4>
                                    <p>Total Questions</p>
                                </div>
                                <div class="stat-card">
                                    <h4>${questions.reduce((sum, q) => sum + q.max_points, 0)}</h4>
                                    <p>Total Points</p>
                                </div>
                                <div class="stat-card">
                                    <h4>${game.participant_count || 0}</h4>
                                    <p>Participating Teams</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `);

            // Initialize the game editor
            this.initializeGameEditor(gameId, questions);

        } catch (error) {
            this.showToast('Failed to load game details', 'error');
        }
    }

    initializeGameEditor(gameId, questions) {
        // Set up tab switching
        document.querySelectorAll('.game-editor-tabs .tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tabName = e.target.getAttribute('data-tab');
                this.switchGameEditorTab(tabName);
            });
        });

        // Set up basic form submission
        document.getElementById('editGameForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleUpdateGame(gameId, e);
        });

        // Set up add question button
        document.getElementById('addQuestionBtn').addEventListener('click', () => {
            this.showAddQuestionModal(gameId);
        });

        // Display existing questions
        this.displayQuestions(questions, gameId);
    }

    switchGameEditorTab(tabName) {
        // Update tab buttons
        document.querySelectorAll('.game-editor-tabs .tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');

        // Update tab content
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
        });
        document.getElementById(`${tabName}-tab`).classList.add('active');
    }

    displayQuestions(questions, gameId) {
        const container = document.getElementById('questionsList');
        if (questions.length === 0) {
            container.innerHTML = '<p class="text-center">No questions yet. Add your first question!</p>';
            return;
        }

        container.innerHTML = questions.map((question, index) => `
            <div class="question-card" data-question-id="${question.id}">
                <div class="question-header">
                    <div class="question-info">
                        <h4>Question ${index + 1}</h4>
                        <span class="question-points">${question.max_points} points</span>
                        <span class="question-difficulty">${question.difficulty || 'Medium'}</span>
                    </div>
                    <div class="question-actions">
                        <button class="btn btn-secondary btn-sm edit-question-btn" data-question-id="${question.id}">Edit</button>
                        <button class="btn btn-outline btn-sm delete-question-btn" data-question-id="${question.id}">Delete</button>
                    </div>
                </div>
                <div class="question-content">
                    <p>${question.text}</p>
                    <div class="question-answers">
                        <strong>Correct Answers:</strong>
                        <ul>
                            ${question.correct_answers ? question.correct_answers.map(answer => 
                                `<li>${answer.answer_text} (${answer.points} points)</li>`
                            ).join('') : '<li>No answers configured</li>'}
                        </ul>
                    </div>
                </div>
            </div>
        `).join('');

        // Add event listeners for question actions
        container.querySelectorAll('.edit-question-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const questionId = e.target.getAttribute('data-question-id');
                this.editQuestion(gameId, questionId);
            });
        });

        container.querySelectorAll('.delete-question-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const questionId = e.target.getAttribute('data-question-id');
                this.deleteQuestion(gameId, questionId);
            });
        });
    }

    showAddQuestionModal(gameId) {
        this.showModal('Add Question', `
            <form id="addQuestionForm">
                <div class="form-group">
                    <label for="questionText">Question Text</label>
                    <textarea id="questionText" name="text" rows="3" required placeholder="Enter your question here..."></textarea>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label for="questionMaxPoints">Max Points</label>
                        <input type="number" id="questionMaxPoints" name="max_points" min="1" max="100" value="10" required>
                    </div>
                    <div class="form-group">
                        <label for="questionDifficulty">Difficulty</label>
                        <select id="questionDifficulty" name="difficulty">
                            <option value="easy">Easy</option>
                            <option value="medium" selected>Medium</option>
                            <option value="hard">Hard</option>
                        </select>
                    </div>
                </div>
                <div class="form-group">
                    <label for="questionOrder">Order</label>
                    <input type="number" id="questionOrder" name="order" min="1" value="1" required>
                </div>
                <div class="form-group">
                    <label>Correct Answers</label>
                    <div id="correctAnswersList">
                        <div class="answer-item">
                            <input type="text" name="answer_text[]" placeholder="Correct answer" required>
                            <input type="number" name="answer_points[]" placeholder="Points" min="0" max="100" value="10" required>
                            <button type="button" class="btn btn-outline btn-sm remove-answer-btn">Remove</button>
                        </div>
                    </div>
                    <button type="button" class="btn btn-secondary btn-sm" id="addAnswerBtn">Add Answer</button>
                </div>
                <button type="submit" class="btn btn-primary btn-full">Add Question</button>
            </form>
        `);

        this.initializeQuestionForm(gameId);
    }

    initializeQuestionForm(gameId) {
        // Add answer functionality
        document.getElementById('addAnswerBtn').addEventListener('click', () => {
            const answersList = document.getElementById('correctAnswersList');
            const answerItem = document.createElement('div');
            answerItem.className = 'answer-item';
            answerItem.innerHTML = `
                <input type="text" name="answer_text[]" placeholder="Correct answer" required>
                <input type="number" name="answer_points[]" placeholder="Points" min="0" max="100" value="10" required>
                <button type="button" class="btn btn-outline btn-sm remove-answer-btn">Remove</button>
            `;
            answersList.appendChild(answerItem);
        });

        // Remove answer functionality
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('remove-answer-btn')) {
                e.target.parentElement.remove();
            }
        });

        // Form submission
        document.getElementById('addQuestionForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleAddQuestion(gameId, e);
        });
    }

    async handleAddQuestion(gameId, e) {
        const formData = new FormData(e.target);
        const data = {
            text: formData.get('text'),
            max_points: parseInt(formData.get('max_points')),
            difficulty: formData.get('difficulty'),
            order: parseInt(formData.get('order')),
            correct_answers: []
        };

        // Collect answers
        const answerTexts = formData.getAll('answer_text[]');
        const answerPoints = formData.getAll('answer_points[]');
        
        for (let i = 0; i < answerTexts.length; i++) {
            if (answerTexts[i].trim()) {
                data.correct_answers.push({
                    answer_text: answerTexts[i].trim(),
                    points: parseInt(answerPoints[i]) || 0
                });
            }
        }

        try {
            this.showLoading();
            await this.apiCall(`/games/${gameId}/questions`, 'POST', data);
            this.showToast('Question added successfully!', 'success');
            this.hideModal();
            // Refresh the game editor
            this.editGame(gameId);
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async handleUpdateGame(gameId, e) {
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        try {
            this.showLoading();
            await this.apiCall(`/games/${gameId}`, 'PUT', data);
            this.showToast('Game updated successfully!', 'success');
            this.hideModal();
            this.loadAdminGames();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async editQuestion(gameId, questionId) {
        try {
            const response = await this.apiCall(`/games/${gameId}/questions/${questionId}`);
            const question = response.data;

            this.showModal('Edit Question', `
                <form id="editQuestionForm">
                    <div class="form-group">
                        <label for="editQuestionText">Question Text</label>
                        <textarea id="editQuestionText" name="text" rows="3" required>${question.text}</textarea>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label for="editQuestionMaxPoints">Max Points</label>
                            <input type="number" id="editQuestionMaxPoints" name="max_points" min="1" max="100" value="${question.max_points}" required>
                        </div>
                        <div class="form-group">
                            <label for="editQuestionDifficulty">Difficulty</label>
                            <select id="editQuestionDifficulty" name="difficulty">
                                <option value="easy" ${question.difficulty === 'easy' ? 'selected' : ''}>Easy</option>
                                <option value="medium" ${question.difficulty === 'medium' ? 'selected' : ''}>Medium</option>
                                <option value="hard" ${question.difficulty === 'hard' ? 'selected' : ''}>Hard</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="editQuestionOrder">Order</label>
                        <input type="number" id="editQuestionOrder" name="order" min="1" value="${question.order}" required>
                    </div>
                    <div class="form-group">
                        <label>Correct Answers</label>
                        <div id="editCorrectAnswersList">
                            ${question.correct_answers ? question.correct_answers.map(answer => `
                                <div class="answer-item">
                                    <input type="text" name="answer_text[]" value="${answer.answer_text}" required>
                                    <input type="number" name="answer_points[]" value="${answer.points}" min="0" max="100" required>
                                    <button type="button" class="btn btn-outline btn-sm remove-answer-btn">Remove</button>
                                </div>
                            `).join('') : ''}
                        </div>
                        <button type="button" class="btn btn-secondary btn-sm" id="editAddAnswerBtn">Add Answer</button>
                    </div>
                    <button type="submit" class="btn btn-primary btn-full">Update Question</button>
                </form>
            `);

            this.initializeEditQuestionForm(gameId, questionId);
        } catch (error) {
            this.showToast('Failed to load question details', 'error');
        }
    }

    initializeEditQuestionForm(gameId, questionId) {
        // Add answer functionality
        document.getElementById('editAddAnswerBtn').addEventListener('click', () => {
            const answersList = document.getElementById('editCorrectAnswersList');
            const answerItem = document.createElement('div');
            answerItem.className = 'answer-item';
            answerItem.innerHTML = `
                <input type="text" name="answer_text[]" placeholder="Correct answer" required>
                <input type="number" name="answer_points[]" placeholder="Points" min="0" max="100" value="10" required>
                <button type="button" class="btn btn-outline btn-sm remove-answer-btn">Remove</button>
            `;
            answersList.appendChild(answerItem);
        });

        // Remove answer functionality
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('remove-answer-btn')) {
                e.target.parentElement.remove();
            }
        });

        // Form submission
        document.getElementById('editQuestionForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleUpdateQuestion(gameId, questionId, e);
        });
    }

    async handleUpdateQuestion(gameId, questionId, e) {
        const formData = new FormData(e.target);
        const data = {
            text: formData.get('text'),
            max_points: parseInt(formData.get('max_points')),
            difficulty: formData.get('difficulty'),
            order: parseInt(formData.get('order')),
            correct_answers: []
        };

        // Collect answers
        const answerTexts = formData.getAll('answer_text[]');
        const answerPoints = formData.getAll('answer_points[]');
        
        for (let i = 0; i < answerTexts.length; i++) {
            if (answerTexts[i].trim()) {
                data.correct_answers.push({
                    answer_text: answerTexts[i].trim(),
                    points: parseInt(answerPoints[i]) || 0
                });
            }
        }

        try {
            this.showLoading();
            await this.apiCall(`/games/${gameId}/questions/${questionId}`, 'PUT', data);
            this.showToast('Question updated successfully!', 'success');
            this.hideModal();
            // Refresh the game editor
            this.editGame(gameId);
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async deleteQuestion(gameId, questionId) {
        if (!confirm('Are you sure you want to delete this question? This action cannot be undone.')) {
            return;
        }

        try {
            this.showLoading();
            await this.apiCall(`/games/${gameId}/questions/${questionId}`, 'DELETE');
            this.showToast('Question deleted successfully!', 'success');
            // Refresh the game editor
            this.editGame(gameId);
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async deleteGame(gameId) {
        if (!confirm('Are you sure you want to delete this game? This action cannot be undone.')) {
            return;
        }

        try {
            this.showLoading();
            await this.apiCall(`/games/${gameId}`, 'DELETE');
            this.showToast('Game deleted successfully!', 'success');
            this.loadAdminGames();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    // Team management methods
    async viewTeam(teamId) {
        try {
            // Get team details and eligible users
            const [teamResponse, usersResponse] = await Promise.all([
                this.apiCall(`/teams/${teamId}`),
                this.apiCall('/teams/eligible-members')
            ]);
            
            const team = teamResponse.data;
            const allUsers = usersResponse.data;

            // Check if current user can manage this team
            // Security: backend will enforce admin checks, we only check captain status here
            const canManage = team.members.some(member => member.user_id === this.user?.id && member.role === 'captain');

            // Get current team member IDs
            const teamMemberIds = team.members.map(member => member.user_id);
            
            // Filter users who are not already team members (eligible-members already excludes users in other teams)
            const availableUsers = allUsers.filter(user => !teamMemberIds.includes(user.id));

            this.showModal('Team Details', `
                <div class="team-details">
                    ${canManage ? `
                        <form id="teamDetailsForm">
                            <div class="form-group">
                                <label for="teamName">Team Name</label>
                                <input type="text" id="teamName" name="name" value="${team.name}" required>
                            </div>
                            <div class="form-group">
                                <label for="teamDescription">Description</label>
                                <textarea id="teamDescription" name="description" rows="3">${team.description || ''}</textarea>
                            </div>
                            <button type="submit" class="btn btn-primary">Update Team Details</button>
                        </form>
                    ` : `
                        <h3>${team.name}</h3>
                        <p><strong>Description:</strong> ${team.description || 'No description'}</p>
                    `}
                    <p><strong>Captain:</strong> ${team.captain_username}</p>
                    <p><strong>Created:</strong> ${new Date(team.created_at).toLocaleDateString()}</p>
                    
                    <h4>Team Members (${team.members.length})</h4>
                    <div class="members-list">
                        ${team.members.map(member => `
                            <div class="member-item">
                                <span>${member.username}</span>
                                <span class="member-role">${member.role === 'captain' ? 'Captain' : 'Member'}</span>
                                <span class="member-joined">Joined: ${new Date(member.joined_at).toLocaleDateString()}</span>
                                ${canManage && member.role !== 'captain' ? `<button class="btn btn-outline btn-sm remove-member-btn" data-user-id="${member.user_id}" data-username="${member.username}">Remove</button>` : ''}
                            </div>
                        `).join('')}
                    </div>
                    
                    ${canManage ? `
                        <div class="add-member-section">
                            <h4>Add Team Member</h4>
                            <form id="addMemberForm">
                                <div class="form-group">
                                    <label for="selectUser">Select User to Add</label>
                                    <select id="selectUser" name="user_id" required>
                                        <option value="">Choose a user...</option>
                                        ${availableUsers.map(user => `
                                            <option value="${user.id}">${user.username} (${user.email})</option>
                                        `).join('')}
                                    </select>
                                </div>
                                <button type="submit" class="btn btn-primary">Add to Team</button>
                            </form>
                        </div>
                        
                        <div class="team-actions-section">
                            <h4>Team Actions</h4>
                            <button class="btn btn-danger delete-team-btn" data-team-id="${teamId}">Delete Team</button>
                        </div>
                    ` : ''}
                </div>
            `);

            // Add event listeners for member management
            if (canManage) {
                // Team details form
                document.getElementById('teamDetailsForm').addEventListener('submit', (e) => {
                    e.preventDefault();
                    this.handleUpdateTeamDetails(teamId, e);
                });

                // Add member form
                document.getElementById('addMemberForm').addEventListener('submit', (e) => {
                    e.preventDefault();
                    this.handleAddTeamMember(teamId, e);
                });

                // Remove member buttons
                document.querySelectorAll('.remove-member-btn').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const userId = e.target.getAttribute('data-user-id');
                        const username = e.target.getAttribute('data-username');
                        this.handleRemoveTeamMember(teamId, userId, username);
                    });
                });

                // Delete team button
                document.querySelectorAll('.delete-team-btn').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const teamId = e.target.getAttribute('data-team-id');
                        this.deleteTeam(parseInt(teamId));
                    });
                });
            }
        } catch (error) {
            this.showToast('Failed to load team details', 'error');
        }
    }

    async handleUpdateTeamDetails(teamId, e) {
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        try {
            this.showLoading();
            
            await this.apiCall(`/teams/${teamId}`, 'PUT', {
                name: data.name,
                description: data.description
            });
            
            this.showToast('Team details updated successfully!', 'success');
            this.hideModal();
            this.loadTeams();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async handleAddTeamMember(teamId, e) {
        const formData = new FormData(e.target);
        const data = Object.fromEntries(formData);

        try {
            this.showLoading();
            // Add user directly to team instead of sending invitation
            await this.apiCall(`/teams/${teamId}/members`, 'POST', { user_id: data.user_id });
            this.showToast('User added to team successfully!', 'success');
            this.hideModal();
            // Refresh the team view
            this.viewTeam(teamId);
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async handleRemoveTeamMember(teamId, userId, username) {
        if (!confirm(`Are you sure you want to remove ${username} from this team?`)) {
            return;
        }

        try {
            this.showLoading();
            await this.apiCall(`/teams/${teamId}/members/${userId}`, 'DELETE');
            this.showToast(`${username} removed from team successfully!`, 'success');
            this.hideModal();
            // Refresh the team view
            this.viewTeam(teamId);
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async joinTeam(teamId) {
        if (!confirm('Are you sure you want to join this team?')) {
            return;
        }

        try {
            this.showLoading();
            await this.apiCall(`/teams/${teamId}/members`, 'POST', { user_id: this.user.id });
            this.showToast('Successfully joined the team!', 'success');
            this.loadTeams();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async leaveTeam(teamId) {
        if (!confirm('Are you sure you want to leave this team?')) {
            return;
        }

        try {
            this.showLoading();
            await this.apiCall(`/teams/${teamId}/leave`, 'DELETE');
            this.showToast('Successfully left the team!', 'success');
            this.loadTeams();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    async deleteTeam(teamId) {
        if (!confirm('Are you sure you want to delete this team? This action cannot be undone and will remove all team members.')) {
            return;
        }

        try {
            this.showLoading();
            await this.apiCall(`/teams/${teamId}`, 'DELETE');
            this.showToast('Team deleted successfully!', 'success');
            this.hideModal();
            this.loadTeams();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    // Navigate to game details page
    viewGame(gameId) {
        window.location.href = `/game-details.html?id=${gameId}`;
    }
}

// Initialize the app when the page loads
document.addEventListener('DOMContentLoaded', () => {
    window.app = new TriviaApp();
});
