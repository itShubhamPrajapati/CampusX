import { z } from 'zod';
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PAYMENT_TARGET_TYPES,
} from '../../models/Payment.js';
import { REFUND_REASONS } from '../../models/Refund.js';

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

export const paymentIdParamSchema = z.object({
  paymentId: objectIdSchema,
});

export const singlePaymentParamSchema = z.object({
  id: objectIdSchema,
});

export const initiateCheckoutSchema = z
  .object({
    paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  })
  .optional()
  .default({});

export const mockCompletePaymentSchema = z.object({
  outcome: z.enum(['SUCCEEDED', 'FAILED']),
  failureReason: z.string().trim().max(300).optional().default(''),
});

export const verifyRazorpayCheckoutSchema = z
  .object({
    razorpay_order_id: z.string().trim().min(5).max(100).optional(),
    razorpay_payment_id: z.string().trim().min(5).max(100).optional(),
    razorpay_signature: z.string().trim().min(16).max(256).optional(),
    razorpayOrderId: z.string().trim().min(5).max(100).optional(),
    razorpayPaymentId: z.string().trim().min(5).max(100).optional(),
    razorpaySignature: z.string().trim().min(16).max(256).optional(),
  })
  .transform((val) => ({
    razorpayOrderId: val.razorpay_order_id || val.razorpayOrderId || '',
    razorpayPaymentId: val.razorpay_payment_id || val.razorpayPaymentId || '',
    razorpaySignature: val.razorpay_signature || val.razorpaySignature || '',
  }))
  .refine(
    (val) => Boolean(val.razorpayOrderId && val.razorpayPaymentId && val.razorpaySignature),
    {
      message: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required',
    }
  );

export const createRefundSchema = z.object({
  amountPaise: z.coerce.number().int().min(100, 'Minimum refund amount is ₹1 (100 paise)'),
  reasonCategory: z.enum(REFUND_REASONS),
  reasonNote: z
    .string()
    .trim()
    .min(10, 'Refund reason note must be at least 10 characters')
    .max(400, 'Refund reason note must not exceed 400 characters'),
});

export const listPaymentsQuerySchema = z.object({
  targetType: z.enum(['ALL', ...PAYMENT_TARGET_TYPES]).optional().default('ALL'),
  role: z
    .enum(['all', 'renter', 'owner', 'buyer', 'provider'])
    .optional()
    .default('all'),
  status: z.enum([...PAYMENT_STATUSES, 'ALL']).optional().default('ALL'),
  bookingId: objectIdSchema.optional(),
  serviceOrderId: objectIdSchema.optional(),
  purchaseOrderId: objectIdSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
