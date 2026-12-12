import { sendSuccess } from '../../utils/ApiResponse.js';
import * as notificationService from './notification.service.js';
import { listNotificationsQuerySchema } from './notification.validation.js';

export async function listMyNotifications(req, res) {
  const query = listNotificationsQuerySchema.parse(req.query);
  const result = await notificationService.listMyNotifications(req.user, query);
  return sendSuccess(res, {
    message: 'Notifications fetched successfully.',
    data: {
      notifications: result.notifications,
      unreadCount: result.unreadCount,
    },
    meta: result.pagination,
  });
}

export async function getUnreadCount(req, res) {
  const result = await notificationService.getUnreadNotificationCount(req.user);
  return sendSuccess(res, {
    message: 'Unread notification count fetched.',
    data: result,
  });
}

export async function markRead(req, res) {
  const result = await notificationService.markNotificationRead(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Notification marked as read.',
    data: result,
  });
}

export async function markAllRead(req, res) {
  const result = await notificationService.markAllNotificationsRead(req.user);
  return sendSuccess(res, {
    message: 'All notifications marked as read.',
    data: result,
  });
}

export async function deleteNotification(req, res) {
  const result = await notificationService.deleteNotification(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Notification removed.',
    data: result,
  });
}
