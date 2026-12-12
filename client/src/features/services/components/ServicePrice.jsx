import { formatPaiseToINR } from '../../../utils/formatters.js';

export function ServicePrice({ paise, className = '' }) {
  return (
    <span className={`font-display font-bold text-neutral-900 ${className}`}>
      {formatPaiseToINR(paise ?? 0, { compactWholeRupees: true })}
    </span>
  );
}
