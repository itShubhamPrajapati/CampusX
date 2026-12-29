import { formatPaiseToINR } from '../../../utils/formatters.js';

export function RentalPrice({
  perDayPaise,
  perWeekPaise = null,
  depositPaise = 0,
  compact = false,
}) {
  if (compact) {
    return (
      <div className="space-y-0.5 tabular-nums">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-base font-bold tracking-tight text-on-surface">
            {formatPaiseToINR(perDayPaise, { compactWholeRupees: true })}/day
          </span>
          {Number.isInteger(perWeekPaise) && perWeekPaise > 0 && (
            <span className="text-xs font-medium text-secondary-text">
              • {formatPaiseToINR(perWeekPaise, { compactWholeRupees: true })}/week
            </span>
          )}
        </div>
        <p className="text-xs font-medium text-secondary-text">
          {formatPaiseToINR(depositPaise, { compactWholeRupees: true })} refundable deposit
        </p>
      </div>
    );
  }

  return (
    <dl className="divide-y divide-outline text-sm tabular-nums">
      <div className="flex items-baseline justify-between gap-3 py-1.5 first:pt-0">
        <dt className="text-xs font-medium text-secondary-text">Daily Rate</dt>
        <dd className="font-display text-xl font-extrabold tracking-tight text-on-surface">
          {formatPaiseToINR(perDayPaise, { compactWholeRupees: true })}
          <span className="text-xs font-semibold text-secondary-text">/day</span>
        </dd>
      </div>
      {Number.isInteger(perWeekPaise) && perWeekPaise > 0 && (
        <div className="flex items-baseline justify-between gap-3 py-1.5">
          <dt className="text-xs font-medium text-secondary-text">Weekly Rate</dt>
          <dd className="font-semibold text-on-surface">
            {formatPaiseToINR(perWeekPaise, { compactWholeRupees: true })}
            <span className="text-xs font-medium text-secondary-text">/week</span>
          </dd>
        </div>
      )}
      <div className="flex items-baseline justify-between gap-3 py-1.5 last:pb-0">
        <dt className="text-xs font-medium text-secondary-text">Refundable Deposit</dt>
        <dd className="font-semibold text-on-surface">
          {formatPaiseToINR(depositPaise, { compactWholeRupees: true })}
        </dd>
      </div>
    </dl>
  );
}
