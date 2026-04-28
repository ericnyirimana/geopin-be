import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import * as notificationController from '../controllers/notificationController';
import * as searchController from '../controllers/searchController';

// ─── Notifications ────────────────────────────────────────────────────────────
export const notificationsRouter = Router();

notificationsRouter.get('/', requireAuth, notificationController.getNotifications);
notificationsRouter.get('/unread/count', requireAuth, notificationController.getUnreadCount);
notificationsRouter.patch('/:id/read', requireAuth, notificationController.markNotificationRead);
notificationsRouter.post('/read-all', requireAuth, notificationController.markAllRead);
notificationsRouter.delete('/:id', requireAuth, notificationController.deleteNotification);

// ─── Search ───────────────────────────────────────────────────────────────────
export const searchRouter = Router();

searchRouter.get('/', requireAuth, searchController.globalSearch);
