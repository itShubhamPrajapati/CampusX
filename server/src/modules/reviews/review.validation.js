import mongoose from 'mongoose';
import { z } from 'zod';
import { REVIEW_TARGET_TYPES } from '../../models/Review.js';

const objectIdString = z
  .string()
  .trim()
  .refine((value) => mongoose.Types.ObjectId.isValid(value), {
    message: 'Invalid identifier format',
  });

export const reviewIdParamSchema = z.object({
  id: objectIdString,
});

export const reviewUserIdParamSchema = z.object({
  userId: objectIdString,
});

export const createReviewSchema = z
  .object({
    targetType: z.enum(REVIEW_TARGET_TYPES),
    bookingId: objectIdString.optional(),
    serviceOrderId: objectIdString.optional(),
    purchaseOrderId: objectIdString.optional(),
    rating: z.coerce
      .number()
      .int('Rating must be a whole integer between 1 and 5')
      .min(1, 'Rating must be at least 1')
      .max(5, 'Rating cannot exceed 5'),
    comment: z
      .string()
      .trim()
      .max(500, 'Comment must not exceed 500 characters')
      .optional()
      .default(''),
  })
  .superRefine((data, ctx) => {
    if (data.targetType === 'RENTAL_BOOKING') {
      if (!data.bookingId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bookingId'],
          message: 'bookingId is required for a RENTAL_BOOKING review',
        });
      }
      if (data.serviceOrderId || data.purchaseOrderId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bookingId'],
          message: 'Only bookingId should be set for a RENTAL_BOOKING review',
        });
      }
    }

    if (data.targetType === 'SERVICE_ORDER') {
      if (!data.serviceOrderId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['serviceOrderId'],
          message: 'serviceOrderId is required for a SERVICE_ORDER review',
        });
      }
      if (data.bookingId || data.purchaseOrderId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['serviceOrderId'],
          message: 'Only serviceOrderId should be set for a SERVICE_ORDER review',
        });
      }
    }

    if (data.targetType === 'PURCHASE_ORDER') {
      if (!data.purchaseOrderId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['purchaseOrderId'],
          message: 'purchaseOrderId is required for a PURCHASE_ORDER review',
        });
      }
      if (data.bookingId || data.serviceOrderId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['purchaseOrderId'],
          message: 'Only purchaseOrderId should be set for a PURCHASE_ORDER review',
        });
      }
    }
  });

export const updateReviewSchema = z.object({
  comment: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty when updating a review')
    .max(500, 'Comment must not exceed 500 characters'),
});

export const listReviewsQuerySchema = z.object({
  targetType: z.enum(['ALL', ...REVIEW_TARGET_TYPES]).optional().default('ALL'),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(12),
});

export const reviewEligibilityQuerySchema = z.object({
  targetType: z.enum(REVIEW_TARGET_TYPES).optional(),
  bookingId: objectIdString.optional(),
  serviceOrderId: objectIdString.optional(),
  purchaseOrderId: objectIdString.optional(),
});
