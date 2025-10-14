import { Server, Socket } from 'socket.io';
import * as jwt from 'jsonwebtoken';
import { prisma } from '../config/database';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  username?: string;
}

export const setupSocketHandlers = (io: Server): void => {
  // Authentication middleware for socket connections
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
      
      if (!token) {
        return next(new Error('Authentication error: No token provided'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
      
      // Verify user exists
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, username: true }
      });

      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }

      socket.userId = user.id;
      socket.username = user.username;
      next();
    } catch (error) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    console.log(`🔌 User ${socket.username} connected (${socket.id})`);

    // Join user to their personal room
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);
    }

    // Handle user going online
    socket.on('user:online', async () => {
      if (socket.userId) {
        try {
          await prisma.user.update({
            where: { id: socket.userId },
            data: { 
              isOnline: true,
              lastSeen: new Date()
            }
          });
          
          // Broadcast to friends that user is online
          socket.broadcast.emit('user:status', {
            userId: socket.userId,
            isOnline: true
          });
        } catch (error) {
          console.error('Error updating user online status:', error);
        }
      }
    });

    // Handle private messages
    socket.on('message:send', async (data) => {
      try {
        const { recipientId, content, type = 'text' } = data;
        
        if (!socket.userId || !recipientId || !content) {
          return socket.emit('error', { message: 'Invalid message data' });
        }

        // Find or create conversation between sender and recipient
        let conversation = await prisma.conversation.findFirst({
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
          conversation = await prisma.conversation.create({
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

        // Create message in database
        const message = await prisma.message.create({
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

        // Send to recipient if online
        io.to(`user:${recipientId}`).emit('message:receive', message);
        
        // Confirm to sender
        socket.emit('message:sent', message);
        return;
      } catch (error) {
        console.error('Error sending message:', error);
        socket.emit('error', { message: 'Failed to send message' });
        return;
      }
    });

    // Handle typing indicators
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

    // Handle video call events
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

    // Handle ICE candidates for WebRTC
    socket.on('ice:candidate', (data) => {
      const { recipientId, candidate } = data;
      if (recipientId) {
        io.to(`user:${recipientId}`).emit('ice:candidate', {
          senderId: socket.userId,
          candidate
        });
      }
    });

    // Handle disconnection
    socket.on('disconnect', async () => {
      console.log(`🔌 User ${socket.username} disconnected (${socket.id})`);
      
      if (socket.userId) {
        try {
          await prisma.user.update({
            where: { id: socket.userId },
            data: { 
              isOnline: false,
              lastSeen: new Date()
            }
          });
          
          // Broadcast to friends that user is offline
          socket.broadcast.emit('user:status', {
            userId: socket.userId,
            isOnline: false,
            lastSeen: new Date()
          });
        } catch (error) {
          console.error('Error updating user offline status:', error);
        }
      }
    });
  });

  console.log('📱 Socket.io handlers configured');
};