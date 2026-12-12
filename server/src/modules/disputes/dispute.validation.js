import { z } from 'zod';
import {
  DISPUTE_REASON_CATEGORIES,
  DISPUTE_RESOLUTIONS,
  DISPUTE_STATUSES,
} from '../../models/Dispute.js';

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

export const disputeIdParamSchema = z.object({
  id: objectIdSchema,
});

export const disputeEvidenceParamSchema = z.object({
  id: objectIdSchema,
  evidenceId: z
    .string()
    .trim()
    .regex(/^[a-f0-9-]{36}$/i, 'Invalid evidence identifier format'),
});

export const openDisputeSchema = z.object({
  reasonCategory: z.enum(DISPUTE_REASON_CATEGORIES),
  title: z
    .string()
    .trim()
    .min(4, 'Dispute title must be at least 4 characters')
    .max(140, 'Dispute title must not exceed 140 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Please explain what happened in at least 10 characters')
    .max(2000, 'Dispute description must not exceed 2000 characters'),
  requestedDeductionPaise: z.coerce
    .number()
    .int('Requested deduction must be an integer amount in paise')
    .min(0)
    .optional()
    .default(0),
});

export const respondDisputeSchema = z.object({
  message: z
    .string()
    .trim()
    .min(3, 'Response message must be at least 3 characters')
    .max(2000, 'Response message must not exceed 2000 characters'),
});

export const listDisputesQuerySchema = z.object({
  status: z.enum([...DISPUTE_STATUSES, 'ALL']).optional().default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const resolveDisputeSchema = z.object({
  resolution: z.enum(DISPUTE_RESOLUTIONS),
  refundAmountPaise: z.coerce.number().int().min(0).optional(),
  forfeitedAmountPaise: z.coerce.number().int().min(0).optional(),
  resolutionNote: z
    .string()
    .trim()
    .min(5, 'Resolution note must be at least 5 characters')
    .max(1000, 'Resolution note must not exceed 1000 characters'),
});
