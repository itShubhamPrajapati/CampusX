import { z } from 'zod';

export const consumeHandoverCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(16, 'Handover code is too short or invalid.')
    .max(256, 'Handover code exceeds maximum allowed length.'),
});
