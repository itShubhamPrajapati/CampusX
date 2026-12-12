import { z } from 'zod';
import { BOOKING_STATUSES } from '../../models/Booking.js';

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

export const availabilityQuerySchema = z.object({
  fromDate: dateOnlySchema,
  toDate: dateOnlySchema,
});

export const availabilityCheckSchema = z.object({
  startDate: dateOnlySchema,
  endDate: dateOnlySchema,
});

export const createBookingSchema = z.object({
  itemId: objectIdSchema,
  startDate: dateOnlySchema,
  endDate: dateOnlySchema,
});

export const bookingIdParamSchema = z.object({
  id: objectIdSchema,
});

export const rejectBookingSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(500, 'Rejection reason must not exceed 500 characters')
    .optional()
    .default(''),
});

export const cancelBookingSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Please provide a brief cancellation reason (at least 3 characters)')
    .max(500, 'Cancellation reason must not exceed 500 characters'),
});

export const listBookingsQuerySchema = z.object({
  status: z.enum([...BOOKING_STATUSES, 'ALL']).optional().default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
