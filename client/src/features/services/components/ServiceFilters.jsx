import { Button } from '../../../components/ui/Button.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { SERVICE_CATEGORY_CONFIG } from '../serviceCategories.js';

export function ServiceFilters({
  category,
  minPriceRupees,
  maxPriceRupees,
  maxDeliveryDays,
  onCategoryChange,
  onMinPriceChange,
  onMaxPriceChange,
  onMaxDeliveryChange,
  onReset,
  embedded = false,
  idPrefix = 'desktop',
}) {
  const categoryId = `${idPrefix}-service-filter-category`;
  const minPriceId = `${idPrefix}-service-filter-min-price`;
  const maxPriceId = `${idPrefix}-service-filter-max-price`;
  const deliveryId = `${idPrefix}-service-filter-delivery`;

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
          <h2 className="font-display text-sm font-bold text-on-surface">Filter Services</h2>
          <Button type="button" variant="ghost" size="sm" onClick={onReset}>
            Reset
          </Button>
        </div>
      )}

      <div>
        <label
          htmlFor={categoryId}
          className="block text-[11px] font-semibold uppercase tracking-wider text-secondary-text"
        >
          Category
        </label>
        <select
          id={categoryId}
          value={category}
          onChange={(e) => onCategoryChange(e.target.value)}
          className="mt-2 h-11 w-full rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
        >
          <option value="">All Categories</option>
          {SERVICE_CATEGORY_CONFIG.map((cat) => (
            <option key={cat.key} value={cat.key}>
              {cat.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid min-w-0 grid-cols-2 gap-2.5">
        <div className="min-w-0">
          <label
            htmlFor={minPriceId}
            className="block text-[11px] font-semibold uppercase tracking-wider text-secondary-text"
          >
            Min Price (₹)
          </label>
          <Input
            id={minPriceId}
            type="number"
            min="0"
            placeholder="50"
            value={minPriceRupees}
            onChange={(e) => onMinPriceChange(e.target.value)}
            className="mt-1.5 min-h-[42px] min-w-0 tabular-nums"
          />
        </div>
        <div className="min-w-0">
          <label
            htmlFor={maxPriceId}
            className="block text-[11px] font-semibold uppercase tracking-wider text-secondary-text"
          >
            Max Price (₹)
          </label>
          <Input
            id={maxPriceId}
            type="number"
            min="0"
            placeholder="5000"
            value={maxPriceRupees}
            onChange={(e) => onMaxPriceChange(e.target.value)}
            className="mt-1.5 min-h-[42px] min-w-0 tabular-nums"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={deliveryId}
          className="block text-[11px] font-semibold uppercase tracking-wider text-secondary-text"
        >
          Max Delivery Time
        </label>
        <select
          id={deliveryId}
          value={maxDeliveryDays}
          onChange={(e) => onMaxDeliveryChange(e.target.value)}
          className="mt-2 h-11 w-full rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
        >
          <option value="">Any timeline</option>
          <option value="1">Up to 1 day</option>
          <option value="2">Up to 2 days</option>
          <option value="5">Up to 5 days</option>
          <option value="7">Up to 7 days</option>
          <option value="14">Up to 14 days</option>
        </select>
      </div>
    </div>
  );
}
