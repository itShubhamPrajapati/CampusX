import { z } from 'zod';
import { SERVICE_CATEGORY_KEYS } from './serviceCategories.js';

export function serviceRupeesToPaise(value) {
  if (value === '' || value === null || value === undefined) return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export function parseTagsInput(raw) {
  return String(raw || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 10);
}

export const providerProfileFormSchema = z.object({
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
  skillsText: z.string().trim().max(450).optional().default(''),
  isAvailable: z.boolean().default(true),
});

export const portfolioItemFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Portfolio title must be at least 2 characters')
    .max(80, 'Portfolio title must not exceed 80 characters'),
  description: z
    .string()
    .trim()
    .max(300, 'Description must not exceed 300 characters')
    .optional()
    .default(''),
});

export const serviceFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'Service title must be at least 5 characters')
    .max(100, 'Service title must not exceed 100 characters'),
  category: z.enum(SERVICE_CATEGORY_KEYS, {
    errorMap: () => ({ message: 'Select a valid service category' }),
  }),
  description: z
    .string()
    .trim()
    .min(30, 'Service description must be at least 30 characters')
    .max(3000, 'Service description must not exceed 3000 characters'),
  tagsText: z.string().trim().max(350).optional().default(''),
  priceRupees: z.coerce
    .number({ invalid_type_error: 'Enter a valid service price in INR' })
    .min(50, 'Minimum suggested service price is ₹50')
    .max(50000, 'Maximum service price is ₹50,000'),
  deliveryDays: z.coerce
    .number({ invalid_type_error: 'Enter delivery days between 1 and 30' })
    .int('Delivery days must be a whole number')
    .min(1, 'Delivery time must be at least 1 day')
    .max(30, 'Delivery time cannot exceed 30 days'),
  revisionsAllowed: z.coerce
    .number({ invalid_type_error: 'Enter revisions allowed (0 to 5)' })
    .int('Revisions must be a whole number')
    .min(0, 'Revisions cannot be negative')
    .max(5, 'Revisions cannot exceed 5'),
  requirementsPrompt: z
    .string()
    .trim()
    .max(1000, 'Requirements prompt must not exceed 1000 characters')
    .optional()
    .default(''),
  policyAccepted: z.literal(true, {
    errorMap: () => ({
      message: 'Please confirm this listing follows CampusX academic integrity & copyright rules.',
    }),
  }),
});

export function buildServicePayload(formValues) {
  return {
    title: formValues.title.trim(),
    category: formValues.category,
    description: formValues.description.trim(),
    tags: parseTagsInput(formValues.tagsText),
    pricing: {
      fixedPricePaise: serviceRupeesToPaise(formValues.priceRupees),
    },
    deliveryDays: Number(formValues.deliveryDays),
    revisionsAllowed: Number(formValues.revisionsAllowed),
    requirementsPrompt: (formValues.requirementsPrompt || '').trim(),
    policyAccepted: Boolean(formValues.policyAccepted),
  };
}
