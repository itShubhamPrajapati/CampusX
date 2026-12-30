import { RotateCcw, X } from 'lucide-react';

/**
 * Displays server result count, removable active filter chips, and Reset All action.
 */
export function ActiveFilterChips({ chips = [], totalCount = null, itemLabel = 'result', onResetAll }) {
  const hasChips = chips.length > 0;
  if (!hasChips && totalCount === null) return null;

  const countText =
    totalCount !== null
      ? `${totalCount} ${totalCount === 1 ? itemLabel : `${itemLabel}s`} found`
      : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        {countText && (
          <span className="font-semibold tabular-nums text-on-surface" role="status" aria-live="polite">
            {countText}
          </span>
        )}
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={chip.onRemove}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-outline bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-on-surface transition-colors hover:border-primary hover:bg-primary hover:text-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={`Remove filter ${chip.label}`}
          >
            <span>{chip.label}</span>
            <X className="h-3 w-3 shrink-0" aria-hidden="true" />
          </button>
        ))}
      </div>

      {hasChips && onResetAll && (
        <button
          type="button"
          onClick={onResetAll}
          className="inline-flex items-center gap-1 font-semibold text-secondary-text transition-colors hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reset all
        </button>
      )}
    </div>
  );
}
