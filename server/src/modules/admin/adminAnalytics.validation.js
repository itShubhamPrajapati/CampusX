import mongoose from 'mongoose';
import { z } from 'zod';
import { AUDIT_TARGET_TYPES } from '../../models/AuditLog.js';
import {
  LISTING_TYPES,
  MARKETPLACE_CATEGORIES,
  MODERATION_STATUSES,
  RENTAL_STATUSES,
  SELLER_TYPES,
} from '../../models/RentalItem.js';
import { ACCOUNT_STATUSES, ACADEMIC_YEARS, VERIFICATION_STATUSES } from '../../models/User.js';
import { SERVICE_CATEGORIES } from '../services/serviceCategories.js';
import { SERVICE_STATUSES } from '../../models/Service.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  getTodayLocalDateString,
  localDateToUtcMidnight,
  parseDateOnlyString,
} from '../../utils/dateHelpers.js';

const objectIdString = z
  .string()
  .trim()
  .refine((value) => mongoose.Types.ObjectId.isValid(value), {
    message: 'Invalid identifier format',
  });

const dateOnlyOptional = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format')
  .optional();

export const ANALYTICS_PRESETS = ['7d', '30d', '90d', 'academic_year', 'custom'];

export const analyticsQuerySchema = z
  .object({
    preset: z.enum(ANALYTICS_PRESETS).optional().default('30d'),
    fromDate: dateOnlyOptional,
    toDate: dateOnlyOptional,
    collegeId: objectIdString.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.preset === 'custom' && (!data.fromDate || !data.toDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fromDate'],
        message: 'fromDate and toDate are required when preset is custom',
      });
    }
  });

function shiftDateStringDays(dateStr, deltaDays) {
  const { year, month, day } = parseDateOnlyString(dateStr);
  const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return shifted.toISOString().slice(0, 10);
}

/**
 * Resolves bounded date ranges in Asia/Kolkata calendar days for consistent period comparisons.
 */
export function resolveAnalyticsWindow(query = {}) {
  const timeZone = 'Asia/Kolkata';
  const todayStr = getTodayLocalDateString(timeZone);
  const preset = query.preset || '30d';

  let startStr;
  let endStr = todayStr;

  if (preset === 'custom') {
    parseDateOnlyString(query.fromDate, 'fromDate');
    parseDateOnlyString(query.toDate, 'toDate');
    startStr = query.fromDate;
    endStr = query.toDate;
  } else if (preset === '7d') {
    startStr = shiftDateStringDays(todayStr, -6);
  } else if (preset === '90d') {
    startStr = shiftDateStringDays(todayStr, -89);
  } else if (preset === 'academic_year') {
    const [yearNum, monthNum] = todayStr.split('-').map(Number);
    const startYear = monthNum >= 7 ? yearNum : yearNum - 1;
    startStr = `${startYear}-07-01`;
  } else {
    startStr = shiftDateStringDays(todayStr, -29);
  }

  if (startStr > endStr) {
    throw new ApiError(400, 'fromDate cannot be later than toDate.', 'INVALID_DATE_RANGE');
  }

  const fromUtc = localDateToUtcMidnight(startStr, timeZone);
  const toUtcStart = localDateToUtcMidnight(endStr, timeZone);
  const toUtc = new Date(toUtcStart.getTime() + 24 * 60 * 60 * 1000);
  const spanDays = Math.round((toUtc.getTime() - fromUtc.getTime()) / (24 * 60 * 60 * 1000));

  if (spanDays > 366) {
    throw new ApiError(
      400,
      'Analytics date range cannot exceed 366 days.',
      'DATE_RANGE_TOO_LARGE'
    );
  }

  const prevToUtc = new Date(fromUtc.getTime());
  const prevFromUtc = new Date(fromUtc.getTime() - spanDays * 24 * 60 * 60 * 1000);

  return {
    preset,
    timeZone,
    startDate: startStr,
    endDate: endStr,
    spanDays,
    fromUtc,
    toUtc,
    prevFromUtc,
    prevToUtc,
  };
}

export const adminUsersQuerySchema = z.object({
  search: z.string().trim().max(80).optional().default(''),
  verificationStatus: z.enum(['ALL', ...VERIFICATION_STATUSES]).optional().default('ALL'),
  accountStatus: z.enum(['ALL', ...ACCOUNT_STATUSES]).optional().default('ALL'),
  academicYear: z.enum(['ALL', ...ACADEMIC_YEARS]).optional().default('ALL'),
  department: z.string().trim().max(80).optional().default(''),
  collegeId: objectIdString.optional(),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const updateUserAccountStatusSchema = z.object({
  accountStatus: z.enum(ACCOUNT_STATUSES),
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters for administrative audit records')
    .max(500, 'Reason must not exceed 500 characters'),
  confirm: z.literal(true, {
    errorMap: () => ({ message: 'Explicit confirmation is required for account status changes' }),
  }),
});

export const adminRentalsQuerySchema = z.object({
  search: z.string().trim().max(80).optional().default(''),
  category: z.enum(['ALL', ...MARKETPLACE_CATEGORIES]).optional().default('ALL'),
  status: z.enum(['ALL', ...RENTAL_STATUSES]).optional().default('ALL'),
  listingType: z.enum(['ALL', ...LISTING_TYPES]).optional().default('ALL'),
  sellerType: z.enum(['ALL', ...SELLER_TYPES]).optional().default('ALL'),
  moderationStatus: z.enum(['ALL', ...MODERATION_STATUSES]).optional().default('ALL'),
  collegeId: objectIdString.optional(),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const adminModerateListingApprovalSchema = z
  .object({
    moderationStatus: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED']),
    reason: z.string().trim().max(500).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if ((val.moderationStatus === 'REJECTED' || val.moderationStatus === 'SUSPENDED') && val.reason.length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Provide a clear moderation reason (at least 5 characters) when rejecting or suspending a listing.',
      });
    }
  });

export const adminServicesQuerySchema = z.object({
  search: z.string().trim().max(80).optional().default(''),
  category: z.enum(['ALL', ...SERVICE_CATEGORIES]).optional().default('ALL'),
  status: z.enum(['ALL', ...SERVICE_STATUSES]).optional().default('ALL'),
  collegeId: objectIdString.optional(),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const adminModerateListingStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED', 'ARCHIVED']),
  reason: z
    .string()
    .trim()
    .min(10, 'Moderation reason must be at least 10 characters')
    .max(500, 'Reason must not exceed 500 characters'),
});

export const adminTransactionsQuerySchema = z.object({
  tab: z
    .enum(['bookings', 'serviceOrders', 'purchaseOrders', 'payments', 'depositHolds'])
    .optional()
    .default('bookings'),
  provider: z.enum(['ALL', 'MOCK', 'RAZORPAY']).optional().default('ALL'),
  search: z.string().trim().max(80).optional().default(''),
  status: z.string().trim().max(40).optional().default('ALL'),
  fromDate: dateOnlyOptional,
  toDate: dateOnlyOptional,
  collegeId: objectIdString.optional(),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const adminAuditLogsQuerySchema = z.object({
  action: z.string().trim().max(100).optional().default(''),
  targetType: z.enum(['ALL', ...AUDIT_TARGET_TYPES]).optional().default('ALL'),
  actorId: objectIdString.optional(),
  fromDate: dateOnlyOptional,
  toDate: dateOnlyOptional,
  collegeId: objectIdString.optional(),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const EXPORT_DATASETS = [
  'students',
  'rentals',
  'services',
  'bookings',
  'service-orders',
  'reviews',
  'disputes',
];

export const exportDatasetParamSchema = z.object({
  dataset: z.enum(EXPORT_DATASETS),
});

export const exportQuerySchema = z.object({
  preset: z.enum(ANALYTICS_PRESETS).optional().default('30d'),
  fromDate: dateOnlyOptional,
  toDate: dateOnlyOptional,
  collegeId: objectIdString.optional(),
});

export const adminSettingsQuerySchema = z.object({
  collegeId: objectIdString.optional(),
});

export const updateAdminSettingsSchema = z
  .object({
    scope: z.enum(['GLOBAL', 'COLLEGE']),
    collegeId: objectIdString.optional(),
    announcementText: z.string().trim().max(400).optional(),
    maintenanceBannerText: z.string().trim().max(300).optional(),
    maintenanceMode: z.boolean().optional(),
    rentalsEnabled: z.boolean().optional(),
    servicesEnabled: z.boolean().optional(),
    registrationEnabled: z.boolean().optional(),
    marketplaceSalesEnabled: z.boolean().optional(),
    collegeStoreEnabled: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.announcementText !== undefined ||
      data.maintenanceBannerText !== undefined ||
      data.maintenanceMode !== undefined ||
      data.rentalsEnabled !== undefined ||
      data.servicesEnabled !== undefined ||
      data.registrationEnabled !== undefined ||
      data.marketplaceSalesEnabled !== undefined ||
      data.collegeStoreEnabled !== undefined,
    { message: 'Provide at least one setting field to update' }
  );

export const resourceIdParamSchema = z.object({
  id: objectIdString,
});
