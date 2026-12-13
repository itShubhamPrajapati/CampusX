import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { RENTAL_CATEGORY_OPTIONS, RENTAL_CONDITION_OPTIONS } from '../rentalSchemas.js';

export function RentalFilters({
  category,
  condition,
  minPriceRupees,
  maxPriceRupees,
  onCategoryChange,
  onConditionChange,
  onMinPriceChange,
  onMaxPriceChange,
  onClearAll,
  hasActiveFilters,
  embedded = false,
  idPrefix = 'desktop',
}) {
  const conditionSelectId = `${idPrefix}-filter-condition`;

  return (
    <div
      className={
        embedded
          ? 'space-y-5'
          : 'space-y-5 rounded-xl border border-outline bg-surface p-5 shadow-card'
      }
    >
      {!embedded && (
        <div className="flex items-center justify-between border-b border-outline pb-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="font-display text-sm font-bold text-on-surface">Filters</h2>
          </div>
          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={onClearAll}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </Button>
          )}
        </div>
      )}

      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary-text">
          Category
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onCategoryChange('')}
            className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              !category
                ? 'bg-primary text-on-primary'
                : 'border border-outline bg-background text-secondary-text hover:bg-surface-variant hover:text-on-surface'
            }`}
          >
            All
          </button>
          {RENTAL_CATEGORY_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onCategoryChange(option.value)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                category === option.value
                  ? 'bg-primary text-on-primary'
                  : 'border border-outline bg-background text-secondary-text hover:bg-surface-variant hover:text-on-surface'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label
          htmlFor={conditionSelectId}
          className="block text-[11px] font-semibold uppercase tracking-wider text-secondary-text"
        >
          Condition
        </label>
        <select
          id={conditionSelectId}
          value={condition}
          onChange={(e) => onConditionChange(e.target.value)}
          className="mt-2 h-11 w-full rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
        >
          <option value="">Any Condition</option>
          {RENTAL_CONDITION_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary-text">
          Daily Price Range (₹)
        </p>
        <div className="mt-2 grid min-w-0 grid-cols-2 gap-2.5">
          <Input
            type="number"
            min="0"
            step="1"
            value={minPriceRupees}
            onChange={(e) => onMinPriceChange(e.target.value)}
            placeholder="Min ₹"
            aria-label="Minimum daily price in rupees"
            className="min-h-[42px] min-w-0 tabular-nums"
          />
          <Input
            type="number"
            min="0"
            step="1"
            value={maxPriceRupees}
            onChange={(e) => onMaxPriceChange(e.target.value)}
            placeholder="Max ₹"
            aria-label="Maximum daily price in rupees"
            className="min-h-[42px] min-w-0 tabular-nums"
          />
        </div>
      </div>
    </div>
  );
}
