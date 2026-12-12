import { ApiError } from '../../utils/ApiError.js';

function assertSafePositiveInt(value, fieldName) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new ApiError(400, `${fieldName} must be a positive safe integer.`, 'INVALID_PRICE_VALUE');
  }
}

function assertSafeNonNegativeInt(value, fieldName) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new ApiError(
      400,
      `${fieldName} must be a non-negative safe integer.`,
      'INVALID_PRICE_VALUE'
    );
  }
}

/**
 * Calculates rental total and estimated total in integer paise.
 * Selects the lower valid amount between daily-only and mixed weekly+daily pricing.
 */
export function calculateBookingPrice({
  perDayPaise,
  perWeekPaise = null,
  depositPaise,
  rentalDays,
}) {
  assertSafePositiveInt(perDayPaise, 'perDayPaise');
  assertSafeNonNegativeInt(depositPaise, 'depositPaise');
  assertSafePositiveInt(rentalDays, 'rentalDays');

  if (rentalDays > 365) {
    throw new ApiError(400, 'Rental duration exceeds allowed calculation limit.', 'INVALID_DURATION');
  }

  if (perWeekPaise !== null && perWeekPaise !== undefined) {
    assertSafePositiveInt(perWeekPaise, 'perWeekPaise');
  }

  const dailyTotalPaise = rentalDays * perDayPaise;
  if (!Number.isSafeInteger(dailyTotalPaise)) {
    throw new ApiError(400, 'Calculated daily total exceeds safe integer limit.', 'PRICE_OVERFLOW');
  }

  let rentalTotalPaise = dailyTotalPaise;
  let pricingMethod = 'DAILY';
  let fullWeeks = 0;
  let remainingDays = rentalDays;

  if (perWeekPaise !== null && perWeekPaise !== undefined) {
    fullWeeks = Math.floor(rentalDays / 7);
    remainingDays = rentalDays % 7;

    const weeklyPortion = fullWeeks * perWeekPaise;
    const remainderPortion = remainingDays * perDayPaise;
    const weeklyPlanPaise = weeklyPortion + remainderPortion;

    if (
      !Number.isSafeInteger(weeklyPortion) ||
      !Number.isSafeInteger(remainderPortion) ||
      !Number.isSafeInteger(weeklyPlanPaise)
    ) {
      throw new ApiError(
        400,
        'Calculated weekly total exceeds safe integer limit.',
        'PRICE_OVERFLOW'
      );
    }

    if (weeklyPlanPaise < dailyTotalPaise) {
      rentalTotalPaise = weeklyPlanPaise;
      pricingMethod = fullWeeks > 0 && remainingDays > 0 ? 'WEEKLY_PLUS_DAILY' : 'WEEKLY';
    }
  }

  const estimatedTotalPaise = rentalTotalPaise + depositPaise;
  if (!Number.isSafeInteger(estimatedTotalPaise)) {
    throw new ApiError(400, 'Estimated total exceeds safe integer limit.', 'PRICE_OVERFLOW');
  }

  return {
    currency: 'INR',
    perDayPaise,
    perWeekPaise: perWeekPaise ?? null,
    rentalDays,
    fullWeeks,
    remainingDays,
    dailyTotalPaise,
    rentalTotalPaise,
    depositPaise,
    estimatedTotalPaise,
    pricingMethod,
  };
}
