import mongoose from 'mongoose';
import { z } from 'zod';
import {
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_TARGET_TYPES,
} from '../../models/Report.js';

const objectIdString = z
  .string()
  .trim()
  .refine((value) => mongoose.Types.ObjectId.isValid(value), {
    message: 'Invalid identifier format',
  });

export const reportIdParamSchema = z.object({
  id: objectIdString,
});

export const reportReviewIdParamSchema = z.object({
  id: objectIdString,
});

export const createReportSchema = z.object({
  targetType: z.enum(REPORT_TARGET_TYPES),
  targetId: objectIdString,
  reason: z.enum(REPORT_REASONS),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(1000, 'Description must not exceed 1000 characters'),
});

export const listReportsQuerySchema = z.object({
  status: z.enum(['ALL', ...REPORT_STATUSES]).optional().default('ALL'),
  targetType: z.enum(['ALL', ...REPORT_TARGET_TYPES]).optional().default('ALL'),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const updateReportStatusSchema = z
  .object({
    status: z.enum(['UNDER_REVIEW', 'RESOLVED', 'DISMISSED']),
    resolutionNote: z
      .string()
      .trim()
      .max(1000, 'Resolution note must not exceed 1000 characters')
      .optional()
      .default(''),
    hideTargetReview: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (
      (data.status === 'RESOLVED' || data.status === 'DISMISSED') &&
      String(data.resolutionNote || '').trim().length < 5
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['resolutionNote'],
        message: 'A resolution note of at least 5 characters is required when resolving or dismissing a report',
      });
    }
  });

export const setReviewVisibilitySchema = z.object({
  isHidden: z.boolean(),
  reason: z
    .string()
    .trim()
    .max(500, 'Reason must not exceed 500 characters')
    .optional()
    .default(''),
});
