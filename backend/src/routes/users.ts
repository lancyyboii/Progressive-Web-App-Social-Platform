import express, { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../index';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../middleware/auth';

const router = express.Router();

// Validation schemas
const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(50).optional(),
  bio: z.string().max(160).optional(),
  avatar: z.string().url().optional(),
  coverImage: z.string().url().optional(),
  isPrivate: z.boolean().optional(),
  allowMessages: z.boolean().optional(),
  showOnline: z.boolean().optional()
});

const searchSchema = z.object({
  q: z.string().min(1, 'Search query is required'),
  limit: z.string().transform(Number).optional()
});

// Get user profile
router.get('/:username', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { username } = req.params;
  const currentUserId = req.user!.id;

  const user = await prisma.user.findUnique({
    where: { username },
    select: {
      id: true,
      email: false,
      username: true,
      displayName: true,
      bio: true,
      avatar: true,
      coverImage: true,
      isVerified: true,
      isOnline: true,
      lastSeen: true,
      isPrivate: true,
      createdAt: true,
      _count: {
        select: {
          followers: true,
          following: true,
          posts: true
        }
      },
      followers: {
        where: { followerId: currentUserId },
        select: { id: true }
      }
    }
  });

  if (!user) {
    throw createError('User not found', 404);
  }

  // Check if current user is following this user
  const isFollowing = user.followers.length > 0;
  const isOwnProfile = user.id === currentUserId;

  // Remove followers array from response and add isFollowing flag
  const { followers, ...userProfile } = user;

  res.json({
    user: {
      ...userProfile,
      isFollowing,
      isOwnProfile
    }
  });
}));

// Update profile
router.put('/profile', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const updateData = updateProfileSchema.parse(req.body);

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: updateData,
    select: {
      id: true,
      email: true,
      username: true,
      displayName: true,
      bio: true,
      avatar: true,
      coverImage: true,
      isVerified: true,
      isPrivate: true,
      allowMessages: true,
      showOnline: true,
      createdAt: true
    }
  });

  res.json({
    message: 'Profile updated successfully',
    user: updatedUser
  });
}));

// Search users
router.get('/', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { q, limit = 20 } = searchSchema.parse(req.query);
  const currentUserId = req.user!.id;

  const users = await prisma.user.findMany({
    where: {
      AND: [
        { id: { not: currentUserId } }, // Exclude current user
        {
          OR: [
            { username: { contains: q } },
            { displayName: { contains: q } }
          ]
        }
      ]
    },
    select: {
      id: true,
      username: true,
      displayName: true,
      avatar: true,
      isVerified: true,
      isOnline: true,
      _count: {
        select: {
          followers: true
        }
      },
      followers: {
        where: { followerId: currentUserId },
        select: { id: true }
      }
    },
    take: Number(limit),
    orderBy: [
      { isVerified: 'desc' },
      { createdAt: 'desc' }
    ]
  });

  const usersWithFollowStatus = users.map((user: any) => {
    const { followers, ...userWithoutFollowers } = user;
    return {
      ...userWithoutFollowers,
      isFollowing: followers.length > 0
    };
  });

  res.json({ users: usersWithFollowStatus });
}));

// Follow user
router.post('/:userId/follow', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { userId } = req.params;
  const followerId = req.user!.id;

  if (userId === followerId) {
    throw createError('Cannot follow yourself', 400);
  }

  // Check if user exists
  const userToFollow = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true, displayName: true }
  });

  if (!userToFollow) {
    throw createError('User not found', 404);
  }

  // Check if already following
  const existingFollow = await prisma.follow.findUnique({
    where: {
      followerId_followingId: {
        followerId,
        followingId: userId
      }
    }
  });

  if (existingFollow) {
    throw createError('Already following this user', 409);
  }

  // Create follow relationship
  await prisma.follow.create({
    data: {
      followerId,
      followingId: userId
    }
  });

  // Create notification
  await prisma.notification.create({
    data: {
      type: 'FOLLOW',
      title: 'New Follower',
      message: `${req.user!.username} started following you`,
      userId,
      senderId: followerId
    }
  });

  res.json({
    message: `Now following ${userToFollow.displayName || userToFollow.username}`
  });
}));

// Unfollow user
router.delete('/:userId/follow', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { userId } = req.params;
  const followerId = req.user!.id;

  const follow = await prisma.follow.findUnique({
    where: {
      followerId_followingId: {
        followerId,
        followingId: userId
      }
    }
  });

  if (!follow) {
    throw createError('Not following this user', 404);
  }

  await prisma.follow.delete({
    where: { id: follow.id }
  });

  res.json({ message: 'Unfollowed successfully' });
}));

// Get followers
router.get('/:userId/followers', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { userId } = req.params;
  const currentUserId = req.user!.id;

  const followers = await prisma.follow.findMany({
    where: { followingId: userId },
    select: {
      follower: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatar: true,
          isVerified: true,
          followers: {
            where: { followerId: currentUserId },
            select: { id: true }
          }
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  const followersWithStatus = followers.map(({ follower }: { follower: any }) => {
    const { followers: followersList, ...followerWithoutFollowers } = follower;
    return {
      ...followerWithoutFollowers,
      isFollowing: followersList.length > 0
    };
  });

  res.json({ followers: followersWithStatus });
}));

// Get following
router.get('/:userId/following', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { userId } = req.params;
  const currentUserId = req.user!.id;

  const following = await prisma.follow.findMany({
    where: { followerId: userId },
    select: {
      following: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatar: true,
          isVerified: true,
          followers: {
            where: { followerId: currentUserId },
            select: { id: true }
          }
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  const followingWithStatus = following.map(({ following: user }: { following: any }) => {
    const { followers: followersList, ...userWithoutFollowers } = user;
    return {
      ...userWithoutFollowers,
      isFollowing: followersList.length > 0
    };
  });

  res.json({ following: followingWithStatus });
}));

// Get suggested users
router.get('/suggestions/discover', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const currentUserId = req.user!.id;

  // Get users that current user is not following
  const suggestions = await prisma.user.findMany({
    where: {
      AND: [
        { id: { not: currentUserId } },
        {
          followers: {
            none: { followerId: currentUserId }
          }
        }
      ]
    },
    select: {
      id: true,
      username: true,
      displayName: true,
      avatar: true,
      isVerified: true,
      _count: {
        select: {
          followers: true,
          posts: true
        }
      }
    },
    take: 10,
    orderBy: [
      { isVerified: 'desc' },
      { createdAt: 'desc' }
    ]
  });

  res.json({ suggestions });
}));

export default router;