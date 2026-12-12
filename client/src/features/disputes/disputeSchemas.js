import { z } from 'zod';

export const DISPUTE_CATEGORY_OPTIONS = [
  { value: 'DAMAGE_TO_ITEM', label: 'Damage to Item' },
  { value: 'MISSING_ACCESSORIES', label: 'Missing Accessories' },
  { value: 'LATE_RETURN', label: 'Late Return' },
  { value: 'NOT_AS_DESCRIBED', label: 'Not as Described' },
  { value: 'NO_SHOW', label: 'No Show / Handover Failure' },
  { value: 'OTHER', label: 'Other Issue' },
];

export const openDisputeFormSchema = z.object({
  reasonCategory: z.enum([
    'DAMAGE_TO_ITEM',
    'MISSING_ACCESSORIES',
    'LATE_RETURN',
    'NOT_AS_DESCRIBED',
    'NO_SHOW',
    'OTHER',
  ]),
  title: z
    .string()
    .trim()
    .min(4, 'Enter a concise title (at least 4 characters)')
    .max(140, 'Title must not exceed 140 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Describe what happened in at least 10 characters')
    .max(2000, 'Description must not exceed 2000 characters'),
  requestedDeductionRupees: z.coerce
    .number()
    .min(0, 'Requested deduction cannot be negative')
    .optional()
    .default(0),
});

export const respondDisputeFormSchema = z.object({
  message: z
    .string()
    .trim()
    .min(3, 'Enter a response of at least 3 characters')
    .max(2000, 'Response must not exceed 2000 characters'),
});

export const resolveDisputeFormSchema = z.object({
  resolution: z.enum(['FULL_REFUND', 'PARTIAL_REFUND', 'NO_REFUND']),
  refundAmountRupees: z.coerce.number().min(0).optional().default(0),
  resolutionNote: z
    .string()
    .trim()
    .min(5, 'Resolution note must be at least 5 characters')
    .max(1000, 'Resolution note must not exceed 1000 characters'),
});
