import { Notification, sanitizeNotification } from '../../models/Notification.js';
import { emitToUser } from '../../realtime/socketEmitter.js';
import { ApiError } from '../../utils/ApiError.js';

/**
 * Persists an in-app notification idempotently. Pass `session` to enlist inside
 * a MongoDB ACID transaction, then call `emitNotification(doc)` AFTER commit.
 */
export async function createNotification({
  recipientId,
  collegeId = null,
  actorId = null,
  type,
  title,
  message,
  entityType,
  entityId = null,
  idempotencyKey = null,
  session = null,
}) {
  if (!recipientId) return { notification: null, created: false };

  const cleanKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 160)
      : null;

  if (cleanKey) {
    const query = Notification.findOne({ recipientId, idempotencyKey: cleanKey });
    if (session) query.session(session);
    const existing = await query;
    if (existing) {
      return { notification: sanitizeNotification(existing), created: false };
    }
  }

  try {
    const payload = {
      recipientId,
      collegeId,
      actorId,
      type,
      title: String(title).trim().slice(0, 140),
      message: String(message).trim().slice(0, 500),
      entityType,
      entityId,
      ...(cleanKey ? { idempotencyKey: cleanKey } : {}),
    };

    const createdDoc = session
      ? (await Notification.create([payload], { session }))[0]
      : await Notification.create(payload);
    return { notification: sanitizeNotification(createdDoc), created: true };
  } catch (error) {
    if (error?.code === 11000 && cleanKey) {
      const existing = await Notification.findOne({ recipientId, idempotencyKey: cleanKey });
      return {
        notification: existing ? sanitizeNotification(existing) : null,
        created: false,
      };
    }
    throw error;
  }
}

export function emitNotificationEvent(sanitizedNotification) {
  if (!sanitizedNotification?.recipientId) return;
  emitToUser(sanitizedNotification.recipientId, 'notification:new', {
    notification: sanitizedNotification,
  });
}

export async function createAndEmitNotification(input) {
  const { notification, created } = await createNotification(input);
  if (created && notification) {
    emitNotificationEvent(notification);
  }
  return { notification, created };
}

export async function listMyNotifications(user, query) {
  const filter = { recipientId: user.id };
  if (query.unreadOnly) {
    filter.isRead = false;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ isRead: 1, createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipientId: user.id, isRead: false }),
  ]);

  return {
    notifications: docs.map(sanitizeNotification),
    unreadCount,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getUnreadNotificationCount(user) {
  const unreadCount = await Notification.countDocuments({
    recipientId: user.id,
    isRead: false,
  });
  return { unreadCount };
}

export async function markNotificationRead(user, notificationId) {
  const existing = await Notification.findById(notificationId);
  if (!existing) {
    throw new ApiError(404, 'Notification not found.', 'NOTIFICATION_NOT_FOUND');
  }
  if (existing.recipientId.toString() !== user.id) {
    throw new ApiError(
      403,
      'You are not authorized to access this notification.',
      'NOTIFICATION_ACCESS_DENIED'
    );
  }

  if (!existing.isRead) {
    existing.isRead = true;
    existing.readAt = new Date();
    await existing.save();
  }

  const unreadCount = await Notification.countDocuments({
    recipientId: user.id,
    isRead: false,
  });

  emitToUser(user.id, 'notification:unread-count', { unreadCount });
  return { notification: sanitizeNotification(existing), unreadCount };
}

export async function markAllNotificationsRead(user) {
  const now = new Date();
  const result = await Notification.updateMany(
    { recipientId: user.id, isRead: false },
    { $set: { isRead: true, readAt: now } }
  );

  emitToUser(user.id, 'notification:unread-count', { unreadCount: 0 });
  return {
    modifiedCount: result.modifiedCount || 0,
    unreadCount: 0,
  };
}

export async function deleteNotification(user, notificationId) {
  const existing = await Notification.findById(notificationId);
  if (!existing) {
    throw new ApiError(404, 'Notification not found.', 'NOTIFICATION_NOT_FOUND');
  }
  if (existing.recipientId.toString() !== user.id) {
    throw new ApiError(
      403,
      'You are not authorized to delete this notification.',
      'NOTIFICATION_ACCESS_DENIED'
    );
  }

  await Notification.deleteOne({ _id: existing._id, recipientId: user.id });
  const unreadCount = await Notification.countDocuments({
    recipientId: user.id,
    isRead: false,
  });
  emitToUser(user.id, 'notification:unread-count', { unreadCount });
  return { unreadCount };
}
