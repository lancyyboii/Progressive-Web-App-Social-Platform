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
const notificationsQuerySchema = zod_1.z.object({
    cursor: zod_1.z.string().optional(),
    limit: zod_1.z.string().transform(Number).optional(),
    unreadOnly: zod_1.z.string().transform(Boolean).optional()
});
router.get('/', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { cursor, limit = 20, unreadOnly = false } = notificationsQuerySchema.parse(req.query);
    const userId = req.user.id;
    const notifications = await index_1.prisma.notification.findMany({
        where: {
            userId,
            ...(unreadOnly && { isRead: false })
        },
        include: {
            sender: {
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
    const hasNextPage = notifications.length > Number(limit);
    const notificationsToReturn = hasNextPage ? notifications.slice(0, -1) : notifications;
    const nextCursor = hasNextPage ? notifications[notifications.length - 2].id : null;
    const unreadCount = await index_1.prisma.notification.count({
        where: {
            userId,
            isRead: false
        }
    });
    res.json({
        notifications: notificationsToReturn,
        nextCursor,
        hasNextPage,
        unreadCount
    });
}));
router.put('/:notificationId/read', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { notificationId } = req.params;
    const userId = req.user.id;
    const notification = await index_1.prisma.notification.findUnique({
        where: { id: notificationId },
        select: { userId: true }
    });
    if (!notification) {
        throw (0, errorHandler_1.createError)('Notification not found', 404);
    }
    if (notification.userId !== userId) {
        throw (0, errorHandler_1.createError)('Not authorized', 403);
    }
    await index_1.prisma.notification.update({
        where: { id: notificationId },
        data: {
            isRead: true
        }
    });
    res.json({ message: 'Notification marked as read' });
}));
router.put('/read-all', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user.id;
    await index_1.prisma.notification.updateMany({
        where: {
            userId,
            isRead: false
        },
        data: { isRead: true }
    });
    res.json({ message: 'All notifications marked as read' });
}));
router.delete('/:notificationId', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { notificationId } = req.params;
    const userId = req.user.id;
    const notification = await index_1.prisma.notification.findUnique({
        where: { id: notificationId },
        select: { userId: true }
    });
    if (!notification) {
        throw (0, errorHandler_1.createError)('Notification not found', 404);
    }
    if (notification.userId !== userId) {
        throw (0, errorHandler_1.createError)('Not authorized', 403);
    }
    await index_1.prisma.notification.delete({
        where: { id: notificationId }
    });
    res.json({ message: 'Notification deleted' });
}));
router.delete('/', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user.id;
    await index_1.prisma.notification.deleteMany({
        where: { userId }
    });
    res.json({ message: 'All notifications deleted' });
}));
router.get('/settings', (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    res.json({
        settings: {
            likes: true,
            comments: true,
            follows: true,
            messages: true,
            calls: true,
            stories: true,
            pushNotifications: true,
            emailNotifications: false
        }
    });
}));
router.put('/settings', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const settingsSchema = zod_1.z.object({
        likes: zod_1.z.boolean().optional(),
        comments: zod_1.z.boolean().optional(),
        follows: zod_1.z.boolean().optional(),
        messages: zod_1.z.boolean().optional(),
        calls: zod_1.z.boolean().optional(),
        stories: zod_1.z.boolean().optional(),
        pushNotifications: zod_1.z.boolean().optional(),
        emailNotifications: zod_1.z.boolean().optional()
    });
    const settings = settingsSchema.parse(req.body);
    res.json({
        message: 'Notification settings updated',
        settings
    });
}));
exports.default = router;
//# sourceMappingURL=notifications.js.map