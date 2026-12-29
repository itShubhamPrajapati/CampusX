import { formatPaiseToINR } from '../../../utils/formatters.js';
import { formatReadableDate } from '../bookingDateUtils.js';

export function BookingSummary({
  startDate,
  endDate,
  rentalDays,
  perDayPaise = null,
  priceEstimate,
  timeZone = 'Asia/Kolkata',
}) {
  if (!startDate || !endDate || !priceEstimate) return null;

  return (
    <div className="space-y-3 rounded-xl border border-outline bg-background p-4 text-sm tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-secondary-text">
        <span>Dates ({timeZone})</span>
        <span className="font-semibold text-on-surface">
          {formatReadableDate(startDate)} → {formatReadableDate(endDate)} ({rentalDays}{' '}
          {rentalDays === 1 ? 'day' : 'days'})
        </span>
      </div>

      <div className="space-y-1.5 border-t border-outline pt-2.5 text-xs">
        {Number.isInteger(perDayPaise) && perDayPaise > 0 && (
          <div className="flex justify-between text-secondary-text">
            <span>Daily Rate</span>
            <span className="font-semibold text-on-surface">
              {formatPaiseToINR(perDayPaise, { compactWholeRupees: true })}/day
            </span>
          </div>
        )}
        <div className="flex justify-between text-secondary-text">
          <span>
            Rental Subtotal (
            {priceEstimate.pricingMethod?.replace(/_/g, ' ').toLowerCase() || 'daily'})
          </span>
          <span className="font-semibold text-on-surface">
            {formatPaiseToINR(priceEstimate.rentalPaise, { compactWholeRupees: true })}
          </span>
        </div>
        <div className="flex justify-between text-secondary-text">
          <span>Refundable Security Deposit</span>
          <span className="font-semibold text-on-surface">
            {formatPaiseToINR(priceEstimate.depositPaise, { compactWholeRupees: true })}
          </span>
        </div>
        <div className="flex justify-between border-t border-outline pt-2 text-sm font-bold text-on-surface">
          <span>Estimated Total Payable</span>
          <span>
            {formatPaiseToINR(priceEstimate.estimatedTotalPaise, { compactWholeRupees: true })}
          </span>
        </div>
      </div>
    </div>
  );
}
