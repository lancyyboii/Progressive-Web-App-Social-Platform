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
const createStorySchema = zod_1.z.object({
    content: zod_1.z.string().optional(),
    mediaUrl: zod_1.z.string().url('Invalid media URL'),
    mediaType: zod_1.z.enum(['image', 'video'], { message: 'Media type is required' }),
    filter: zod_1.z.string().optional()
});
const storiesQuerySchema = zod_1.z.object({
    cursor: zod_1.z.string().optional(),
    limit: zod_1.z.string().transform(Number).optional()
});
router.get('/', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { cursor, limit = 20 } = storiesQuerySchema.parse(req.query);
    const userId = req.user.id;
    const following = await index_1.prisma.follow.findMany({
        where: { followerId: userId },
        select: { followingId: true }
    });
    const followingIds = following.map((f) => f.followingId);
    followingIds.push(userId);
    const stories = await index_1.prisma.story.findMany({
        where: {
            authorId: { in: followingIds },
            expiresAt: { gt: new Date() }
        },
        include: {
            author: {
                select: {
                    id: true,
                    username: true,
                    displayName: true,
                    avatar: true,
                    isVerified: true
                }
            },
            views: {
                where: { userId },
                select: { id: true }
            },
            _count: {
                select: { views: true }
            }
        },
        orderBy: { createdAt: 'desc' },
        take: Number(limit) + 1,
        ...(cursor && {
            cursor: { id: cursor },
            skip: 1
        })
    });
    const hasNextPage = stories.length > Number(limit);
    const storiesToReturn = hasNextPage ? stories.slice(0, -1) : stories;
    const nextCursor = hasNextPage ? stories[stories.length - 2].id : null;
    const storiesByAuthor = storiesToReturn.reduce((acc, story) => {
        const authorId = story.author.id;
        if (!acc[authorId]) {
            acc[authorId] = {
                author: story.author,
                stories: [],
                hasUnviewed: false
            };
        }
        const isViewed = story.views.length > 0;
        acc[authorId].stories.push({
            ...story,
            isViewed,
            views: undefined
        });
        if (!isViewed) {
            acc[authorId].hasUnviewed = true;
        }
        return acc;
    }, {});
    res.json({
        storiesByAuthor: Object.values(storiesByAuthor),
        nextCursor,
        hasNextPage
    });
}));
router.get('/user/:username', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { username } = req.params;
    const currentUserId = req.user.id;
    const user = await index_1.prisma.user.findUnique({
        where: { username },
        select: {
            id: true,
            username: true,
            displayName: true,
            avatar: true,
            isVerified: true,
            isPrivate: true
        }
    });
    if (!user) {
        throw (0, errorHandler_1.createError)('User not found', 404);
    }
    if (user.isPrivate && user.id !== currentUserId) {
        const isFollowing = await index_1.prisma.follow.findUnique({
            where: {
                followerId_followingId: {
                    followerId: currentUserId,
                    followingId: user.id
                }
            }
        });
        if (!isFollowing) {
            throw (0, errorHandler_1.createError)('This account is private', 403);
        }
    }
    const stories = await index_1.prisma.story.findMany({
        where: {
            authorId: user.id,
            expiresAt: { gt: new Date() }
        },
        include: {
            views: {
                where: { userId: currentUserId },
                select: { id: true }
            },
            _count: {
                select: { views: true }
            }
        },
        orderBy: { createdAt: 'asc' }
    });
    const storiesWithViewStatus = stories.map((story) => {
        const { views, ...storyWithoutViews } = story;
        return {
            ...storyWithoutViews,
            isViewed: views.length > 0
        };
    });
    res.json({
        author: user,
        stories: storiesWithViewStatus
    });
}));
router.post('/', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { content, mediaUrl, mediaType, filter } = createStorySchema.parse(req.body);
    const userId = req.user.id;
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);
    const story = await index_1.prisma.story.create({
        data: {
            content,
            mediaUrl,
            mediaType,
            filter,
            authorId: userId,
            expiresAt
        },
        include: {
            author: {
                select: {
                    id: true,
                    username: true,
                    displayName: true,
                    avatar: true,
                    isVerified: true
                }
            },
            _count: {
                select: { views: true }
            }
        }
    });
    res.status(201).json({
        message: 'Story created successfully',
        story: {
            ...story,
            isViewed: false
        }
    });
}));
router.post('/:storyId/view', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { storyId } = req.params;
    const userId = req.user.id;
    const story = await index_1.prisma.story.findUnique({
        where: { id: storyId },
        select: {
            id: true,
            authorId: true,
            expiresAt: true
        }
    });
    if (!story) {
        throw (0, errorHandler_1.createError)('Story not found', 404);
    }
    if (story.expiresAt < new Date()) {
        throw (0, errorHandler_1.createError)('Story has expired', 410);
    }
    if (story.authorId === userId) {
        res.json({ message: 'Cannot view own story' });
    }
    else {
        const existingView = await index_1.prisma.storyView.findUnique({
            where: {
                storyId_userId: {
                    storyId,
                    userId
                }
            }
        });
        if (!existingView) {
            await index_1.prisma.storyView.create({
                data: {
                    storyId,
                    userId
                }
            });
            await index_1.prisma.notification.create({
                data: {
                    type: 'STORY_VIEW',
                    title: 'Story View',
                    message: `${req.user.username} viewed your story`,
                    userId: story.authorId,
                    senderId: userId,
                    data: JSON.stringify({ storyId })
                }
            });
        }
        res.json({ message: 'Story viewed' });
    }
}));
router.get('/:storyId/views', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { storyId } = req.params;
    const userId = req.user.id;
    const story = await index_1.prisma.story.findUnique({
        where: { id: storyId },
        select: { authorId: true }
    });
    if (!story) {
        throw (0, errorHandler_1.createError)('Story not found', 404);
    }
    if (story.authorId !== userId) {
        throw (0, errorHandler_1.createError)('Not authorized to view story analytics', 403);
    }
    const views = await index_1.prisma.storyView.findMany({
        where: { storyId },
        include: {
            user: {
                select: {
                    id: true,
                    username: true,
                    displayName: true,
                    avatar: true,
                    isVerified: true
                }
            }
        },
        orderBy: { viewedAt: 'desc' }
    });
    res.json({ views });
}));
router.delete('/:storyId', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { storyId } = req.params;
    const userId = req.user.id;
    const story = await index_1.prisma.story.findUnique({
        where: { id: storyId },
        select: { authorId: true }
    });
    if (!story) {
        throw (0, errorHandler_1.createError)('Story not found', 404);
    }
    if (story.authorId !== userId) {
        throw (0, errorHandler_1.createError)('Not authorized to delete this story', 403);
    }
    await index_1.prisma.story.delete({
        where: { id: storyId }
    });
    res.json({ message: 'Story deleted successfully' });
}));
router.get('/my-stories', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user.id;
    const stories = await index_1.prisma.story.findMany({
        where: {
            authorId: userId,
            expiresAt: { gt: new Date() }
        },
        include: {
            _count: {
                select: { views: true }
            }
        },
        orderBy: { createdAt: 'desc' }
    });
    res.json({ stories });
}));
router.delete('/cleanup/expired', (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const deletedStories = await index_1.prisma.story.deleteMany({
        where: {
            expiresAt: { lt: new Date() }
        }
    });
    res.json({
        message: 'Expired stories cleaned up',
        deletedCount: deletedStories.count
    });
}));
exports.default = router;
//# sourceMappingURL=stories.js.map