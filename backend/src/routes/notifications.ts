import express, { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../index';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../middleware/auth';

const router = express.Router();

// Validation schemas
const notificationsQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.string().transform(Number).optional(),
  unreadOnly: z.string().transform(Boolean).optional()
});

// Get notifications
router.get('/', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { cursor, limit = 20, unreadOnly = false } = notificationsQuerySchema.parse(req.query);
  const userId = req.user!.id;

  const notifications = await prisma.notification.findMany({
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

  // Get unread count
  const unreadCount = await prisma.notification.count({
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

// Mark notification as read
router.put('/:notificationId/read', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { notificationId } = req.params;
  const userId = req.user!.id;

  const notification = await prisma.notification.findUnique({
    where: { id: notificationId },
    select: { userId: true }
  });

  if (!notification) {
    throw createError('Notification not found', 404);
  }

  if (notification.userId !== userId) {
    throw createError('Not authorized', 403);
  }

  await prisma.notification.update({
    where: { id: notificationId },
    data: {
      isRead: true
    }
  });

  res.json({ message: 'Notification marked as read' });
}));

// Mark all notifications as read
router.put('/read-all', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;

  await prisma.notification.updateMany({
    where: {
      userId,
      isRead: false
    },
    data: { isRead: true }
  });

  res.json({ message: 'All notifications marked as read' });
}));

// Delete notification
router.delete('/:notificationId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { notificationId } = req.params;
  const userId = req.user!.id;

  const notification = await prisma.notification.findUnique({
    where: { id: notificationId },
    select: { userId: true }
  });

  if (!notification) {
    throw createError('Notification not found', 404);
  }

  if (notification.userId !== userId) {
    throw createError('Not authorized', 403);
  }

  await prisma.notification.delete({
    where: { id: notificationId }
  });

  res.json({ message: 'Notification deleted' });
}));

// Delete all notifications
router.delete('/', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;

  await prisma.notification.deleteMany({
    where: { userId }
  });

  res.json({ message: 'All notifications deleted' });
}));

// Get notification settings (placeholder for future implementation)
router.get('/settings', asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  // This would typically fetch user's notification preferences
  // For now, return default settings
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

// Update notification settings (placeholder for future implementation)
router.put('/settings', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const settingsSchema = z.object({
    likes: z.boolean().optional(),
    comments: z.boolean().optional(),
    follows: z.boolean().optional(),
    messages: z.boolean().optional(),
    calls: z.boolean().optional(),
    stories: z.boolean().optional(),
    pushNotifications: z.boolean().optional(),
    emailNotifications: z.boolean().optional()
  });

  const settings = settingsSchema.parse(req.body);

  // This would typically update user's notification preferences in the database
  // For now, just return the updated settings
  res.json({
    message: 'Notification settings updated',
    settings
  });
}));

export default router;