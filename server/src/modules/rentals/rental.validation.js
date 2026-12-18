import { z } from 'zod';
import {
  MARKETPLACE_CATEGORIES,
  RENTAL_CATEGORIES,
  RENTAL_CONDITIONS,
  RENTAL_STATUSES,
  SELLER_TYPES,
} from '../../models/RentalItem.js';

const baseListingFields = {
  title: z
    .string()
    .trim()
    .min(5, 'Title must be at least 5 characters')
    .max(100, 'Title must not exceed 100 characters'),
  description: z
    .string()
    .trim()
    .min(20, 'Description must be at least 20 characters')
    .max(2000, 'Description must not exceed 2000 characters'),
  category: z.enum(RENTAL_CATEGORIES, {
    errorMap: () => ({ message: 'Select a valid rental category' }),
  }),
  brand: z
    .string()
    .trim()
    .max(80, 'Brand must not exceed 80 characters')
    .optional()
    .default(''),
  condition: z.enum(RENTAL_CONDITIONS, {
    errorMap: () => ({ message: 'Select a valid item condition' }),
  }),
  pricing: z.object({
    perDayPaise: z
      .number({ invalid_type_error: 'Daily price must be a whole integer in paise' })
      .int('Daily price must be stored as integer paise')
      .positive('Daily price must be greater than zero'),
    perWeekPaise: z
      .number({ invalid_type_error: 'Weekly price must be a whole integer in paise' })
      .int('Weekly price must be stored as integer paise')
      .positive('Weekly price must be greater than zero')
      .nullable()
      .optional()
      .default(null),
  }),
  depositPaise: z
    .number({ invalid_type_error: 'Deposit must be a whole integer in paise' })
    .int('Security deposit must be stored as integer paise')
    .min(0, 'Security deposit cannot be negative'),
  minRentalDays: z
    .number({ invalid_type_error: 'Minimum rental days must be a number' })
    .int('Minimum rental days must be a whole number')
    .min(1, 'Minimum rental duration must be at least 1 day')
    .max(30, 'Minimum rental duration cannot exceed 30 days')
    .default(1),
  maxRentalDays: z
    .number({ invalid_type_error: 'Maximum rental days must be a number' })
    .int('Maximum rental days must be a whole number')
    .min(1, 'Maximum rental duration must be at least 1 day')
    .max(30, 'Maximum rental duration cannot exceed 30 days')
    .default(30),
  pickupLocation: z
    .string()
    .trim()
    .min(3, 'Campus pickup location must be at least 3 characters')
    .max(100, 'Pickup location must not exceed 100 characters'),
  pickupInstructions: z
    .string()
    .trim()
    .max(300, 'Pickup instructions must not exceed 300 characters')
    .optional()
    .default(''),
};

export const createRentalSchema = z
  .object(baseListingFields)
  .refine((data) => data.maxRentalDays >= data.minRentalDays, {
    message: 'Maximum rental days must be greater than or equal to minimum rental days',
    path: ['maxRentalDays'],
  });

export const updateRentalSchema = z
  .object({
    title: baseListingFields.title.optional(),
    description: baseListingFields.description.optional(),
    category: baseListingFields.category.optional(),
    brand: baseListingFields.brand.optional(),
    condition: baseListingFields.condition.optional(),
    pricing: z
      .object({
        perDayPaise: baseListingFields.pricing.shape.perDayPaise,
        perWeekPaise: baseListingFields.pricing.shape.perWeekPaise,
      })
      .optional(),
    depositPaise: baseListingFields.depositPaise.optional(),
    minRentalDays: baseListingFields.minRentalDays.optional(),
    maxRentalDays: baseListingFields.maxRentalDays.optional(),
    pickupLocation: baseListingFields.pickupLocation.optional(),
    pickupInstructions: baseListingFields.pickupInstructions.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  })
  .refine(
    (data) =>
      data.minRentalDays === undefined ||
      data.maxRentalDays === undefined ||
      data.maxRentalDays >= data.minRentalDays,
    {
      message: 'Maximum rental days must be greater than or equal to minimum rental days',
      path: ['maxRentalDays'],
    }
  );

export const updateRentalStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED'], {
    errorMap: () => ({ message: 'Status transition must be ACTIVE or PAUSED' }),
  }),
});

export const listRentalsQuerySchema = z
  .object({
    search: z.string().trim().max(80, 'Search query must not exceed 80 characters').optional(),
    category: z.enum(MARKETPLACE_CATEGORIES).optional(),
    sellerType: z.enum(SELLER_TYPES).optional(),
    condition: z.enum(RENTAL_CONDITIONS).optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    sort: z.enum(['newest', 'price_asc', 'price_desc']).optional().default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine(
    (data) =>
      data.minPrice === undefined || data.maxPrice === undefined || data.maxPrice >= data.minPrice,
    {
      message: 'maxPrice must be greater than or equal to minPrice',
      path: ['maxPrice'],
    }
  );

export const myListingsQuerySchema = z.object({
  status: z.enum([...RENTAL_STATUSES, 'ALL']).optional().default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const rentalIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid rental listing ID'),
});

export const rentalImageParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid rental listing ID'),
  imageId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid image ID'),
});
