import { z } from 'zod';

export const RENTAL_CATEGORY_OPTIONS = [
  { value: 'ACADEMIC', label: 'Academic' },
  { value: 'LABORATORY', label: 'Laboratory' },
  { value: 'ENGINEERING', label: 'Engineering' },
  { value: 'PHOTOGRAPHY', label: 'Photography' },
  { value: 'ELECTRONICS', label: 'Electronics' },
  { value: 'SPORTS', label: 'Sports' },
  { value: 'OTHER', label: 'Other' },
];

export const RENTAL_CONDITION_OPTIONS = [
  { value: 'NEW', label: 'New' },
  { value: 'LIKE_NEW', label: 'Like New' },
  { value: 'GOOD', label: 'Good' },
  { value: 'FAIR', label: 'Fair' },
];

export const RENTAL_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
];

export const RENTAL_STATUS_OPTIONS = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'ARCHIVED', label: 'Archived' },
];

export function formatCategoryLabel(category) {
  return (
    RENTAL_CATEGORY_OPTIONS.find((item) => item.value === category)?.label || category || 'Other'
  );
}

export function formatConditionLabel(condition) {
  return (
    RENTAL_CONDITION_OPTIONS.find((item) => item.value === condition)?.label || condition || 'Good'
  );
}

export function rupeesToPaise(rupeesValue) {
  if (rupeesValue === '' || rupeesValue === null || rupeesValue === undefined) {
    return null;
  }
  const numeric = Number(rupeesValue);
  if (!Number.isFinite(numeric)) return null;
  return Math.round(numeric * 100);
}

export function paiseToRupeesInput(paise) {
  if (!Number.isInteger(paise)) return '';
  return String(paise / 100);
}

const currencyRupeesSchema = ({ required = true, allowZero = false, label = 'Amount' }) =>
  z
    .string()
    .trim()
    .refine(
      (val) => {
        if (!required && val === '') return true;
        if (required && val === '') return false;
        return /^\d+(\.\d{1,2})?$/.test(val);
      },
      {
        message: required
          ? `${label} must be a valid rupee amount (up to 2 decimals)`
          : `${label} must be a valid rupee amount (up to 2 decimals)`,
      }
    )
    .refine(
      (val) => {
        if (!required && val === '') return true;
        const num = Number(val);
        return allowZero ? num >= 0 : num > 0;
      },
      {
        message: allowZero
          ? `${label} cannot be negative`
          : `${label} must be greater than ₹0`,
      }
    );

export const rentalFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(5, 'Title must be at least 5 characters')
      .max(100, 'Title must not exceed 100 characters'),
    category: z.enum(
      ['ACADEMIC', 'LABORATORY', 'ENGINEERING', 'PHOTOGRAPHY', 'ELECTRONICS', 'SPORTS', 'OTHER'],
      { errorMap: () => ({ message: 'Select a category' }) }
    ),
    brand: z.string().trim().max(80, 'Brand must not exceed 80 characters').optional().default(''),
    description: z
      .string()
      .trim()
      .min(20, 'Description must be at least 20 characters')
      .max(2000, 'Description must not exceed 2000 characters'),
    condition: z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'], {
      errorMap: () => ({ message: 'Select item condition' }),
    }),
    perDayRupees: currencyRupeesSchema({ required: true, allowZero: false, label: 'Daily price' }),
    perWeekRupees: currencyRupeesSchema({
      required: false,
      allowZero: false,
      label: 'Weekly price',
    }),
    depositRupees: currencyRupeesSchema({
      required: true,
      allowZero: true,
      label: 'Security deposit',
    }),
    minRentalDays: z.coerce
      .number()
      .int('Minimum rental days must be a whole number')
      .min(1, 'Minimum rental duration is 1 day')
      .max(30, 'Maximum 30 days'),
    maxRentalDays: z.coerce
      .number()
      .int('Maximum rental days must be a whole number')
      .min(1, 'Maximum rental duration is at least 1 day')
      .max(30, 'Maximum rental duration cannot exceed 30 days'),
    pickupLocation: z
      .string()
      .trim()
      .min(3, 'Enter a campus pickup point (min 3 characters)')
      .max(100, 'Pickup location must not exceed 100 characters'),
    pickupInstructions: z
      .string()
      .trim()
      .max(300, 'Pickup instructions must not exceed 300 characters')
      .optional()
      .default(''),
  })
  .refine((data) => data.maxRentalDays >= data.minRentalDays, {
    message: 'Maximum rental days must be greater than or equal to minimum rental days',
    path: ['maxRentalDays'],
  });

export function buildRentalPayload(values) {
  return {
    title: values.title.trim(),
    category: values.category,
    brand: (values.brand || '').trim(),
    description: values.description.trim(),
    condition: values.condition,
    pricing: {
      perDayPaise: rupeesToPaise(values.perDayRupees),
      perWeekPaise: values.perWeekRupees ? rupeesToPaise(values.perWeekRupees) : null,
    },
    depositPaise: rupeesToPaise(values.depositRupees),
    minRentalDays: Number(values.minRentalDays),
    maxRentalDays: Number(values.maxRentalDays),
    pickupLocation: values.pickupLocation.trim(),
    pickupInstructions: (values.pickupInstructions || '').trim(),
  };
}
