import { differenceInCalendarDays } from 'date-fns';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidTimeZone(timeZone) {
  if (!timeZone || typeof timeZone !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function resolveCampusTimeZone(timeZone) {
  if (timeZone && isValidTimeZone(timeZone)) {
    return timeZone;
  }
  return env.DEFAULT_CAMPUS_TIMEZONE || 'Asia/Kolkata';
}

/**
 * Strictly validates YYYY-MM-DD and ensures the calendar date actually exists.
 */
export function parseDateOnlyString(dateStr, fieldName = 'date') {
  if (typeof dateStr !== 'string' || !DATE_ONLY_REGEX.test(dateStr)) {
    throw new ApiError(
      400,
      `${fieldName} must be in YYYY-MM-DD format.`,
      'INVALID_DATE_FORMAT'
    );
  }

  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(probe.getTime()) ||
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new ApiError(400, `${fieldName} is not a valid calendar date.`, 'INVALID_CALENDAR_DATE');
  }

  return { year, month, day, dateStr };
}

/**
 * Converts a local YYYY-MM-DD date midnight in the college timezone into UTC Date.
 */
export function localDateToUtcMidnight(dateStr, timeZone = env.DEFAULT_CAMPUS_TIMEZONE) {
  const { dateStr: validDate } = parseDateOnlyString(dateStr);
  const safeTz = resolveCampusTimeZone(timeZone);
  return fromZonedTime(`${validDate}T00:00:00.000`, safeTz);
}

/**
 * Converts a stored UTC Date into a YYYY-MM-DD local calendar date string in the college timezone.
 */
export function utcDateToLocalDateString(utcDate, timeZone = env.DEFAULT_CAMPUS_TIMEZONE) {
  const dateObj = utcDate instanceof Date ? utcDate : new Date(utcDate);
  if (Number.isNaN(dateObj.getTime())) {
    throw new ApiError(400, 'Invalid UTC timestamp.', 'INVALID_TIMESTAMP');
  }
  const safeTz = resolveCampusTimeZone(timeZone);
  return formatInTimeZone(dateObj, safeTz, 'yyyy-MM-dd');
}

export function getTodayLocalDateString(
  timeZone = env.DEFAULT_CAMPUS_TIMEZONE,
  now = new Date()
) {
  const safeTz = resolveCampusTimeZone(timeZone);
  return formatInTimeZone(now, safeTz, 'yyyy-MM-dd');
}

/**
 * Calculates calendar rental days for half-open [startDate, endDate).
 * Example: 2026-12-10 to 2026-12-15 -> 5 rental days.
 */
export function calculateRentalDays(startDateStr, endDateStr) {
  const start = parseDateOnlyString(startDateStr, 'startDate');
  const end = parseDateOnlyString(endDateStr, 'endDate');

  const startUtcCalendar = new Date(Date.UTC(start.year, start.month - 1, start.day));
  const endUtcCalendar = new Date(Date.UTC(end.year, end.month - 1, end.day));

  return differenceInCalendarDays(endUtcCalendar, startUtcCalendar);
}

/**
 * Validates booking date rules and returns UTC [startAt, endAt) boundaries + rentalDays.
 */
export function validateBookingDateRange({
  startDate,
  endDate,
  timeZone = env.DEFAULT_CAMPUS_TIMEZONE,
  minRentalDays = 1,
  maxRentalDays = 30,
  now = new Date(),
}) {
  const safeTz = resolveCampusTimeZone(timeZone);
  parseDateOnlyString(startDate, 'startDate');
  parseDateOnlyString(endDate, 'endDate');

  const todayLocal = getTodayLocalDateString(safeTz, now);
  if (startDate < todayLocal) {
    throw new ApiError(
      400,
      'Rental start date cannot be in the past.',
      'PAST_BOOKING_DATE'
    );
  }

  const rentalDays = calculateRentalDays(startDate, endDate);
  if (rentalDays <= 0) {
    throw new ApiError(
      400,
      'Return date must be at least one day after the start date.',
      'INVALID_DATE_RANGE'
    );
  }

  if (rentalDays < minRentalDays) {
    throw new ApiError(
      400,
      `Minimum rental duration for this item is ${minRentalDays} ${minRentalDays === 1 ? 'day' : 'days'}.`,
      'MIN_RENTAL_DURATION_NOT_MET'
    );
  }

  if (rentalDays > maxRentalDays) {
    throw new ApiError(
      400,
      `Maximum rental duration for this item is ${maxRentalDays} days.`,
      'MAX_RENTAL_DURATION_EXCEEDED'
    );
  }

  const startAt = localDateToUtcMidnight(startDate, safeTz);
  const endAt = localDateToUtcMidnight(endDate, safeTz);

  return {
    startDate,
    endDate,
    startAt,
    endAt,
    rentalDays,
    timeZone: safeTz,
  };
}
