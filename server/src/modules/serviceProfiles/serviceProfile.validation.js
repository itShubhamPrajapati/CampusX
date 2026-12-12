import { z } from 'zod';

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

export const providerUserIdParamSchema = z.object({
  userId: objectIdSchema,
});

export const portfolioItemIdParamSchema = z.object({
  itemId: objectIdSchema,
});

const skillItemSchema = z
  .string()
  .trim()
  .min(1, 'Skill cannot be empty')
  .max(40, 'Each skill must not exceed 40 characters');

export const createServiceProfileSchema = z.object({
  headline: z
    .string()
    .trim()
    .min(5, 'Headline must be at least 5 characters')
    .max(100, 'Headline must not exceed 100 characters'),
  bio: z
    .string()
    .trim()
    .max(1000, 'Bio must not exceed 1000 characters')
    .optional()
    .default(''),
  skills: z
    .array(skillItemSchema)
    .max(10, 'You can add at most 10 skills')
    .optional()
    .default([]),
  isAvailable: z.boolean().optional().default(true),
});

export const updateServiceProfileSchema = z.object({
  headline: z
    .string()
    .trim()
    .min(5, 'Headline must be at least 5 characters')
    .max(100, 'Headline must not exceed 100 characters')
    .optional(),
  bio: z.string().trim().max(1000, 'Bio must not exceed 1000 characters').optional(),
  skills: z.array(skillItemSchema).max(10, 'You can add at most 10 skills').optional(),
  isAvailable: z.boolean().optional(),
});

export const addPortfolioItemSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Portfolio title must be at least 2 characters')
    .max(80, 'Portfolio title must not exceed 80 characters'),
  description: z
    .string()
    .trim()
    .max(300, 'Portfolio description must not exceed 300 characters')
    .optional()
    .default(''),
});
