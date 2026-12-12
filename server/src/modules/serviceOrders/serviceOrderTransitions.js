import { ApiError } from '../../utils/ApiError.js';

export const TERMINAL_SERVICE_ORDER_STATUSES = Object.freeze([
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
]);

export const ALLOWED_SERVICE_ORDER_TRANSITIONS = Object.freeze({
  REQUESTED: ['ACCEPTED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  ACCEPTED: ['PAYMENT_PENDING', 'CANCELLED', 'EXPIRED'],
  PAYMENT_PENDING: ['IN_PROGRESS', 'ACCEPTED', 'CANCELLED', 'EXPIRED'],
  IN_PROGRESS: ['SUBMITTED'],
  SUBMITTED: ['REVISION_REQUESTED', 'COMPLETED'],
  REVISION_REQUESTED: ['SUBMITTED'],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
  EXPIRED: [],
});

export function canTransitionServiceOrderStatus(fromStatus, toStatus) {
  const allowed = ALLOWED_SERVICE_ORDER_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

export function assertValidServiceOrderTransition(fromStatus, toStatus, message = null) {
  if (!canTransitionServiceOrderStatus(fromStatus, toStatus)) {
    throw new ApiError(
      409,
      message || `Invalid service order status transition from ${fromStatus} to ${toStatus}.`,
      'INVALID_SERVICE_ORDER_TRANSITION'
    );
  }
}
