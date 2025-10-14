import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { prisma } from '../index';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  username?: string;
}

// Store active users and their socket IDs
const activeUsers = new Map<string, string>();
const userSockets = new Map<string, AuthenticatedSocket>();

export const setupSocketHandlers = (io: Server) => {
  // Authentication middleware
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) {
        return next(new Error('Authentication error'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, username: true }
      });

      if (!user) {
        return next(new Error('User not found'));
      }

      socket.userId = user.id;
      socket.username = user.username;
      next();
    } catch (error) {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', async (socket: AuthenticatedSocket) => {
    console.log(`User ${socket.username} connected`);

    // Store user connection
    activeUsers.set(socket.userId!, socket.id);
    userSockets.set(socket.userId!, socket);

    // Update user online status
    await prisma.user.update({
      where: { id: socket.userId },
      data: { isOnline: true, lastSeen: new Date() }
    });

    // Notify friends about online status
    const friends = await prisma.follow.findMany({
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

    const friendIds = new Set<string>();
    friends.forEach((friend: any) => {
      if (friend.followerId !== socket.userId) {
        friendIds.add(friend.followerId);
      }
      if (friend.followingId !== socket.userId) {
        friendIds.add(friend.followingId);
      }
    });

    // Emit online status to friends
    friendIds.forEach(friendId => {
      const friendSocket = userSockets.get(friendId);
      if (friendSocket) {
        friendSocket.emit('user_online', {
          userId: socket.userId,
          username: socket.username
        });
      }
    });

    // Join user to their personal room
    socket.join(`user:${socket.userId}`);

    // Message handlers
    socket.on('join_conversation', (conversationId: string) => {
      socket.join(`conversation:${conversationId}`);
      console.log(`User ${socket.username} joined conversation ${conversationId}`);
    });

    socket.on('leave_conversation', (conversationId: string) => {
      socket.leave(`conversation:${conversationId}`);
      console.log(`User ${socket.username} left conversation ${conversationId}`);
    });

    socket.on('send_message', async (data: {
      conversationId: string;
      content: string;
      type?: string;
      replyToId?: string;
    }) => {
      try {
        // Verify user is part of conversation
        const participant = await prisma.conversationParticipant.findUnique({
          where: {
            conversationId_userId: {
              conversationId: data.conversationId,
              userId: socket.userId!
            }
          }
        });

        if (!participant) {
          socket.emit('error', { message: 'Not authorized to send message' });
          return;
        }

        // Create message
        const message = await prisma.message.create({
          data: {
            content: data.content,
            type: data.type as any || 'TEXT',
            conversationId: data.conversationId,
            senderId: socket.userId!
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

        // Update conversation
        await prisma.conversation.update({
          where: { id: data.conversationId },
          data: { updatedAt: new Date() }
        });

        // Emit to conversation participants
        io.to(`conversation:${data.conversationId}`).emit('new_message', message);

        // Send push notifications to offline users
        const participants = await prisma.conversationParticipant.findMany({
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

        // Create notifications for offline users
        for (const participant of participants) {
          if (!participant.user.isOnline) {
            await prisma.notification.create({
              data: {
                type: 'MESSAGE',
                title: `New message from ${socket.username}`,
                message: data.content.substring(0, 100),
                userId: participant.user.id,
                senderId: socket.userId!,
                data: JSON.stringify({ conversationId: data.conversationId, messageId: message.id })
              }
            });

            // Emit to user's personal room
            io.to(`user:${participant.user.id}`).emit('new_notification', {
              type: 'MESSAGE',
              title: `New message from ${socket.username}`,
              message: data.content.substring(0, 100),
              data: { conversationId: data.conversationId }
            });
          }
        }

      } catch (error) {
        console.error('Error sending message:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Typing indicators
    socket.on('typing_start', (conversationId: string) => {
      socket.to(`conversation:${conversationId}`).emit('user_typing', {
        userId: socket.userId,
        username: socket.username,
        conversationId
      });
    });

    socket.on('typing_stop', (conversationId: string) => {
      socket.to(`conversation:${conversationId}`).emit('user_stop_typing', {
        userId: socket.userId,
        conversationId
      });
    });

    // Call handlers
    socket.on('initiate_call', async (data: {
      receiverId: string;
      type: 'AUDIO' | 'VIDEO';
    }) => {
      try {
        // Create call record
        const call = await prisma.call.create({
          data: {
            type: data.type,
            status: 'INITIATED',
            callerId: socket.userId!,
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

        // Emit to receiver
        const receiverSocket = userSockets.get(data.receiverId);
        if (receiverSocket) {
          receiverSocket.emit('incoming_call', call);
        } else {
          // Create notification for offline user
          await prisma.notification.create({
            data: {
              type: 'CALL_MISSED',
              title: 'Missed Call',
              message: `Missed call from ${socket.username}`,
              userId: data.receiverId,
              senderId: socket.userId!,
              data: JSON.stringify({ callId: call.id })
            }
          });
        }

        socket.emit('call_initiated', call);
      } catch (error) {
        console.error('Error initiating call:', error);
        socket.emit('error', { message: 'Failed to initiate call' });
      }
    });

    socket.on('accept_call', async (callId: string) => {
      try {
        const call = await prisma.call.update({
          where: { id: callId },
          data: { status: 'ANSWERED' },
          include: {
            caller: true,
            receiver: true
          }
        });

        // Emit to both users
        const initiatorSocket = userSockets.get(call.callerId);
        if (initiatorSocket) {
          initiatorSocket.emit('call_accepted', call);
        }
        socket.emit('call_accepted', call);

      } catch (error) {
        console.error('Error accepting call:', error);
        socket.emit('error', { message: 'Failed to accept call' });
      }
    });

    socket.on('reject_call', async (callId: string) => {
      try {
        const call = await prisma.call.update({
          where: { id: callId },
          data: { status: 'REJECTED', endedAt: new Date() }
        });

        // Emit to initiator
        const initiatorSocket = userSockets.get(call.callerId);
        if (initiatorSocket) {
          initiatorSocket.emit('call_rejected', call);
        }

      } catch (error) {
        console.error('Error rejecting call:', error);
      }
    });

    socket.on('end_call', async (callId: string) => {
      try {
        const call = await prisma.call.findUnique({
          where: { id: callId }
        });

        if (call) {
          const duration = call.startedAt ? 
            Math.floor((new Date().getTime() - call.startedAt.getTime()) / 1000) : 0;

          await prisma.call.update({
            where: { id: callId },
            data: { 
              status: 'ENDED', 
              endedAt: new Date(),
              duration
            }
          });

          // Emit to other user
          const otherUserId = call.callerId === socket.userId ? 
            call.receiverId : call.callerId;
          const otherSocket = userSockets.get(otherUserId);
          if (otherSocket) {
            otherSocket.emit('call_ended', { callId });
          }
        }

      } catch (error) {
        console.error('Error ending call:', error);
      }
    });

    // WebRTC signaling
    socket.on('webrtc_offer', (data: { callId: string; offer: any }) => {
      socket.to(`call:${data.callId}`).emit('webrtc_offer', data);
    });

    socket.on('webrtc_answer', (data: { callId: string; answer: any }) => {
      socket.to(`call:${data.callId}`).emit('webrtc_answer', data);
    });

    socket.on('webrtc_ice_candidate', (data: { callId: string; candidate: any }) => {
      socket.to(`call:${data.callId}`).emit('webrtc_ice_candidate', data);
    });

    socket.on('join_call', (callId: string) => {
      socket.join(`call:${callId}`);
    });

    socket.on('leave_call', (callId: string) => {
      socket.leave(`call:${callId}`);
    });

    // Disconnect handler
    socket.on('disconnect', async () => {
      console.log(`User ${socket.username} disconnected`);

      // Remove from active users
      activeUsers.delete(socket.userId!);
      userSockets.delete(socket.userId!);

      // Update user offline status
      await prisma.user.update({
        where: { id: socket.userId },
        data: { isOnline: false, lastSeen: new Date() }
      });

      // Notify friends about offline status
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