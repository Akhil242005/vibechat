const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
require('dotenv').config();

const app = express();
const server = http.createServer(app);

const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

// Store active rooms and users
const rooms = new Map();
const users = new Map();

// Generate random room ID
function generateRoomId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// Generate random username
function generateUsername() {
  const adjectives = ['Happy', 'Sunny', 'Clever', 'Brave', 'Calm', 'Witty', 'Gentle', 'Swift'];
  const nouns = ['Panda', 'Tiger', 'Eagle', 'Dolphin', 'Fox', 'Owl', 'Wolf', 'Lion'];
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  return `${adj}${noun}${Math.floor(Math.random() * 1000)}`;
}

// Create or join room
function joinRoom(socket, roomId, username = null) {
  const finalUsername = username || generateUsername();
  
  if (!rooms.has(roomId)) {
    // Create new room
    rooms.set(roomId, {
      users: new Set([socket.id]),
      createdAt: new Date(),
      isPrivate: true
    });
  } else {
    // Join existing room
    rooms.get(roomId).users.add(socket.id);
  }

  users.set(socket.id, {
    username: finalUsername,
    room: roomId,
    joinedAt: new Date()
  });

  socket.join(roomId);
  
  const userCount = rooms.get(roomId).users.size;

  // Notify user
  socket.emit('room-joined', {
    roomId: roomId,
    username: finalUsername,
    userCount: userCount,
    roomLink: `http://localhost:3001/?room=${roomId}`
  });

  // Notify others in room
  socket.to(roomId).emit('user-joined', {
    username: finalUsername,
    userCount: userCount,
    message: `${finalUsername} joined the room`
  });

  // Send existing users list
  const existingUsers = Array.from(rooms.get(roomId).users)
    .map(userId => users.get(userId).username)
    .filter(name => name !== finalUsername);
  
  if (existingUsers.length > 0) {
    socket.emit('existing-users', existingUsers);
  }

  return { roomId, username: finalUsername, userCount };
}

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Handle joining with room ID from URL
  socket.on('join-room', (data) => {
    const { roomId, username } = data;
    if (roomId && roomId.length === 6) {
      joinRoom(socket, roomId.toUpperCase(), username);
    } else {
      socket.emit('error', { message: 'Invalid room ID' });
    }
  });

  // Handle creating new room
  socket.on('create-room', () => {
    const roomId = generateRoomId();
    joinRoom(socket, roomId);
  });

  // Handle incoming messages
  socket.on('send-message', (data) => {
    const user = users.get(socket.id);
    if (user && user.room) {
      const messageData = {
        id: Date.now().toString(),
        text: data.text,
        username: user.username,
        timestamp: new Date().toISOString(),
        type: 'message'
      };

      // Broadcast to room
      io.to(user.room).emit('new-message', messageData);
      console.log(`Message from ${user.username} in ${user.room}: ${data.text}`);
    }
  });

  // Handle typing indicators
  socket.on('typing-start', () => {
    const user = users.get(socket.id);
    if (user && user.room) {
      socket.to(user.room).emit('user-typing', {
        username: user.username,
        isTyping: true
      });
    }
  });

  socket.on('typing-stop', () => {
    const user = users.get(socket.id);
    if (user && user.room) {
      socket.to(user.room).emit('user-typing', {
        username: user.username,
        isTyping: false
      });
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    
    const user = users.get(socket.id);
    if (user && user.room) {
      const room = rooms.get(user.room);
      
      if (room) {
        room.users.delete(socket.id);
        
        // Notify room about user leaving
        socket.to(user.room).emit('user-left', {
          username: user.username,
          userCount: room.users.size,
          message: `${user.username} left the room`
        });

        // Clean up empty rooms
        if (room.users.size === 0) {
          rooms.delete(user.room);
          console.log(`Room ${user.room} deleted (empty)`);
        }
      }
    }
    users.delete(socket.id);
  });

  // Get room info
  socket.on('get-room-info', (roomId) => {
    const room = rooms.get(roomId);
    if (room) {
      socket.emit('room-info', {
        roomId: roomId,
        userCount: room.users.size,
        exists: true
      });
    } else {
      socket.emit('room-info', {
        roomId: roomId,
        exists: false
      });
    }
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    activeRooms: rooms.size,
    activeUsers: users.size,
    timestamp: new Date().toISOString()
  });
});

// Room info endpoint
app.get('/room/:roomId', (req, res) => {
  const roomId = req.params.roomId.toUpperCase();
  const room = rooms.get(roomId);
  
  if (room) {
    res.json({
      exists: true,
      roomId: roomId,
      userCount: room.users.size,
      createdAt: room.createdAt
    });
  } else {
    res.json({
      exists: false,
      roomId: roomId
    });
  }
});

// Serve frontend static files
app.use(express.static('../frontend'));

const PORT = process.env.PORT || 3001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 VibeChat backend running on port ${PORT}`);
  console.log(`📍 Health check: http://localhost:${PORT}/health`);
  console.log(`🌐 Frontend: http://localhost:${PORT}`);
  console.log(`🔗 Room links format: http://localhost:${PORT}/?room=ROOMID`);
});