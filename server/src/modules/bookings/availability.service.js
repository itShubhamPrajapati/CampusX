import { Booking } from '../../models/Booking.js';
import { College } from '../../models/College.js';
import { RentalItem } from '../../models/RentalItem.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  calculateRentalDays,
  localDateToUtcMidnight,
  parseDateOnlyString,
  resolveCampusTimeZone,
  utcDateToLocalDateString,
  validateBookingDateRange,
} from '../../utils/dateHelpers.js';
import { calculateBookingPrice } from './pricing.service.js';

/**
 * Blocking booking statuses for Phase 4.
 * Phase 5 will extend this list with PAYMENT_PENDING, CONFIRMED, ACTIVE,
 * RETURN_REQUESTED, and DISPUTED.
 */
export const EXPIRING_HOLD_STATUSES = Object.freeze(['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING']);
export const COMMITTED_BOOKING_STATUSES = Object.freeze([
  'CONFIRMED',
  'ACTIVE',
  'RETURN_REQUESTED',
  'DISPUTED',
]);
export const BLOCKING_BOOKING_STATUSES = Object.freeze([
  ...EXPIRING_HOLD_STATUSES,
  ...COMMITTED_BOOKING_STATUSES,
]);

export function buildBlockingHoldFilter(now = new Date()) {
  return {
    $or: [
      {
        status: { $in: EXPIRING_HOLD_STATUSES },
        holdExpiresAt: { $gt: now },
      },
      {
        status: { $in: COMMITTED_BOOKING_STATUSES },
      },
    ],
  };
}

export async function findConflictingBooking({
  itemId,
  startAt,
  endAt,
  now = new Date(),
  session = null,
}) {
  const query = Booking.findOne({
    itemId,
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
    ...buildBlockingHoldFilter(now),
  }).select('_id startAt endAt status holdExpiresAt');

  if (session) {
    query.session(session);
  }

  return query;
}

/**
 * Deduplicates and merges overlapping or adjacent [startDate, endDate) ranges.
 */
export function mergeBlockedDateRanges(ranges = []) {
  if (!Array.isArray(ranges) || ranges.length === 0) return [];

  const sorted = [...ranges].sort((a, b) => {
    if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
    return a.endDate.localeCompare(b.endDate);
  });

  const merged = [{ startDate: sorted[0].startDate, endDate: sorted[0].endDate }];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const last = merged[merged.length - 1];

    if (current.startDate <= last.endDate) {
      if (current.endDate > last.endDate) {
        last.endDate = current.endDate;
      }
    } else {
      merged.push({ startDate: current.startDate, endDate: current.endDate });
    }
  }

  return merged;
}

async function resolveItemAndCollegeTimeZone(user, itemId) {
  const item = await RentalItem.findById(itemId).select(
    '_id ownerId collegeId pricing depositPaise minRentalDays maxRentalDays status bookingLockVersion'
  );

  if (!item) {
    throw new ApiError(404, 'Rental listing not found.', 'RENTAL_NOT_FOUND');
  }

  const itemCollegeId = item.collegeId ? String(item.collegeId) : '';
  const userCollegeId = user?.collegeId ? String(user.collegeId) : '';

  if (itemCollegeId !== userCollegeId) {
    throw new ApiError(
      403,
      'You cannot access availability for listings outside your college.',
      'COLLEGE_ACCESS_DENIED'
    );
  }

  let timeZone = resolveCampusTimeZone();
  if (item.collegeId) {
    const college = await College.findById(item.collegeId).select('timezone status');
    if (college?.timezone) {
      timeZone = resolveCampusTimeZone(college.timezone);
    }
  }

  return { item, timeZone };
}

export async function getItemAvailabilityCalendar(user, itemId, { fromDate, toDate }) {
  const { item, timeZone } = await resolveItemAndCollegeTimeZone(user, itemId);

  parseDateOnlyString(fromDate, 'fromDate');
  parseDateOnlyString(toDate, 'toDate');

  const spanDays = calculateRentalDays(fromDate, toDate);
  if (spanDays <= 0) {
    throw new ApiError(400, 'toDate must be later than fromDate.', 'INVALID_CALENDAR_WINDOW');
  }
  if (spanDays > 120) {
    throw new ApiError(
      400,
      'Availability calendar window cannot exceed 120 days.',
      'CALENDAR_WINDOW_TOO_LARGE'
    );
  }

  const fromAt = localDateToUtcMidnight(fromDate, timeZone);
  const toAt = localDateToUtcMidnight(toDate, timeZone);
  const now = new Date();

  if (item.status === 'ARCHIVED') {
    throw new ApiError(404, 'This rental listing is no longer available.', 'RENTAL_UNAVAILABLE');
  }

  const blockingDocs = await Booking.find({
    itemId: item._id,
    startAt: { $lt: toAt },
    endAt: { $gt: fromAt },
    ...buildBlockingHoldFilter(now),
  })
    .select('startAt endAt')
    .sort({ startAt: 1 })
    .lean();

  const clampedRanges = blockingDocs
    .map((doc) => {
      const clampedStart = doc.startAt > fromAt ? doc.startAt : fromAt;
      const clampedEnd = doc.endAt < toAt ? doc.endAt : toAt;
      const startLocal = utcDateToLocalDateString(clampedStart, timeZone);
      const endLocal = utcDateToLocalDateString(clampedEnd, timeZone);
      return { startDate: startLocal, endDate: endLocal };
    })
    .filter((range) => range.endDate > range.startDate);

  return {
    itemId: String(item._id),
    itemStatus: item.status,
    bookable: item.status === 'ACTIVE',
    timeZone,
    blockedRanges: mergeBlockedDateRanges(clampedRanges),
  };
}

export async function checkItemAvailability(user, itemId, { startDate, endDate }) {
  const { item, timeZone } = await resolveItemAndCollegeTimeZone(user, itemId);

  if (item.status !== 'ACTIVE') {
    return {
      available: false,
      message: 'This rental listing is currently paused or unavailable.',
    };
  }

  if (String(item.ownerId) === String(user.id)) {
    return {
      available: false,
      message: 'You cannot book your own rental listing.',
    };
  }

  const validatedDates = validateBookingDateRange({
    startDate,
    endDate,
    timeZone,
    minRentalDays: item.minRentalDays,
    maxRentalDays: item.maxRentalDays,
  });

  const conflict = await findConflictingBooking({
    itemId: item._id,
    startAt: validatedDates.startAt,
    endAt: validatedDates.endAt,
    now: new Date(),
  });

  if (conflict) {
    return {
      available: false,
      message: 'Selected dates are unavailable',
    };
  }

  const price = calculateBookingPrice({
    perDayPaise: item.pricing.perDayPaise,
    perWeekPaise: item.pricing.perWeekPaise,
    depositPaise: item.depositPaise,
    rentalDays: validatedDates.rentalDays,
  });

  return {
    available: true,
    rentalDays: validatedDates.rentalDays,
    timeZone,
    priceEstimate: {
      currency: price.currency,
      perDayPaise: price.perDayPaise,
      perWeekPaise: price.perWeekPaise,
      rentalPaise: price.rentalTotalPaise,
      depositPaise: price.depositPaise,
      estimatedTotalPaise: price.estimatedTotalPaise,
      pricingMethod: price.pricingMethod,
    },
  };
}
