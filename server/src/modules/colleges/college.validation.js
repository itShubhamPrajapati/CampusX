import { z } from 'zod';

export const listPublicCollegesQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});
