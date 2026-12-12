import { RENTAL_SORT_OPTIONS } from '../rentalSchemas.js';

export function RentalSort({ value, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="rental-sort" className="text-xs font-semibold text-secondary-text">
        Sort by:
      </label>
      <select
        id="rental-sort"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-[40px] rounded-lg border border-outline bg-surface px-3 py-2 text-sm font-medium text-on-surface transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
      >
        {RENTAL_SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
