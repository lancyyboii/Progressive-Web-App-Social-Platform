"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const zod_1 = require("zod");
const index_1 = require("../index");
const errorHandler_1 = require("../middleware/errorHandler");
const router = express_1.default.Router();
const createConversationSchema = zod_1.z.object({
    participantIds: zod_1.z.array(zod_1.z.string()).min(1, 'At least one participant required'),
    name: zod_1.z.string().optional(),
    isGroup: zod_1.z.boolean().optional()
});
const sendMessageSchema = zod_1.z.object({
    content: zod_1.z.string().min(1, 'Message content is required'),
    type: zod_1.z.enum(['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'FILE', 'LOCATION']).optional()
});
const messagesQuerySchema = zod_1.z.object({
    cursor: zod_1.z.string().optional(),
    limit: zod_1.z.string().transform(Number).optional()
});
router.get('/conversations', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user.id;
    const conversations = await index_1.prisma.conversation.findMany({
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
    const conversationsWithUnread = await Promise.all(conversations.map(async (conversation) => {
        const participant = conversation.participants.find((p) => p.userId === userId);
        const unreadCount = await index_1.prisma.message.count({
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
    }));
    res.json({ conversations: conversationsWithUnread });
}));
router.post('/conversations', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { participantIds, name, isGroup = false } = createConversationSchema.parse(req.body);
    const userId = req.user.id;
    const allParticipantIds = [...new Set([userId, ...participantIds])];
    if (!isGroup && allParticipantIds.length === 2) {
        const existingConversation = await index_1.prisma.conversation.findFirst({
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
    const users = await index_1.prisma.user.findMany({
        where: { id: { in: allParticipantIds } },
        select: { id: true }
    });
    if (users.length !== allParticipantIds.length) {
        throw (0, errorHandler_1.createError)('One or more participants not found', 404);
    }
    const conversation = await index_1.prisma.conversation.create({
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
router.get('/conversations/:conversationId/messages', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { conversationId } = req.params;
    const { cursor, limit = 50 } = messagesQuerySchema.parse(req.query);
    const userId = req.user.id;
    const participant = await index_1.prisma.conversationParticipant.findUnique({
        where: {
            conversationId_userId: {
                conversationId,
                userId
            }
        }
    });
    if (!participant) {
        throw (0, errorHandler_1.createError)('Not authorized to view this conversation', 403);
    }
    const messages = await index_1.prisma.message.findMany({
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
    await index_1.prisma.conversationParticipant.update({
        where: {
            conversationId_userId: {
                conversationId,
                userId
            }
        },
        data: { lastReadAt: new Date() }
    });
    res.json({
        messages: messagesToReturn.reverse(),
        nextCursor,
        hasNextPage
    });
}));
router.post('/conversations/:conversationId/messages', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { conversationId } = req.params;
    const { content, type = 'TEXT' } = sendMessageSchema.parse(req.body);
    const userId = req.user.id;
    const participant = await index_1.prisma.conversationParticipant.findUnique({
        where: {
            conversationId_userId: {
                conversationId,
                userId
            }
        }
    });
    if (!participant) {
        throw (0, errorHandler_1.createError)('Not authorized to send message to this conversation', 403);
    }
    const message = await index_1.prisma.message.create({
        data: {
            content,
            type: type,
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
    await index_1.prisma.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() }
    });
    res.status(201).json({
        message: 'Message sent successfully',
        data: message
    });
}));
router.put('/conversations/:conversationId/read', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { conversationId } = req.params;
    const userId = req.user.id;
    await index_1.prisma.conversationParticipant.update({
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
router.delete('/conversations/:conversationId', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { conversationId } = req.params;
    const userId = req.user.id;
    const conversation = await index_1.prisma.conversation.findUnique({
        where: { id: conversationId },
        include: {
            participants: true
        }
    });
    if (!conversation) {
        throw (0, errorHandler_1.createError)('Conversation not found', 404);
    }
    const participant = conversation.participants.find((p) => p.userId === userId);
    if (!participant) {
        throw (0, errorHandler_1.createError)('Not authorized', 403);
    }
    if (conversation.isGroup) {
        await index_1.prisma.conversationParticipant.delete({
            where: { id: participant.id }
        });
        const remainingParticipants = await index_1.prisma.conversationParticipant.count({
            where: { conversationId }
        });
        if (remainingParticipants === 0) {
            await index_1.prisma.conversation.delete({
                where: { id: conversationId }
            });
        }
    }
    else {
        await index_1.prisma.conversationParticipant.delete({
            where: { id: participant.id }
        });
    }
    res.json({ message: 'Left conversation successfully' });
}));
router.get('/search', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { q, limit = 20 } = zod_1.z.object({
        q: zod_1.z.string().min(1, 'Search query required'),
        limit: zod_1.z.string().transform(Number).optional()
    }).parse(req.query);
    const userId = req.user.id;
    const userConversations = await index_1.prisma.conversationParticipant.findMany({
        where: { userId },
        select: { conversationId: true }
    });
    const conversationIds = userConversations.map((c) => c.conversationId);
    const messages = await index_1.prisma.message.findMany({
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
exports.default = router;
//# sourceMappingURL=messages.js.map