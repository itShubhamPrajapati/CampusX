import { z } from 'zod';
import { SERVICE_ORDER_STATUSES } from '../../models/ServiceOrder.js';

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

export const serviceOrderIdParamSchema = z.object({
  id: objectIdSchema,
});

export const serviceOrderFileParamSchema = z.object({
  id: objectIdSchema,
  fileId: z
    .string()
    .trim()
    .regex(/^[a-f0-9-]{36}$/i, 'Invalid file identifier format'),
});

export const createServiceOrderSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    if (raw.requirements && typeof raw.requirements === 'object') {
      return raw;
    }
    if (typeof raw.requirements === 'string') {
      try {
        const parsed = JSON.parse(raw.requirements);
        return { ...raw, requirements: parsed };
      } catch {
        return { ...raw, requirements: { description: raw.requirements } };
      }
    }
    if (typeof raw.requirementsDescription === 'string') {
      return {
        ...raw,
        requirements: { description: raw.requirementsDescription },
      };
    }
    return raw;
  },
  z.object({
    serviceId: objectIdSchema,
    requirements: z.object({
      description: z
        .string()
        .trim()
        .min(10, 'Requirements description must be at least 10 characters')
        .max(2500, 'Requirements description must not exceed 2500 characters'),
    }),
  })
);

export const rejectServiceOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(500, 'Rejection reason must not exceed 500 characters')
    .optional()
    .default(''),
});

export const cancelServiceOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Please provide a brief cancellation reason (at least 3 characters)')
    .max(500, 'Cancellation reason must not exceed 500 characters'),
});

export const deliverServiceOrderSchema = z.object({
  message: z
    .string()
    .trim()
    .min(5, 'Delivery note must be at least 5 characters')
    .max(2000, 'Delivery note must not exceed 2000 characters'),
});

export const revisionServiceOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Please describe the requested revision clearly (at least 5 characters)')
    .max(1500, 'Revision reason must not exceed 1500 characters'),
});

export const listServiceOrdersQuerySchema = z.object({
  status: z.enum(['ALL', ...SERVICE_ORDER_STATUSES]).optional().default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
