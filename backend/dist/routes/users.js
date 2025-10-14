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
const updateProfileSchema = zod_1.z.object({
    displayName: zod_1.z.string().min(1).max(50).optional(),
    bio: zod_1.z.string().max(160).optional(),
    avatar: zod_1.z.string().url().optional(),
    coverImage: zod_1.z.string().url().optional(),
    isPrivate: zod_1.z.boolean().optional(),
    allowMessages: zod_1.z.boolean().optional(),
    showOnline: zod_1.z.boolean().optional()
});
const searchSchema = zod_1.z.object({
    q: zod_1.z.string().min(1, 'Search query is required'),
    limit: zod_1.z.string().transform(Number).optional()
});
router.get('/:username', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { username } = req.params;
    const currentUserId = req.user.id;
    const user = await index_1.prisma.user.findUnique({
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
        throw (0, errorHandler_1.createError)('User not found', 404);
    }
    const isFollowing = user.followers.length > 0;
    const isOwnProfile = user.id === currentUserId;
    const { followers, ...userProfile } = user;
    res.json({
        user: {
            ...userProfile,
            isFollowing,
            isOwnProfile
        }
    });
}));
router.put('/profile', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user.id;
    const updateData = updateProfileSchema.parse(req.body);
    const updatedUser = await index_1.prisma.user.update({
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
router.get('/', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { q, limit = 20 } = searchSchema.parse(req.query);
    const currentUserId = req.user.id;
    const users = await index_1.prisma.user.findMany({
        where: {
            AND: [
                { id: { not: currentUserId } },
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
    const usersWithFollowStatus = users.map((user) => {
        const { followers, ...userWithoutFollowers } = user;
        return {
            ...userWithoutFollowers,
            isFollowing: followers.length > 0
        };
    });
    res.json({ users: usersWithFollowStatus });
}));
router.post('/:userId/follow', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { userId } = req.params;
    const followerId = req.user.id;
    if (userId === followerId) {
        throw (0, errorHandler_1.createError)('Cannot follow yourself', 400);
    }
    const userToFollow = await index_1.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, username: true, displayName: true }
    });
    if (!userToFollow) {
        throw (0, errorHandler_1.createError)('User not found', 404);
    }
    const existingFollow = await index_1.prisma.follow.findUnique({
        where: {
            followerId_followingId: {
                followerId,
                followingId: userId
            }
        }
    });
    if (existingFollow) {
        throw (0, errorHandler_1.createError)('Already following this user', 409);
    }
    await index_1.prisma.follow.create({
        data: {
            followerId,
            followingId: userId
        }
    });
    await index_1.prisma.notification.create({
        data: {
            type: 'FOLLOW',
            title: 'New Follower',
            message: `${req.user.username} started following you`,
            userId,
            senderId: followerId
        }
    });
    res.json({
        message: `Now following ${userToFollow.displayName || userToFollow.username}`
    });
}));
router.delete('/:userId/follow', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { userId } = req.params;
    const followerId = req.user.id;
    const follow = await index_1.prisma.follow.findUnique({
        where: {
            followerId_followingId: {
                followerId,
                followingId: userId
            }
        }
    });
    if (!follow) {
        throw (0, errorHandler_1.createError)('Not following this user', 404);
    }
    await index_1.prisma.follow.delete({
        where: { id: follow.id }
    });
    res.json({ message: 'Unfollowed successfully' });
}));
router.get('/:userId/followers', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { userId } = req.params;
    const currentUserId = req.user.id;
    const followers = await index_1.prisma.follow.findMany({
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
    const followersWithStatus = followers.map(({ follower }) => {
        const { followers: followersList, ...followerWithoutFollowers } = follower;
        return {
            ...followerWithoutFollowers,
            isFollowing: followersList.length > 0
        };
    });
    res.json({ followers: followersWithStatus });
}));
router.get('/:userId/following', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { userId } = req.params;
    const currentUserId = req.user.id;
    const following = await index_1.prisma.follow.findMany({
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
    const followingWithStatus = following.map(({ following: user }) => {
        const { followers: followersList, ...userWithoutFollowers } = user;
        return {
            ...userWithoutFollowers,
            isFollowing: followersList.length > 0
        };
    });
    res.json({ following: followingWithStatus });
}));
router.get('/suggestions/discover', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const currentUserId = req.user.id;
    const suggestions = await index_1.prisma.user.findMany({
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
exports.default = router;
//# sourceMappingURL=users.js.map