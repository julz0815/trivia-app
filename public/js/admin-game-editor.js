// Admin Game Editor JavaScript
class GameEditorApp {
    constructor() {
        this.currentUser = null;
        this.gameId = null;
        this.gameData = null;
        this.rounds = [];
        this.currentRoundId = 0;
        this.init();
    }

    async init() {
        await this.checkAuth();
        this.getGameIdFromUrl();
        await this.loadGameData();
        this.setupEventListeners();
        this.setupFileUpload();
    }

    getGameIdFromUrl() {
        const urlParams = new URLSearchParams(window.location.search);
        this.gameId = urlParams.get('id');
        if (!this.gameId) {
            alert('No game ID provided');
            window.location.href = '/admin-games.html';
        }
    }

    async checkAuth() {
        const token = localStorage.getItem('token');
        if (!token) {
            window.location.href = '/';
            return;
        }

        this.token = token; // Store token for use in API calls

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

    async loadGameData() {
        try {
            const response = await fetch(`/api/games/${this.gameId}`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (!response.ok) {
                throw new Error('Failed to load game data');
            }

            const result = await response.json();
            this.gameData = result.data;
            this.populateBasicInfo();
            await this.loadRounds();
        } catch (error) {
            console.error('Error loading game data:', error);
            alert('Error loading game data: ' + error.message);
        }
    }

    populateBasicInfo() {
        if (!this.gameData) return;

        document.getElementById('gameName').value = this.gameData.title || '';
        document.getElementById('gameDescription').value = this.gameData.description || '';
        
        // Format datetime for input fields
        const startTime = new Date(this.gameData.start_time);
        const endTime = new Date(this.gameData.end_time);
        
        document.getElementById('startTime').value = this.formatDateTimeForInput(startTime);
        document.getElementById('endTime').value = this.formatDateTimeForInput(endTime);
        
        // Set background image if exists
        if (this.gameData.background_image) {
            this.showBackgroundPreview(this.gameData.background_image);
        }

        // Set AI scoring settings if exists
        if (this.gameData.enable_ai_scoring) {
            document.getElementById('enableAiScoring').checked = true;
            document.getElementById('openaiKeyGroup').style.display = 'block';
        }
        if (this.gameData.openai_api_key) {
            document.getElementById('openaiApiKey').value = this.gameData.openai_api_key;
        }
    }

    formatDateTimeForInput(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        
        return `${year}-${month}-${day}T${hours}:${minutes}`;
    }


    renderRounds() {
        const container = document.getElementById('roundsList');
        
        if (this.rounds.length === 0) {
            container.innerHTML = '<p class="text-muted">No rounds added yet. Click "Add Round" to get started.</p>';
            return;
        }

        container.innerHTML = this.rounds.map(round => this.renderRound(round)).join('');
        this.setupRoundEventListeners();
    }

    getRoundTypeLabel(type) {
        switch (type) {
            case 'text': return 'Text Questions';
            case 'picture': return 'Picture Round';
            case 'audio': return 'Media Round';
            default: return 'Unknown Type';
        }
    }

    renderRound(round) {
        // Use the database ID directly, or create a temporary ID for new rounds
        const roundId = round.id || `temp_${this.rounds.indexOf(round)}`;
        const roundNumber = round.order_index || (this.rounds.indexOf(round) + 1);
        
        console.log('Rendering round:', {
            roundId: roundId,
            roundNumber: roundNumber,
            roundName: round.name,
            questionsCount: round.questions?.length || 0,
            allRounds: this.rounds.map(r => ({ id: r.id, name: r.name, questions: r.questions?.length || 0 }))
        });
        
        return `
            <div class="round-item ${round.saved && round.enabled ? 'round-enabled' : ''}" data-round-id="${roundId}">
                <div class="round-header">
                    ${round.saved ? `
                        <div class="round-header-saved">
                            <div class="round-title-section">
                                <h4>Round ${roundNumber}</h4>
                                <select class="enable-round" data-round-id="${roundId}">
                                    <option value="true" ${round.enabled ? 'selected' : ''}>Enabled</option>
                                    <option value="false" ${!round.enabled ? 'selected' : ''}>Disabled</option>
                                </select>
                            </div>
                        </div>
                    ` : `
                        <h4>Round ${roundNumber}: ${round.name || 'Untitled Round'}</h4>
                    `}
                    <button type="button" class="btn btn-danger btn-sm remove-round-btn" data-round-id="${roundId}">Remove</button>
                </div>
                
                <div class="form-group">
                    <label>Round Name</label>
                    <input type="text" class="round-name" value="${round.name || ''}" placeholder="Enter round name">
                </div>
                
                <div class="form-group">
                    <label>Round Description (Optional)</label>
                    <textarea class="round-description" rows="3" placeholder="Enter round description (useful for picture/media rounds)">${round.description || ''}</textarea>
                </div>
                
                <div class="form-group">
                    <label>Round Type</label>
                    ${round.saved ? `
                        <div class="round-type-display">
                            <span class="round-type-badge ${round.type}">${this.getRoundTypeLabel(round.type)}</span>
                        </div>
                    ` : `
                        <div class="round-type-selector">
                            <button type="button" class="round-type-btn ${round.type === 'text' ? 'active' : ''}" data-type="text">Text Questions</button>
                            <button type="button" class="round-type-btn ${round.type === 'picture' ? 'active' : ''}" data-type="picture">Picture Round</button>
                            <button type="button" class="round-type-btn ${round.type === 'audio' ? 'active' : ''}" data-type="audio">Media Round</button>
                        </div>
                    `}
                </div>
                
                <div class="questions-section">
                    <h5>Questions & Media Items</h5>
                    <div class="questions-list" data-round-id="${roundId}">
                        ${this.renderQuestions(round.questions || [], round.type, round)}
                    </div>
                    <button type="button" class="btn btn-add add-question-btn" data-round-id="${roundId}">Add Question/Media</button>
                </div>
            </div>
        `;
    }

    renderQuestions(questions, roundType = 'text', round = null) {
        if (!questions || questions.length === 0) {
            return '<p class="text-muted">No questions added yet. Click "Add Question/Media" to get started.</p>';
        }

        console.log('Rendering questions:', questions, 'for round type:', roundType);
        return questions.map((question, index) => {
            console.log(`Question ${index}:`, question, 'points:', question.points, 'type:', typeof question.points);
            
            if (roundType === 'picture') {
                return this.renderPictureQuestion(question, index);
            } else if (roundType === 'audio') {
                return this.renderMediaQuestion(question, index, round);
            } else {
                return this.renderTextQuestion(question, index);
            }
        }).join('');
    }

    renderTextQuestion(question, index) {
        return `
            <div class="question-item" data-question-index="${index}">
                <div class="question-header">
                    <h6>Question ${index + 1}</h6>
                    <button type="button" class="btn btn-danger btn-sm remove-question-btn" data-question-index="${index}">Remove</button>
                </div>
                
                <div class="question-form">
                    <div class="form-group">
                        <label>Question</label>
                        <textarea class="question-text" rows="3" placeholder="Enter your question">${question.text || ''}</textarea>
                    </div>
                    
                    <div class="form-group">
                        <label>Answer</label>
                        <textarea class="question-answer" rows="3" placeholder="Enter the correct answer">${question.answer || ''}</textarea>
                    </div>
                    
                    <div class="form-group">
                        <label>Points</label>
                        <select class="question-points">
                            <option value="1" ${parseInt(question.points) === 1 ? 'selected' : ''}>1 point</option>
                            <option value="2" ${parseInt(question.points) === 2 ? 'selected' : ''}>2 points</option>
                            <option value="3" ${parseInt(question.points) === 3 ? 'selected' : ''}>3 points</option>
                            <option value="5" ${parseInt(question.points) === 5 ? 'selected' : ''}>5 points</option>
                            <option value="10" ${parseInt(question.points) === 10 ? 'selected' : ''}>10 points</option>
                            <option value="15" ${parseInt(question.points) === 15 ? 'selected' : ''}>15 points</option>
                            <option value="20" ${parseInt(question.points) === 20 ? 'selected' : ''}>20 points</option>
                        </select>
                    </div>
                </div>
                
                <div class="bonus-section">
                    <div class="form-group">
                        <label>
                            <input type="checkbox" class="has-bonus" ${question.has_bonus ? 'checked' : ''}> 
                            This question has a bonus question
                        </label>
                    </div>
                    <div class="bonus-content" style="display: ${question.has_bonus ? 'block' : 'none'}">
                        <div class="form-group">
                            <label>Bonus Question</label>
                            <textarea class="bonus-question" rows="3" placeholder="Enter bonus question">${question.bonus_question || ''}</textarea>
                        </div>
                        <div class="form-group">
                            <label>Bonus Answer</label>
                            <textarea class="bonus-answer" rows="3" placeholder="Enter bonus answer">${question.bonus_answer || ''}</textarea>
                        </div>
                        <div class="form-group">
                            <label>Bonus Points</label>
                            <select class="bonus-points">
                                <option value="1" ${parseInt(question.bonus_points) === 1 ? 'selected' : ''}>1 point</option>
                                <option value="2" ${parseInt(question.bonus_points) === 2 ? 'selected' : ''}>2 points</option>
                                <option value="3" ${parseInt(question.bonus_points) === 3 ? 'selected' : ''}>3 points</option>
                                <option value="5" ${parseInt(question.bonus_points) === 5 ? 'selected' : ''}>5 points</option>
                                <option value="10" ${parseInt(question.bonus_points) === 10 ? 'selected' : ''}>10 points</option>
                                <option value="15" ${parseInt(question.bonus_points) === 15 ? 'selected' : ''}>15 points</option>
                                <option value="20" ${parseInt(question.bonus_points) === 20 ? 'selected' : ''}>20 points</option>
                            </select>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    renderPictureQuestion(question, index) {
        return `
            <div class="question-item" data-question-index="${index}">
                <div class="question-header">
                    <h6>Picture ${index + 1}</h6>
                    <button type="button" class="btn btn-danger btn-sm remove-question-btn" data-question-index="${index}">Remove</button>
                </div>
                
                <div class="picture-form">
                    <div class="form-group">
                        <label>Picture</label>
                        <div class="picture-upload-section">
                            ${question.image_url ? `
                                <div class="picture-preview">
                                    <img src="${question.image_url}" alt="Picture ${index + 1}" class="uploaded-image">
                                    <div class="picture-actions">
                                        <button type="button" class="btn btn-danger btn-sm remove-picture-btn" data-question-index="${index}">Remove Picture</button>
                                    </div>
                                </div>
                            ` : `
                                <div class="picture-upload">
                                    <input type="file" class="picture-file-input" accept="image/*" data-question-index="${index}" style="display: none;">
                                    <button type="button" class="btn btn-primary upload-picture-btn" data-question-index="${index}">
                                        <i class="fas fa-upload"></i> Upload Picture
                                    </button>
                                </div>
                            `}
                        </div>
                    </div>
                    
                    <div class="form-group">
                        <label>Answers</label>
                        <div class="answers-section">
                            ${this.renderPictureAnswers(this.getQuestionAnswers(question))}
                            <button type="button" class="btn btn-add add-answer-btn" data-question-index="${index}">Add Answer</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    renderMediaQuestion(question, index, round) {
        return `
            <div class="question-item" data-question-index="${index}">
                <div class="question-header">
                    <h6>Media ${index + 1}</h6>
                    <button type="button" class="btn btn-danger btn-sm remove-question-btn" data-question-index="${index}">Remove</button>
                </div>
                
                <div class="media-form">
                    <div class="form-group">
                        <label>Media File</label>
                        <div class="media-upload-section">
                            ${question.audio_url ? `
                                <div class="media-preview">
                                    ${this.getMediaPreview(question, round.id)}
                                    <div class="media-actions">
                                        <button type="button" class="btn btn-danger btn-sm remove-media-btn" data-question-index="${index}">Remove Media</button>
                                    </div>
                                </div>
                            ` : `
                                <div class="media-upload">
                                    <input type="file" class="media-file-input" accept="audio/*,video/*" data-question-index="${index}" style="display: none;">
                                    <button type="button" class="btn btn-primary upload-media-btn" data-question-index="${index}">
                                        <i class="fas fa-upload"></i> Upload Media
                                    </button>
                                </div>
                            `}
                        </div>
                    </div>
                    
                    <div class="form-group">
                        <label>Answers</label>
                        <div class="answers-section">
                            ${this.renderMediaAnswers(this.getQuestionAnswers(question))}
                            <button type="button" class="btn btn-add add-answer-btn" data-question-index="${index}">Add Answer</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    getMediaPreview(question, roundId, loadMedia = false) {
        if (!question.audio_url) return '';
        
        const mediaType = question.audio_url;
        const mediaUrl = `/api/games/${this.gameId}/rounds/${roundId}/questions/${question.id}/media`;
        
        // If loadMedia is false (overview page), show placeholder
        if (!loadMedia) {
            if (mediaType.startsWith('audio/')) {
                return `<div class="media-placeholder" style="padding: 20px; border: 2px dashed #ccc; border-radius: 5px; text-align: center; background: #f9f9f9; cursor: pointer; transition: background-color 0.2s;">
                    <i class="fas fa-music" style="font-size: 24px; color: #666; margin-bottom: 10px;"></i>
                    <div style="color: #666;">Audio file uploaded</div>
                    <small style="color: #999;">Click to load media</small>
                </div>`;
            } else if (mediaType.startsWith('video/')) {
                return `<div class="media-placeholder" style="padding: 20px; border: 2px dashed #ccc; border-radius: 5px; text-align: center; background: #f9f9f9; cursor: pointer; transition: background-color 0.2s;">
                    <i class="fas fa-video" style="font-size: 24px; color: #666; margin-bottom: 10px;"></i>
                    <div style="color: #666;">Video file uploaded</div>
                    <small style="color: #999;">Click to load media</small>
                </div>`;
            } else {
                return `<div class="media-placeholder" style="padding: 20px; border: 2px dashed #ccc; border-radius: 5px; text-align: center; background: #f9f9f9; cursor: pointer; transition: background-color 0.2s;">
                    <i class="fas fa-file" style="font-size: 24px; color: #666; margin-bottom: 10px;"></i>
                    <div style="color: #666;">Media file uploaded</div>
                    <small style="color: #999;">Type: ${mediaType}</small>
                </div>`;
            }
        }
        
        // If loadMedia is true (detailed view), load actual media
        if (mediaType.startsWith('audio/')) {
            return `<audio controls><source src="${mediaUrl}" type="${mediaType}">Your browser does not support the audio element.</audio>`;
        } else if (mediaType.startsWith('video/')) {
            return `<video controls width="300"><source src="${mediaUrl}" type="${mediaType}">Your browser does not support the video element.</video>`;
        } else {
            return `<p>Media file: ${mediaType}</p>`;
        }
    }

    getQuestionAnswers(question) {
        // If question has answers array, use it (this is the primary source for Picture/Media rounds)
        if (question.answers && question.answers.length > 0) {
            return question.answers;
        }
        
        // If question has a single answer field, convert it to answers array format (for Text rounds)
        if (question.answer && question.answer.trim() !== '') {
            return [{
                answer_text: question.answer,
                text: question.answer, // Keep both for compatibility
                points: question.points || 1
            }];
        }
        
        // Return empty array if no answers
        return [];
    }

    prepareRoundForSave(round) {
        // Create a copy of the round without media_data to avoid payload size issues
        const roundCopy = {
            ...round,
            questions: round.questions ? round.questions.map(question => {
                const questionCopy = { ...question };
                // Remove media_data to prevent payload size issues
                delete questionCopy.media_data;
                return questionCopy;
            }) : []
        };
        
        return roundCopy;
    }

    renderMediaAnswers(answers) {
        if (!answers || answers.length === 0) {
            return '<p class="text-muted">No answers added yet. Click "Add Answer" to get started.</p>';
        }

        return answers.map((answer, index) => `
            <div class="answer-item" data-answer-index="${index}">
                <div class="answer-form">
                    <div class="form-group">
                        <label>Answer ${index + 1}</label>
                        <input type="text" class="answer-text" placeholder="Enter answer" value="${answer.answer_text || answer.text || ''}" data-answer-index="${index}">
                    </div>
                    <div class="form-group">
                        <label>Description/Hint</label>
                        <input type="text" class="answer-description" value="${answer.description || ''}" placeholder="e.g., Name, Location, etc." data-answer-index="${index}">
                        <small class="form-text text-muted">This will be shown to players to help them understand what to enter</small>
                    </div>
                    <div class="form-group">
                        <label>Points</label>
                        <select class="answer-points" data-answer-index="${index}">
                            <option value="1" ${answer.points === 1 ? 'selected' : ''}>1 point</option>
                            <option value="2" ${answer.points === 2 ? 'selected' : ''}>2 points</option>
                            <option value="3" ${answer.points === 3 ? 'selected' : ''}>3 points</option>
                            <option value="5" ${answer.points === 5 ? 'selected' : ''}>5 points</option>
                            <option value="10" ${answer.points === 10 ? 'selected' : ''}>10 points</option>
                        </select>
                    </div>
                    <button type="button" class="btn btn-outline btn-sm remove-answer-btn" data-answer-index="${index}">Remove</button>
                </div>
            </div>
        `).join('');
    }

    renderPictureAnswers(answers) {
        if (!answers || answers.length === 0) {
            return '<p class="text-muted">No answers added yet. Click "Add Answer" to get started.</p>';
        }

        return answers.map((answer, index) => `
            <div class="answer-item" data-answer-index="${index}">
                <div class="answer-form">
                    <div class="form-group">
                        <label>Answer ${index + 1}</label>
                        <input type="text" class="answer-text" value="${answer.answer_text || answer.text || ''}" placeholder="Enter answer">
                    </div>
                    <div class="form-group">
                        <label>Description/Hint</label>
                        <input type="text" class="answer-description" value="${answer.description || ''}" placeholder="e.g., Name, Location, etc." data-answer-index="${index}">
                        <small class="form-text text-muted">This will be shown to players to help them understand what to enter</small>
                    </div>
                    <div class="form-group">
                        <label>Points</label>
                        <select class="answer-points">
                            <option value="1" ${answer.points == 1 ? 'selected' : ''}>1 point</option>
                            <option value="2" ${answer.points == 2 ? 'selected' : ''}>2 points</option>
                            <option value="3" ${answer.points == 3 ? 'selected' : ''}>3 points</option>
                            <option value="5" ${answer.points == 5 ? 'selected' : ''}>5 points</option>
                            <option value="10" ${answer.points == 10 ? 'selected' : ''}>10 points</option>
                            <option value="15" ${answer.points == 15 ? 'selected' : ''}>15 points</option>
                            <option value="20" ${answer.points == 20 ? 'selected' : ''}>20 points</option>
                        </select>
                    </div>
                    <button type="button" class="btn btn-danger btn-sm remove-answer-btn" data-answer-index="${index}">Remove</button>
                </div>
            </div>
        `).join('');
    }

    renderQuestionMedia(question) {
        if (question.type === 'picture') {
            return `
                <div class="form-group">
                    <label>Picture</label>
                    <div class="file-upload-area picture-upload">
                        <p>Upload an image for this question</p>
                        <input type="file" class="picture-file" accept="image/*" style="display: none;">
                        <button type="button" class="btn btn-outline select-image-btn">Select Image</button>
                    </div>
                    ${question.image_url ? `<img src="${question.image_url}" style="max-width: 300px; margin-top: 10px;">` : ''}
                </div>
            `;
        } else if (question.type === 'audio') {
            return `
                <div class="form-group">
                    <label>Audio File</label>
                    <div class="file-upload-area audio-upload">
                        <p>Upload an audio file for this question</p>
                        <input type="file" class="audio-file" accept="audio/*" style="display: none;">
                        <button type="button" class="btn btn-outline select-audio-btn">Select Audio</button>
                    </div>
                    ${question.audio_url ? `<audio controls style="margin-top: 10px;"><source src="${question.audio_url}"></audio>` : ''}
                </div>
            `;
        }
        return '';
    }


    renderAnswers(answers) {
        if (!answers || answers.length === 0) {
            return '<p class="text-muted">No answers added yet.</p>';
        }

        return answers.map((answer, index) => `
            <div class="answer-item">
                <input type="checkbox" class="is-correct" ${answer.is_correct ? 'checked' : ''}>
                <input type="text" class="answer-text" value="${answer.text || ''}" placeholder="Enter answer">
                <input type="number" class="answer-points" value="${answer.points || 0}" min="0" placeholder="Points">
                <button type="button" class="btn-remove remove-answer-btn">Remove</button>
            </div>
        `).join('');
    }

    setupEventListeners() {
        // Tab switching
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.switchTab(e.target.getAttribute('data-tab'));
            });
        });


        // Bonus checkbox - handled by the more comprehensive event listener below

        // Round type button clicks and Add Answer button clicks (event delegation)
        document.addEventListener('click', (e) => {
            console.log('Click detected on:', e.target);
            console.log('Has round-type-btn class:', e.target.classList.contains('round-type-btn'));
            
            // Handle Add Answer button clicks
            if (e.target.classList.contains('add-answer-btn')) {
                const questionItem = e.target.closest('.question-item');
                const roundItem = e.target.closest('.round-item');
                const roundId = roundItem.getAttribute('data-round-id');
                const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
                
                console.log('Add Answer clicked:', {
                    roundId: roundId,
                    questionIndex: questionIndex,
                    buttonDataIndex: e.target.getAttribute('data-question-index'),
                    allRounds: this.rounds.map(r => ({ id: r.id, type: r.type, questions: r.questions?.length || 0 }))
                });
                
                // Check if this is a picture round
                const round = this.rounds.find(r => r.id == roundId);
                if (round && round.type === 'picture') {
                    this.addPictureAnswer(roundId, questionIndex);
                } else {
                    this.addAnswer(roundId, questionIndex);
                }
                return; // Exit early to avoid processing other click handlers
            }
            
            if (e.target.classList.contains('round-type-btn')) {
                console.log('Round type button clicked!');
                const roundId = e.target.closest('.round-item').getAttribute('data-round-id');
                console.log('Round ID from HTML:', roundId);
                console.log('Available rounds:', this.rounds.map(r => ({ id: r.id, name: r.name, questions: r.questions?.length || 0 })));
                
                const round = this.rounds.find(r => r.id == roundId || r.id === roundId);
                console.log('Found round:', round);
                console.log('Round saved:', round?.saved);
                
                if (round) {
                    // Check if round has questions - if it does, don't allow type change
                    if (round.questions && round.questions.length > 0) {
                        console.log('Cannot change round type - round has questions');
                        alert('Cannot change round type after adding questions. Please remove all questions first.');
                        return;
                    }
                    
                    console.log('Updating round type...');
                    // Update button states
                    e.target.closest('.round-item').querySelectorAll('.round-type-btn').forEach(button => {
                        button.classList.remove('active');
                    });
                    e.target.classList.add('active');
                    
                    // Update round type
                    const newType = e.target.getAttribute('data-type');
                    console.log('New type:', newType);
                    round.type = newType;
                    this.renderRounds();
                    console.log('Rounds re-rendered');
                } else {
                    console.log('Round not found');
                }
            }
        });

        // Action buttons
        document.getElementById('addRoundBtn').addEventListener('click', () => this.addRound());
        document.getElementById('backBtn').addEventListener('click', () => window.location.href = '/admin-games.html');
        document.getElementById('saveBtn').addEventListener('click', () => this.saveGame());
        document.getElementById('saveGameBtn').addEventListener('click', () => this.saveGame());
        document.getElementById('cancelBtn').addEventListener('click', () => window.location.href = '/admin-games.html');
        document.getElementById('logoutBtn').addEventListener('click', () => this.logout());

        // Basic info form changes
        document.getElementById('gameName').addEventListener('input', (e) => {
            this.gameData.title = e.target.value;
        });

        document.getElementById('gameDescription').addEventListener('input', (e) => {
            this.gameData.description = e.target.value;
        });

        document.getElementById('startTime').addEventListener('change', (e) => {
            this.gameData.start_time = e.target.value;
        });

        document.getElementById('endTime').addEventListener('change', (e) => {
            this.gameData.end_time = e.target.value;
        });

        // Settings form changes
        document.getElementById('maxAttempts').addEventListener('change', (e) => {
            this.gameData.max_attempts = parseInt(e.target.value);
        });

        document.getElementById('timePerQuestion').addEventListener('change', (e) => {
            this.gameData.time_per_question = parseInt(e.target.value);
        });

        document.getElementById('showCorrectAnswers').addEventListener('change', (e) => {
            this.gameData.show_correct_answers = e.target.checked;
        });

        // AI scoring toggle
        document.getElementById('enableAiScoring').addEventListener('change', (e) => {
            this.gameData.enable_ai_scoring = e.target.checked;
            document.getElementById('openaiKeyGroup').style.display = e.target.checked ? 'block' : 'none';
        });

        document.getElementById('openaiApiKey').addEventListener('input', (e) => {
            this.gameData.openai_api_key = e.target.value;
        });

        // Background image selection button
        document.getElementById('selectBackgroundBtn').addEventListener('click', () => {
            document.getElementById('backgroundImage').click();
        });
    }

    setupFileUpload() {
        // Background image upload
        const backgroundUpload = document.getElementById('backgroundUploadArea');
        const backgroundFile = document.getElementById('backgroundImage');

        backgroundUpload.addEventListener('click', () => backgroundFile.click());
        backgroundUpload.addEventListener('dragover', (e) => {
            e.preventDefault();
            backgroundUpload.classList.add('dragover');
        });
        backgroundUpload.addEventListener('dragleave', () => {
            backgroundUpload.classList.remove('dragover');
        });
        backgroundUpload.addEventListener('drop', (e) => {
            e.preventDefault();
            backgroundUpload.classList.remove('dragover');
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.handleFileUpload(files[0], 'background');
            }
        });

        backgroundFile.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.handleBackgroundImageUpload(e);
            }
        });
    }

    switchTab(tabName) {
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');

        // Update tab content
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
        });
        document.getElementById(`${tabName}Tab`).classList.add('active');

        // Load answers when Answers tab is opened
        if (tabName === 'answers') {
            this.loadAnswers();
        }
    }

    async loadAnswers() {
        try {
            const response = await fetch(`/api/games/${this.gameId}/answers`, {
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            if (!response.ok) {
                throw new Error('Failed to load answers');
            }

            const result = await response.json();
            this.displayAnswers(result.data);
        } catch (error) {
            console.error('Error loading answers:', error);
            document.getElementById('answersList').innerHTML = `
                <div style="padding: 20px; text-align: center; color: #666;">
                    <p>Error loading answers: ${error.message}</p>
                </div>
            `;
        }
    }

    // Calculate similarity between two strings (Levenshtein distance)
    calculateSimilarity(str1, str2) {
        const s1 = (str1 || '').toLowerCase().trim();
        const s2 = (str2 || '').toLowerCase().trim();
        
        if (s1 === s2) return 1.0;
        if (!s1 || !s2) return 0;
        
        const matrix = [];
        const len1 = s1.length;
        const len2 = s2.length;
        
        for (let i = 0; i <= len1; i++) {
            matrix[i] = [i];
        }
        for (let j = 0; j <= len2; j++) {
            matrix[0][j] = j;
        }
        
        for (let i = 1; i <= len1; i++) {
            for (let j = 1; j <= len2; j++) {
                const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
                matrix[i][j] = Math.min(
                    matrix[i - 1][j] + 1,
                    matrix[i][j - 1] + 1,
                    matrix[i - 1][j - 1] + cost
                );
            }
        }
        
        const maxLen = Math.max(len1, len2);
        return maxLen === 0 ? 1.0 : (maxLen - matrix[len1][len2]) / maxLen;
    }

    // Find best matching correct answer using similarity scoring
    findBestMatch(teamAnswer, correctAnswers, questionId, usedCorrectKeys = new Set()) {
        if (!teamAnswer || !teamAnswer.answer_text) return null;
        
        const teamText = teamAnswer.answer_text.toLowerCase().trim();
        let bestMatch = null;
        let bestScore = 0;
        
        correctAnswers.forEach((correct, index) => {
            // Create a unique key for this correct answer
            const correctKey = `${correct.question_id}_${correct.order_index}`;
            
            // Skip if already matched to another answer
            if (usedCorrectKeys.has(correctKey)) return;
            
            if (correct.question_id === questionId && correct.order_index !== null && correct.order_index !== undefined) {
                const correctText = (correct.text_answer || correct.picture_answer || '').toLowerCase().trim();
                const similarity = this.calculateSimilarity(teamText, correctText);
                
                if (similarity > bestScore) {
                    bestScore = similarity;
                    bestMatch = { correct, index, correctKey, similarity };
                }
            }
        });
        
        return bestMatch;
    }

    displayAnswers(data) {
        const { submissions, answers, correctAnswers } = data;
        const container = document.getElementById('answersList');
        
        // Store manual mappings (for picture/audio rounds where admin overrides matching)
        const manualMappings = JSON.parse(localStorage.getItem(`answer_mappings_${this.gameId}`) || '{}');

        if (!submissions || submissions.length === 0) {
            container.innerHTML = `
                <div style="padding: 20px; text-align: center; color: #666;">
                    <p>No team answers submitted yet.</p>
                </div>
            `;
            return;
        }

        // Group answers by round first, then by team
        const groupedByRound = {};
        
        submissions.forEach(submission => {
            const roundKey = `${submission.round_id}_${submission.round_name || 'Unknown Round'}`;
            const roundOrder = submission.round_order || 999;
            
            if (!groupedByRound[roundKey]) {
                groupedByRound[roundKey] = {
                    roundName: submission.round_name || 'Unknown Round',
                    roundId: submission.round_id,
                    roundOrder: roundOrder,
                    teams: {}
                };
            }
            
            const teamKey = submission.team_id;
            if (!groupedByRound[roundKey].teams[teamKey]) {
                groupedByRound[roundKey].teams[teamKey] = {
                    teamName: submission.team_name,
                    submissionId: submission.submission_id,
                    submittedAt: submission.submitted_at,
                    roundId: submission.round_id
                };
            }
        });

        // Sort rounds by order_index
        const sortedRounds = Object.values(groupedByRound).sort((a, b) => a.roundOrder - b.roundOrder);

        // Generate HTML
        let html = '';
        
        sortedRounds.forEach((roundData, roundIndex) => {
            html += `
                <div class="form-section round-answers-section" style="margin-bottom: 30px;">
                    <h2 style="color: #667eea; display: flex; align-items: center; gap: 10px; margin-bottom: 20px; padding-bottom: 10px; border-bottom: 2px solid #667eea;">
                        <i class="fas fa-list-ol"></i> ${roundData.roundName}
                    </h2>
            `;

            const teamEntries = Object.entries(roundData.teams);
            
            // Calculate expected answers for this round
            // Get all submissions for this round
            const roundSubmissions = submissions.filter(s => s.round_id === roundData.roundId);
            
            // Find the maximum number of answers any team submitted for this round
            // This represents the "complete" answer set that should be expected
            let expectedAnswersCount = 0;
            roundSubmissions.forEach(sub => {
                const teamAnswersCount = answers.filter(a => a.submission_id === sub.submission_id).length;
                if (teamAnswersCount > expectedAnswersCount) {
                    expectedAnswersCount = teamAnswersCount;
                }
            });
            
            teamEntries.forEach(([teamId, teamInfo], teamIndex) => {
                const roundAnswers = answers.filter(a => a.submission_id === teamInfo.submissionId);
                const teamCollapseId = `team_${roundData.roundId}_${teamId}_${roundIndex}_${teamIndex}`;
                const isExpanded = false; // All teams collapsed by default
                const hasMissingAnswers = expectedAnswersCount > 0 && roundAnswers.length < expectedAnswersCount;
                const missingCount = expectedAnswersCount - roundAnswers.length;
                
                html += `
                    <div class="team-answer-section" style="margin-bottom: 15px; border: 1px solid ${hasMissingAnswers ? '#ffc107' : '#dee2e6'}; border-radius: 8px; overflow: hidden; ${hasMissingAnswers ? 'box-shadow: 0 0 0 1px #ffc107;' : ''}">
                        <div class="team-header" style="padding: 12px 15px; background: ${hasMissingAnswers ? '#fff3cd' : '#f8f9fa'}; cursor: pointer; display: flex; justify-content: space-between; align-items: center;" data-toggle="collapse" data-target="#${teamCollapseId}">
                            <h4 style="margin: 0; color: #495057; display: flex; align-items: center; gap: 10px;">
                                <i class="fas fa-users"></i> ${teamInfo.teamName}
                                <span style="font-size: 0.9rem; font-weight: normal; color: #6c757d;">(${roundAnswers.length} answer${roundAnswers.length !== 1 ? 's' : ''}${expectedAnswersCount > 0 ? ` / ${expectedAnswersCount} expected` : ''})</span>
                                ${hasMissingAnswers ? `<span style="background: #ff9800; color: white; padding: 2px 8px; border-radius: 12px; font-size: 0.8rem; font-weight: bold; margin-left: 8px;">Missing ${missingCount}</span>` : ''}
                            </h4>
                            <div style="display: flex; align-items: center; gap: 15px;">
                                <span style="font-size: 0.85rem; color: #6c757d;">Submitted: ${new Date(teamInfo.submittedAt).toLocaleString()}</span>
                                <i class="fas fa-chevron-${isExpanded ? 'down' : 'right'}" style="color: #6c757d; transition: transform 0.2s;"></i>
                            </div>
                        </div>
                        <div id="${teamCollapseId}" class="team-content" style="padding: 15px; ${isExpanded ? '' : 'display: none;'}">
                `;

                if (roundAnswers.length === 0) {
                    html += `
                        <div style="padding: 10px; background: #fff3cd; color: #856404; border-radius: 5px;">
                            <i class="fas fa-info-circle"></i> No answers submitted for this round yet.
                        </div>
                    `;
                }

                // For picture/audio rounds with multiple answers, do smart matching
                let usedCorrectKeys = new Set();
                const answerMappings = [];
                
                roundAnswers.forEach(answer => {
                    let correctAnswer = null;
                    let matchMethod = 'auto';
                    
                    if (answer.question_type === 'picture' || answer.question_type === 'audio') {
                        // Check for manual mapping first
                        const mappingKey = `${answer.answer_id}`;
                        const manualMapping = manualMappings[mappingKey];
                        
                        if (manualMapping && manualMapping.correctIndex !== null && manualMapping.correctIndex !== undefined) {
                            // Use manual mapping
                            const correctIndex = parseInt(manualMapping.correctIndex);
                            const correctCandidates = correctAnswers.filter(ca => 
                                ca.question_id === answer.question_id && 
                                ca.order_index !== null && 
                                ca.order_index !== undefined
                            ).sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
                            
                            if (correctCandidates[correctIndex]) {
                                correctAnswer = correctCandidates[correctIndex];
                                matchMethod = 'manual';
                                const correctKey = `${correctAnswer.question_id}_${correctAnswer.order_index}`;
                                usedCorrectKeys.add(correctKey);
                            }
                        } else {
                            // Auto-match using similarity
                            const bestMatch = this.findBestMatch(answer, correctAnswers, answer.question_id, usedCorrectKeys);
                            if (bestMatch && bestMatch.similarity >= 0.3) { // Threshold for auto-matching
                                correctAnswer = bestMatch.correct;
                                usedCorrectKeys.add(bestMatch.correctKey);
                                matchMethod = 'auto';
                            } else {
                                // Try strict index matching as fallback (only if not already used)
                                const fallbackCorrect = correctAnswers.find(ca => 
                                    ca.question_id === answer.question_id && 
                                    ca.order_index === answer.answer_index
                                );
                                if (fallbackCorrect) {
                                    const fallbackKey = `${fallbackCorrect.question_id}_${fallbackCorrect.order_index}`;
                                    if (!usedCorrectKeys.has(fallbackKey)) {
                                        correctAnswer = fallbackCorrect;
                                        usedCorrectKeys.add(fallbackKey);
                                        matchMethod = 'index';
                                    }
                                }
                            }
                        }
                    } else {
                        // Text rounds: match by question_id only
                        correctAnswer = correctAnswers.find(ca => 
                            ca.question_id === answer.question_id && 
                            (ca.order_index === null || ca.order_index === undefined)
                        );
                    }
                    
                    answerMappings.push({ answer, correctAnswer, matchMethod });
                });
                
                // Display answers with improved matching
                answerMappings.forEach(({ answer, correctAnswer, matchMethod: matchMethodValue }) => {
                    
                    // Determine background color for team answer based on correctness
                    const teamAnswerBgColor = answer.is_correct ? '#d4edda' : '#f8d7da'; // Light green or light red
                    const teamAnswerTextColor = answer.is_correct ? '#155724' : '#721c24';
                    
                    // Use suggested points if available, otherwise use awarded points
                    const displayPoints = answer.awarded_points !== undefined && answer.awarded_points > 0 ? answer.awarded_points : (answer.suggested_points || 0);
                    
                    html += `
                        <div style="padding: 10px; margin: 10px 0; background: white; border-radius: 5px; border-left: 3px solid ${answer.awarded_points > 0 ? '#28a745' : '#dc3545'}">
                            <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 8px;">
                                <div style="flex: 1;">
                                    <strong style="color: #333;">Question:</strong> ${answer.is_bonus ? (answer.bonus_question || answer.question_text) : answer.question_text}
                                    ${answer.is_bonus ? '<span style="background: #ffc107; color: #000; padding: 2px 6px; border-radius: 3px; font-size: 0.8rem; margin-left: 8px;">BONUS</span>' : ''}
                                </div>
                                <div style="text-align: right;">
                                    <div style="font-size: 1.1rem; font-weight: bold; color: ${displayPoints > 0 ? '#28a745' : '#dc3545'}">
                                        ${displayPoints} / ${answer.max_points} pts
                                    </div>
                                    ${answer.suggested_points !== undefined && answer.suggested_points !== answer.awarded_points ? `
                                        <div style="font-size: 0.9rem; color: #6c757d; font-style: italic;">
                                            Suggested: ${answer.suggested_points} pts
                                        </div>
                                    ` : ''}
                                </div>
                            </div>
                            <div style="margin: 8px 0; padding: 8px; background: ${teamAnswerBgColor}; border-radius: 4px;">
                                <strong style="display: block; margin-bottom: 4px; color: ${teamAnswerTextColor};">Team Answer:</strong>
                                <span style="color: ${teamAnswerTextColor};">${answer.answer_text || '(no answer)'}</span>
                            </div>
                            ${(answer.question_type === 'picture' || answer.question_type === 'audio') ? `
                                ${(() => {
                                    // Get all correct answers for this question
                                    const allCorrectForQuestion = correctAnswers.filter(ca => 
                                        ca.question_id === answer.question_id && 
                                        ca.order_index !== null && 
                                        ca.order_index !== undefined
                                    ).sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
                                    
                                    const mappingKey = `${answer.answer_id}`;
                                    const manualMapping = manualMappings[mappingKey];
                                    let selectedIndex = null;
                                    
                                    if (manualMapping && manualMapping.correctIndex !== null && manualMapping.correctIndex !== undefined) {
                                        selectedIndex = parseInt(manualMapping.correctIndex);
                                    } else if (correctAnswer) {
                                        // Find which index the matched correct answer is at
                                        selectedIndex = allCorrectForQuestion.findIndex(ca => 
                                            ca.order_index === correctAnswer.order_index
                                        );
                                    }
                                    
                                    const currentCorrectText = correctAnswer ? 
                                        (correctAnswer.text_answer || correctAnswer.picture_answer || 'N/A') : 
                                        '(No match)';
                                    
                                    let dropdownHtml = '<div style="margin: 8px 0;"><label style="display: block; margin-bottom: 5px; font-weight: bold;">Correct Answer Match:</label>';
                                    dropdownHtml += `<select class="correct-answer-selector" data-answer-id="${answer.answer_id}" style="width: 100%; padding: 6px; border: 1px solid #ddd; border-radius: 4px; margin-bottom: 5px;">`;
                                    dropdownHtml += `<option value="">-- Select correct answer --</option>`;
                                    
                                    allCorrectForQuestion.forEach((ca, idx) => {
                                        const caText = ca.text_answer || ca.picture_answer || 'N/A';
                                        const isSelected = selectedIndex === idx;
                                        dropdownHtml += `<option value="${idx}" ${isSelected ? 'selected' : ''}>${caText}</option>`;
                                    });
                                    
                                    dropdownHtml += '</select>';
                                    
                                    if (correctAnswer) {
                                        dropdownHtml += `<div style="padding: 8px; background: #e8f5e9; border-radius: 4px; margin-top: 5px;">
                                            <strong style="display: block; margin-bottom: 4px;">Matched Answer:</strong>
                                            <span style="color: #2e7d32;">${currentCorrectText}</span>
                                            ${matchMethodValue === 'manual' ? '<span style="margin-left: 10px; color: #6c757d; font-size: 0.85rem;">(Manually selected)</span>' : 
                                              matchMethodValue === 'auto' ? '<span style="margin-left: 10px; color: #6c757d; font-size: 0.85rem;">(Auto-matched)</span>' : 
                                              '<span style="margin-left: 10px; color: #6c757d; font-size: 0.85rem;">(Index matched)</span>'}
                                        </div>`;
                                    } else {
                                        dropdownHtml += `<div style="padding: 8px; background: #fff3cd; border-radius: 4px; margin-top: 5px; color: #856404;">
                                            <i class="fas fa-exclamation-triangle"></i> No match found. Please select a correct answer above.
                                        </div>`;
                                    }
                                    
                                    dropdownHtml += '</div>';
                                    return dropdownHtml;
                                })()}
                            ` : correctAnswer ? `
                                <div style="margin: 8px 0; padding: 8px; background: #e8f5e9; border-radius: 4px;">
                                    <strong style="display: block; margin-bottom: 4px;">Correct Answer:</strong>
                                    <span style="color: #2e7d32;">${answer.is_bonus ? (correctAnswer.bonus_answer || 'N/A') : (correctAnswer.text_answer || correctAnswer.picture_answer || 'N/A')}</span>
                                </div>
                            ` : ''}
                            <div style="display: flex; gap: 10px; margin-top: 10px;">
                                <input 
                                    type="number" 
                                    id="points_${answer.answer_id}" 
                                    value="${displayPoints}"
                                    min="0" 
                                    max="${answer.max_points}"
                                    style="width: 80px; padding: 5px; border: 1px solid #ddd; border-radius: 4px;"
                                />
                                <button 
                                    class="btn btn-sm btn-primary update-points-btn" 
                                    data-answer-id="${answer.answer_id}"
                                    style="padding: 5px 15px;"
                                >
                                    Update Points
                                </button>
                                <button 
                                    class="btn btn-sm btn-secondary ai-score-btn" 
                                    data-answer-id="${answer.answer_id}"
                                    style="padding: 5px 15px;"
                                >
                                    <i class="fas fa-robot"></i> AI Score
                                </button>
                            </div>
                        </div>
                    `;
                });

                // Add round-level buttons (per team within the round)
                html += `
                            <div style="margin-top: 15px; padding: 10px; background: #e9ecef; border-radius: 5px; display: flex; gap: 10px; justify-content: center;">
                                <button 
                                    class="btn btn-primary update-round-points-btn" 
                                    data-submission-id="${teamInfo.submissionId}"
                                    data-round-id="${teamInfo.roundId}"
                                    style="padding: 8px 20px;"
                                >
                                    <i class="fas fa-save"></i> Update All Points
                                </button>
                                <button 
                                    class="btn btn-secondary ai-score-round-btn" 
                                    data-submission-id="${teamInfo.submissionId}"
                                    data-round-id="${teamInfo.roundId}"
                                    style="padding: 8px 20px;"
                                >
                                    <i class="fas fa-robot"></i> AI Score Round
                                </button>
                            </div>
                        </div>
                    </div>
                `;
            });

            html += `
                </div>
            `;
        });

        container.innerHTML = html;

        // Setup event listeners for the new buttons
        this.setupAnswerEventListeners();
        
        // Setup correct answer selector dropdowns (for picture/audio rounds)
        document.querySelectorAll('.correct-answer-selector').forEach(select => {
            select.addEventListener('change', (e) => {
                const answerId = e.target.getAttribute('data-answer-id');
                const selectedIndex = e.target.value;
                
                // Load existing mappings
                const mappings = JSON.parse(localStorage.getItem(`answer_mappings_${this.gameId}`) || '{}');
                
                if (selectedIndex === '' || selectedIndex === null) {
                    // Clear mapping
                    delete mappings[answerId];
                } else {
                    // Save mapping
                    mappings[answerId] = { correctIndex: parseInt(selectedIndex) };
                }
                
                // Save to localStorage
                localStorage.setItem(`answer_mappings_${this.gameId}`, JSON.stringify(mappings));
                
                // Reload answers to show updated matching
                this.loadAnswers();
            });
        });
        
        // Setup collapse/expand functionality for team sections
        document.querySelectorAll('.team-header').forEach(header => {
            header.addEventListener('click', (e) => {
                // Don't collapse if clicking on the button itself
                if (e.target.closest('button')) {
                    return;
                }
                
                const targetId = header.getAttribute('data-target');
                // Handle both with and without # prefix
                const selector = targetId.startsWith('#') ? targetId : `#${targetId}`;
                const content = document.querySelector(selector);
                const chevron = header.querySelector('i.fa-chevron-right, i.fa-chevron-down');
                
                if (content) {
                    const isHidden = content.style.display === 'none';
                    content.style.display = isHidden ? '' : 'none';
                    
                    if (chevron) {
                        if (isHidden) {
                            chevron.classList.remove('fa-chevron-right');
                            chevron.classList.add('fa-chevron-down');
                        } else {
                            chevron.classList.remove('fa-chevron-down');
                            chevron.classList.add('fa-chevron-right');
                        }
                    }
                }
            });
        });
    }

    setupAnswerEventListeners() {
        // Update points buttons
        document.querySelectorAll('.update-points-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const answerId = e.target.getAttribute('data-answer-id');
                const pointsInput = document.getElementById(`points_${answerId}`);
                const points = parseInt(pointsInput.value);

                try {
                    const response = await fetch(`/api/games/${this.gameId}/answers/${answerId}`, {
                        method: 'PUT',
                        headers: {
                            'Authorization': `Bearer ${this.token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ points })
                    });

                    if (!response.ok) {
                        throw new Error('Failed to update points');
                    }

                    alert('Points updated successfully!');
                    // Reload answers to reflect changes
                    this.loadAnswers();
                } catch (error) {
                    console.error('Error updating points:', error);
                    alert('Error updating points: ' + error.message);
                }
            });
        });

        // AI Score buttons
        document.querySelectorAll('.ai-score-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const answerId = e.target.getAttribute('data-answer-id');
                const button = e.target;
                const originalText = button.innerHTML;
                
                button.disabled = true;
                button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Scoring...';

                try {
                    const response = await fetch(`/api/games/${this.gameId}/answers/${answerId}/ai-score`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${this.token}`
                        }
                    });

                    if (!response.ok) {
                        throw new Error('Failed to score answer');
                    }

                    const result = await response.json();
                    alert(`AI scored this answer: ${result.data.points} points\nConfidence: ${result.data.confidence}\nReason: ${result.data.reason}`);
                    
                    // Reload answers to show new score
                    this.loadAnswers();
                } catch (error) {
                    console.error('Error scoring answer:', error);
                    alert('Error scoring answer: ' + error.message);
                    button.innerHTML = originalText;
                    button.disabled = false;
                }
            });
        });

        // Auto-score all button
        const autoScoreBtn = document.getElementById('autoScoreBtn');
        if (autoScoreBtn) {
            autoScoreBtn.addEventListener('click', async () => {
                if (!confirm('This will AI-score all unscored answers. Continue?')) {
                    return;
                }

                const originalText = autoScoreBtn.innerHTML;
                autoScoreBtn.disabled = true;
                autoScoreBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Scoring all answers...';

                try {
                    const response = await fetch(`/api/games/${this.gameId}/answers/ai-score-all`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${this.token}`
                        }
                    });

                    if (!response.ok) {
                        throw new Error('Failed to score answers');
                    }

                    const result = await response.json();
                    alert(`Successfully scored ${result.scored} of ${result.total} answers!`);
                    
                    // Reload answers
                    this.loadAnswers();
                } catch (error) {
                    console.error('Error scoring all answers:', error);
                    alert('Error scoring answers: ' + error.message);
                } finally {
                    autoScoreBtn.innerHTML = originalText;
                    autoScoreBtn.disabled = false;
                }
            });
        }

        // Update All Points buttons (round-level)
        document.querySelectorAll('.update-round-points-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const submissionId = e.target.getAttribute('data-submission-id');
                const roundId = e.target.getAttribute('data-round-id');
                const button = e.target;
                const originalText = button.innerHTML;
                
                button.disabled = true;
                button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Updating...';

                try {
                    // Small delay to ensure input values are properly updated
                    await new Promise(resolve => setTimeout(resolve, 100));
                    
                    // Collect all points inputs for this team's submission (within the team-content section)
                    const teamContent = button.closest('.team-content');
                    const pointsInputs = teamContent.querySelectorAll('input[type="number"]');
                    
                    const updates = [];
                    pointsInputs.forEach(input => {
                        const answerId = input.id.replace('points_', '');
                        const points = parseInt(input.value);
                        updates.push({ answerId, points });
                    });

                    // Update all points for this round
                    const response = await fetch(`/api/games/${this.gameId}/answers/round/${roundId}/submission/${submissionId}`, {
                        method: 'PUT',
                        headers: {
                            'Authorization': `Bearer ${this.token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ updates })
                    });

                    if (!response.ok) {
                        throw new Error('Failed to update round points');
                    }

                    alert('All points updated successfully!');
                    // Reload answers to reflect changes
                    this.loadAnswers();
                } catch (error) {
                    console.error('Error updating round points:', error);
                    alert('Error updating round points: ' + error.message);
                    button.innerHTML = originalText;
                    button.disabled = false;
                }
            });
        });

        // AI Score Round buttons
        document.querySelectorAll('.ai-score-round-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const submissionId = e.target.getAttribute('data-submission-id');
                const roundId = e.target.getAttribute('data-round-id');
                const button = e.target;
                const originalText = button.innerHTML;
                
                button.disabled = true;
                button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Scoring...';

                try {
                    // TODO: Implement AI scoring for entire round
                    // For now, just show a placeholder message
                    alert('AI scoring for entire rounds is not yet implemented. This feature will be added soon!');
                    
                    button.innerHTML = originalText;
                    button.disabled = false;
                } catch (error) {
                    console.error('Error scoring round:', error);
                    alert('Error scoring round: ' + error.message);
                    button.innerHTML = originalText;
                    button.disabled = false;
                }
            });
        });
    }


    addRound() {
        const newRound = {
            id: `round_${this.rounds.length}`, // Use array length for unique ID
            name: '',
            description: '',
            type: 'text',
            questions: [],
            saved: false,
            enabled: false
        };
        
        this.rounds.push(newRound);
        this.saveRounds(); // Save changes to localStorage
        this.renderRounds();
    }

    addQuestion(roundId) {
        const round = this.rounds.find(r => r.id == roundId);
        if (!round) {
            console.log('Round not found for addQuestion:', {
                roundId: roundId,
                type: typeof roundId,
                availableRounds: this.rounds.map(r => ({ id: r.id, type: typeof r.id }))
            });
            return;
        }

        const newQuestion = {
            id: `question_${Date.now()}`,
            type: round.type,
            text: '',
            answer: '',
            points: 1,
            has_bonus: false,
            bonus_question: '',
            bonus_answer: '',
            bonus_points: 1,
            image_url: null,
            audio_url: null,
            answers: [] // For picture rounds with multiple answers
        };

        if (!round.questions) {
            round.questions = [];
        }

        round.questions.push(newQuestion);
        this.saveRounds(); // Save changes to localStorage
        this.renderRounds();
    }

    removeQuestion(roundId, questionIndex) {
        const round = this.rounds.find(r => r.id == roundId);
        if (!round || !round.questions) return;

        if (confirm('Are you sure you want to remove this question?')) {
            round.questions.splice(questionIndex, 1);
            this.saveRounds(); // Save changes to localStorage
            this.renderRounds();
        }
    }

    async removeRound(roundId) {
        if (confirm('Are you sure you want to remove this round?')) {
            try {
                // If it's a database round (numeric ID), delete from database
                if (typeof roundId === 'number' || !isNaN(roundId)) {
                    const response = await fetch(`/api/games/${this.gameId}/rounds/${roundId}`, {
                        method: 'DELETE',
                        headers: {
                            'Authorization': `Bearer ${this.token}`,
                            'Content-Type': 'application/json'
                        }
                    });

                    if (!response.ok) {
                        throw new Error(`HTTP error! status: ${response.status}`);
                    }

                    const result = await response.json();
                    if (!result.success) {
                        throw new Error(result.error || 'Failed to delete round');
                    }
                }

                // Remove from local array
                this.rounds = this.rounds.filter(round => round.id != roundId);
                this.renderRounds();
                
                console.log('Round removed successfully');
            } catch (error) {
                console.error('Error removing round:', error);
                alert('Failed to remove round: ' + error.message);
            }
        }
    }

    addAnswer(roundId, questionIndex) {
        const round = this.rounds.find(r => r.id == roundId);
        if (!round || !round.questions || !round.questions[questionIndex]) return;

        const question = round.questions[questionIndex];
        if (!question.answers) question.answers = [];
        
        question.answers.push({
            text: '',
            is_correct: false,
            points: 0
        });
        
        this.renderRounds();
    }

    removeAnswer(button) {
        const answerItem = button.closest('.answer-item');
        answerItem.remove();
    }

    addPictureAnswer(roundId, questionIndex) {
        const round = this.rounds.find(r => r.id == roundId);
        if (!round || !round.questions || !round.questions[questionIndex]) {
            console.log('addPictureAnswer: Round or question not found', { roundId, questionIndex, round, questions: round?.questions });
            return;
        }

        const question = round.questions[questionIndex];
        if (!question.answers) {
            question.answers = [];
        }

        const newAnswer = {
            text: '',
            points: 1,
            description: ''
        };

        console.log('Adding picture answer to:', {
            roundId: roundId,
            questionIndex: questionIndex,
            currentAnswers: question.answers.length,
            questionId: question.id
        });

        question.answers.push(newAnswer);
        this.renderRounds();
    }

    removePictureAnswer(roundId, questionIndex, answerIndex) {
        const round = this.rounds.find(r => r.id === roundId);
        if (!round || !round.questions || !round.questions[questionIndex] || !round.questions[questionIndex].answers) return;

        round.questions[questionIndex].answers.splice(answerIndex, 1);
        this.renderRounds();
    }

    async handlePictureUpload(roundId, questionIndex, file) {
        const round = this.rounds.find(r => r.id == roundId); // Use == instead of === for type coercion
        
        if (!round || !round.questions || !round.questions[questionIndex]) {
            return;
        }

        const question = round.questions[questionIndex];
        
        // Show loading state
        const uploadBtn = document.querySelector(`.upload-picture-btn[data-question-index="${questionIndex}"]`);
        if (uploadBtn) {
            uploadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading...';
            uploadBtn.disabled = true;
        }

        try {
            // Create FormData for file upload
            const formData = new FormData();
            formData.append('image', file);

            // Upload the file to the server
            const response = await fetch(`/api/games/${this.gameId}/rounds/${roundId}/questions/${question.id}/upload-image`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: formData
            });

            if (!response.ok) {
                throw new Error(`Upload failed: ${response.status}`);
            }

            const result = await response.json();
            
            if (result.success) {
                // Update the question with the server URL
                question.image_url = result.data.image_url;
                this.renderRounds();
                console.log('Image uploaded successfully:', result.data.image_url);
            } else {
                throw new Error(result.error || 'Upload failed');
            }

        } catch (error) {
            console.error('Error uploading image:', error);
            alert('Failed to upload image: ' + error.message);
            
            // Reset button state
            if (uploadBtn) {
                uploadBtn.innerHTML = '<i class="fas fa-upload"></i> Upload Picture';
                uploadBtn.disabled = false;
            }
        }
    }

    async removePicture(roundId, questionIndex) {
        const round = this.rounds.find(r => r.id == roundId); // Use == for type coercion
        if (!round || !round.questions || !round.questions[questionIndex]) return;

        const question = round.questions[questionIndex];
        question.image_url = null;
        
        // Save the changes to the database
        try {
            await this.saveRounds();
            this.renderRounds();
            console.log('Picture removed successfully');
        } catch (error) {
            console.error('Error removing picture:', error);
            alert('Failed to remove picture: ' + error.message);
        }
    }

    async handleMediaUpload(roundId, questionIndex, file) {
        const round = this.rounds.find(r => r.id == roundId); // Use == instead of === for type coercion
        
        if (!round || !round.questions || !round.questions[questionIndex]) {
            return;
        }

        const question = round.questions[questionIndex];
        
        // Show loading state
        const uploadBtn = document.querySelector(`.upload-media-btn[data-question-index="${questionIndex}"]`);
        if (uploadBtn) {
            uploadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading...';
            uploadBtn.disabled = true;
        }

        try {
            // Create FormData for file upload
            const formData = new FormData();
            formData.append('image', file); // Using 'image' field name for multer compatibility

            // Upload the file to the server
            const response = await fetch(`/api/games/${this.gameId}/rounds/${roundId}/questions/${question.id}/upload-media`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: formData
            });

            if (!response.ok) {
                throw new Error(`Upload failed: ${response.status}`);
            }

            const result = await response.json();
            
            if (result.success) {
                // Update the question with the media type
                question.audio_url = result.data.media_type;
                this.renderRounds();
                console.log('Media uploaded successfully:', result.data.media_type);
            } else {
                throw new Error(result.error || 'Upload failed');
            }

        } catch (error) {
            console.error('Error uploading media:', error);
            alert('Failed to upload media: ' + error.message);
            
            // Reset button state
            if (uploadBtn) {
                uploadBtn.innerHTML = '<i class="fas fa-upload"></i> Upload Media';
                uploadBtn.disabled = false;
            }
        }
    }

    async removeMedia(roundId, questionIndex) {
        const round = this.rounds.find(r => r.id == roundId); // Use == for type coercion
        if (!round || !round.questions || !round.questions[questionIndex]) return;

        const question = round.questions[questionIndex];
        question.audio_url = null;
        
        // Save the changes to the database
        try {
            await this.saveRounds();
            this.renderRounds();
            console.log('Media removed successfully');
        } catch (error) {
            console.error('Error removing media:', error);
            alert('Failed to remove media: ' + error.message);
        }
    }

    setupRoundEventListeners() {
        // Round name changes
        document.querySelectorAll('.round-name').forEach(input => {
            input.addEventListener('input', (e) => {
                const roundId = e.target.closest('.round-item').getAttribute('data-round-id');
                const round = this.rounds.find(r => r.id == roundId);
                if (round) round.name = e.target.value;
            });
        });

        // Round description changes
        document.querySelectorAll('.round-description').forEach(textarea => {
            textarea.addEventListener('input', (e) => {
                const roundId = e.target.closest('.round-item').getAttribute('data-round-id');
                const round = this.rounds.find(r => r.id == roundId);
                if (round) round.description = e.target.value;
            });
        });


        // Enable/disable round changes
        document.querySelectorAll('.enable-round').forEach(select => {
            select.addEventListener('change', async (e) => {
                const roundId = e.target.getAttribute('data-round-id');
                const round = this.rounds.find(r => r.id == roundId);
                if (round) {
                    const newEnabled = e.target.value === 'true';
                    round.enabled = newEnabled;
                    
                    // Persist JUST the enabled flag without touching questions
                    try {
                        await fetch(`/api/games/${this.gameId}/rounds/${round.id}`, {
                            method: 'PUT',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${localStorage.getItem('token')}`
                            },
                            // Include current title/description/type so unsaved edits aren't lost when toggling
                            body: JSON.stringify({ 
                                enabled: newEnabled,
                                name: round.name,
                                description: round.description,
                                type: round.type
                            })
                        });
                    } catch (err) {
                        console.error('Failed to update round enabled flag', err);
                    }
                    
                    // Add visual feedback
                    const roundItem = e.target.closest('.round-item');
                    if (roundItem) {
                        if (newEnabled) {
                            // Keep green border permanently when enabled
                            roundItem.classList.add('round-enabled');
                            roundItem.classList.remove('round-disabled');
                        } else {
                            // Show red flash when disabling, then remove it
                            roundItem.classList.add('round-disabled');
                            roundItem.classList.remove('round-enabled');
                            
                            // Remove the red flash after a short delay
                            setTimeout(() => {
                                roundItem.classList.remove('round-disabled');
                            }, 1000);
                        }
                    }
                    
                    console.log(`Round ${roundId} ${newEnabled ? 'enabled' : 'disabled'}`);
                }
            });
        });

        // Question text changes
        document.querySelectorAll('.question-text').forEach(input => {
            input.addEventListener('change', (e) => {
                const questionItem = e.target.closest('.question-item');
                const roundId = questionItem.closest('.round-item').getAttribute('data-round-id');
                const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
                const round = this.rounds.find(r => r.id == roundId);
                if (round && round.questions && round.questions[questionIndex]) {
                    round.questions[questionIndex].text = e.target.value;
                }
            });
        });

        // Question answer changes
        document.querySelectorAll('.question-answer').forEach(input => {
            input.addEventListener('change', (e) => {
                const questionItem = e.target.closest('.question-item');
                const roundId = questionItem.closest('.round-item').getAttribute('data-round-id');
                const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
                const round = this.rounds.find(r => r.id == roundId);
                if (round && round.questions && round.questions[questionIndex]) {
                    round.questions[questionIndex].answer = e.target.value;
                }
            });
        });

        // Question points changes
        document.querySelectorAll('.question-points').forEach(select => {
            select.addEventListener('change', (e) => {
                const questionItem = e.target.closest('.question-item');
                const roundId = questionItem.closest('.round-item').getAttribute('data-round-id');
                const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
                const round = this.rounds.find(r => r.id == roundId);
                if (round && round.questions && round.questions[questionIndex]) {
                    round.questions[questionIndex].points = parseInt(e.target.value);
                }
            });
        });

        // Answer changes
        document.querySelectorAll('.answer-text, .answer-points, .is-correct').forEach(input => {
            input.addEventListener('change', (e) => {
                const answerItem = e.target.closest('.answer-item');
                const questionItem = answerItem.closest('.question-item');
                const roundId = questionItem.closest('.round-item').getAttribute('data-round-id');
                const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
                const round = this.rounds.find(r => r.id == roundId);
                
                if (round && round.questions && round.questions[questionIndex]) {
                    const question = round.questions[questionIndex];
                    const answerIndex = Array.from(answerItem.parentNode.children).indexOf(answerItem);
                    if (!question.answers[answerIndex]) question.answers[answerIndex] = {};
                    
                    if (e.target.classList.contains('answer-text')) {
                        question.answers[answerIndex].text = e.target.value;
                    } else if (e.target.classList.contains('answer-points')) {
                        question.answers[answerIndex].points = parseInt(e.target.value) || 0;
                    } else if (e.target.classList.contains('is-correct')) {
                        question.answers[answerIndex].is_correct = e.target.checked;
                    }
                }
            });
        });

        // Bonus question changes
        document.querySelectorAll('.has-bonus').forEach(input => {
            // Remove any existing event listeners to prevent duplicates
            input.removeEventListener('change', input._bonusChangeHandler);
            
            // Create and store the handler
            input._bonusChangeHandler = (e) => {
                console.log('Bonus checkbox changed:', e.target.checked);
                const questionItem = e.target.closest('.question-item');
                console.log('Question item:', questionItem);
                const roundId = questionItem.closest('.round-item').getAttribute('data-round-id');
                const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
                console.log('Round ID:', roundId, 'Question Index:', questionIndex);
                
                const round = this.rounds.find(r => r.id == roundId);
                if (round && round.questions && round.questions[questionIndex]) {
                    round.questions[questionIndex].has_bonus = e.target.checked;
                    const bonusContent = questionItem.querySelector('.bonus-content');
                    console.log('Bonus content element:', bonusContent);
                    bonusContent.style.display = e.target.checked ? 'block' : 'none';
                    console.log('Set display to:', bonusContent.style.display);
                }
            };
            
            input.addEventListener('change', input._bonusChangeHandler);
        });

        // Bonus question text changes
        document.querySelectorAll('.bonus-question, .bonus-answer, .bonus-points').forEach(input => {
            input.addEventListener('change', (e) => {
                const questionItem = e.target.closest('.question-item');
                const roundId = questionItem.closest('.round-item').getAttribute('data-round-id');
                const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
                const round = this.rounds.find(r => r.id == roundId);
                
                if (round && round.questions && round.questions[questionIndex]) {
                    const question = round.questions[questionIndex];
                    if (e.target.classList.contains('bonus-question')) {
                        question.bonus_question = e.target.value;
                    } else if (e.target.classList.contains('bonus-answer')) {
                        question.bonus_answer = e.target.value;
                    } else if (e.target.classList.contains('bonus-points')) {
                        question.bonus_points = parseInt(e.target.value) || 1;
                    }
                }
            });
        });

        // Remove round buttons
        document.querySelectorAll('.remove-round-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const roundId = e.target.getAttribute('data-round-id');
                this.removeRound(roundId);
            });
        });

        // Add question buttons
        document.querySelectorAll('.add-question-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const roundId = e.target.getAttribute('data-round-id');
                this.addQuestion(roundId);
            });
        });

        // Remove question buttons
        document.querySelectorAll('.remove-question-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const questionItem = e.target.closest('.question-item');
                const roundId = questionItem.closest('.round-item').getAttribute('data-round-id');
                const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
                this.removeQuestion(roundId, questionIndex);
            });
        });

        // Add answer buttons - handled by event delegation above

        // Remove answer buttons
        document.querySelectorAll('.remove-answer-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const answerItem = e.target.closest('.answer-item');
                answerItem.remove();
            });
        });

        // Picture upload buttons
        document.querySelectorAll('.upload-picture-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const questionIndex = parseInt(e.target.getAttribute('data-question-index'));
                const fileInput = document.querySelector(`.picture-file-input[data-question-index="${questionIndex}"]`);
                fileInput.click();
            });
        });

        // Picture file inputs
        document.querySelectorAll('.picture-file-input').forEach(input => {
            input.addEventListener('change', (e) => {
                const questionIndex = parseInt(e.target.getAttribute('data-question-index'));
                const roundId = e.target.closest('.round-item').getAttribute('data-round-id');
                const file = e.target.files[0];
                if (file) {
                    this.handlePictureUpload(roundId, questionIndex, file);
                }
            });
        });


        // Remove picture buttons
        document.querySelectorAll('.remove-picture-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const questionIndex = parseInt(e.target.getAttribute('data-question-index'));
                const roundId = e.target.closest('.round-item').getAttribute('data-round-id');
                this.removePicture(roundId, questionIndex);
            });
        });

        // Media upload buttons
        document.querySelectorAll('.upload-media-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const questionIndex = parseInt(e.target.getAttribute('data-question-index'));
                const fileInput = document.querySelector(`.media-file-input[data-question-index="${questionIndex}"]`);
                if (fileInput) {
                    fileInput.click();
                }
            });
        });

        // Media file input changes
        document.querySelectorAll('.media-file-input').forEach(input => {
            input.addEventListener('change', (e) => {
                const questionIndex = parseInt(e.target.getAttribute('data-question-index'));
                const roundId = e.target.closest('.round-item').getAttribute('data-round-id');
                const file = e.target.files[0];
                if (file) {
                    this.handleMediaUpload(roundId, questionIndex, file);
                }
            });
        });

        // Remove media buttons
        document.querySelectorAll('.remove-media-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const questionIndex = parseInt(e.target.getAttribute('data-question-index'));
                const roundId = e.target.closest('.round-item').getAttribute('data-round-id');
                this.removeMedia(roundId, questionIndex);
            });
        });

        // Media placeholder click handlers (to load media on demand)
        document.querySelectorAll('.media-placeholder').forEach(placeholder => {
            placeholder.addEventListener('click', (e) => {
                this.loadMediaFromPlaceholder(e.target);
            });
            
            // Add hover effects
            placeholder.addEventListener('mouseenter', (e) => {
                e.target.style.backgroundColor = '#f0f0f0';
            });
            
            placeholder.addEventListener('mouseleave', (e) => {
                e.target.style.backgroundColor = '#f9f9f9';
            });
        });

        // Answer text changes (for picture rounds)
        document.querySelectorAll('.answer-text').forEach(input => {
            input.addEventListener('change', (e) => {
                const answerItem = e.target.closest('.answer-item');
                const questionItem = answerItem.closest('.question-item');
                const roundId = questionItem.getAttribute('data-round-id');
                const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
                const answerIndex = parseInt(answerItem.getAttribute('data-answer-index'));
                
                const round = this.rounds.find(r => r.id == roundId);
                if (round && round.questions && round.questions[questionIndex] && round.questions[questionIndex].answers) {
                    round.questions[questionIndex].answers[answerIndex].text = e.target.value;
                }
            });
        });

        // Answer description changes (for picture/media rounds)
        document.querySelectorAll('.answer-description').forEach(input => {
            input.addEventListener('change', (e) => {
                const answerItem = e.target.closest('.answer-item');
                const questionItem = answerItem.closest('.question-item');
                const roundItem = questionItem.closest('.round-item');
                const roundId = roundItem ? roundItem.getAttribute('data-round-id') : null;
                const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
                const answerIndex = parseInt(answerItem.getAttribute('data-answer-index'));
                
                console.log('Description changed:', {
                    answerIndex,
                    value: e.target.value,
                    roundId,
                    questionIndex
                });
                
                const round = roundId ? this.rounds.find(r => r.id == roundId || r.id == parseInt(roundId)) : null;
                if (round && round.questions && round.questions[questionIndex] && round.questions[questionIndex].answers) {
                    round.questions[questionIndex].answers[answerIndex].description = e.target.value;
                    console.log('Updated answer description:', round.questions[questionIndex].answers[answerIndex]);
                }
            });
        });

        // Answer points changes (for picture rounds)
        document.querySelectorAll('.answer-points').forEach(select => {
            select.addEventListener('change', (e) => {
                const answerItem = e.target.closest('.answer-item');
                const questionItem = answerItem.closest('.question-item');
                const roundId = questionItem.getAttribute('data-round-id');
                const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
                const answerIndex = parseInt(answerItem.getAttribute('data-answer-index'));
                
                const round = this.rounds.find(r => r.id == roundId);
                if (round && round.questions && round.questions[questionIndex] && round.questions[questionIndex].answers) {
                    round.questions[questionIndex].answers[answerIndex].points = parseInt(e.target.value);
                }
            });
        });

        // Select image buttons
        document.querySelectorAll('.select-image-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const fileInput = e.target.previousElementSibling;
                fileInput.click();
            });
        });

        // Select audio buttons
        document.querySelectorAll('.select-audio-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const fileInput = e.target.previousElementSibling;
                fileInput.click();
            });
        });
    }

    async handleFileUpload(file, type) {
        // For now, we'll just show a preview
        // In a real implementation, you'd upload to a server
        const reader = new FileReader();
        reader.onload = (e) => {
            if (type === 'background') {
                this.showBackgroundPreview(e.target.result);
            }
        };
        reader.readAsDataURL(file);
    }

    async handleBackgroundImageUpload(event) {
        const file = event.target.files[0];
        if (file) {
            try {
                // Show loading state
                const uploadBtn = document.getElementById('selectBackgroundBtn');
                const originalText = uploadBtn.textContent;
                uploadBtn.textContent = 'Uploading...';
                uploadBtn.disabled = true;

                // Create FormData for file upload
                const formData = new FormData();
                formData.append('image', file);

                // Upload the file to the server
                const response = await fetch(`/api/games/${this.gameId}/upload-background`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${localStorage.getItem('token')}`
                    },
                    body: formData
                });

                if (!response.ok) {
                    throw new Error(`Upload failed: ${response.status}`);
                }

                const result = await response.json();
                
                if (result.success) {
                    // Update the game data with the background image URL
                    this.gameData.background_image = result.data.image_url;
                    this.showBackgroundPreview(result.data.image_url);
                    console.log('Background image uploaded successfully:', result.data.image_url);
                } else {
                    throw new Error(result.error || 'Upload failed');
                }

            } catch (error) {
                console.error('Error uploading background image:', error);
                alert('Failed to upload background image: ' + error.message);
            } finally {
                // Reset button state
                const uploadBtn = document.getElementById('selectBackgroundBtn');
                uploadBtn.textContent = 'Select Image';
                uploadBtn.disabled = false;
            }
        }
    }

    showBackgroundPreview(imageUrl) {
        const preview = document.getElementById('backgroundPreview');
        preview.innerHTML = `
            <div style="position: relative; display: inline-block;">
                <img src="${imageUrl}" style="max-width: 300px; max-height: 200px; border-radius: 5px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
                <button type="button" class="btn btn-danger" style="position: absolute; top: 5px; right: 5px; padding: 5px 10px; font-size: 12px;" id="removeBackgroundBtn">Remove</button>
            </div>
            <p><small>Background image preview</small></p>
        `;
        
        // Add event listener for remove button
        document.getElementById('removeBackgroundBtn').addEventListener('click', () => {
            this.removeBackgroundImage();
        });
    }

    removeBackgroundImage() {
        // Clear the background image from game data
        this.gameData.background_image = null;
        
        // Clear the preview
        const preview = document.getElementById('backgroundPreview');
        preview.innerHTML = '';
        
        // Clear the file input
        document.getElementById('backgroundImage').value = '';
        
        console.log('Background image removed');
    }

    loadMediaFromPlaceholder(placeholder) {
        // Find the question and round information
        const questionItem = placeholder.closest('.question-item');
        const roundItem = placeholder.closest('.round-item');
        
        if (!questionItem || !roundItem) return;
        
        const questionIndex = parseInt(questionItem.getAttribute('data-question-index'));
        const roundId = roundItem.getAttribute('data-round-id');
        
        // Find the question data
        const round = this.rounds.find(r => r.id == roundId);
        if (!round || !round.questions || !round.questions[questionIndex]) return;
        
        const question = round.questions[questionIndex];
        
        // Replace the placeholder with the actual media
        const mediaPreview = placeholder.closest('.media-preview');
        if (mediaPreview) {
            const newMediaHtml = this.getMediaPreview(question, roundId, true); // loadMedia = true
            mediaPreview.innerHTML = newMediaHtml + `
                <div class="media-actions">
                    <button type="button" class="btn btn-danger btn-sm remove-media-btn" data-question-index="${questionIndex}">Remove Media</button>
                </div>
            `;
            
            // Re-attach the remove button event listener
            const removeBtn = mediaPreview.querySelector('.remove-media-btn');
            if (removeBtn) {
                removeBtn.addEventListener('click', (e) => {
                    this.removeMedia(roundId, questionIndex);
                });
            }
        }
    }

    async saveGame() {
        try {
            // Collect basic info
            const basicInfo = {
                title: document.getElementById('gameName').value,
                description: document.getElementById('gameDescription').value,
                start_time: document.getElementById('startTime').value,
                end_time: document.getElementById('endTime').value,
                enable_ai_scoring: document.getElementById('enableAiScoring').checked,
                openai_api_key: document.getElementById('openaiApiKey').value || null
            };

            // Save basic info
            const response = await fetch(`/api/games/${this.gameId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify(basicInfo)
            });

            if (!response.ok) {
                throw new Error('Failed to save game');
            }

            // Save rounds data
            await this.saveRounds();

            // Mark all rounds as saved
            this.rounds.forEach(round => {
                round.saved = true;
            });

            // Re-render to show saved state
            this.renderRounds();

            alert('Game saved successfully!');
        } catch (error) {
            console.error('Error saving game:', error);
            alert('Error saving game: ' + error.message);
        }
    }

    async saveRounds() {
        try {
            // Save each round to the database
            for (const round of this.rounds) {
                console.log('Saving round:', {
                    id: round.id,
                    name: round.name,
                    description: round.description,
                    type: round.type,
                    enabled: round.enabled,
                    questions: round.questions?.length || 0
                });
                
                if (round.id && typeof round.id === 'number') {
                    // Update existing round
                    await this.updateRoundInDatabase(round);
                } else {
                    // Create new round
                    await this.createRoundInDatabase(round);
                }
            }
            
            console.log('Rounds data saved to database');
            
            // Re-render rounds to update HTML with new database IDs
            this.renderRounds();
        } catch (error) {
            console.error('Error saving rounds:', error);
            throw error;
        }
    }

    async createRoundInDatabase(round) {
        const response = await fetch(`/api/games/${this.gameId}/rounds`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                name: round.name,
                description: round.description,
                type: round.type,
                questions: (round.questions || []).map(question => {
                    const questionCopy = { ...question };
                    delete questionCopy.media_data;
                    return questionCopy;
                })
            })
        });

        if (!response.ok) {
            throw new Error(`Failed to create round: ${response.status}`);
        }

        const result = await response.json();
        if (result.success) {
            // Update the round with the database ID
            round.id = result.data.id;
            round.order_index = result.data.order_index;
            round.enabled = result.data.enabled;
            
            // Update question IDs with database IDs
            if (result.data.questions && round.questions) {
                result.data.questions.forEach((dbQuestion, index) => {
                    if (round.questions[index]) {
                        round.questions[index].id = dbQuestion.id;
                    }
                });
            }
        }
    }

    async updateRoundInDatabase(round) {
        const response = await fetch(`/api/games/${this.gameId}/rounds/${round.id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify(this.prepareRoundForSave(round))
        });

        if (!response.ok) {
            throw new Error(`Failed to update round: ${response.status}`);
        }

        const result = await response.json();
        if (result.success && result.data && result.data.questions) {
            // Update question IDs with database IDs
            if (round.questions) {
                result.data.questions.forEach((dbQuestion, index) => {
                    if (round.questions[index]) {
                        round.questions[index].id = dbQuestion.id;
                    }
                });
            }
        }
    }

    async loadRounds() {
        try {
            // Load rounds from database
            const response = await fetch(`/api/games/${this.gameId}/rounds`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const result = await response.json();
            
            if (result.success) {
                this.rounds = result.data || [];
                console.log('Rounds data loaded from database:', this.rounds);
                
                // Mark all loaded rounds as saved (they exist in the database)
                this.rounds.forEach(round => {
                    round.saved = true;
                });
                
                // Debug: Show detailed round structure
                this.rounds.forEach((round, index) => {
                    console.log(`Round ${index}:`, {
                        id: round.id,
                        type: typeof round.id,
                        name: round.name,
                        type: round.type,
                        questions: round.questions?.length || 0,
                        saved: round.saved,
                        enabled: round.enabled
                    });
                });
            } else {
                console.error('Error loading rounds:', result.error);
                this.rounds = [];
            }

            this.renderRounds();
        } catch (error) {
            console.error('Error loading rounds:', error);
            this.rounds = [];
            this.renderRounds();
        }
    }

    logout() {
        localStorage.removeItem('token');
        window.location.href = '/';
    }
}

// Initialize the app
const app = new GameEditorApp();
