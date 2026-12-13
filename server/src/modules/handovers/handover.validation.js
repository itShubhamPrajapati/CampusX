import { z } from 'zod';

export const consumeHandoverCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(8, 'Handover code is too short or invalid.')
    .max(256, 'Handover code exceeds maximum allowed length.'),
  bookingId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid booking identifier.')
    .optional(),
});
