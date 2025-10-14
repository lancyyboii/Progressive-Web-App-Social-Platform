import express, { Response } from 'express';
import webpush from 'web-push';
import { z } from 'zod';
import { prisma } from '../index';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../middleware/auth';

const router = express.Router();

// Configure web-push with VAPID keys
webpush.setVapidDetails(
  'mailto:' + process.env.VAPID_EMAIL,
  process.env.VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

// Validation schemas
const subscriptionSchema = z.object({
  endpoint: z.string().url('Invalid endpoint URL'),
  keys: z.object({
    p256dh: z.string().min(1, 'p256dh key is required'),
    auth: z.string().min(1, 'auth key is required')
  })
});

const sendNotificationSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  body: z.string().min(1, 'Body is required'),
  icon: z.string().url().optional(),
  badge: z.string().url().optional(),
  image: z.string().url().optional(),
  tag: z.string().optional(),
  data: z.record(z.string(), z.any()).optional(),
  actions: z.array(z.object({
    action: z.string(),
    title: z.string(),
    icon: z.string().url().optional()
  })).optional(),
  requireInteraction: z.boolean().optional(),
  silent: z.boolean().optional()
});

// Subscribe to push notifications
router.post('/subscribe', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const subscription = subscriptionSchema.parse(req.body);
  const userId = req.user!.id;

  // Check if subscription already exists
  const existingSubscription = await prisma.pushSubscription.findUnique({
    where: {
      userId_endpoint: {
        userId,
        endpoint: subscription.endpoint
      }
    }
  });

  if (existingSubscription) {
    // Update existing subscription
    await prisma.pushSubscription.update({
      where: { id: existingSubscription.id },
      data: {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth
      }
    });
  } else {
    // Create new subscription
    await prisma.pushSubscription.create({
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

// Unsubscribe from push notifications
router.delete('/unsubscribe', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { endpoint } = req.body;
  const userId = req.user!.id;

  if (!endpoint) {
    throw createError('Endpoint is required', 400);
  }

  await prisma.pushSubscription.deleteMany({
    where: {
      userId,
      endpoint
    }
  });

  res.json({ message: 'Push subscription removed successfully' });
}));

// Get user's push subscriptions
router.get('/subscriptions', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
    select: {
      id: true,
      endpoint: true,
      createdAt: true
    }
  });

  res.json({ subscriptions });
}));

// Send test notification
router.post('/test', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const notification = sendNotificationSchema.parse(req.body);
  const userId = req.user!.id;

  // Get user's push subscriptions
  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId }
  });

  if (subscriptions.length === 0) {
    throw createError('No push subscriptions found', 404);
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

      await webpush.sendNotification(
        pushSubscription,
        JSON.stringify(notification)
      );

      results.push({
        endpoint: subscription.endpoint,
        success: true
      });
    } catch (error: any) {
      results.push({
        endpoint: subscription.endpoint,
        success: false,
        error: error.message
      });

      // If subscription is invalid, remove it
      if (error.statusCode === 410 || error.statusCode === 404) {
        await prisma.pushSubscription.delete({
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

// Send notification to specific user (internal use)
export async function sendPushNotification(
  userId: string,
  notification: {
    title: string;
    body: string;
    icon?: string | undefined;
    badge?: string | undefined;
    image?: string | undefined;
    tag?: string | undefined;
    data?: Record<string, any> | undefined;
    actions?: Array<{
      action: string;
      title: string;
      icon?: string | undefined;
    }> | undefined;
    requireInteraction?: boolean | undefined;
    silent?: boolean | undefined;
  }
) {
  try {
    const subscriptions = await prisma.pushSubscription.findMany({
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

        // Filter out undefined values to satisfy exactOptionalPropertyTypes
        const cleanNotification = Object.fromEntries(
          Object.entries(notification).filter(([_, value]) => value !== undefined)
        );

        await webpush.sendNotification(
          pushSubscription,
          JSON.stringify(cleanNotification)
        );

        results.push({
          endpoint: subscription.endpoint,
          success: true
        });
      } catch (error: any) {
        results.push({
          endpoint: subscription.endpoint,
          success: false,
          error: error.message
        });

        // If subscription is invalid, remove it
        if (error.statusCode === 410 || error.statusCode === 404) {
          await prisma.pushSubscription.delete({
            where: { id: subscription.id }
          });
        }
      }
    }

    return results;
  } catch (error) {
    console.error('Error sending push notification:', error);
    return [];
  }
}

// Send notification to multiple users (internal use)
export async function sendPushNotificationToUsers(
  userIds: string[],
  notification: {
    title: string;
    body: string;
    icon?: string | undefined;
    badge?: string | undefined;
    image?: string | undefined;
    tag?: string | undefined;
    data?: Record<string, any> | undefined;
    actions?: Array<{
      action: string;
      title: string;
      icon?: string | undefined;
    }> | undefined;
    requireInteraction?: boolean | undefined;
    silent?: boolean | undefined;
  }
) {
  const allResults = [];

  for (const userId of userIds) {
    const results = await sendPushNotification(userId, notification);
    allResults.push({ userId, results });
  }

  return allResults;
}

// Get VAPID public key
router.get('/vapid-public-key', (_req, res: Response) => {
  res.json({
    publicKey: process.env.VAPID_PUBLIC_KEY
  });
});

// Send notification to followers (for content creators)
router.post('/notify-followers', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const notification = sendNotificationSchema.parse(req.body);
  const userId = req.user!.id;

  // Get user's followers
  const followers = await prisma.follow.findMany({
    where: { followingId: userId },
    select: { followerId: true }
  });

  if (followers.length === 0) {
    res.json({
      message: 'No followers to notify',
      results: []
    });
  } else {
    const followerIds = followers.map((f: any) => f.followerId);
    const results = await sendPushNotificationToUsers(followerIds, notification);

    res.json({
      message: 'Notifications sent to followers',
      followerCount: followers.length,
      results
    });
  }
}));

// Clean up invalid subscriptions
router.delete('/cleanup', asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  // This would typically be run as a scheduled job
  const subscriptions = await prisma.pushSubscription.findMany();
  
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

      // Send a test notification to check if subscription is valid
      await webpush.sendNotification(
        pushSubscription,
        JSON.stringify({
          title: 'Test',
          body: 'Subscription validation',
          silent: true
        })
      );
    } catch (error: any) {
      // If subscription is invalid, remove it
      if (error.statusCode === 410 || error.statusCode === 404) {
        await prisma.pushSubscription.delete({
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

// Get push notification statistics
router.get('/stats', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;

  const subscriptionCount = await prisma.pushSubscription.count({
    where: { userId }
  });

  const totalSubscriptions = await prisma.pushSubscription.count();

  res.json({
    userSubscriptions: subscriptionCount,
    totalSubscriptions,
    vapidConfigured: !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
  });
}));

export default router;