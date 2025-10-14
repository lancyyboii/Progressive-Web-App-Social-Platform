"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupSocketHandlers = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const index_1 = require("../index");
const activeUsers = new Map();
const userSockets = new Map();
const setupSocketHandlers = (io) => {
    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth.token;
            if (!token) {
                return next(new Error('Authentication error'));
            }
            const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET);
            const user = await index_1.prisma.user.findUnique({
                where: { id: decoded.userId },
                select: { id: true, username: true }
            });
            if (!user) {
                return next(new Error('User not found'));
            }
            socket.userId = user.id;
            socket.username = user.username;
            next();
        }
        catch (error) {
            next(new Error('Authentication error'));
        }
    });
    io.on('connection', async (socket) => {
        console.log(`User ${socket.username} connected`);
        activeUsers.set(socket.userId, socket.id);
        userSockets.set(socket.userId, socket);
        await index_1.prisma.user.update({
            where: { id: socket.userId },
            data: { isOnline: true, lastSeen: new Date() }
        });
        const friends = await index_1.prisma.follow.findMany({
            where: {
                OR: [
                    { followerId: socket.userId },
                    { followingId: socket.userId }
                ]
            },
            select: {
                followerId: true,
                followingId: true
            }
        });
        const friendIds = new Set();
        friends.forEach((friend) => {
            if (friend.followerId !== socket.userId) {
                friendIds.add(friend.followerId);
            }
            if (friend.followingId !== socket.userId) {
                friendIds.add(friend.followingId);
            }
        });
        friendIds.forEach(friendId => {
            const friendSocket = userSockets.get(friendId);
            if (friendSocket) {
                friendSocket.emit('user_online', {
                    userId: socket.userId,
                    username: socket.username
                });
            }
        });
        socket.join(`user:${socket.userId}`);
        socket.on('join_conversation', (conversationId) => {
            socket.join(`conversation:${conversationId}`);
            console.log(`User ${socket.username} joined conversation ${conversationId}`);
        });
        socket.on('leave_conversation', (conversationId) => {
            socket.leave(`conversation:${conversationId}`);
            console.log(`User ${socket.username} left conversation ${conversationId}`);
        });
        socket.on('send_message', async (data) => {
            try {
                const participant = await index_1.prisma.conversationParticipant.findUnique({
                    where: {
                        conversationId_userId: {
                            conversationId: data.conversationId,
                            userId: socket.userId
                        }
                    }
                });
                if (!participant) {
                    socket.emit('error', { message: 'Not authorized to send message' });
                    return;
                }
                const message = await index_1.prisma.message.create({
                    data: {
                        content: data.content,
                        type: data.type || 'TEXT',
                        conversationId: data.conversationId,
                        senderId: socket.userId
                    },
                    include: {
                        sender: {
                            select: {
                                id: true,
                                username: true,
                                displayName: true,
                                avatar: true
                            }
                        }
                    }
                });
                await index_1.prisma.conversation.update({
                    where: { id: data.conversationId },
                    data: { updatedAt: new Date() }
                });
                io.to(`conversation:${data.conversationId}`).emit('new_message', message);
                const participants = await index_1.prisma.conversationParticipant.findMany({
                    where: {
                        conversationId: data.conversationId,
                        userId: { not: socket.userId }
                    },
                    include: {
                        user: {
                            select: {
                                id: true,
                                username: true,
                                isOnline: true,
                                pushSubscriptions: true
                            }
                        }
                    }
                });
                for (const participant of participants) {
                    if (!participant.user.isOnline) {
                        await index_1.prisma.notification.create({
                            data: {
                                type: 'MESSAGE',
                                title: `New message from ${socket.username}`,
                                message: data.content.substring(0, 100),
                                userId: participant.user.id,
                                senderId: socket.userId,
                                data: JSON.stringify({ conversationId: data.conversationId, messageId: message.id })
                            }
                        });
                        io.to(`user:${participant.user.id}`).emit('new_notification', {
                            type: 'MESSAGE',
                            title: `New message from ${socket.username}`,
                            message: data.content.substring(0, 100),
                            data: { conversationId: data.conversationId }
                        });
                    }
                }
            }
            catch (error) {
                console.error('Error sending message:', error);
                socket.emit('error', { message: 'Failed to send message' });
            }
        });
        socket.on('typing_start', (conversationId) => {
            socket.to(`conversation:${conversationId}`).emit('user_typing', {
                userId: socket.userId,
                username: socket.username,
                conversationId
            });
        });
        socket.on('typing_stop', (conversationId) => {
            socket.to(`conversation:${conversationId}`).emit('user_stop_typing', {
                userId: socket.userId,
                conversationId
            });
        });
        socket.on('initiate_call', async (data) => {
            try {
                const call = await index_1.prisma.call.create({
                    data: {
                        type: data.type,
                        status: 'INITIATED',
                        callerId: socket.userId,
                        receiverId: data.receiverId
                    },
                    include: {
                        caller: {
                            select: {
                                id: true,
                                username: true,
                                displayName: true,
                                avatar: true
                            }
                        }
                    }
                });
                const receiverSocket = userSockets.get(data.receiverId);
                if (receiverSocket) {
                    receiverSocket.emit('incoming_call', call);
                }
                else {
                    await index_1.prisma.notification.create({
                        data: {
                            type: 'CALL_MISSED',
                            title: 'Missed Call',
                            message: `Missed call from ${socket.username}`,
                            userId: data.receiverId,
                            senderId: socket.userId,
                            data: JSON.stringify({ callId: call.id })
                        }
                    });
                }
                socket.emit('call_initiated', call);
            }
            catch (error) {
                console.error('Error initiating call:', error);
                socket.emit('error', { message: 'Failed to initiate call' });
            }
        });
        socket.on('accept_call', async (callId) => {
            try {
                const call = await index_1.prisma.call.update({
                    where: { id: callId },
                    data: { status: 'ANSWERED' },
                    include: {
                        caller: true,
                        receiver: true
                    }
                });
                const initiatorSocket = userSockets.get(call.callerId);
                if (initiatorSocket) {
                    initiatorSocket.emit('call_accepted', call);
                }
                socket.emit('call_accepted', call);
            }
            catch (error) {
                console.error('Error accepting call:', error);
                socket.emit('error', { message: 'Failed to accept call' });
            }
        });
        socket.on('reject_call', async (callId) => {
            try {
                const call = await index_1.prisma.call.update({
                    where: { id: callId },
                    data: { status: 'REJECTED', endedAt: new Date() }
                });
                const initiatorSocket = userSockets.get(call.callerId);
                if (initiatorSocket) {
                    initiatorSocket.emit('call_rejected', call);
                }
            }
            catch (error) {
                console.error('Error rejecting call:', error);
            }
        });
        socket.on('end_call', async (callId) => {
            try {
                const call = await index_1.prisma.call.findUnique({
                    where: { id: callId }
                });
                if (call) {
                    const duration = call.startedAt ?
                        Math.floor((new Date().getTime() - call.startedAt.getTime()) / 1000) : 0;
                    await index_1.prisma.call.update({
                        where: { id: callId },
                        data: {
                            status: 'ENDED',
                            endedAt: new Date(),
                            duration
                        }
                    });
                    const otherUserId = call.callerId === socket.userId ?
                        call.receiverId : call.callerId;
                    const otherSocket = userSockets.get(otherUserId);
                    if (otherSocket) {
                        otherSocket.emit('call_ended', { callId });
                    }
                }
            }
            catch (error) {
                console.error('Error ending call:', error);
            }
        });
        socket.on('webrtc_offer', (data) => {
            socket.to(`call:${data.callId}`).emit('webrtc_offer', data);
        });
        socket.on('webrtc_answer', (data) => {
            socket.to(`call:${data.callId}`).emit('webrtc_answer', data);
        });
        socket.on('webrtc_ice_candidate', (data) => {
            socket.to(`call:${data.callId}`).emit('webrtc_ice_candidate', data);
        });
        socket.on('join_call', (callId) => {
            socket.join(`call:${callId}`);
        });
        socket.on('leave_call', (callId) => {
            socket.leave(`call:${callId}`);
        });
        socket.on('disconnect', async () => {
            console.log(`User ${socket.username} disconnected`);
            activeUsers.delete(socket.userId);
            userSockets.delete(socket.userId);
            await index_1.prisma.user.update({
                where: { id: socket.userId },
                data: { isOnline: false, lastSeen: new Date() }
            });
            friendIds.forEach(friendId => {
                const friendSocket = userSockets.get(friendId);
                if (friendSocket) {
                    friendSocket.emit('user_offline', {
                        userId: socket.userId,
                        username: socket.username
                    });
                }
            });
        });
    });
};
exports.setupSocketHandlers = setupSocketHandlers;
//# sourceMappingURL=handlers.js.map