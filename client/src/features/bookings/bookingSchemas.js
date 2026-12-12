import { z } from 'zod';

export const BOOKING_STATUS_OPTIONS = [
  { value: 'ALL', label: 'All' },
  { value: 'REQUESTED', label: 'Requested' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'PAYMENT_PENDING', label: 'Payment Pending' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'RETURN_REQUESTED', label: 'Return Pending' },
  { value: 'DISPUTED', label: 'Disputed' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'EXPIRED', label: 'Expired' },
];

export const cancelBookingFormSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Enter a brief cancellation reason (at least 3 characters)')
    .max(500, 'Reason must not exceed 500 characters'),
});

export const rejectBookingFormSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(500, 'Reason must not exceed 500 characters')
    .optional()
    .default(''),
});

export function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cxb-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}
