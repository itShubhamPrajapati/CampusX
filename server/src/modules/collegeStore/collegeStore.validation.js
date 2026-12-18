import { z } from 'zod';
import {
  LISTING_TYPES,
  MARKETPLACE_CATEGORIES,
  RENTAL_CONDITIONS,
  RENTAL_STATUSES,
} from '../../models/RentalItem.js';
import { PURCHASE_ORDER_STATUSES } from '../../models/PurchaseOrder.js';

export const createCollegeStoreProductSchema = z
  .object({
    title: z.string().trim().min(5).max(100),
    description: z.string().trim().min(20).max(2000),
    category: z.string().trim().min(2).max(60),
    subcategory: z.string().trim().max(80).optional().default(''),
    brand: z.string().trim().max(80).optional().default('Official College Store'),
    listingType: z.enum(LISTING_TYPES).default('SALE'),
    condition: z.enum(RENTAL_CONDITIONS).optional().default('NEW'),
    salePricePaise: z.number().int().positive().nullable().optional().default(null),
    pricing: z
      .object({
        perDayPaise: z.number().int().positive().nullable().optional().default(null),
        perWeekPaise: z.number().int().positive().nullable().optional().default(null),
      })
      .optional()
      .default({ perDayPaise: null, perWeekPaise: null }),
    depositPaise: z.number().int().min(0).optional().default(0),
    stockQuantity: z.number().int().min(0).max(5000).default(10),
    lowStockThreshold: z.number().int().min(0).max(100).optional().default(3),
    minRentalDays: z.number().int().min(1).max(30).optional().default(1),
    maxRentalDays: z.number().int().min(1).max(30).optional().default(30),
    pickupLocation: z.string().trim().min(3).max(100),
    pickupInstructions: z.string().trim().max(300).optional().default(''),
  })
  .superRefine((data, ctx) => {
    const offersSale = data.listingType === 'SALE' || data.listingType === 'SALE_AND_RENT';
    const offersRent = data.listingType === 'RENT' || data.listingType === 'SALE_AND_RENT';
    if (offersSale && (!Number.isInteger(data.salePricePaise) || data.salePricePaise < 1)) {
      ctx.addIssue({
        code: 'custom',
        path: ['salePricePaise'],
        message: 'Sale price in paise is required for store sale products',
      });
    }
    if (offersSale && data.condition !== 'NEW') {
      ctx.addIssue({
        code: 'custom',
        path: ['condition'],
        message: 'Official College Store products listed for sale must have NEW condition',
      });
    }
    if (offersRent && (!Number.isInteger(data.pricing?.perDayPaise) || data.pricing.perDayPaise < 1)) {
      ctx.addIssue({
        code: 'custom',
        path: ['pricing', 'perDayPaise'],
        message: 'Daily rental rate in paise is required for store rental inventory',
      });
    }
    if (data.maxRentalDays < data.minRentalDays) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxRentalDays'],
        message: 'Maximum rental days must be >= minimum rental days',
      });
    }
  });

export const updateCollegeStoreProductSchema = z
  .object({
    title: z.string().trim().min(5).max(100).optional(),
    description: z.string().trim().min(20).max(2000).optional(),
    category: z.enum(MARKETPLACE_CATEGORIES).optional(),
    subcategory: z.string().trim().max(80).optional(),
    brand: z.string().trim().max(80).optional(),
    listingType: z.enum(LISTING_TYPES).optional(),
    condition: z.enum(RENTAL_CONDITIONS).optional(),
    salePricePaise: z.number().int().positive().nullable().optional(),
    pricing: z
      .object({
        perDayPaise: z.number().int().positive().nullable().optional().default(null),
        perWeekPaise: z.number().int().positive().nullable().optional().default(null),
      })
      .optional(),
    depositPaise: z.number().int().min(0).optional(),
    stockQuantity: z.number().int().min(0).max(5000).optional(),
    lowStockThreshold: z.number().int().min(0).max(100).optional(),
    minRentalDays: z.number().int().min(1).max(30).optional(),
    maxRentalDays: z.number().int().min(1).max(30).optional(),
    pickupLocation: z.string().trim().min(3).max(100).optional(),
    pickupInstructions: z.string().trim().max(300).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one product field to update',
  });

export const collegeStoreProductStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED', 'ARCHIVED']),
});

export const listCollegeStoreQuerySchema = z.object({
  listingType: z.enum([...LISTING_TYPES, 'ALL']).optional().default('ALL'),
  category: z.enum(MARKETPLACE_CATEGORIES).optional(),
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
});

export const adminCollegeStoreProductsQuerySchema = z.object({
  status: z.enum([...RENTAL_STATUSES, 'ALL']).optional().default('ALL'),
  listingType: z.enum([...LISTING_TYPES, 'ALL']).optional().default('ALL'),
  lowStockOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  search: z.string().trim().max(80).optional(),
  collegeId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const adminCollegeStoreOrdersQuerySchema = z.object({
  status: z.enum([...PURCHASE_ORDER_STATUSES, 'ALL']).optional().default('ALL'),
  sellerType: z.enum(['COLLEGE', 'STUDENT', 'ALL']).optional().default('COLLEGE'),
  collegeId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
