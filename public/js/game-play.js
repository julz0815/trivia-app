class GamePlay {
    constructor() {
        this.gameId = null;
        this.teamId = null;
        this.gameData = null;
        this.user = null;
        this.isCaptain = false;
        this.answers = {};
        this.submittedRounds = new Set(); // Track which rounds have been submitted
        this.init();
    }

    async init() {
        try {
            this.getGameIdFromUrl();
            await this.checkAuth();
            await this.loadUserProfile();
            await this.loadGameData();
            await this.loadGameRounds();
            this.setupEventListeners();
            await this.displayGameContent();
            this.startTimer();
        } catch (error) {
            console.error('Game play initialization error:', error);
            this.showError('Failed to initialize game play');
        }
    }

    getGameIdFromUrl() {
        const urlParams = new URLSearchParams(window.location.search);
        this.gameId = urlParams.get('gameId');
        this.teamId = urlParams.get('teamId');
        
        if (!this.gameId || !this.teamId) {
            throw new Error('Missing game ID or team ID');
        }
    }

    async checkAuth() {
        const token = localStorage.getItem('token');
        if (!token) {
            throw new Error('Not authenticated');
        }
        this.token = token;
    }

    async loadUserProfile() {
        try {
            const response = await fetch('/api/auth/profile', {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            
            if (!response.ok) {
                throw new Error('Failed to load user profile');
            }
            
            const result = await response.json();
            this.user = result.data;
        } catch (error) {
            console.error('Error loading user profile:', error);
            throw error;
        }
    }

    async loadGameData() {
        try {
            const response = await fetch(`/api/games/${this.gameId}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            
            if (!response.ok) {
                throw new Error('Failed to load game data');
            }
            
            const result = await response.json();
            this.gameData = result.data;
            
            // Check if game is active
            if (!this.isGameActive()) {
                throw new Error('Game is not currently active');
            }
        } catch (error) {
            console.error('Error loading game data:', error);
            throw error;
        }
    }

    async loadGameRounds() {
        try {
            const response = await fetch(`/api/games/${this.gameId}/rounds`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            
            if (!response.ok) {
                throw new Error('Failed to load game rounds');
            }
            
            const result = await response.json();
            this.gameRounds = result.data || [];
            
            // Filter only enabled rounds
            this.enabledRounds = this.gameRounds.filter(round => round.enabled);
        } catch (error) {
            console.error('Error loading game rounds:', error);
            throw error;
        }
    }

    isGameActive() {
        if (!this.gameData) return false;
        const now = new Date();
        const startTime = new Date(this.gameData.start_time);
        const endTime = new Date(this.gameData.end_time);
        return now >= startTime && now <= endTime;
    }

    async displayGameContent() {
        this.hideLoading();
        
        // Set background image if available
        if (this.gameData.background_image) {
            const content = document.getElementById('gamePlayContent');
            content.classList.add('has-background');
            content.style.backgroundImage = `url(${this.gameData.background_image})`;
            
            // Check if image is too small and needs repeating
            this.checkBackgroundImageSize();
        }
        
        // Update game header
        document.getElementById('gameTitle').textContent = this.gameData.title;
        
        // Load team name and check captain status
        await this.loadTeamName();
        
        // Check submission status for each round
        await this.checkSubmissionStatus();
        
        // Render rounds
        this.renderRounds();
        
        // Show content
        document.getElementById('gamePlayContent').style.display = 'block';
    }

    async checkBackgroundImageSize() {
        if (!this.gameData.background_image) return;
        
        try {
            const img = new Image();
            img.onload = () => {
                const content = document.getElementById('gamePlayContent');
                const viewportWidth = window.innerWidth;
                const viewportHeight = window.innerHeight;
                
                // If image is smaller than viewport, repeat it
                if (img.width < viewportWidth || img.height < viewportHeight) {
                    content.classList.add('repeat');
                }
            };
            img.src = this.gameData.background_image;
        } catch (error) {
            console.error('Error checking background image size:', error);
        }
    }

    async loadTeamName() {
        try {
            const response = await fetch(`/api/teams/${this.teamId}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            
            if (response.ok) {
                const result = await response.json();
                document.getElementById('teamName').textContent = result.data.name;
                
                // Check if user is captain of this team
                const teamMembers = result.data.members || [];
                const userMembership = teamMembers.find(member => member.user_id === this.user.id);
                this.isCaptain = userMembership && userMembership.role === 'captain';
            }
        } catch (error) {
            console.error('Error loading team name:', error);
        }
    }

    async checkSubmissionStatus() {
        if (!this.isCaptain) {
            return; // Only captains can submit, so no need to check
        }

        try {
            // Get all rounds for this game
            const response = await fetch(`/api/games/${this.gameId}/rounds`, {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (!response.ok) {
                console.error('Failed to load rounds for submission check');
                return;
            }

            const result = await response.json();
            const rounds = result.data || [];

            // Check submission status for each round
            for (const round of rounds) {
                if (round.enabled) {
                    const submissionResponse = await fetch(`/api/games/${this.gameId}/submissions/${round.id}`, {
                        headers: {
                            'Authorization': `Bearer ${this.token}`
                        }
                    });

                    if (submissionResponse.ok) {
                        const submissionResult = await submissionResponse.json();
                        if (submissionResult.data && submissionResult.data.submitted) {
                            this.submittedRounds.add(round.id);
                        }
                    }
                }
            }
        } catch (error) {
            console.error('Error checking submission status:', error);
        }
    }

    renderRounds() {
        const roundsContainer = document.getElementById('gameRounds');
        
        if (this.enabledRounds.length === 0) {
            roundsContainer.innerHTML = `
                <div class="round-container">
                    <div class="round-header">
                        <h2 class="round-title">No Rounds Available</h2>
                        <p class="round-description">There are no enabled rounds for this game.</p>
                    </div>
                </div>
            `;
            return;
        }
        
        roundsContainer.innerHTML = this.enabledRounds.map(round => this.renderRound(round)).join('');
    }

    renderRound(round) {
        return `
            <div class="round-container" data-round-id="${round.id}">
                <div class="round-header collapsed" data-round-id="${round.id}">
                    <h2 class="round-title">
                        <span class="round-toggle collapsed">
                            <i class="fas fa-chevron-down"></i>
                        </span>
                        ${round.name}
                    </h2>
                    ${round.description ? `<p class="round-description">${round.description}</p>` : ''}
                </div>
                <div class="round-content collapsed">
                    <div class="questions-grid">
                        ${this.renderQuestions(round.questions || [])}
                    </div>
                    ${this.isCaptain ? `
                        <div class="round-submit">
                            ${this.submittedRounds.has(round.id) ? `
                                <button class="btn-round-submit submitted" disabled>
                                    <i class="fas fa-check"></i>
                                    Submitted
                                </button>
                                <p class="round-submit-note">Answers have been submitted for this round</p>
                            ` : `
                                <button class="btn-round-submit" data-round-id="${round.id}">
                                    <i class="fas fa-paper-plane"></i>
                                    Submit Round ${round.name}
                                </button>
                                <p class="round-submit-note">Only team captains can submit answers</p>
                            `}
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }

    renderQuestions(questions) {
        return questions.map((question, index) => this.renderQuestion(question, index)).join('');
    }

    renderQuestion(question, index) {
        const questionId = `question_${question.id}`;
        
        switch (question.type) {
            case 'text':
                return this.renderTextQuestion(question, questionId);
            case 'picture':
                return this.renderPictureQuestion(question, questionId);
            case 'audio':
                return this.renderMediaQuestion(question, questionId);
            default:
                return this.renderTextQuestion(question, questionId);
        }
    }

    renderTextQuestion(question, questionId) {
        const hasBonus = question.has_bonus === 1 || question.has_bonus === true;
        
        return `
            <div class="text-question">
                <div class="question-header">
                    <span class="question-points">${question.points} points</span>
                    <span class="question-text">${question.text}</span>
                </div>
                <input 
                    type="text" 
                    class="answer-input" 
                    name="${questionId}" 
                    placeholder="Enter your answer..."
                    data-question-id="${question.id}"
                    data-points="${question.points}"
                />
                ${hasBonus ? `
                    <div class="bonus-question">
                        <div class="question-header">
                            <span class="bonus-label">Bonus: ${question.bonus_points} points</span>
                            <span class="question-text">${question.bonus_question || 'Bonus Question'}</span>
                        </div>
                        <input 
                            type="text" 
                            class="answer-input" 
                            name="${questionId}_bonus" 
                            placeholder="Enter bonus answer..."
                            data-question-id="${question.id}"
                            data-points="${question.bonus_points}"
                            data-bonus="true"
                        />
                    </div>
                ` : ''}
            </div>
        `;
    }

    renderPictureQuestion(question, questionId) {
        const answers = this.getQuestionAnswers(question);
        const answerCount = answers.length;
        
        return `
            <div class="media-question">
                <div class="question-header">
                    <span class="question-text">${question.text}</span>
                </div>
                <div class="media-grid">
                    ${this.renderPictureGrid(question, questionId)}
                </div>
                <div class="media-answers">
                    ${this.renderAnswerFieldsWithPoints(questionId, answers)}
                </div>
            </div>
        `;
    }

    renderMediaQuestion(question, questionId) {
        const answers = this.getQuestionAnswers(question);
        const answerCount = answers.length;
        
        return `
            <div class="media-question">
                <div class="question-header">
                    <span class="question-text">${question.text}</span>
                </div>
                <div class="media-grid">
                    ${this.renderMediaGrid(question, questionId)}
                </div>
                <div class="media-answers">
                    ${this.renderAnswerFieldsWithPoints(questionId, answers)}
                </div>
            </div>
        `;
    }

    renderPictureGrid(question, questionId) {
        if (!question.image_url) {
            return '<p>No image available</p>';
        }
        
        return `
            <div class="media-item">
                <img src="${question.image_url}" alt="Question image" class="media-preview" data-question-id="${question.id}" />
                <div class="media-label">Image (click to enlarge)</div>
            </div>
        `;
    }

    renderMediaGrid(question, questionId) {
        if (!question.audio_url) {
            return '<p>No media available</p>';
        }
        
        const mediaUrl = `/api/games/${this.gameId}/rounds/${question.round_id}/questions/${question.id}/media`;
        const mediaType = question.audio_url; // This contains the MIME type like "video/mp4" or "audio/mp3"
        
        // Determine if it's video or audio based on MIME type
        const isVideo = mediaType.startsWith('video/');
        const isAudio = mediaType.startsWith('audio/');
        
        if (isVideo) {
            return `
                <div class="media-item">
                    <video controls class="media-video" preload="metadata">
                        <source src="${mediaUrl}" type="${mediaType}">
                        Your browser does not support the video element.
                    </video>
                    <div class="media-label">Video</div>
                </div>
            `;
        } else if (isAudio) {
            return `
                <div class="media-item">
                    <audio controls class="media-audio" preload="metadata">
                        <source src="${mediaUrl}" type="${mediaType}">
                        Your browser does not support the audio element.
                    </audio>
                    <div class="media-label">Audio</div>
                </div>
            `;
        } else {
            // Fallback for unknown types
            return `
                <div class="media-item">
                    <audio controls class="media-audio" preload="metadata">
                        <source src="${mediaUrl}" type="${mediaType}">
                        Your browser does not support the media element.
                    </audio>
                    <div class="media-label">Media</div>
                </div>
            `;
        }
    }

    renderAnswerFields(questionId, count, points) {
        const fields = [];
        for (let i = 0; i < count; i++) {
            // For picture/media questions, each answer might have different points
            // If we have specific answer data, use that; otherwise use the question points
            const answerPoints = points; // This will be updated when we have answer data
            
            fields.push(`
                <div class="answer-field">
                    <span class="answer-points">${answerPoints} pts</span>
                    <input 
                        type="text" 
                        class="media-answer-input" 
                        name="${questionId}_answer_${i}" 
                        placeholder="Answer ${i + 1}..."
                        data-question-id="${questionId.replace('question_', '')}"
                        data-points="${answerPoints}"
                        data-answer-index="${i}"
                    />
                </div>
            `);
        }
        return fields.join('');
    }

    renderAnswerFieldsWithPoints(questionId, answers) {
        const fields = [];
        
        // Find the longest description to ensure consistent alignment
        const descriptions = answers.map(a => a.description || '');
        const maxDescriptionLength = Math.max(...descriptions.map(d => d.length), 5); // Minimum width
        
        for (let i = 0; i < answers.length; i++) {
            const answer = answers[i];
            const answerPoints = answer.points || answer.answer_points || 1; // Use answer-specific points
            const description = answer.description || '';
            const descriptionWithColon = description ? `${description}:` : '';
            
            fields.push(`
                <div class="answer-field">
                    <span class="answer-points">${answerPoints} pts</span>
                    ${description ? `
                        <span class="answer-description-label" style="min-width: ${maxDescriptionLength * 0.6}rem; text-align: left;">
                            ${descriptionWithColon}
                        </span>
                    ` : ''}
                    <input 
                        type="text" 
                        class="media-answer-input" 
                        name="${questionId}_answer_${i}" 
                        placeholder="Enter answer..."
                        data-question-id="${questionId.replace('question_', '')}"
                        data-points="${answerPoints}"
                        data-answer-index="${i}"
                    />
                </div>
            `);
        }
        return fields.join('');
    }

    getQuestionAnswers(question) {
        // Create placeholder answers based on answer_count
        // Don't use actual answers to prevent cheating
        const answerCount = question.answer_count || 1;
        const answers = [];
        
        for (let i = 0; i < answerCount; i++) {
            // Use individual answer points if available (for picture/media questions)
            // Otherwise use question points (for text questions)
            let points = question.points || 1;
            if (question.answer_points && question.answer_points[i] !== undefined) {
                points = question.answer_points[i];
            }
            
            // Get description if available (for picture/media questions)
            // Check both answer_descriptions (for non-admin users) and answers (for admin users)
            let description = '';
            if (question.answer_descriptions && question.answer_descriptions[i] !== undefined) {
                description = question.answer_descriptions[i];
            } else if (question.answers && question.answers[i] && question.answers[i].description) {
                description = question.answers[i].description;
            }
            
            answers.push({
                answer_text: '',
                points: points,
                description: description
            });
        }
        
        return answers;
    }

    toggleRound(roundId) {
        const roundContainer = document.querySelector(`[data-round-id="${roundId}"]`);
        if (!roundContainer) return;
        
        const header = roundContainer.querySelector('.round-header');
        const content = roundContainer.querySelector('.round-content');
        const toggle = roundContainer.querySelector('.round-toggle');
        
        if (!header || !content || !toggle) return;
        
        const isCollapsed = header.classList.contains('collapsed');
        
        if (isCollapsed) {
            // Expand
            header.classList.remove('collapsed');
            content.classList.remove('collapsed');
            toggle.classList.remove('collapsed');
        } else {
            // Collapse
            header.classList.add('collapsed');
            content.classList.add('collapsed');
            toggle.classList.add('collapsed');
        }
    }

    setupEventListeners() {
        // Round submit buttons (using event delegation)
        document.addEventListener('click', (e) => {
            if (e.target.matches('.btn-round-submit')) {
                const roundId = parseInt(e.target.dataset.roundId);
                this.submitRoundAnswers(roundId, e.target);
            }
        });
        
        // Round header click to toggle collapse (using event delegation)
        document.addEventListener('click', (e) => {
            if (e.target.closest('.round-header')) {
                const header = e.target.closest('.round-header');
                const roundId = parseInt(header.dataset.roundId);
                this.toggleRound(roundId);
            }
        });
        
        // Image expansion (using event delegation)
        document.addEventListener('click', (e) => {
            if (e.target.matches('.media-preview')) {
                this.expandImage(e.target);
            }
        });
        
        // Close expanded image when clicking overlay
        document.addEventListener('click', (e) => {
            if (e.target.matches('.image-overlay')) {
                this.closeExpandedImage();
            }
        });
        
        // Close expanded image with Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeExpandedImage();
            }
        });
        
        // Close window button
        document.getElementById('closeWindow').addEventListener('click', () => {
            window.close();
        });
        
        // Track answer changes
        document.addEventListener('input', (e) => {
            if (e.target.matches('.answer-input, .media-answer-input')) {
                this.trackAnswer(e.target);
            }
        });
    }

    trackAnswer(input) {
        const questionId = input.dataset.questionId;
        const isBonus = input.dataset.bonus === 'true';
        const answerIndex = input.dataset.answerIndex;
        
        if (!this.answers[questionId]) {
            this.answers[questionId] = {};
        }
        
        if (isBonus) {
            this.answers[questionId].bonus = {
                text: input.value.trim(),
                question_id: parseInt(questionId)
            };
        } else if (answerIndex !== undefined) {
            if (!this.answers[questionId].answers) {
                this.answers[questionId].answers = [];
            }
            this.answers[questionId].answers[parseInt(answerIndex)] = {
                text: input.value.trim(),
                question_id: parseInt(questionId),
                answer_index: parseInt(answerIndex)
            };
        } else {
            this.answers[questionId].main = {
                text: input.value.trim(),
                question_id: parseInt(questionId)
            };
        }
    }

    async submitRoundAnswers(roundId, button) {
        if (!this.isCaptain) {
            this.showToast('Only team captains can submit answers', 'error');
            return;
        }

        if (button.disabled) {
            return; // Already submitted
        }

        try {
            // Disable button immediately
            button.disabled = true;
            button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...';

            // Get answers for this round only
            const roundAnswers = this.getRoundAnswers(roundId);
            
            if (Object.keys(roundAnswers).length === 0) {
                this.showToast('No answers to submit for this round', 'info');
                button.disabled = false;
                button.innerHTML = '<i class="fas fa-paper-plane"></i> Submit Round';
                return;
            }

            const response = await fetch(`/api/games/${this.gameId}/submit`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify({
                    team_id: parseInt(this.teamId),
                    round_id: roundId,
                    answers: roundAnswers
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to submit answers');
            }

            // Mark as submitted
            this.submittedRounds.add(roundId);
            button.classList.add('submitted');
            button.innerHTML = '<i class="fas fa-check"></i> Submitted';
            button.disabled = true;
            this.showToast(`Round answers submitted successfully!`, 'success');

        } catch (error) {
            console.error('Error submitting round answers:', error);
            this.showToast(`Failed to submit answers: ${error.message}`, 'error');

            // Re-enable button
            button.disabled = false;
            button.innerHTML = '<i class="fas fa-paper-plane"></i> Submit Round';
        }
    }

    getRoundAnswers(roundId) {
        const roundAnswers = {};
        const round = this.enabledRounds.find(r => r.id === roundId);
        
        if (!round || !round.questions) {
            return roundAnswers;
        }

        // Get answers for questions in this round
        round.questions.forEach(question => {
            const questionId = question.id.toString();
            if (this.answers[questionId]) {
                roundAnswers[questionId] = this.answers[questionId];
            }
        });

        return roundAnswers;
    }

    expandImage(img) {
        // Create overlay if it doesn't exist
        let overlay = document.querySelector('.image-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.className = 'image-overlay';
            document.body.appendChild(overlay);
        }
        
        // Create close button if it doesn't exist
        let closeBtn = document.querySelector('.image-close-btn');
        if (!closeBtn) {
            closeBtn = document.createElement('button');
            closeBtn.className = 'image-close-btn';
            closeBtn.innerHTML = '×';
            closeBtn.addEventListener('click', () => this.closeExpandedImage());
            document.body.appendChild(closeBtn);
        }
        
        // Show overlay and close button
        overlay.classList.add('active');
        closeBtn.style.display = 'flex';
        
        // Expand image
        img.classList.add('expanded');
        
        // Don't prevent scrolling - let users scroll normally
    }

    closeExpandedImage() {
        // Hide overlay
        const overlay = document.querySelector('.image-overlay');
        if (overlay) {
            overlay.classList.remove('active');
        }
        
        // Hide close button
        const closeBtn = document.querySelector('.image-close-btn');
        if (closeBtn) {
            closeBtn.style.display = 'none';
        }
        
        // Remove expanded class from all images
        const expandedImages = document.querySelectorAll('.media-preview.expanded');
        expandedImages.forEach(img => {
            img.classList.remove('expanded');
        });
        
        // No need to restore scroll since we didn't prevent it
    }

    startTimer() {
        if (!this.gameData) return;
        
        const endTime = new Date(this.gameData.end_time);
        
        const updateTimer = () => {
            const now = new Date();
            const timeLeft = endTime - now;
            
            if (timeLeft <= 0) {
                document.getElementById('timeRemaining').textContent = 'Time Expired';
                this.showToast('Game time has expired!', 'error');
                return;
            }
            
            const hours = Math.floor(timeLeft / (1000 * 60 * 60));
            const minutes = Math.floor((timeLeft % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((timeLeft % (1000 * 60)) / 1000);
            
            document.getElementById('timeRemaining').textContent = 
                `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        };
        
        updateTimer();
        setInterval(updateTimer, 1000);
    }

    hideLoading() {
        document.getElementById('loading').style.display = 'none';
    }

    showError(message) {
        document.getElementById('loading').style.display = 'none';
        document.getElementById('errorMessage').textContent = message;
        document.getElementById('errorState').style.display = 'flex';
    }

    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        
        document.getElementById('toastContainer').appendChild(toast);
        
        setTimeout(() => {
            toast.remove();
        }, 5000);
    }
}

// Initialize game play when page loads
document.addEventListener('DOMContentLoaded', () => {
    new GamePlay();
});
