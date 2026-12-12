import { ApiError } from '../../utils/ApiError.js';

export const TERMINAL_BOOKING_STATUSES = Object.freeze([
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
  'COMPLETED',
]);

export const ALLOWED_BOOKING_TRANSITIONS = Object.freeze({
  REQUESTED: ['ACCEPTED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  ACCEPTED: ['PAYMENT_PENDING', 'CANCELLED', 'EXPIRED'],
  PAYMENT_PENDING: ['CONFIRMED', 'ACCEPTED', 'CANCELLED', 'EXPIRED'],
  CONFIRMED: ['ACTIVE'],
  ACTIVE: ['RETURN_REQUESTED', 'COMPLETED', 'DISPUTED'],
  RETURN_REQUESTED: ['COMPLETED', 'DISPUTED'],
  DISPUTED: ['COMPLETED'],
  REJECTED: [],
  CANCELLED: [],
  EXPIRED: [],
  COMPLETED: [],
});

export function canTransitionBookingStatus(fromStatus, toStatus) {
  const allowed = ALLOWED_BOOKING_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

export function assertValidBookingTransition(fromStatus, toStatus, message = null) {
  if (!canTransitionBookingStatus(fromStatus, toStatus)) {
    throw new ApiError(
      409,
      message || `Invalid booking status transition from ${fromStatus} to ${toStatus}.`,
      'INVALID_BOOKING_TRANSITION'
    );
  }
}
