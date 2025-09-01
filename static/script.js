// Wiki Concierge - Company Wiki Chatbot with IndexedDB and Real AI Integration
class WikiConcierge {
    constructor() {
        this.selectedFiles = [];
        this.messages = [];
        this.isTyping = false;
        this.db = null;
        this.API_BASE_URL = ''; // Empty string since we're serving from same domain
        
        this.init();
    }
    
    async init() {
        try {
            await this.setupIndexedDB();
            this.setupEventListeners();
            this.updateWelcomeTime();
            this.updateUI();
        } catch (error) {
            // console.error('Failed to initialize Wiki Concierge:', error);
            this.showError('Failed to initialize the application. Please refresh the page.');
        }
    }
    
    // IndexedDB Setup and Management
    async setupIndexedDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open('WikiDB', 1);
            
            request.onerror = () => {
                console.error('IndexedDB error:', request.error);
                reject(request.error);
            };
            
            request.onsuccess = () => {
                this.db = request.result;
                // console.log('IndexedDB opened successfully');
                resolve();
            };
            
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                
                // Create documents object store if it doesn't exist
                if (!db.objectStoreNames.contains('documents')) {
                    const objectStore = db.createObjectStore('documents', { keyPath: 'id' });
                    objectStore.createIndex('name', 'name', { unique: false });
                    // console.log('Documents object store created');
                }
            };
        });
    }
    
    async saveFileToIndexedDB(fileId, fileName, content) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['documents'], 'readwrite');
            const objectStore = transaction.objectStore('documents');
            
            const fileData = {
                id: fileId,
                name: fileName,
                content: content,
                timestamp: Date.now()
            };
            
            const request = objectStore.put(fileData);
            
            request.onsuccess = () => {
                // console.log(`File ${fileName} saved to IndexedDB`);
                resolve();
            };
            
            request.onerror = () => {
                console.error('Error saving file to IndexedDB:', request.error);
                reject(request.error);
            };
        });
    }
    
    async getFileFromIndexedDB(fileId) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['documents'], 'readonly');
            const objectStore = transaction.objectStore('documents');
            const request = objectStore.get(fileId);
            
            request.onsuccess = () => {
                resolve(request.result);
            };
            
            request.onerror = () => {
                reject(request.error);
            };
        });
    }
    
    async getAllFilesFromIndexedDB() {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['documents'], 'readonly');
            const objectStore = transaction.objectStore('documents');
            const request = objectStore.getAll();
            
            request.onsuccess = () => {
                resolve(request.result);
            };
            
            request.onerror = () => {
                reject(request.error);
            };
        });
    }
    
    async removeFileFromIndexedDB(fileId) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['documents'], 'readwrite');
            const objectStore = transaction.objectStore('documents');
            const request = objectStore.delete(fileId);
            
            request.onsuccess = () => {
                // console.log(`File ${fileId} removed from IndexedDB`);
                resolve();
            };
            
            request.onerror = () => {
                reject(request.error);
            };
        });
    }
    
    setupEventListeners() {
        // File upload
        const uploadZone = document.getElementById('upload-zone');
        const fileInput = document.getElementById('file-input');
        
        uploadZone.addEventListener('click', () => fileInput.click());
        uploadZone.addEventListener('dragover', this.handleDragOver.bind(this));
        uploadZone.addEventListener('dragleave', this.handleDragLeave.bind(this));
        uploadZone.addEventListener('drop', this.handleDrop.bind(this));
        fileInput.addEventListener('change', this.handleFileSelect.bind(this));
        
        // Demo files - functionality handled by DemoFilesManager
        // Event listeners are set up in demo-files.js
        
        // Chat input
        const messageInput = document.getElementById('message-input');
        const sendButton = document.getElementById('send-button');
        
        messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });
        
        sendButton.addEventListener('click', () => this.sendMessage());
    }
    
    // File handling methods
    handleDragOver(e) {
        e.preventDefault();
        document.getElementById('upload-zone').classList.add('drag-over');
    }
    
    handleDragLeave(e) {
        e.preventDefault();
        document.getElementById('upload-zone').classList.remove('drag-over');
    }
    
    handleDrop(e) {
        e.preventDefault();
        document.getElementById('upload-zone').classList.remove('drag-over');
        const files = Array.from(e.dataTransfer.files);
        this.processFiles(files);
    }
    
    handleFileSelect(e) {
        const files = Array.from(e.target.files);
        this.processFiles(files);
        // Clear the input to allow re-uploading the same file
        e.target.value = '';
    }
    
    async processFiles(files) {
        const validExtensions = ['txt', 'md', 'pdf', 'docx'];
        const maxSize = 10 * 1024 * 1024; // 10MB per file
        const maxTotalSize = 10 * 1024 * 1024; // 10MB total
        
        // Calculate total size of new files
        const totalNewSize = files.reduce((sum, file) => sum + file.size, 0);
        const currentTotalSize = this.selectedFiles.reduce((sum, file) => sum + (file.size || 0), 0);
        
        if (totalNewSize + currentTotalSize > maxTotalSize) {
            this.showError(`Total upload size would exceed 10MB limit. Current: ${this.formatFileSize(currentTotalSize)}, New: ${this.formatFileSize(totalNewSize)}`);
            return;
        }
        
        // Show loading state
        const uploadZone = document.getElementById('upload-zone');
        uploadZone.classList.add('processing');
        
        try {
            for (const file of files) {
            try {
                // Validate file
                const extension = file.name.split('.').pop().toLowerCase();
                if (!validExtensions.includes(extension)) {
                    this.showError(`File ${file.name} has unsupported format. Please use: ${validExtensions.join(', ')}`);
                    continue;
                }
                
                if (file.size > maxSize) {
                    this.showError(`File ${file.name} is too large. Maximum size is 10MB.`);
                    continue;
                }
                
                // Read file content
                const content = await this.readFileContent(file);
                if (!content || content.trim().length === 0) {
                    this.showError(`File ${file.name} appears to be empty or could not be read.`);
                    continue;
                }
                
                // Generate unique file ID
                const fileId = `uploaded-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                
                // Save to IndexedDB
                await this.saveFileToIndexedDB(fileId, file.name, content);
                
                // Add to selected files
                const newFile = {
                    id: fileId,
                    name: file.name,
                    type: 'uploaded',
                    size: file.size
                };
                
                this.selectedFiles.push(newFile);
                
            } catch (error) {
                console.error(`Error processing file ${file.name}:`, error);
                this.showError(`Failed to process ${file.name}. Please try again.`);
            }
        }
        
        this.updateUI();
        } finally {
            // Remove loading state
            uploadZone.classList.remove('processing');
        }
    }
    
    async readFileContent(file) {
        const fileName = file.name.toLowerCase();
        
        try {
            if (fileName.endsWith('.pdf')) {
                return await this.extractPDFText(file);
            } else if (fileName.endsWith('.docx')) {
                return await this.extractDOCXText(file);
            } else {
                // For TXT and MD files, read as text
                return new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    
                    reader.onload = (e) => {
                        resolve(e.target.result);
                    };
                    
                    reader.onerror = () => {
                        reject(new Error(`Failed to read file: ${file.name}`));
                    };
                    
                    reader.readAsText(file);
                });
            }
        } catch (error) {
            console.error(`Error reading file ${file.name}:`, error);
            throw new Error(`Failed to process ${file.name}: ${error.message}`);
        }
    }
    
    async extractPDFText(file) {
        try {
            // Check if PDF.js is available
            if (typeof pdfjsLib === 'undefined') {
                throw new Error('PDF.js library not loaded');
            }
            
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            
            let text = '';
            const numPages = pdf.numPages;
            
            // Extract text from each page
            for (let i = 1; i <= numPages; i++) {
                try {
                    const page = await pdf.getPage(i);
                    const textContent = await page.getTextContent();
                    const pageText = textContent.items.map(item => item.str).join(' ');
                    text += pageText + '\n';
                } catch (pageError) {
                    console.warn(`Error extracting text from page ${i}:`, pageError);
                    // Continue with other pages
                }
            }
            
            if (!text.trim()) {
                throw new Error('No text content found in PDF (may be image-based)');
            }
            
            return text.trim();
        } catch (error) {
            if (error.message.includes('Invalid PDF')) {
                throw new Error('Invalid or corrupted PDF file');
            } else if (error.message.includes('No text content')) {
                throw new Error('PDF contains only images - text extraction not supported');
            } else {
                throw new Error(`PDF processing failed: ${error.message}`);
            }
        }
    }
    
    async extractDOCXText(file) {
        try {
            // Check if mammoth is available
            if (typeof mammoth === 'undefined') {
                throw new Error('mammoth.js library not loaded');
            }
            
            const arrayBuffer = await file.arrayBuffer();
            const result = await mammoth.extractRawText({ arrayBuffer });
            
            if (!result.value.trim()) {
                throw new Error('No text content found in DOCX file');
            }
            
            // Log any conversion messages (warnings about unsupported elements)
            if (result.messages && result.messages.length > 0) {
                console.warn('DOCX conversion messages:', result.messages);
            }
            
            return result.value.trim();
        } catch (error) {
            if (error.message.includes('Invalid file')) {
                throw new Error('Invalid or corrupted DOCX file');
            } else {
                throw new Error(`DOCX processing failed: ${error.message}`);
            }
        }
    }
    
    async removeFile(fileId) {
        try {
            // Remove from IndexedDB (only for uploaded files, not demo files)
            const file = this.selectedFiles.find(f => f.id === fileId);
            if (file && file.type === 'uploaded') {
                await this.removeFileFromIndexedDB(fileId);
            }
            
            // Remove from selected files
            this.selectedFiles = this.selectedFiles.filter(f => f.id !== fileId);
            
            // Update demo file selection state
            if (file && file.type === 'demo') {
                const demoFileElement = document.querySelector(`[data-id="${fileId}"]`);
                if (demoFileElement) {
                    demoFileElement.classList.remove('selected');
                }
            }
            
            this.updateUI();
        } catch (error) {
            console.error('Error removing file:', error);
            this.showError('Failed to remove file. Please try again.');
        }
    }
    
    // UI update methods
    updateUI() {
        this.updateSelectedFiles();
        this.updateFileContext();
        this.updateChatInput();
        this.updateWelcomeMessage();
    }
    
    updateSelectedFiles() {
        const selectedFilesContainer = document.getElementById('selected-files');
        const selectedList = document.getElementById('selected-list');
        const fileCount = document.getElementById('file-count');
        const statusFooter = document.getElementById('status-footer');
        const statusCount = document.getElementById('status-count');
        
        if (this.selectedFiles.length === 0) {
            selectedFilesContainer.style.display = 'none';
            statusFooter.style.display = 'none';
            return;
        }
        
        selectedFilesContainer.style.display = 'block';
        statusFooter.style.display = 'block';
        fileCount.textContent = this.selectedFiles.length;
        statusCount.textContent = this.selectedFiles.length;
        
        selectedList.innerHTML = this.selectedFiles.map(file => `
            <div class="selected-file">
                <div class="selected-file-info">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                        <path d="M14 2v6h6"/>
                    </svg>
                    <div class="selected-file-details">
                        <div class="selected-file-name">${file.name}</div>
                        ${file.size ? `<div class="selected-file-size">${this.formatFileSize(file.size)}</div>` : ''}
                    </div>
                    <span class="file-badge ${file.type === 'demo' ? 'demo' : 'uploaded'}">${file.type === 'demo' ? 'Demo' : 'Uploaded'}</span>
                </div>
                <button class="remove-file" onclick="wikiConcierge.removeFile('${file.id}')">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"/>
                        <line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                </button>
            </div>
        `).join('');
    }
    
    updateFileContext() {
        const fileContext = document.getElementById('file-context');
        const activeFiles = document.getElementById('active-files');
        const noFilesWarning = document.getElementById('no-files-warning');
        
        if (this.selectedFiles.length === 0) {
            fileContext.style.display = 'none';
            noFilesWarning.style.display = 'flex';
            return;
        }
        
        fileContext.style.display = 'flex';
        noFilesWarning.style.display = 'none';
        
        const displayFiles = this.selectedFiles.slice(0, 2);
        const remainingCount = this.selectedFiles.length - 2;
        
        activeFiles.innerHTML = [
            ...displayFiles.map(file => `
                <span class="active-file-badge">${file.name.length > 15 ? file.name.substring(0, 15) + '...' : file.name}</span>
            `),
            remainingCount > 0 ? `<span class="active-file-badge">+${remainingCount} more</span>` : ''
        ].filter(Boolean).join('');
    }
    
    updateChatInput() {
        const messageInput = document.getElementById('message-input');
        const sendButton = document.getElementById('send-button');
        const inputHelpText = document.getElementById('input-help-text');
        
        const hasFiles = this.selectedFiles.length > 0;
        
        messageInput.disabled = !hasFiles;
        sendButton.disabled = !hasFiles;
        messageInput.placeholder = hasFiles 
            ? "Ask about your company policies..." 
            : "Upload files first to start chatting...";
        inputHelpText.textContent = hasFiles 
            ? "Ask specific questions for best results."
            : "Upload files to enable AI responses.";
    }
    
    updateWelcomeMessage() {
        const welcomeMessage = document.getElementById('welcome-message');
        const hasFiles = this.selectedFiles.length > 0;
        
        welcomeMessage.textContent = hasFiles 
            ? `Hello! I'm ready to help you find information from your ${this.selectedFiles.length} uploaded document${this.selectedFiles.length > 1 ? 's' : ''}. Ask me anything about your company policies and procedures.`
                            : "Hello! I'm Wiki Concierge, your AI assistant for company documentation. Please upload files (TXT, MD, PDF, DOCX) to get started.";
    }
    
    updateWelcomeTime() {
        const welcomeTime = document.getElementById('welcome-time');
        welcomeTime.textContent = this.formatTime(new Date());
    }
    
    // Chat methods
    async sendMessage() {
        const messageInput = document.getElementById('message-input');
        const message = messageInput.value.trim();
        
        if (!message || this.isTyping || this.selectedFiles.length === 0) return;
        
        try {
            // Add user message
            this.addMessage('user', message);
            messageInput.value = '';
            
            // Show typing indicator
            this.showTypingIndicator();
            
            // Get context from IndexedDB
            const context = await this.buildContextFromFiles();
            
            // Make API call
            const response = await this.callChatAPI(message, context);
            
            // Add bot response
            this.addMessage('bot', response.answer, response.sources || []);
            
        } catch (error) {
            console.error('Error sending message:', error);
            this.addMessage('bot', 'I apologize, but I encountered an error while processing your question. Please check your connection and try again.');
        } finally {
            this.hideTypingIndicator();
        }
    }
    
    async buildContextFromFiles() {
        try {
            const allFiles = await this.getAllFilesFromIndexedDB();
            const selectedFileIds = this.selectedFiles.map(f => f.id);
            
            // Filter files that are currently selected
            const relevantFiles = allFiles.filter(file => selectedFileIds.includes(file.id));
            
            // Combine all file contents
            const context = relevantFiles.map(file => 
                `=== ${file.name} ===\n${file.content}\n\n`
            ).join('');
            
            return context;
        } catch (error) {
            console.error('Error building context:', error);
            throw new Error('Failed to retrieve document content');
        }
    }
    
    async callChatAPI(question, context) {
        const response = await fetch(`${this.API_BASE_URL}/chat`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                question: question,
                context: context
            })
        });
        
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
        }
        
        return await response.json();
    }
    
    addMessage(type, content, sources = []) {
        const chatMessages = document.getElementById('chat-messages');
        const messageId = `msg-${Date.now()}`;
        const time = this.formatTime(new Date());
        
        const messageElement = document.createElement('div');
        messageElement.className = `message ${type}-message fade-in`;
        messageElement.innerHTML = `
            <div class="message-avatar ${type}-avatar">
                ${type === 'bot' ? `
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 8V4H8"/>
                        <rect width="16" height="12" x="4" y="8" rx="2"/>
                        <path d="M2 14h2"/>
                        <path d="M20 14h2"/>
                        <path d="M15 13v2"/>
                        <path d="M9 13v2"/>
                    </svg>
                ` : `
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                        <circle cx="12" cy="7" r="4"/>
                    </svg>
                `}
            </div>
            <div class="message-content">
                <div class="message-bubble ${type}-bubble">
                    <p>${this.escapeHtml(content).replace(/\n/g, '<br>')}</p>
                </div>
                ${sources.length > 0 ? `
                    <div class="message-sources">
                        ${sources.map(source => `
                            <span class="source-badge">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                    <path d="M14 2v6h6"/>
                                    <line x1="16" y1="13" x2="8" y2="13"/>
                                    <line x1="16" y1="17" x2="8" y2="17"/>
                                    <polyline points="10,9 9,9 8,9"/>
                                </svg>
                                ${this.escapeHtml(source)}
                            </span>
                        `).join('')}
                    </div>
                ` : ''}
                <div class="message-time">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"/>
                        <polyline points="12,6 12,12 16,14"/>
                    </svg>
                    <span>${time}</span>
                </div>
            </div>
        `;
        
        chatMessages.appendChild(messageElement);
        this.scrollToBottom();
    }
    
    showTypingIndicator() {
        this.isTyping = true;
        const typingIndicator = document.getElementById('typing-indicator');
        typingIndicator.style.display = 'flex';
        this.scrollToBottom();
    }
    
    hideTypingIndicator() {
        this.isTyping = false;
        const typingIndicator = document.getElementById('typing-indicator');
        typingIndicator.style.display = 'none';
    }
    
    showError(message) {
        // Create a temporary error message in the chat
        this.addMessage('bot', `⚠️ ${message}`);
    }
    
    // Utility methods
    escapeHtml(unsafe) {
        return unsafe
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
    
    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }
    
    formatTime(date) {
        return date.toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        });
    }
    
    scrollToBottom() {
        const chatMessages = document.getElementById('chat-messages');
        setTimeout(() => {
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }, 100);
    }
    
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Global functions
function scrollToChat() {
    const chatSection = document.getElementById('chat-section');
    if (chatSection) {
        chatSection.scrollIntoView({ behavior: 'smooth' });
    }
}

// Initialize the app
let wikiConcierge;

document.addEventListener('DOMContentLoaded', () => {
    wikiConcierge = new WikiConcierge();
    // Make it globally accessible for demo files manager
    window.wikiConcierge = wikiConcierge;
});

// Add smooth scrolling for all internal links
document.addEventListener('click', (e) => {
    if (e.target.matches('a[href^="#"]')) {
        e.preventDefault();
        const target = document.querySelector(e.target.getAttribute('href'));
        if (target) {
            target.scrollIntoView({ behavior: 'smooth' });
        }
    }
});

// Add keyboard shortcuts
document.addEventListener('keydown', (e) => {
    // Ctrl/Cmd + K to focus message input
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        const messageInput = document.getElementById('message-input');
        if (!messageInput.disabled) {
            messageInput.focus();
        }
    }
    
    // Escape to clear input
    if (e.key === 'Escape') {
        const messageInput = document.getElementById('message-input');
        messageInput.value = '';
        messageInput.blur();
    }
});

// Enhanced error handling for network issues
window.addEventListener('online', () => {
    console.log('Network connection restored');
});

window.addEventListener('offline', () => {
    console.log('Network connection lost');
    if (wikiConcierge) {
    wikiConcierge.showError('Network connection lost. Please check your internet connection.');
    }
});