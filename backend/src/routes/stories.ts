import express, { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../index';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../middleware/auth';

const router = express.Router();

// Validation schemas
const createStorySchema = z.object({
  content: z.string().optional(),
  mediaUrl: z.string().url('Invalid media URL'),
  mediaType: z.enum(['image', 'video'], { message: 'Media type is required' }),
  filter: z.string().optional()
});

const storiesQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.string().transform(Number).optional()
});

// Get stories feed (from followed users)
router.get('/', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { cursor, limit = 20 } = storiesQuerySchema.parse(req.query);
  const userId = req.user!.id;

  // Get users that current user follows
  const following = await prisma.follow.findMany({
    where: { followerId: userId },
    select: { followingId: true }
  });

  const followingIds = following.map((f: any) => f.followingId);
  followingIds.push(userId); // Include own stories

  // Get active stories (not expired)
  const stories = await prisma.story.findMany({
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

  // Group stories by author
  const storiesByAuthor = storiesToReturn.reduce((acc: any, story: any) => {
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
  }, {} as any);

  res.json({
    storiesByAuthor: Object.values(storiesByAuthor),
    nextCursor,
    hasNextPage
  });
}));

// Get stories by user
router.get('/user/:username', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { username } = req.params;
  const currentUserId = req.user!.id;

  // Find user
  const user = await prisma.user.findUnique({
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

  const stories = await prisma.story.findMany({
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

  const storiesWithViewStatus = stories.map((story: any) => {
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

// Create story
router.post('/', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { content, mediaUrl, mediaType, filter } = createStorySchema.parse(req.body);
  const userId = req.user!.id;

  // Set expiration to 24 hours from now
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + 24);

  const story = await prisma.story.create({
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

// View story
router.post('/:storyId/view', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { storyId } = req.params;
  const userId = req.user!.id;

  // Check if story exists and is not expired
  const story = await prisma.story.findUnique({
    where: { id: storyId },
    select: { 
      id: true, 
      authorId: true, 
      expiresAt: true 
    }
  });

  if (!story) {
    throw createError('Story not found', 404);
  }

  if (story.expiresAt < new Date()) {
    throw createError('Story has expired', 410);
  }

  // Don't create view for own story
  if (story.authorId === userId) {
    res.json({ message: 'Cannot view own story' });
  } else {
    // Check if already viewed
    const existingView = await prisma.storyView.findUnique({
      where: {
        storyId_userId: {
          storyId,
          userId
        }
      }
    });

    if (!existingView) {
      // Create view record
      await prisma.storyView.create({
        data: {
          storyId,
          userId
        }
      });

      // Create notification for story author
      await prisma.notification.create({
        data: {
          type: 'STORY_VIEW',
          title: 'Story View',
          message: `${req.user!.username} viewed your story`,
          userId: story.authorId,
          senderId: userId,
          data: JSON.stringify({ storyId })
        }
      });
    }

    res.json({ message: 'Story viewed' });
  }
}));

// Get story views (for story author)
router.get('/:storyId/views', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { storyId } = req.params;
  const userId = req.user!.id;

  // Check if story exists and user is the author
  const story = await prisma.story.findUnique({
    where: { id: storyId },
    select: { authorId: true }
  });

  if (!story) {
    throw createError('Story not found', 404);
  }

  if (story.authorId !== userId) {
    throw createError('Not authorized to view story analytics', 403);
  }

  const views = await prisma.storyView.findMany({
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

// Delete story
router.delete('/:storyId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { storyId } = req.params;
  const userId = req.user!.id;

  const story = await prisma.story.findUnique({
    where: { id: storyId },
    select: { authorId: true }
  });

  if (!story) {
    throw createError('Story not found', 404);
  }

  if (story.authorId !== userId) {
    throw createError('Not authorized to delete this story', 403);
  }

  await prisma.story.delete({
    where: { id: storyId }
  });

  res.json({ message: 'Story deleted successfully' });
}));

// Get my stories
router.get('/my-stories', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;

  const stories = await prisma.story.findMany({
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

// Clean up expired stories (this would typically be run as a cron job)
router.delete('/cleanup/expired', asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  // This endpoint would typically be protected and only accessible by admin or cron job
  const deletedStories = await prisma.story.deleteMany({
    where: {
      expiresAt: { lt: new Date() }
    }
  });

  res.json({
    message: 'Expired stories cleaned up',
    deletedCount: deletedStories.count
  });
}));

export default router;