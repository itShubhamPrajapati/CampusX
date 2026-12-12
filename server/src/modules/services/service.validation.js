import { z } from 'zod';
import { env } from '../../config/env.js';
import { SERVICE_STATUSES } from '../../models/Service.js';
import { SERVICE_CATEGORIES } from './serviceCategories.js';

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

export const serviceIdParamSchema = z.object({
  id: objectIdSchema,
});

export const serviceImageParamsSchema = z.object({
  id: objectIdSchema,
  imageId: objectIdSchema,
});

const tagSchema = z
  .string()
  .trim()
  .min(1, 'Tag cannot be empty')
  .max(30, 'Each tag must not exceed 30 characters');

export const createServiceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'Service title must be at least 5 characters')
    .max(100, 'Service title must not exceed 100 characters'),
  description: z
    .string()
    .trim()
    .min(30, 'Service description must be at least 30 characters')
    .max(3000, 'Service description must not exceed 3000 characters'),
  category: z.enum(SERVICE_CATEGORIES, {
    errorMap: () => ({ message: 'Select a valid service category' }),
  }),
  tags: z.array(tagSchema).max(10, 'At most 10 tags are allowed').optional().default([]),
  pricing: z.object({
    fixedPricePaise: z
      .number({ invalid_type_error: 'Price must be an integer amount in paise' })
      .int('Price must be stored in integer paise')
      .positive('Service price must be greater than zero')
      .max(
        env.SERVICE_MAX_PRICE_PAISE,
        `Service price cannot exceed ₹${Math.floor(env.SERVICE_MAX_PRICE_PAISE / 100)}`
      ),
  }),
  deliveryDays: z
    .number({ invalid_type_error: 'Delivery days must be a number' })
    .int('Delivery days must be an integer')
    .min(1, 'Delivery time must be at least 1 day')
    .max(30, 'Delivery time cannot exceed 30 days'),
  revisionsAllowed: z
    .number({ invalid_type_error: 'Revisions allowed must be a number' })
    .int('Revisions allowed must be an integer')
    .min(0, 'Revisions allowed cannot be negative')
    .max(5, 'Revisions allowed cannot exceed 5')
    .default(1),
  requirementsPrompt: z
    .string()
    .trim()
    .max(1000, 'Requirements prompt must not exceed 1000 characters')
    .optional()
    .default(''),
  policyAccepted: z.literal(true, {
    errorMap: () => ({
      message: 'You must confirm the CampusX legitimate service and academic integrity policy.',
    }),
  }),
});

export const updateServiceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'Service title must be at least 5 characters')
    .max(100, 'Service title must not exceed 100 characters')
    .optional(),
  description: z
    .string()
    .trim()
    .min(30, 'Service description must be at least 30 characters')
    .max(3000, 'Service description must not exceed 3000 characters')
    .optional(),
  category: z
    .enum(SERVICE_CATEGORIES, {
      errorMap: () => ({ message: 'Select a valid service category' }),
    })
    .optional(),
  tags: z.array(tagSchema).max(10, 'At most 10 tags are allowed').optional(),
  pricing: z
    .object({
      fixedPricePaise: z
        .number()
        .int('Price must be stored in integer paise')
        .positive('Service price must be greater than zero')
        .max(
          env.SERVICE_MAX_PRICE_PAISE,
          `Service price cannot exceed ₹${Math.floor(env.SERVICE_MAX_PRICE_PAISE / 100)}`
        ),
    })
    .optional(),
  deliveryDays: z.number().int().min(1).max(30).optional(),
  revisionsAllowed: z.number().int().min(0).max(5).optional(),
  requirementsPrompt: z.string().trim().max(1000).optional(),
});

export const updateServiceStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED']),
});

export const listServicesQuerySchema = z.object({
  search: z.string().trim().max(80).optional().default(''),
  category: z.enum(['', ...SERVICE_CATEGORIES]).optional().default(''),
  minPrice: z.preprocess(
    (v) => (v === '' || v === undefined ? undefined : Number(v)),
    z.number().int().min(0).optional()
  ),
  maxPrice: z.preprocess(
    (v) => (v === '' || v === undefined ? undefined : Number(v)),
    z.number().int().min(0).optional()
  ),
  minDeliveryDays: z.preprocess(
    (v) => (v === '' || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(30).optional()
  ),
  maxDeliveryDays: z.preprocess(
    (v) => (v === '' || v === undefined ? undefined : Number(v)),
    z.number().int().min(1).max(30).optional()
  ),
  sort: z
    .enum(['newest', 'price_asc', 'price_desc', 'delivery_fast'])
    .optional()
    .default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const listMyServicesQuerySchema = z.object({
  status: z.enum(['ALL', ...SERVICE_STATUSES]).optional().default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
