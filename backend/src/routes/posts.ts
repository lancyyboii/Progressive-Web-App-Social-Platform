import express, { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../index';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../middleware/auth';

const router = express.Router();

// Validation schemas
const createPostSchema = z.object({
  content: z.string().min(1, 'Post content is required').max(2000, 'Post content too long'),
  images: z.array(z.string().url()).max(4, 'Maximum 4 images allowed').optional()
});

const createCommentSchema = z.object({
  content: z.string().min(1, 'Comment content is required').max(500, 'Comment too long')
});

const feedQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.string().transform(Number).optional()
});

// Get feed (posts from followed users + own posts)
router.get('/feed', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { cursor, limit = 10 } = feedQuerySchema.parse(req.query);
  const userId = req.user!.id;

  // Get users that current user follows
  const following = await prisma.follow.findMany({
    where: { followerId: userId },
    select: { followingId: true }
  });

  const followingIds = following.map((f: any) => f.followingId);
  followingIds.push(userId); // Include own posts

  const posts = await prisma.post.findMany({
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

  const postsWithLikeStatus = postsToReturn.map((post: any) => ({
    ...post,
    images: JSON.parse(post.images || '[]'),
    isLiked: post.likes.length > 0,
    likes: undefined as undefined
  }));

  res.json({
    posts: postsWithLikeStatus,
    nextCursor,
    hasNextPage
  });
}));

// Get posts by user
router.get('/user/:username', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { username } = req.params;
  const { cursor, limit = 10 } = feedQuerySchema.parse(req.query);
  const currentUserId = req.user!.id;

  // Find user
  const user = await prisma.user.findUnique({
    where: { username },
    select: { id: true, isPrivate: true }
  });

  if (!user) {
    throw createError('User not found', 404);
  }

  // Check if user is private and current user is not following
  if (user.isPrivate && user.id !== currentUserId) {
    const isFollowing = await prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: currentUserId,
          followingId: user.id
        }
      }
    });

    if (!isFollowing) {
      throw createError('This account is private', 403);
    }
  }

  const posts = await prisma.post.findMany({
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

  const postsWithLikeStatus = postsToReturn.map((post: any) => ({
    ...post,
    images: JSON.parse(post.images || '[]'),
    isLiked: post.likes.length > 0,
    likes: undefined as undefined
  }));

  res.json({
    posts: postsWithLikeStatus,
    nextCursor,
    hasNextPage
  });
}));

// Create post
router.post('/', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { content, images = [] } = createPostSchema.parse(req.body);
  const userId = req.user!.id;

  const post = await prisma.post.create({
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

// Get single post
router.get('/:postId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { postId } = req.params;
  const userId = req.user!.id;

  const post = await prisma.post.findUnique({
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
    throw createError('Post not found', 404);
  }

  res.json({
    post: {
      ...post,
      images: JSON.parse(post.images || '[]'),
      isLiked: post.likes.length > 0,
      likes: undefined as undefined
    }
  });
}));

// Like/Unlike post
router.post('/:postId/like', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { postId } = req.params;
  const userId = req.user!.id;

  // Check if post exists
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true }
  });

  if (!post) {
    throw createError('Post not found', 404);
  }

  // Check if already liked
  const existingLike = await prisma.like.findUnique({
    where: {
      postId_userId: {
        postId,
        userId
      }
    }
  });

  if (existingLike) {
    // Unlike
    await prisma.like.delete({
      where: { id: existingLike.id }
    });

    res.json({ message: 'Post unliked', isLiked: false });
  } else {
    // Like
    await prisma.like.create({
      data: {
        postId,
        userId
      }
    });

    // Create notification if not own post
    if (post.authorId !== userId) {
      await prisma.notification.create({
        data: {
          type: 'LIKE',
          title: 'Post Liked',
          message: `${req.user!.username} liked your post`,
          userId: post.authorId,
          senderId: userId,
          data: JSON.stringify({ postId })
        }
      });
    }

    res.json({ message: 'Post liked', isLiked: true });
  }
}));

// Get post comments
router.get('/:postId/comments', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { postId } = req.params;
  const { cursor, limit = 20 } = feedQuerySchema.parse(req.query);

  const comments = await prisma.comment.findMany({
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

// Create comment
router.post('/:postId/comments', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { postId } = req.params;
  const { content } = createCommentSchema.parse(req.body);
  const userId = req.user!.id;

  // Check if post exists
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true }
  });

  if (!post) {
    throw createError('Post not found', 404);
  }

  const comment = await prisma.comment.create({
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

  // Create notification if not own post
  if (post.authorId !== userId) {
    await prisma.notification.create({
      data: {
        type: 'COMMENT',
        title: 'New Comment',
        message: `${req.user!.username} commented on your post`,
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

// Delete post
router.delete('/:postId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { postId } = req.params;
  const userId = req.user!.id;

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true }
  });

  if (!post) {
    throw createError('Post not found', 404);
  }

  if (post.authorId !== userId) {
    throw createError('Not authorized to delete this post', 403);
  }

  await prisma.post.delete({
    where: { id: postId }
  });

  res.json({ message: 'Post deleted successfully' });
}));

// Delete comment
router.delete('/:postId/comments/:commentId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { commentId } = req.params;
  const userId = req.user!.id;

  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { id: true, authorId: true }
  });

  if (!comment) {
    throw createError('Comment not found', 404);
  }

  if (comment.authorId !== userId) {
    throw createError('Not authorized to delete this comment', 403);
  }

  await prisma.comment.delete({
    where: { id: commentId }
  });

  res.json({ message: 'Comment deleted successfully' });
}));

export default router;