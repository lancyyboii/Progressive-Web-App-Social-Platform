"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendPushNotification = sendPushNotification;
exports.sendPushNotificationToUsers = sendPushNotificationToUsers;
const express_1 = __importDefault(require("express"));
const web_push_1 = __importDefault(require("web-push"));
const zod_1 = require("zod");
const index_1 = require("../index");
const errorHandler_1 = require("../middleware/errorHandler");
const router = express_1.default.Router();
web_push_1.default.setVapidDetails('mailto:' + process.env.VAPID_EMAIL, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
const subscriptionSchema = zod_1.z.object({
    endpoint: zod_1.z.string().url('Invalid endpoint URL'),
    keys: zod_1.z.object({
        p256dh: zod_1.z.string().min(1, 'p256dh key is required'),
        auth: zod_1.z.string().min(1, 'auth key is required')
    })
});
const sendNotificationSchema = zod_1.z.object({
    title: zod_1.z.string().min(1, 'Title is required'),
    body: zod_1.z.string().min(1, 'Body is required'),
    icon: zod_1.z.string().url().optional(),
    badge: zod_1.z.string().url().optional(),
    image: zod_1.z.string().url().optional(),
    tag: zod_1.z.string().optional(),
    data: zod_1.z.record(zod_1.z.string(), zod_1.z.any()).optional(),
    actions: zod_1.z.array(zod_1.z.object({
        action: zod_1.z.string(),
        title: zod_1.z.string(),
        icon: zod_1.z.string().url().optional()
    })).optional(),
    requireInteraction: zod_1.z.boolean().optional(),
    silent: zod_1.z.boolean().optional()
});
router.post('/subscribe', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const subscription = subscriptionSchema.parse(req.body);
    const userId = req.user.id;
    const existingSubscription = await index_1.prisma.pushSubscription.findUnique({
        where: {
            userId_endpoint: {
                userId,
                endpoint: subscription.endpoint
            }
        }
    });
    if (existingSubscription) {
        await index_1.prisma.pushSubscription.update({
            where: { id: existingSubscription.id },
            data: {
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth
            }
        });
    }
    else {
        await index_1.prisma.pushSubscription.create({
            data: {
                userId,
                endpoint: subscription.endpoint,
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth
            }
        });
    }
    res.json({ message: 'Push subscription saved successfully' });
}));
router.delete('/unsubscribe', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { endpoint } = req.body;
    const userId = req.user.id;
    if (!endpoint) {
        throw (0, errorHandler_1.createError)('Endpoint is required', 400);
    }
    await index_1.prisma.pushSubscription.deleteMany({
        where: {
            userId,
            endpoint
        }
    });
    res.json({ message: 'Push subscription removed successfully' });
}));
router.get('/subscriptions', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user.id;
    const subscriptions = await index_1.prisma.pushSubscription.findMany({
        where: { userId },
        select: {
            id: true,
            endpoint: true,
            createdAt: true
        }
    });
    res.json({ subscriptions });
}));
router.post('/test', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const notification = sendNotificationSchema.parse(req.body);
    const userId = req.user.id;
    const subscriptions = await index_1.prisma.pushSubscription.findMany({
        where: { userId }
    });
    if (subscriptions.length === 0) {
        throw (0, errorHandler_1.createError)('No push subscriptions found', 404);
    }
    const results = [];
    for (const subscription of subscriptions) {
        try {
            const pushSubscription = {
                endpoint: subscription.endpoint,
                keys: {
                    p256dh: subscription.p256dh,
                    auth: subscription.auth
                }
            };
            await web_push_1.default.sendNotification(pushSubscription, JSON.stringify(notification));
            results.push({
                endpoint: subscription.endpoint,
                success: true
            });
        }
        catch (error) {
            results.push({
                endpoint: subscription.endpoint,
                success: false,
                error: error.message
            });
            if (error.statusCode === 410 || error.statusCode === 404) {
                await index_1.prisma.pushSubscription.delete({
                    where: { id: subscription.id }
                });
            }
        }
    }
    res.json({
        message: 'Test notifications sent',
        results
    });
}));
async function sendPushNotification(userId, notification) {
    try {
        const subscriptions = await index_1.prisma.pushSubscription.findMany({
            where: { userId }
        });
        const results = [];
        for (const subscription of subscriptions) {
            try {
                const pushSubscription = {
                    endpoint: subscription.endpoint,
                    keys: {
                        p256dh: subscription.p256dh,
                        auth: subscription.auth
                    }
                };
                const cleanNotification = Object.fromEntries(Object.entries(notification).filter(([_, value]) => value !== undefined));
                await web_push_1.default.sendNotification(pushSubscription, JSON.stringify(cleanNotification));
                results.push({
                    endpoint: subscription.endpoint,
                    success: true
                });
            }
            catch (error) {
                results.push({
                    endpoint: subscription.endpoint,
                    success: false,
                    error: error.message
                });
                if (error.statusCode === 410 || error.statusCode === 404) {
                    await index_1.prisma.pushSubscription.delete({
                        where: { id: subscription.id }
                    });
                }
            }
        }
        return results;
    }
    catch (error) {
        console.error('Error sending push notification:', error);
        return [];
    }
}
async function sendPushNotificationToUsers(userIds, notification) {
    const allResults = [];
    for (const userId of userIds) {
        const results = await sendPushNotification(userId, notification);
        allResults.push({ userId, results });
    }
    return allResults;
}
router.get('/vapid-public-key', (_req, res) => {
    res.json({
        publicKey: process.env.VAPID_PUBLIC_KEY
    });
});
router.post('/notify-followers', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const notification = sendNotificationSchema.parse(req.body);
    const userId = req.user.id;
    const followers = await index_1.prisma.follow.findMany({
        where: { followingId: userId },
        select: { followerId: true }
    });
    if (followers.length === 0) {
        res.json({
            message: 'No followers to notify',
            results: []
        });
    }
    else {
        const followerIds = followers.map((f) => f.followerId);
        const results = await sendPushNotificationToUsers(followerIds, notification);
        res.json({
            message: 'Notifications sent to followers',
            followerCount: followers.length,
            results
        });
    }
}));
router.delete('/cleanup', (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const subscriptions = await index_1.prisma.pushSubscription.findMany();
    let removedCount = 0;
    for (const subscription of subscriptions) {
        try {
            const pushSubscription = {
                endpoint: subscription.endpoint,
                keys: {
                    p256dh: subscription.p256dh,
                    auth: subscription.auth
                }
            };
            await web_push_1.default.sendNotification(pushSubscription, JSON.stringify({
                title: 'Test',
                body: 'Subscription validation',
                silent: true
            }));
        }
        catch (error) {
            if (error.statusCode === 410 || error.statusCode === 404) {
                await index_1.prisma.pushSubscription.delete({
                    where: { id: subscription.id }
                });
                removedCount++;
            }
        }
    }
    res.json({
        message: 'Invalid subscriptions cleaned up',
        removedCount
    });
}));
router.get('/stats', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user.id;
    const subscriptionCount = await index_1.prisma.pushSubscription.count({
        where: { userId }
    });
    const totalSubscriptions = await index_1.prisma.pushSubscription.count();
    res.json({
        userSubscriptions: subscriptionCount,
        totalSubscriptions,
        vapidConfigured: !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
    });
}));
exports.default = router;
//# sourceMappingURL=push.js.map