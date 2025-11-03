// Admin Teams Page JavaScript
class AdminTeamsApp {
    constructor() {
        this.currentUser = null;
        this.init();
    }

    async init() {
        await this.checkAuth();
        await this.loadTeams();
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

    async loadTeams() {
        const container = document.getElementById('teamsList');
        const spinner = document.getElementById('loadingSpinner');
        
        try {
            if (spinner) {
                spinner.style.display = 'block';
            }
            container.innerHTML = '';

            const response = await fetch('/api/teams', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (!response.ok) {
                throw new Error('Failed to load teams');
            }

            const result = await response.json();
            if (spinner) {
                spinner.style.display = 'none';
            }

            // Handle different response formats
            const teams = result.data || result;
            
            if (!Array.isArray(teams)) {
                console.error('Teams data is not an array:', teams);
                container.innerHTML = '<p class="text-center text-danger">Error: Invalid data format received from server.</p>';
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
                        <p>${team.description || 'No description'}</p>
                        <p><small>Captain: ${team.captain_username || 'Unknown'} • Members: ${team.member_count || 0}</small></p>
                    </div>
                    <div class="admin-item-actions">
                        <button class="btn btn-secondary btn-sm edit-team-btn" data-team-id="${team.id}">Edit</button>
                        <button class="btn btn-outline btn-sm view-team-btn" data-team-id="${team.id}">View Details</button>
                        <button class="btn btn-outline btn-sm delete-team-btn" data-team-id="${team.id}">Delete</button>
                    </div>
                </div>
            `).join('');

            // Add event listeners
            container.querySelectorAll('.edit-team-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const teamId = e.target.getAttribute('data-team-id');
                    this.editTeam(teamId);
                });
            });

            container.querySelectorAll('.view-team-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const teamId = e.target.getAttribute('data-team-id');
                    this.viewTeam(teamId);
                });
            });

            container.querySelectorAll('.delete-team-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const teamId = e.target.getAttribute('data-team-id');
                    this.deleteTeam(teamId);
                });
            });

        } catch (error) {
            console.error('Error loading teams:', error);
            if (spinner) {
                spinner.style.display = 'none';
            }
            container.innerHTML = '<p class="text-center text-danger">Error loading teams. Please try again.</p>';
        }
    }

    async editTeam(teamId) {
        try {
            // Load team details, members, and eligible users
            const [teamResponse, membersResponse, captainsResponse, membersEligibleResponse] = await Promise.all([
                fetch(`/api/teams/${teamId}`, {
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
                }),
                fetch(`/api/teams/${teamId}/members`, {
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
                }),
                fetch('/api/teams/eligible-captains', {
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
                }),
                fetch('/api/teams/eligible-members', {
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
                })
            ]);

            const team = await teamResponse.json();
            const members = await membersResponse.json();
            const eligibleCaptains = await captainsResponse.json();
            const eligibleMembers = await membersEligibleResponse.json();

            // Populate edit form
            document.getElementById('editTeamId').value = teamId;
            document.getElementById('editTeamName').value = team.data.name;
            document.getElementById('editTeamDescription').value = team.data.description || '';
            document.getElementById('editTeamCaptain').value = team.data.captain_id;

            // Load team members
            this.loadTeamMembers(members.data || []);
            
            // Load available users for adding (only eligible members)
            this.loadAvailableUsers(eligibleMembers.data || [], members.data || []);
            
            // Load captain options (only current team members can be captain)
            const teamMembers = members.data || [];
            const captainOptions = teamMembers.map(member => ({
                id: member.user_id,
                username: member.username,
                email: member.email
            }));
            this.loadCaptainOptions(captainOptions, team.data.captain_id);

            // Show modal
            document.getElementById('editTeamModal').style.display = 'flex';
        } catch (error) {
            console.error('Error loading team details:', error);
            alert('Error loading team details: ' + error.message);
        }
    }

    async showAddTeamModal() {
        try {
            // Load eligible captains and members
            const [captainsResponse, membersResponse] = await Promise.all([
                fetch('/api/teams/eligible-captains', {
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
                }),
                fetch('/api/teams/eligible-members', {
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
                })
            ]);

            const captains = await captainsResponse.json();
            const members = await membersResponse.json();

            // Clear form
            document.getElementById('addTeamForm').reset();
            document.getElementById('addTeamId').value = '';

            // Load captain options (only eligible captains)
            this.loadCaptainOptions(captains.data || [], null);
            
            // Load available users for multi-select (only eligible members)
            this.loadMultiSelectMembers(members.data || []);
            
            // Clear selected members display
            document.getElementById('addTeamMembersList').innerHTML = '<p class="text-muted">No members selected yet.</p>';

            // Show modal
            document.getElementById('addTeamModal').style.display = 'flex';
        } catch (error) {
            console.error('Error loading users:', error);
            alert('Error loading users: ' + error.message);
        }
    }

    loadCaptainOptions(users, currentCaptainId) {
        console.log('loadCaptainOptions called with:', users, currentCaptainId);
        
        // Load captain options for both add and edit modals
        const addCaptainSelect = document.getElementById('addTeamCaptain');
        const editCaptainSelect = document.getElementById('editTeamCaptain');
        
        console.log('Found elements:', { addCaptainSelect, editCaptainSelect });
        
        const options = users.map(user => `
            <option value="${user.id}" ${user.id == currentCaptainId ? 'selected' : ''}>
                ${user.username} (${user.email})
            </option>
        `).join('');

        console.log('Generated options:', options);

        if (addCaptainSelect) {
            addCaptainSelect.innerHTML = '<option value="">Choose a captain...</option>' + options;
            console.log('Updated addCaptainSelect innerHTML');
        }
        
        if (editCaptainSelect) {
            editCaptainSelect.innerHTML = '<option value="">Choose a captain...</option>' + options;
            console.log('Updated editCaptainSelect innerHTML');
        }
    }

    loadTeamMembers(members) {
        const membersList = document.getElementById('teamMembersList');
        if (!membersList) return;

        if (members.length === 0) {
            membersList.innerHTML = '<p class="text-muted">No members in this team.</p>';
            return;
        }

        membersList.innerHTML = members.map(member => `
            <div class="member-item" data-user-id="${member.user_id}">
                <span class="member-name">${member.username}</span>
                <span class="member-role ${member.role}">${member.role}</span>
                <span class="member-joined">Joined: ${new Date(member.joined_at).toLocaleDateString()}</span>
                <button class="btn btn-outline btn-sm remove-member-btn" data-user-id="${member.user_id}">
                    Remove
                </button>
            </div>
        `).join('');

        // Add event listeners for remove buttons
        membersList.querySelectorAll('.remove-member-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const userId = e.target.getAttribute('data-user-id');
                this.removeTeamMember(userId);
            });
        });
    }

    loadMultiSelectMembers(allUsers) {
        console.log('loadMultiSelectMembers called with:', allUsers);
        
        const multiSelect = document.getElementById('addTeamMembersSelect');
        if (!multiSelect) return;
        
        console.log('Found multiSelect element:', multiSelect);
        
        const options = allUsers.map(user => `
            <option value="${user.id}">${user.username} (${user.email})</option>
        `).join('');

        console.log('Generated multi-select options:', options);
        multiSelect.innerHTML = options;
        
        // Add event listener for multi-select changes
        multiSelect.addEventListener('change', () => {
            this.updateSelectedMembersDisplay();
        });
    }

    updateSelectedMembersDisplay() {
        const multiSelect = document.getElementById('addTeamMembersSelect');
        const membersList = document.getElementById('addTeamMembersList');
        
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
                this.removeSelectedMember(userId);
            });
        });
    }

    removeSelectedMember(userId) {
        const multiSelect = document.getElementById('addTeamMembersSelect');
        if (!multiSelect) return;
        
        const option = multiSelect.querySelector(`option[value="${userId}"]`);
        if (option) {
            option.selected = false;
            this.updateSelectedMembersDisplay();
        }
    }

    loadAvailableUsers(allUsers, currentMembers) {
        console.log('loadAvailableUsers called with:', allUsers, currentMembers);
        
        // Load available users for edit modal only
        const editSelect = document.getElementById('addMemberSelect');
        
        console.log('Found select element:', { editSelect });
        
        // Get current member IDs
        const memberIds = currentMembers.map(member => member.user_id);
        
        // Filter out users who are already members
        const availableUsers = allUsers.filter(user => !memberIds.includes(user.id));

        console.log('Available users after filtering:', availableUsers);

        const options = '<option value="">Choose a user...</option>' +
            availableUsers.map(user => `
                <option value="${user.id}">${user.username} (${user.email})</option>
            `).join('');

        console.log('Generated options:', options);

        if (editSelect) {
            editSelect.innerHTML = options;
            console.log('Updated editSelect innerHTML');
        }
    }

    async addTeamMember() {
        // Check if we're in add or edit mode
        const editTeamId = document.getElementById('editTeamId').value;
        const addTeamId = document.getElementById('addTeamId').value;
        
        if (editTeamId) {
            // Edit mode - add to existing team
            const userId = document.getElementById('addMemberSelect').value;
            if (!userId) {
                alert('Please select a user to add.');
                return;
            }
            await this.addMemberToTeam(editTeamId, userId, 'edit');
        } else {
            // Add mode - add to new team (store in memory)
            const userId = document.getElementById('addTeamMemberSelect').value;
            if (!userId) {
                alert('Please select a user to add.');
                return;
            }
            this.addMemberToNewTeam(userId);
        }
    }

    async addMemberToTeam(teamId, userId, mode) {
        try {
            const response = await fetch(`/api/teams/${teamId}/members`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({ user_id: userId })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to add member');
            }

            // Refresh the team members list
            await this.refreshTeamMembers(teamId);
            
            // Clear the select
            const selectId = mode === 'edit' ? 'addMemberSelect' : 'addTeamMemberSelect';
            document.getElementById(selectId).value = '';
            
            alert('Member added successfully!');
        } catch (error) {
            console.error('Error adding team member:', error);
            alert('Error adding team member: ' + error.message);
        }
    }

    addMemberToNewTeam(userId) {
        // Store new team members in memory for the add team form
        if (!this.newTeamMembers) {
            this.newTeamMembers = [];
        }
        
        // Check if user is already added
        if (this.newTeamMembers.includes(userId)) {
            alert('This user is already added to the team.');
            return;
        }
        
        this.newTeamMembers.push(userId);
        this.updateNewTeamMembersList();
        
        // Clear the select
        document.getElementById('addTeamMemberSelect').value = '';
    }

    updateNewTeamMembersList() {
        const membersList = document.getElementById('addTeamMembersList');
        if (!membersList) return;
        
        if (!this.newTeamMembers || this.newTeamMembers.length === 0) {
            membersList.innerHTML = '<p class="text-muted">No members added yet.</p>';
            return;
        }
        
        // This would need to fetch user details, but for now show IDs
        membersList.innerHTML = this.newTeamMembers.map(userId => `
            <div class="member-item" data-user-id="${userId}">
                <span class="member-name">User ID: ${userId}</span>
                <button class="btn btn-outline btn-sm remove-new-member-btn" data-user-id="${userId}">
                    Remove
                </button>
            </div>
        `).join('');
        
        // Add event listeners for remove buttons
        membersList.querySelectorAll('.remove-new-member-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const userId = e.target.getAttribute('data-user-id');
                this.removeMemberFromNewTeam(userId);
            });
        });
    }

    removeMemberFromNewTeam(userId) {
        if (this.newTeamMembers) {
            this.newTeamMembers = this.newTeamMembers.filter(id => id != userId);
            this.updateNewTeamMembersList();
        }
    }

    async removeTeamMember(userId) {
        const teamId = document.getElementById('editTeamId').value;

        if (!confirm('Are you sure you want to remove this member from the team?')) {
            return;
        }

        try {
            const response = await fetch(`/api/teams/${teamId}/members/${userId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to remove member');
            }

            // Refresh the team members list
            await this.refreshTeamMembers(teamId);
            
            alert('Member removed successfully!');
        } catch (error) {
            console.error('Error removing team member:', error);
            alert('Error removing team member: ' + error.message);
        }
    }

    async refreshTeamMembers(teamId) {
        try {
            const [membersResponse, eligibleMembersResponse] = await Promise.all([
                fetch(`/api/teams/${teamId}/members`, {
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
                }),
                fetch('/api/teams/eligible-members', {
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
                })
            ]);

            const members = await membersResponse.json();
            const eligibleMembers = await eligibleMembersResponse.json();

            this.loadTeamMembers(members.data || []);
            this.loadAvailableUsers(eligibleMembers.data || [], members.data || []);
        } catch (error) {
            console.error('Error refreshing team members:', error);
        }
    }

    viewTeam(teamId) {
        // For now, show an alert with team details
        const teamElement = document.querySelector(`[data-team-id="${teamId}"]`).closest('.admin-item');
        const name = teamElement.querySelector('h4').textContent;
        const description = teamElement.querySelector('p').textContent;
        
        alert(`Team Details:\n\nName: ${name}\nDescription: ${description}\n\nDetailed view functionality will be implemented in a future update.`);
    }

    async handleUpdateTeam() {
        const form = document.getElementById('editTeamForm');
        const formData = new FormData(form);
        const teamData = Object.fromEntries(formData);

        try {
            const response = await fetch(`/api/teams/${teamData.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify(teamData)
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to update team');
            }

            closeModal('editTeamModal');
            await this.loadTeams();
            alert('Team updated successfully!');
        } catch (error) {
            console.error('Error updating team:', error);
            alert('Error updating team: ' + error.message);
        }
    }

    async deleteTeam(teamId) {
        if (!confirm('Are you sure you want to delete this team? This action cannot be undone.')) {
            return;
        }

        try {
            const response = await fetch(`/api/teams/${teamId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to delete team');
            }

            await this.loadTeams();
            alert('Team deleted successfully!');
        } catch (error) {
            console.error('Error deleting team:', error);
            alert('Error deleting team: ' + error.message);
        }
    }
}

// Global functions
function showAddTeamModal() {
    app.showAddTeamModal();
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

async function handleAddTeam() {
    const form = document.getElementById('addTeamForm');
    const formData = new FormData(form);
    const data = Object.fromEntries(formData);

    // Get selected members from multi-select
    const multiSelect = document.getElementById('addTeamMembersSelect');
    const selectedMembers = Array.from(multiSelect.selectedOptions).map(option => parseInt(option.value));

    // Validate required fields
    if (!data.name || !data.captain_id) {
        alert('Please fill in all required fields.');
        return;
    }

    try {
        // Create the team
        const response = await fetch('/api/teams', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                name: data.name,
                description: data.description,
                captain_id: data.captain_id
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to create team');
        }

        const result = await response.json();
        const teamId = result.data.id;

        // Add selected members to the team (captain is already added by backend)
        for (const userId of selectedMembers) {
            // Skip captain as they're already added
            if (userId != data.captain_id) {
                await fetch(`/api/teams/${teamId}/members`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${localStorage.getItem('token')}`
                    },
                    body: JSON.stringify({ user_id: userId })
                });
            }
        }

        closeModal('addTeamModal');
        form.reset();
        multiSelect.selectedIndex = -1; // Clear selections
        await app.loadTeams();
        alert('Team created successfully!');
    } catch (error) {
        console.error('Error creating team:', error);
        alert('Error creating team: ' + error.message);
    }
}

function logout() {
    localStorage.removeItem('token');
    window.location.href = '/';
}

// Initialize app when DOM is loaded
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new AdminTeamsApp();
    
    // Add event listeners for modal controls
    document.getElementById('showAddTeamBtn').addEventListener('click', showAddTeamModal);
    document.getElementById('logoutBtn').addEventListener('click', logout);
    
    // Modal close buttons
    document.getElementById('closeAddTeamModal').addEventListener('click', () => closeModal('addTeamModal'));
    document.getElementById('closeEditTeamModal').addEventListener('click', () => closeModal('editTeamModal'));
    
    // Modal action buttons
    document.getElementById('cancelAddTeam').addEventListener('click', () => closeModal('addTeamModal'));
    document.getElementById('submitAddTeam').addEventListener('click', handleAddTeam);
    document.getElementById('cancelEditTeam').addEventListener('click', () => closeModal('editTeamModal'));
    document.getElementById('submitEditTeam').addEventListener('click', () => app.handleUpdateTeam());
    document.getElementById('addMemberBtn').addEventListener('click', () => app.addTeamMember());
    document.getElementById('addTeamMemberBtn').addEventListener('click', () => app.addTeamMember());
});
