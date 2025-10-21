class VibeChat {
    constructor() {
        this.socket = null;
        this.currentRoom = null;
        this.username = null;
        this.isConnected = false;
        this.typingTimer = null;
        
        this.initializeElements();
        this.initializeEventListeners();
        this.checkUrlForRoom();
        this.connectToServer();
    }

    initializeElements() {
        // Room join elements
        this.roomCodeInput = document.getElementById('room-code-input');
        this.joinRoomBtn = document.getElementById('join-room-btn');
        this.createRoomBtn = document.getElementById('create-room-btn');
        this.roomInfoCard = document.getElementById('room-info-card');
        this.currentRoomCode = document.getElementById('current-room-code');
        this.roomLinkInput = document.getElementById('room-link-input');
        this.copyLinkBtn = document.getElementById('copy-link-btn');
        this.roomUserCount = document.getElementById('room-user-count');

        // Chat elements
        this.roomIdElement = document.getElementById('room-id');
        this.userCountElement = document.getElementById('online-count');
        this.usernameElement = document.getElementById('username');
        this.chatMessages = document.getElementById('chat-messages');
        this.messageInput = document.getElementById('message-input');
        this.sendBtn = document.getElementById('send-btn');
        this.typingIndicator = document.getElementById('typing-indicator');
    }

    initializeEventListeners() {
        // Room management
        this.joinRoomBtn.addEventListener('click', () => this.joinRoom());
        this.createRoomBtn.addEventListener('click', () => this.createRoom());
        this.copyLinkBtn.addEventListener('click', () => this.copyRoomLink());
        this.roomCodeInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.joinRoom();
        });

        // Chat functionality
        this.sendBtn.addEventListener('click', () => this.sendMessage());
        this.messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.sendMessage();
        });

        this.messageInput.addEventListener('input', () => this.handleTyping());
        this.messageInput.addEventListener('blur', () => this.stopTyping());

        // Navigation
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const targetId = link.getAttribute('href');
                const targetSection = document.querySelector(targetId);
                if (targetSection) {
                    targetSection.scrollIntoView({ behavior: 'smooth' });
                }
            });
        });
    }

    checkUrlForRoom() {
        const urlParams = new URLSearchParams(window.location.search);
        const roomId = urlParams.get('room');
        if (roomId && roomId.length === 6) {
            this.roomCodeInput.value = roomId.toUpperCase();
            setTimeout(() => this.joinRoom(), 1000);
        }
    }

    connectToServer() {
        try {
            this.socket = io('http://localhost:3001', {
                transports: ['websocket', 'polling']
            });

            this.setupSocketEvents();
        } catch (error) {
            console.error('Failed to initialize chat:', error);
            this.showError('Failed to connect to server');
        }
    }

    setupSocketEvents() {
        this.socket.on('connect', () => {
            console.log('Connected to server');
            this.isConnected = true;
        });

        this.socket.on('connect_error', (error) => {
            console.error('Connection failed:', error);
            this.showError('Connection failed. Make sure backend is running on port 3001.');
        });

        this.socket.on('room-joined', (data) => {
            this.handleRoomJoined(data);
        });

        this.socket.on('user-joined', (data) => {
            this.updateUserCount(data.userCount);
            this.addSystemMessage(data.message);
        });

        this.socket.on('user-left', (data) => {
            this.updateUserCount(data.userCount);
            this.addSystemMessage(data.message);
        });

        this.socket.on('new-message', (data) => {
            this.addMessage(data.text, data.username, false, data.timestamp);
            this.stopTypingIndicator();
        });

        this.socket.on('user-typing', (data) => {
            if (data.isTyping) {
                this.showTypingIndicator(data.username);
            } else {
                this.stopTypingIndicator();
            }
        });

        this.socket.on('existing-users', (users) => {
            if (users.length > 0) {
                this.addSystemMessage(`Already in room: ${users.join(', ')}`);
            }
        });

        this.socket.on('error', (data) => {
            this.showError(data.message);
        });
    }

    joinRoom() {
        const roomId = this.roomCodeInput.value.trim().toUpperCase();
        if (roomId.length !== 6) {
            this.showError('Please enter a 6-character room code');
            return;
        }

        if (this.isConnected) {
            this.socket.emit('join-room', { roomId });
            this.showLoading('Joining room...');
        }
    }

    createRoom() {
        if (this.isConnected) {
            this.socket.emit('create-room');
            this.showLoading('Creating private room...');
        }
    }

    handleRoomJoined(data) {
        this.currentRoom = data.roomId;
        this.username = data.username;

        // Update UI
        this.showRoomInfo(data);
        this.enableChat();
        this.scrollToChat();

        this.addSystemMessage(`Welcome to private room ${data.roomId}! You are ${data.username}`);
        this.addSystemMessage('Share the room link with friends to invite them!');
    }

    showRoomInfo(data) {
        this.currentRoomCode.textContent = data.roomId;
        this.roomLinkInput.value = data.roomLink;
        this.roomUserCount.textContent = data.userCount;
        this.roomInfoCard.style.display = 'block';

        // Update chat header
        this.roomIdElement.textContent = data.roomId;
        this.updateUserCount(data.userCount);
        this.usernameElement.textContent = `You: ${data.username}`;
    }

    copyRoomLink() {
        this.roomLinkInput.select();
        document.execCommand('copy');
        
        // Show copied feedback
        const originalText = this.copyLinkBtn.innerHTML;
        this.copyLinkBtn.innerHTML = '<i class="fas fa-check"></i>';
        setTimeout(() => {
            this.copyLinkBtn.innerHTML = originalText;
        }, 2000);
    }

    showLoading(message) {
        this.addSystemMessage(message);
    }

    showError(message) {
        alert(message); // You can replace this with a better UI
    }

    scrollToChat() {
        document.getElementById('chat').scrollIntoView({ behavior: 'smooth' });
    }

    // Chat functionality (same as before)
    enableChat() {
        this.messageInput.disabled = false;
        this.messageInput.placeholder = "Type your message...";
        this.sendBtn.disabled = false;
        this.messageInput.focus();
    }

    sendMessage() {
        const message = this.messageInput.value.trim();
        if (message && this.isConnected && this.currentRoom) {
            this.socket.emit('send-message', { text: message });
            this.addMessage(message, this.username, true);
            this.messageInput.value = '';
            this.stopTyping();
        }
    }

    addMessage(text, username, isSent = false, timestamp = null) {
        const welcomeMsg = this.chatMessages.querySelector('.welcome-message');
        if (welcomeMsg) {
            welcomeMsg.remove();
        }

        const messageDiv = document.createElement('div');
        messageDiv.classList.add('message');
        messageDiv.classList.add(isSent ? 'sent' : 'received');

        const time = timestamp ? new Date(timestamp) : new Date();
        const timeString = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        messageDiv.innerHTML = `
            ${!isSent ? `<div class="message-username">${username}</div>` : ''}
            <div class="message-text">${this.escapeHtml(text)}</div>
            <div class="message-time">${timeString}</div>
        `;

        this.chatMessages.appendChild(messageDiv);
        this.scrollToBottom();
    }

    addSystemMessage(text) {
        const messageDiv = document.createElement('div');
        messageDiv.classList.add('message', 'received');
        messageDiv.innerHTML = `
            <div class="message-text" style="opacity:0.7; font-style: italic;">${this.escapeHtml(text)}</div>
        `;
        this.chatMessages.appendChild(messageDiv);
        this.scrollToBottom();
    }

    updateUserCount(count) {
        this.userCountElement.textContent = count;
        if (this.roomUserCount) {
            this.roomUserCount.textContent = count;
        }
    }

    handleTyping() {
        if (!this.typingTimer && this.isConnected && this.currentRoom) {
            this.socket.emit('typing-start');
        }

        clearTimeout(this.typingTimer);
        this.typingTimer = setTimeout(() => {
            this.stopTyping();
        }, 1000);
    }

    stopTyping() {
        if (this.typingTimer && this.isConnected && this.currentRoom) {
            clearTimeout(this.typingTimer);
            this.typingTimer = null;
            this.socket.emit('typing-stop');
        }
    }

    showTypingIndicator(username) {
        this.typingIndicator.textContent = `${username} is typing...`;
    }

    stopTypingIndicator() {
        this.typingIndicator.textContent = '';
    }

    scrollToBottom() {
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', () => {
    new VibeChat();
});