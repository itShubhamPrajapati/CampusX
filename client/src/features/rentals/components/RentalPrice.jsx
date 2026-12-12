import { formatPaiseToINR } from '../../../utils/formatters.js';

export function RentalPrice({
  perDayPaise,
  perWeekPaise = null,
  depositPaise = 0,
  compact = false,
}) {
  return (
    <div className={compact ? 'space-y-0.5 tabular-nums' : 'space-y-1 tabular-nums'}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span
          className={
            compact
              ? 'text-base font-bold tracking-tight text-on-surface'
              : 'text-xl font-extrabold tracking-tight text-on-surface'
          }
        >
          {formatPaiseToINR(perDayPaise, { compactWholeRupees: true })}/day
        </span>
        {Number.isInteger(perWeekPaise) && perWeekPaise > 0 && (
          <span className="text-xs font-medium text-secondary-text">
            • {formatPaiseToINR(perWeekPaise, { compactWholeRupees: true })}/week
          </span>
        )}
      </div>
      <p className="text-xs font-medium text-secondary-text">
        {formatPaiseToINR(depositPaise, { compactWholeRupees: true })} deposit
      </p>
    </div>
  );
}
