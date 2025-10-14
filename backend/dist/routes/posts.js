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
const createPostSchema = zod_1.z.object({
    content: zod_1.z.string().min(1, 'Post content is required').max(2000, 'Post content too long'),
    images: zod_1.z.array(zod_1.z.string().url()).max(4, 'Maximum 4 images allowed').optional()
});
const createCommentSchema = zod_1.z.object({
    content: zod_1.z.string().min(1, 'Comment content is required').max(500, 'Comment too long')
});
const feedQuerySchema = zod_1.z.object({
    cursor: zod_1.z.string().optional(),
    limit: zod_1.z.string().transform(Number).optional()
});
router.get('/feed', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { cursor, limit = 10 } = feedQuerySchema.parse(req.query);
    const userId = req.user.id;
    const following = await index_1.prisma.follow.findMany({
        where: { followerId: userId },
        select: { followingId: true }
    });
    const followingIds = following.map((f) => f.followingId);
    followingIds.push(userId);
    const posts = await index_1.prisma.post.findMany({
        where: {
            authorId: { in: followingIds }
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
            likes: {
                where: { userId },
                select: { id: true }
            },
            _count: {
                select: {
                    likes: true,
                    comments: true
                }
            }
        },
        orderBy: { createdAt: 'desc' },
        take: Number(limit) + 1,
        ...(cursor && {
            cursor: { id: cursor },
            skip: 1
        })
    });
    const hasNextPage = posts.length > Number(limit);
    const postsToReturn = hasNextPage ? posts.slice(0, -1) : posts;
    const nextCursor = hasNextPage ? posts[posts.length - 2].id : null;
    const postsWithLikeStatus = postsToReturn.map((post) => ({
        ...post,
        images: JSON.parse(post.images || '[]'),
        isLiked: post.likes.length > 0,
        likes: undefined
    }));
    res.json({
        posts: postsWithLikeStatus,
        nextCursor,
        hasNextPage
    });
}));
router.get('/user/:username', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { username } = req.params;
    const { cursor, limit = 10 } = feedQuerySchema.parse(req.query);
    const currentUserId = req.user.id;
    const user = await index_1.prisma.user.findUnique({
        where: { username },
        select: { id: true, isPrivate: true }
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
    const posts = await index_1.prisma.post.findMany({
        where: { authorId: user.id },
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
            likes: {
                where: { userId: currentUserId },
                select: { id: true }
            },
            _count: {
                select: {
                    likes: true,
                    comments: true
                }
            }
        },
        orderBy: { createdAt: 'desc' },
        take: Number(limit) + 1,
        ...(cursor && {
            cursor: { id: cursor },
            skip: 1
        })
    });
    const hasNextPage = posts.length > Number(limit);
    const postsToReturn = hasNextPage ? posts.slice(0, -1) : posts;
    const nextCursor = hasNextPage ? posts[posts.length - 2].id : null;
    const postsWithLikeStatus = postsToReturn.map((post) => ({
        ...post,
        images: JSON.parse(post.images || '[]'),
        isLiked: post.likes.length > 0,
        likes: undefined
    }));
    res.json({
        posts: postsWithLikeStatus,
        nextCursor,
        hasNextPage
    });
}));
router.post('/', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { content, images = [] } = createPostSchema.parse(req.body);
    const userId = req.user.id;
    const post = await index_1.prisma.post.create({
        data: {
            content,
            images: JSON.stringify(images),
            authorId: userId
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
                select: {
                    likes: true,
                    comments: true
                }
            }
        }
    });
    res.status(201).json({
        message: 'Post created successfully',
        post: {
            ...post,
            isLiked: false
        }
    });
}));
router.get('/:postId', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { postId } = req.params;
    const userId = req.user.id;
    const post = await index_1.prisma.post.findUnique({
        where: { id: postId },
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
            likes: {
                where: { userId },
                select: { id: true }
            },
            _count: {
                select: {
                    likes: true,
                    comments: true
                }
            }
        }
    });
    if (!post) {
        throw (0, errorHandler_1.createError)('Post not found', 404);
    }
    res.json({
        post: {
            ...post,
            images: JSON.parse(post.images || '[]'),
            isLiked: post.likes.length > 0,
            likes: undefined
        }
    });
}));
router.post('/:postId/like', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { postId } = req.params;
    const userId = req.user.id;
    const post = await index_1.prisma.post.findUnique({
        where: { id: postId },
        select: { id: true, authorId: true }
    });
    if (!post) {
        throw (0, errorHandler_1.createError)('Post not found', 404);
    }
    const existingLike = await index_1.prisma.like.findUnique({
        where: {
            postId_userId: {
                postId,
                userId
            }
        }
    });
    if (existingLike) {
        await index_1.prisma.like.delete({
            where: { id: existingLike.id }
        });
        res.json({ message: 'Post unliked', isLiked: false });
    }
    else {
        await index_1.prisma.like.create({
            data: {
                postId,
                userId
            }
        });
        if (post.authorId !== userId) {
            await index_1.prisma.notification.create({
                data: {
                    type: 'LIKE',
                    title: 'Post Liked',
                    message: `${req.user.username} liked your post`,
                    userId: post.authorId,
                    senderId: userId,
                    data: JSON.stringify({ postId })
                }
            });
        }
        res.json({ message: 'Post liked', isLiked: true });
    }
}));
router.get('/:postId/comments', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { postId } = req.params;
    const { cursor, limit = 20 } = feedQuerySchema.parse(req.query);
    const comments = await index_1.prisma.comment.findMany({
        where: { postId },
        include: {
            author: {
                select: {
                    id: true,
                    username: true,
                    displayName: true,
                    avatar: true,
                    isVerified: true
                }
            }
        },
        orderBy: { createdAt: 'desc' },
        take: Number(limit) + 1,
        ...(cursor && {
            cursor: { id: cursor },
            skip: 1
        })
    });
    const hasNextPage = comments.length > Number(limit);
    const commentsToReturn = hasNextPage ? comments.slice(0, -1) : comments;
    const nextCursor = hasNextPage ? comments[comments.length - 2].id : null;
    res.json({
        comments: commentsToReturn,
        nextCursor,
        hasNextPage
    });
}));
router.post('/:postId/comments', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { postId } = req.params;
    const { content } = createCommentSchema.parse(req.body);
    const userId = req.user.id;
    const post = await index_1.prisma.post.findUnique({
        where: { id: postId },
        select: { id: true, authorId: true }
    });
    if (!post) {
        throw (0, errorHandler_1.createError)('Post not found', 404);
    }
    const comment = await index_1.prisma.comment.create({
        data: {
            content,
            postId,
            authorId: userId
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
            }
        }
    });
    if (post.authorId !== userId) {
        await index_1.prisma.notification.create({
            data: {
                type: 'COMMENT',
                title: 'New Comment',
                message: `${req.user.username} commented on your post`,
                userId: post.authorId,
                senderId: userId,
                data: JSON.stringify({ postId, commentId: comment.id })
            }
        });
    }
    res.status(201).json({
        message: 'Comment created successfully',
        comment
    });
}));
router.delete('/:postId', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { postId } = req.params;
    const userId = req.user.id;
    const post = await index_1.prisma.post.findUnique({
        where: { id: postId },
        select: { id: true, authorId: true }
    });
    if (!post) {
        throw (0, errorHandler_1.createError)('Post not found', 404);
    }
    if (post.authorId !== userId) {
        throw (0, errorHandler_1.createError)('Not authorized to delete this post', 403);
    }
    await index_1.prisma.post.delete({
        where: { id: postId }
    });
    res.json({ message: 'Post deleted successfully' });
}));
router.delete('/:postId/comments/:commentId', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { commentId } = req.params;
    const userId = req.user.id;
    const comment = await index_1.prisma.comment.findUnique({
        where: { id: commentId },
        select: { id: true, authorId: true }
    });
    if (!comment) {
        throw (0, errorHandler_1.createError)('Comment not found', 404);
    }
    if (comment.authorId !== userId) {
        throw (0, errorHandler_1.createError)('Not authorized to delete this comment', 403);
    }
    await index_1.prisma.comment.delete({
        where: { id: commentId }
    });
    res.json({ message: 'Comment deleted successfully' });
}));
exports.default = router;
//# sourceMappingURL=posts.js.map