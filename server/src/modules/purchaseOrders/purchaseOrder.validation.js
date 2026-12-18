import { z } from 'zod';
import {
  PURCHASE_FULFILLMENT_METHODS,
  PURCHASE_ORDER_STATUSES,
} from '../../models/PurchaseOrder.js';
import { SELLER_TYPES } from '../../models/RentalItem.js';

export const createPurchaseOrderSchema = z.object({
  listingId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid product listing ID'),
  quantity: z
    .number({ invalid_type_error: 'Quantity must be a whole number' })
    .int('Quantity must be a whole number')
    .min(1, 'Minimum quantity is 1')
    .max(20, 'Maximum quantity per order is 20')
    .default(1),
  fulfillmentMethod: z.enum(PURCHASE_FULFILLMENT_METHODS).optional(),
  pickupNote: z.string().trim().max(300, 'Pickup note must not exceed 300 characters').optional().default(''),
});

export const updatePurchaseOrderStatusSchema = z.object({
  status: z.enum(['PREPARING', 'READY_FOR_PICKUP', 'COMPLETED'], {
    errorMap: () => ({ message: 'Allowed order status transition: PREPARING, READY_FOR_PICKUP, or COMPLETED' }),
  }),
  reason: z.string().trim().max(400).optional().default(''),
});

export const cancelPurchaseOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Please provide a brief cancellation reason')
    .max(500, 'Cancellation reason must not exceed 500 characters'),
});

export const listPurchaseOrdersQuerySchema = z.object({
  role: z.enum(['buyer', 'seller']).optional().default('buyer'),
  status: z.enum([...PURCHASE_ORDER_STATUSES, 'ALL']).optional().default('ALL'),
  sellerType: z.enum([...SELLER_TYPES, 'ALL']).optional().default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const purchaseOrderIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid purchase order ID'),
});
