import { z } from 'zod';
import { VERIFICATION_STATUSES } from '../../models/User.js';

export const listVerificationsQuerySchema = z.object({
  status: z.enum([...VERIFICATION_STATUSES, 'ALL']).optional().default('PENDING_VERIFICATION'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const userIdParamSchema = z.object({
  userId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid student ID parameter'),
});

export const rejectVerificationSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Please provide a clear rejection reason (at least 5 characters)')
    .max(500, 'Rejection reason must not exceed 500 characters'),
});
