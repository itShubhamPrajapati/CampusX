export function resolveNotificationHref(notification) {
  if (!notification) return '/dashboard/notifications';
  switch (notification.entityType) {
    case 'BOOKING':
      return notification.entityId ? `/dashboard/bookings/${notification.entityId}` : '/dashboard/bookings';
    case 'SERVICE_ORDER':
      return notification.entityId
        ? `/dashboard/service-orders/${notification.entityId}`
        : '/dashboard/service-orders';
    case 'CONVERSATION':
      return notification.entityId ? `/dashboard/messages/${notification.entityId}` : '/dashboard/messages';
    case 'REVIEW':
      return '/dashboard/reviews';
    default:
      return '/dashboard/notifications';
  }
}
