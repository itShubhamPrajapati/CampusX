import { z } from 'zod';
import {
  LISTING_TYPES,
  MARKETPLACE_CATEGORIES,
  RENTAL_CONDITIONS,
  RENTAL_STATUSES,
  SELLER_TYPES,
} from '../../models/RentalItem.js';

const pricingObjectSchema = z.object({
  perDayPaise: z
    .number({ invalid_type_error: 'Daily rental price must be an integer in paise' })
    .int('Daily rental price must be stored as integer paise')
    .positive('Daily rental price must be greater than zero')
    .nullable()
    .optional()
    .default(null),
  perWeekPaise: z
    .number({ invalid_type_error: 'Weekly rental price must be an integer in paise' })
    .int('Weekly rental price must be stored as integer paise')
    .positive('Weekly rental price must be greater than zero')
    .nullable()
    .optional()
    .default(null),
});

const baseMarketplaceFields = {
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
  category: z.string().trim().min(2, 'Category is required').max(60, 'Category is too long'),
  subcategory: z
    .string()
    .trim()
    .max(80, 'Subcategory must not exceed 80 characters')
    .optional()
    .default(''),
  brand: z
    .string()
    .trim()
    .max(80, 'Brand must not exceed 80 characters')
    .optional()
    .default(''),
  listingType: z.enum(LISTING_TYPES).default('SALE'),
  condition: z.enum(RENTAL_CONDITIONS, {
    errorMap: () => ({ message: 'Select a valid product condition' }),
  }),
  salePricePaise: z
    .number({ invalid_type_error: 'Sale price must be an integer in paise' })
    .int('Sale price must be stored as integer paise')
    .positive('Sale price must be greater than zero')
    .nullable()
    .optional()
    .default(null),
  pricing: pricingObjectSchema
    .optional()
    .default({ perDayPaise: null, perWeekPaise: null }),
  depositPaise: z
    .number({ invalid_type_error: 'Security deposit must be an integer in paise' })
    .int('Security deposit must be stored as integer paise')
    .min(0, 'Security deposit cannot be negative')
    .optional()
    .default(0),
  stockQuantity: z
    .number({ invalid_type_error: 'Stock quantity must be a whole number' })
    .int('Stock quantity must be a whole number')
    .min(1, 'Stock quantity must be at least 1')
    .max(500, 'Stock quantity cannot exceed 500')
    .optional()
    .default(1),
  minRentalDays: z
    .number()
    .int()
    .min(1)
    .max(30)
    .optional()
    .default(1),
  maxRentalDays: z
    .number()
    .int()
    .min(1)
    .max(30)
    .optional()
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
  ownershipDeclared: z.boolean().optional().default(true),
};

export const createMarketplaceListingSchema = z
  .object(baseMarketplaceFields)
  .superRefine((data, ctx) => {
    if (data.maxRentalDays < data.minRentalDays) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxRentalDays'],
        message: 'Maximum rental days must be greater than or equal to minimum rental days',
      });
    }
    const offersSale = data.listingType === 'SALE' || data.listingType === 'SALE_AND_RENT';
    const offersRent = data.listingType === 'RENT' || data.listingType === 'SALE_AND_RENT';

    if (offersSale && (!Number.isInteger(data.salePricePaise) || data.salePricePaise < 1)) {
      ctx.addIssue({
        code: 'custom',
        path: ['salePricePaise'],
        message: 'Sale price in paise is required for sale listings',
      });
    }
    if (offersRent && (!Number.isInteger(data.pricing?.perDayPaise) || data.pricing.perDayPaise < 1)) {
      ctx.addIssue({
        code: 'custom',
        path: ['pricing', 'perDayPaise'],
        message: 'Daily rental price in paise is required for rental listings',
      });
    }
  });

export const updateMarketplaceListingSchema = z
  .object({
    title: baseMarketplaceFields.title.optional(),
    description: baseMarketplaceFields.description.optional(),
    category: baseMarketplaceFields.category.optional(),
    subcategory: baseMarketplaceFields.subcategory.optional(),
    brand: baseMarketplaceFields.brand.optional(),
    listingType: baseMarketplaceFields.listingType.optional(),
    condition: baseMarketplaceFields.condition.optional(),
    salePricePaise: baseMarketplaceFields.salePricePaise,
    pricing: pricingObjectSchema.optional(),
    depositPaise: baseMarketplaceFields.depositPaise.optional(),
    stockQuantity: z.number().int().min(0).max(500).optional(),
    minRentalDays: z.number().int().min(1).max(30).optional(),
    maxRentalDays: z.number().int().min(1).max(30).optional(),
    pickupLocation: baseMarketplaceFields.pickupLocation.optional(),
    pickupInstructions: baseMarketplaceFields.pickupInstructions.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const updateMarketplaceStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED'], {
    errorMap: () => ({ message: 'Status transition must be ACTIVE or PAUSED' }),
  }),
});

export const listMarketplaceQuerySchema = z
  .object({
    mode: z.enum(['buy', 'rent', 'all']).optional().default('all'),
    sellerType: z.enum(SELLER_TYPES).optional(),
    listingType: z.enum(LISTING_TYPES).optional(),
    category: z.enum(MARKETPLACE_CATEGORIES).optional(),
    condition: z.enum(RENTAL_CONDITIONS).optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    inStockOnly: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
    search: z.string().trim().max(80).optional(),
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

export const myMarketplaceQuerySchema = z.object({
  tab: z
    .enum(['all', 'active', 'pending', 'sold', 'rentals', 'rejected'])
    .optional()
    .default('all'),
  status: z.enum([...RENTAL_STATUSES, 'ALL']).optional().default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const listingIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid listing ID'),
});

export const listingImageParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid listing ID'),
  imageId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid image ID'),
});

export const reorderListingImagesSchema = z.object({
  imageIds: z
    .array(z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid image ID'))
    .min(1, 'At least one image ID is required')
    .max(5, 'Maximum 5 images allowed'),
});
