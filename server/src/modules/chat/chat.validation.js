import { z } from 'zod';
import { sanitizePlainText } from '../../utils/sanitizeText.js';
import { CONVERSATION_CONTEXT_TYPES } from '../../models/Conversation.js';

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

export const conversationIdParamSchema = z.object({
  id: objectIdSchema,
});

export const ensureConversationSchema = z
  .object({
    contextType: z.enum(CONVERSATION_CONTEXT_TYPES),
    bookingId: objectIdSchema.optional(),
    serviceOrderId: objectIdSchema.optional(),
    purchaseOrderId: objectIdSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.contextType === 'BOOKING' && !data.bookingId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['bookingId'],
        message: 'bookingId is required when contextType is BOOKING.',
      });
    }
    if (data.contextType === 'SERVICE_ORDER' && !data.serviceOrderId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['serviceOrderId'],
        message: 'serviceOrderId is required when contextType is SERVICE_ORDER.',
      });
    }
    if (data.contextType === 'PURCHASE_ORDER' && !data.purchaseOrderId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['purchaseOrderId'],
        message: 'purchaseOrderId is required when contextType is PURCHASE_ORDER.',
      });
    }
  });

export const listConversationsQuerySchema = z.object({
  includeArchived: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const listMessagesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});

export function sanitizePlainMessageText(raw) {
  return sanitizePlainText(raw);
}

export const sendMessageSchema = z.object({
  text: z
    .string()
    .transform(sanitizePlainMessageText)
    .pipe(
      z
        .string()
        .min(1, 'Message cannot be empty.')
        .max(2000, 'Message cannot exceed 2000 characters.')
    ),
  clientMessageId: z.string().trim().max(128).optional(),
});
