import express, { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../index';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../middleware/auth';

const router = express.Router();

// Validation schemas
const createConversationSchema = z.object({
  participantIds: z.array(z.string()).min(1, 'At least one participant required'),
  name: z.string().optional(),
  isGroup: z.boolean().optional()
});

const sendMessageSchema = z.object({
  content: z.string().min(1, 'Message content is required'),
  type: z.enum(['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'FILE', 'LOCATION']).optional()
});

const messagesQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.string().transform(Number).optional()
});

// Get conversations
router.get('/conversations', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;

  const conversations = await prisma.conversation.findMany({
    where: {
      participants: {
        some: { userId }
      }
    },
    include: {
      participants: {
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatar: true,
              isOnline: true,
              lastSeen: true
            }
          }
        }
      },
      messages: {
        take: 1,
        orderBy: { createdAt: 'desc' },
        include: {
          sender: {
            select: {
              id: true,
              username: true,
              displayName: true
            }
          }
        }
      },
      _count: {
        select: { messages: true }
      }
    },
    orderBy: { updatedAt: 'desc' }
  });

  // Calculate unread count for each conversation
  const conversationsWithUnread = await Promise.all(
    conversations.map(async (conversation: any) => {
      const participant = conversation.participants.find((p: any) => p.userId === userId);
      const unreadCount = await prisma.message.count({
        where: {
          conversationId: conversation.id,
          createdAt: { gt: participant?.lastReadAt || new Date(0) },
          senderId: { not: userId }
        }
      });

      return {
        ...conversation,
        unreadCount,
        lastMessage: conversation.messages[0] || null
      };
    })
  );

  res.json({ conversations: conversationsWithUnread });
}));

// Create conversation
router.post('/conversations', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { participantIds, name, isGroup = false } = createConversationSchema.parse(req.body);
  const userId = req.user!.id;

  // Add current user to participants if not included
  const allParticipantIds = [...new Set([userId, ...participantIds])];

  // For direct messages, check if conversation already exists
  if (!isGroup && allParticipantIds.length === 2) {
    const existingConversation = await prisma.conversation.findFirst({
      where: {
        isGroup: false,
        participants: {
          every: {
            userId: { in: allParticipantIds }
          }
        }
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatar: true,
                isOnline: true
              }
            }
          }
        }
      }
    });

    if (existingConversation && existingConversation.participants.length === 2) {
      res.json({
        message: 'Conversation already exists',
        conversation: existingConversation
      });
      return;
    }
  }

  // Verify all participants exist
  const users = await prisma.user.findMany({
    where: { id: { in: allParticipantIds } },
    select: { id: true }
  });

  if (users.length !== allParticipantIds.length) {
    throw createError('One or more participants not found', 404);
  }

  // Create conversation
  const conversation = await prisma.conversation.create({
    data: {
      name,
      isGroup,
      participants: {
        create: allParticipantIds.map(participantId => ({
          userId: participantId
        }))
      }
    },
    include: {
      participants: {
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatar: true,
              isOnline: true
            }
          }
        }
      }
    }
  });

  res.status(201).json({
    message: 'Conversation created successfully',
    conversation
  });
  return;
}));

// Get conversation messages
router.get('/conversations/:conversationId/messages', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { conversationId } = req.params;
  const { cursor, limit = 50 } = messagesQuerySchema.parse(req.query);
  const userId = req.user!.id;

  // Verify user is participant
  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: {
        conversationId,
        userId
      }
    }
  });

  if (!participant) {
    throw createError('Not authorized to view this conversation', 403);
  }

  const messages = await prisma.message.findMany({
    where: { conversationId },
    include: {
      sender: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatar: true
        }
      },

    },
    orderBy: { createdAt: 'desc' },
    take: Number(limit) + 1,
    ...(cursor && {
      cursor: { id: cursor },
      skip: 1
    })
  });

  const hasNextPage = messages.length > Number(limit);
  const messagesToReturn = hasNextPage ? messages.slice(0, -1) : messages;
  const nextCursor = hasNextPage ? messages[messages.length - 2].id : null;

  // Update last read timestamp
  await prisma.conversationParticipant.update({
    where: {
      conversationId_userId: {
        conversationId,
        userId
      }
    },
    data: { lastReadAt: new Date() }
  });

  res.json({
    messages: messagesToReturn.reverse(), // Return in chronological order
    nextCursor,
    hasNextPage
  });
}));

// Send message
router.post('/conversations/:conversationId/messages', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { conversationId } = req.params;
  const { content, type = 'TEXT' } = sendMessageSchema.parse(req.body);
  const userId = req.user!.id;

  // Verify user is participant
  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: {
        conversationId,
        userId
      }
    }
  });

  if (!participant) {
    throw createError('Not authorized to send message to this conversation', 403);
  }



  const message = await prisma.message.create({
    data: {
      content,
      type: type as any,
      conversationId,
      senderId: userId
    },
    include: {
      sender: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatar: true
        }
      },

    }
  });

  // Update conversation timestamp
  await prisma.conversation.update({
    where: { id: conversationId },
    data: { updatedAt: new Date() }
  });

  res.status(201).json({
    message: 'Message sent successfully',
    data: message
  });
}));

// Mark conversation as read
router.put('/conversations/:conversationId/read', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { conversationId } = req.params;
  const userId = req.user!.id;

  await prisma.conversationParticipant.update({
    where: {
      conversationId_userId: {
        conversationId,
        userId
      }
    },
    data: { lastReadAt: new Date() }
  });

  res.json({ message: 'Conversation marked as read' });
}));

// Delete conversation (leave for group, delete for direct)
router.delete('/conversations/:conversationId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { conversationId } = req.params;
  const userId = req.user!.id;

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      participants: true
    }
  });

  if (!conversation) {
    throw createError('Conversation not found', 404);
  }

  const participant = conversation.participants.find((p: any) => p.userId === userId);
  if (!participant) {
    throw createError('Not authorized', 403);
  }

  if (conversation.isGroup) {
    // Remove user from group
    await prisma.conversationParticipant.delete({
      where: { id: participant.id }
    });

    // If no participants left, delete conversation
    const remainingParticipants = await prisma.conversationParticipant.count({
      where: { conversationId }
    });

    if (remainingParticipants === 0) {
      await prisma.conversation.delete({
        where: { id: conversationId }
      });
    }
  } else {
    // For direct messages, just remove the user
    await prisma.conversationParticipant.delete({
      where: { id: participant.id }
    });
  }

  res.json({ message: 'Left conversation successfully' });
}));

// Search messages
router.get('/search', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { q, limit = 20 } = z.object({
    q: z.string().min(1, 'Search query required'),
    limit: z.string().transform(Number).optional()
  }).parse(req.query);
  
  const userId = req.user!.id;

  // Get user's conversations
  const userConversations = await prisma.conversationParticipant.findMany({
    where: { userId },
    select: { conversationId: true }
  });

  const conversationIds = userConversations.map((c: any) => c.conversationId);

  const messages = await prisma.message.findMany({
    where: {
      conversationId: { in: conversationIds },
      content: { contains: q }
    },
    include: {
      sender: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatar: true
        }
      },
      conversation: {
        select: {
          id: true,
          name: true,
          isGroup: true
        }
      }
    },
    orderBy: { createdAt: 'desc' },
    take: Number(limit)
  });

  res.json({ messages });
}));

export default router;