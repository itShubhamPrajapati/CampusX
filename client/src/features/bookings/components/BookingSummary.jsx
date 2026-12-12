import { formatPaiseToINR } from '../../../utils/formatters.js';
import { formatReadableDate } from '../bookingDateUtils.js';

export function BookingSummary({
  startDate,
  endDate,
  rentalDays,
  priceEstimate,
  timeZone = 'Asia/Kolkata',
}) {
  if (!startDate || !endDate || !priceEstimate) return null;

  return (
    <div className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/50 p-4 text-sm">
      <div className="flex items-center justify-between text-xs text-neutral-600">
        <span>Dates ({timeZone})</span>
        <span className="font-semibold text-neutral-900">
          {formatReadableDate(startDate)} → {formatReadableDate(endDate)} ({rentalDays}{' '}
          {rentalDays === 1 ? 'day' : 'days'})
        </span>
      </div>

      <div className="space-y-1.5 border-t border-brand-100 pt-2.5 text-xs">
        <div className="flex justify-between text-neutral-600">
          <span>
            Rental Charge ({priceEstimate.pricingMethod?.replace(/_/g, ' ').toLowerCase() || 'daily'})
          </span>
          <span className="font-semibold text-neutral-900">
            {formatPaiseToINR(priceEstimate.rentalPaise, { compactWholeRupees: true })}
          </span>
        </div>
        <div className="flex justify-between text-neutral-600">
          <span>Refundable Security Deposit</span>
          <span className="font-semibold text-neutral-900">
            {formatPaiseToINR(priceEstimate.depositPaise, { compactWholeRupees: true })}
          </span>
        </div>
        <div className="flex justify-between border-t border-brand-100 pt-1.5 text-sm font-bold text-neutral-900">
          <span>Estimated Total</span>
          <span>
            {formatPaiseToINR(priceEstimate.estimatedTotalPaise, { compactWholeRupees: true })}
          </span>
        </div>
      </div>
    </div>
  );
}
