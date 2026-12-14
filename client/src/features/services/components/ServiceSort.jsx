export function ServiceSort({ value, onChange }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <label
        htmlFor="service-sort"
        className="hidden whitespace-nowrap text-xs font-semibold text-secondary-text sm:inline"
      >
        Sort by:
      </label>
      <select
        id="service-sort"
        aria-label="Sort campus services"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-[40px] min-w-0 max-w-full rounded-lg border border-outline bg-surface px-3 py-2 text-sm font-medium text-on-surface transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
      >
        <option value="newest">Newest First</option>
        <option value="price_asc">Price: Low to High</option>
        <option value="price_desc">Price: High to Low</option>
        <option value="delivery_fast">Fastest Delivery</option>
      </select>
    </div>
  );
}
