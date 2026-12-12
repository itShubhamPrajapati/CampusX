import { z } from 'zod';

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

export const bookingIdParamOnlySchema = z.object({
  bookingId: objectIdSchema,
});

export const listDepositsQuerySchema = z.object({
  role: z.enum(['all', 'renter', 'owner']).optional().default('all'),
  status: z
    .enum([
      'ALL',
      'NOT_REQUIRED',
      'HELD',
      'WITHHELD_PENDING_REVIEW',
      'PARTIALLY_REFUNDED',
      'REFUNDED',
      'FORFEITED',
    ])
    .optional()
    .default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
