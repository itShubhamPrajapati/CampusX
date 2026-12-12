import { z } from 'zod';

export const SERVICE_ORDER_STATUS_OPTIONS = [
  { value: 'ALL', label: 'All' },
  { value: 'REQUESTED', label: 'Requested' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'PAYMENT_PENDING', label: 'Payment Pending' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'REVISION_REQUESTED', label: 'Revision Requested' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'EXPIRED', label: 'Expired' },
];

export const serviceRequirementsFormSchema = z.object({
  description: z
    .string()
    .trim()
    .min(10, 'Describe your project requirements clearly (at least 10 characters)')
    .max(2500, 'Requirements description must not exceed 2500 characters'),
});

export const deliverWorkFormSchema = z.object({
  message: z
    .string()
    .trim()
    .min(5, 'Include a delivery note of at least 5 characters')
    .max(2000, 'Delivery note must not exceed 2000 characters'),
});

export const revisionRequestFormSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Describe the changes needed (at least 5 characters)')
    .max(1500, 'Revision reason must not exceed 1500 characters'),
});

export const cancelServiceOrderFormSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Provide a brief cancellation reason (at least 3 characters)')
    .max(500, 'Reason must not exceed 500 characters'),
});
