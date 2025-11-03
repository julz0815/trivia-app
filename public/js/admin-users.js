// Admin Users Page JavaScript
class AdminUsersApp {
    constructor() {
        this.currentUser = null;
        this.init();
    }

    async init() {
        await this.checkAuth();
        await this.loadUsers();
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

    async loadUsers() {
        console.log('loadUsers called');
        const container = document.getElementById('usersList');
        const spinner = document.getElementById('loadingSpinner');
        
        console.log('Container found:', !!container);
        console.log('Spinner found:', !!spinner);
        
        try {
            if (spinner) {
                spinner.style.display = 'block';
            }
            if (container) {
                container.innerHTML = '';
            } else {
                console.error('Users container not found');
                return;
            }

            console.log('Making API call to /api/users');
            const response = await fetch('/api/users', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            console.log('Response status:', response.status);
            if (!response.ok) {
                throw new Error('Failed to load users');
            }

            const result = await response.json();
            console.log('API response:', result);
            if (spinner) {
                spinner.style.display = 'none';
            }

            // Handle different response formats
            const users = result.data || result;
            
            if (!Array.isArray(users)) {
                console.error('Users data is not an array:', users);
                container.innerHTML = '<p class="text-center text-danger">Error: Invalid data format received from server.</p>';
                return;
            }

            if (users.length === 0) {
                container.innerHTML = '<p class="text-center">No users found.</p>';
                return;
            }

            container.innerHTML = users.map(user => `
                <div class="admin-item">
                    <div class="admin-item-info">
                        <h4>${user.username}</h4>
                        <p>${user.email}${user.role ? ` • ${user.role}` : ''}</p>
                    </div>
                    <div class="admin-item-actions">
                        <button class="btn btn-secondary btn-sm edit-user-btn" data-user-id="${user.id}">Edit</button>
                        <button class="btn btn-outline btn-sm change-password-btn" data-user-id="${user.id}">Change Password</button>
                        <button class="btn btn-outline btn-sm delete-user-btn" data-user-id="${user.id}">Delete</button>
                    </div>
                </div>
            `).join('');

            // Add event listeners
            container.querySelectorAll('.edit-user-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const userId = e.target.getAttribute('data-user-id');
                    this.editUser(userId);
                });
            });

            container.querySelectorAll('.change-password-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const userId = e.target.getAttribute('data-user-id');
                    this.showChangePasswordModal(userId);
                });
            });

            container.querySelectorAll('.delete-user-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const userId = e.target.getAttribute('data-user-id');
                    this.deleteUser(userId);
                });
            });

        } catch (error) {
            console.error('Error loading users:', error);
            if (spinner) {
                spinner.style.display = 'none';
            }
            if (container) {
                container.innerHTML = '<p class="text-center text-danger">Error loading users. Please try again.</p>';
            }
        }
    }

    editUser(userId) {
        try {
            // Find user data
            const userElement = document.querySelector(`[data-user-id="${userId}"]`).closest('.admin-item');
            if (!userElement) {
                console.error('User element not found for ID:', userId);
                alert('Error: User element not found');
                return;
            }

            const username = userElement.querySelector('h4').textContent;
            const email = userElement.querySelector('p').textContent.split(' • ')[0];
            const role = userElement.querySelector('p').textContent.split(' • ')[1];

            // Populate edit form
            const userIdField = document.getElementById('editUserId');
            const usernameField = document.getElementById('editUsername');
            const emailField = document.getElementById('editEmail');
            const roleField = document.getElementById('editRole');

            if (!userIdField || !usernameField || !emailField || !roleField) {
                console.error('Edit form fields not found');
                alert('Error: Edit form fields not found');
                return;
            }

            userIdField.value = userId;
            usernameField.value = username;
            emailField.value = email;
            roleField.value = role;

            // Show modal
            const modal = document.getElementById('editUserModal');
            if (modal) {
                modal.style.display = 'flex';
            } else {
                console.error('Edit modal not found');
                alert('Error: Edit modal not found');
            }
        } catch (error) {
            console.error('Error in editUser:', error);
            alert('Error opening edit form: ' + error.message);
        }
    }

    async handleUpdateUser() {
        const form = document.getElementById('editUserForm');
        const formData = new FormData(form);
        const userData = Object.fromEntries(formData);

        try {
            const response = await fetch(`/api/users/${userData.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify(userData)
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to update user');
            }

            closeModal('editUserModal');
            try {
                await this.loadUsers();
            } catch (loadError) {
                console.error('Error reloading users:', loadError);
            }
            alert('User updated successfully!');
        } catch (error) {
            console.error('Error updating user:', error);
            alert('Error updating user: ' + error.message);
        }
    }

    showChangePasswordModal(userId) {
        document.getElementById('changePasswordUserId').value = userId;
        document.getElementById('changePasswordModal').style.display = 'flex';
    }

    async handleChangePassword() {
        const form = document.getElementById('changePasswordForm');
        const formData = new FormData(form);
        const data = Object.fromEntries(formData);

        // Validate that new passwords match
        if (data.new_password1 !== data.new_password2) {
            alert('New passwords do not match. Please try again.');
            return;
        }

        // Validate password strength
        if (data.new_password1.length < 6) {
            alert('New password must be at least 6 characters long.');
            return;
        }

        console.log('Change password data:', data);

        try {
            const response = await fetch(`/api/users/${data.id}/change-password`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({ 
                    current_password: data.current_password,
                    new_password: data.new_password1
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to change password');
            }

            closeModal('changePasswordModal');
            form.reset();
            alert('Password changed successfully!');
        } catch (error) {
            console.error('Error changing password:', error);
            alert('Error changing password: ' + error.message);
        }
    }

    async deleteUser(userId) {
        if (!confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
            return;
        }

        try {
            const response = await fetch(`/api/users/${userId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to delete user');
            }

            await this.loadUsers();
            alert('User deleted successfully!');
        } catch (error) {
            console.error('Error deleting user:', error);
            alert('Error deleting user: ' + error.message);
        }
    }
}

// Global functions
function showAddUserModal() {
    const modal = document.getElementById('addUserModal');
    if (modal) {
        modal.style.display = 'flex';
    } else {
        console.error('Modal not found: addUserModal');
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'none';
    } else {
        console.error('Modal not found:', modalId);
    }
}

async function handleAddUser() {
    const form = document.getElementById('addUserForm');
    const formData = new FormData(form);
    const userData = Object.fromEntries(formData);

    try {
        const response = await fetch('/api/users', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify(userData)
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Failed to create user');
        }

        closeModal('addUserModal');
        form.reset();
        await app.loadUsers();
        alert('User created successfully!');
    } catch (error) {
        console.error('Error creating user:', error);
        alert('Error creating user: ' + error.message);
    }
}

function logout() {
    localStorage.removeItem('token');
    window.location.href = '/';
}

// Initialize app when DOM is loaded
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new AdminUsersApp();
    
    // Add event listeners for modal controls
    document.getElementById('showAddUserBtn').addEventListener('click', showAddUserModal);
    document.getElementById('logoutBtn').addEventListener('click', logout);
    
    // Modal close buttons
    document.getElementById('closeAddUserModal').addEventListener('click', () => closeModal('addUserModal'));
    document.getElementById('closeEditUserModal').addEventListener('click', () => closeModal('editUserModal'));
    document.getElementById('closeChangePasswordModal').addEventListener('click', () => closeModal('changePasswordModal'));
    
    // Modal action buttons
    document.getElementById('cancelAddUser').addEventListener('click', () => closeModal('addUserModal'));
    document.getElementById('submitAddUser').addEventListener('click', handleAddUser);
    document.getElementById('cancelEditUser').addEventListener('click', () => closeModal('editUserModal'));
    document.getElementById('submitEditUser').addEventListener('click', () => app.handleUpdateUser());
    document.getElementById('cancelChangePassword').addEventListener('click', () => closeModal('changePasswordModal'));
    document.getElementById('submitChangePassword').addEventListener('click', () => app.handleChangePassword());
});
