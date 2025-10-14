"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupSocketHandlers = void 0;
const jwt = __importStar(require("jsonwebtoken"));
const database_1 = require("../config/database");
const setupSocketHandlers = (io) => {
    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
            if (!token) {
                return next(new Error('Authentication error: No token provided'));
            }
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await database_1.prisma.user.findUnique({
                where: { id: decoded.userId },
                select: { id: true, username: true }
            });
            if (!user) {
                return next(new Error('Authentication error: User not found'));
            }
            socket.userId = user.id;
            socket.username = user.username;
            next();
        }
        catch (error) {
            next(new Error('Authentication error: Invalid token'));
        }
    });
    io.on('connection', (socket) => {
        console.log(`🔌 User ${socket.username} connected (${socket.id})`);
        if (socket.userId) {
            socket.join(`user:${socket.userId}`);
        }
        socket.on('user:online', async () => {
            if (socket.userId) {
                try {
                    await database_1.prisma.user.update({
                        where: { id: socket.userId },
                        data: {
                            isOnline: true,
                            lastSeen: new Date()
                        }
                    });
                    socket.broadcast.emit('user:status', {
                        userId: socket.userId,
                        isOnline: true
                    });
                }
                catch (error) {
                    console.error('Error updating user online status:', error);
                }
            }
        });
        socket.on('message:send', async (data) => {
            try {
                const { recipientId, content, type = 'text' } = data;
                if (!socket.userId || !recipientId || !content) {
                    return socket.emit('error', { message: 'Invalid message data' });
                }
                let conversation = await database_1.prisma.conversation.findFirst({
                    where: {
                        isGroup: false,
                        participants: {
                            every: {
                                userId: { in: [socket.userId, recipientId] }
                            }
                        }
                    }
                });
                if (!conversation) {
                    conversation = await database_1.prisma.conversation.create({
                        data: {
                            isGroup: false,
                            participants: {
                                create: [
                                    { userId: socket.userId },
                                    { userId: recipientId }
                                ]
                            }
                        }
                    });
                }
                const message = await database_1.prisma.message.create({
                    data: {
                        senderId: socket.userId,
                        conversationId: conversation.id,
                        content,
                        type: type.toUpperCase()
                    },
                    include: {
                        sender: {
                            select: { id: true, username: true, avatar: true }
                        }
                    }
                });
                io.to(`user:${recipientId}`).emit('message:receive', message);
                socket.emit('message:sent', message);
            }
            catch (error) {
                console.error('Error sending message:', error);
                socket.emit('error', { message: 'Failed to send message' });
            }
        });
        socket.on('typing:start', (data) => {
            const { recipientId } = data;
            if (recipientId) {
                io.to(`user:${recipientId}`).emit('typing:start', {
                    userId: socket.userId,
                    username: socket.username
                });
            }
        });
        socket.on('typing:stop', (data) => {
            const { recipientId } = data;
            if (recipientId) {
                io.to(`user:${recipientId}`).emit('typing:stop', {
                    userId: socket.userId
                });
            }
        });
        socket.on('call:initiate', (data) => {
            const { recipientId, offer } = data;
            if (recipientId) {
                io.to(`user:${recipientId}`).emit('call:incoming', {
                    callerId: socket.userId,
                    callerUsername: socket.username,
                    offer
                });
            }
        });
        socket.on('call:answer', (data) => {
            const { callerId, answer } = data;
            if (callerId) {
                io.to(`user:${callerId}`).emit('call:answered', {
                    answer,
                    recipientId: socket.userId
                });
            }
        });
        socket.on('call:reject', (data) => {
            const { callerId } = data;
            if (callerId) {
                io.to(`user:${callerId}`).emit('call:rejected', {
                    recipientId: socket.userId
                });
            }
        });
        socket.on('call:end', (data) => {
            const { participantId } = data;
            if (participantId) {
                io.to(`user:${participantId}`).emit('call:ended', {
                    userId: socket.userId
                });
            }
        });
        socket.on('ice:candidate', (data) => {
            const { recipientId, candidate } = data;
            if (recipientId) {
                io.to(`user:${recipientId}`).emit('ice:candidate', {
                    senderId: socket.userId,
                    candidate
                });
            }
        });
        socket.on('disconnect', async () => {
            console.log(`🔌 User ${socket.username} disconnected (${socket.id})`);
            if (socket.userId) {
                try {
                    await database_1.prisma.user.update({
                        where: { id: socket.userId },
                        data: {
                            isOnline: false,
                            lastSeen: new Date()
                        }
                    });
                    socket.broadcast.emit('user:status', {
                        userId: socket.userId,
                        isOnline: false,
                        lastSeen: new Date()
                    });
                }
                catch (error) {
                    console.error('Error updating user offline status:', error);
                }
            }
        });
    });
    console.log('📱 Socket.io handlers configured');
};
exports.setupSocketHandlers = setupSocketHandlers;
//# sourceMappingURL=socketService.js.map