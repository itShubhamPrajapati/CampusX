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
}) {
  return (
    <div className="space-y-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-card">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-sm font-bold text-neutral-900">Filter Services</h2>
        <Button type="button" variant="ghost" size="sm" onClick={onReset}>
          Reset
        </Button>
      </div>

      <div>
        <label
          htmlFor="service-filter-category"
          className="block text-xs font-semibold text-neutral-700"
        >
          Category
        </label>
        <select
          id="service-filter-category"
          value={category}
          onChange={(e) => onCategoryChange(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-800"
        >
          <option value="">All Categories</option>
          {SERVICE_CATEGORY_CONFIG.map((cat) => (
            <option key={cat.key} value={cat.key}>
              {cat.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor="service-filter-min-price"
            className="block text-xs font-semibold text-neutral-700"
          >
            Min Price (₹)
          </label>
          <Input
            id="service-filter-min-price"
            type="number"
            min="0"
            placeholder="50"
            value={minPriceRupees}
            onChange={(e) => onMinPriceChange(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <label
            htmlFor="service-filter-max-price"
            className="block text-xs font-semibold text-neutral-700"
          >
            Max Price (₹)
          </label>
          <Input
            id="service-filter-max-price"
            type="number"
            min="0"
            placeholder="5000"
            value={maxPriceRupees}
            onChange={(e) => onMaxPriceChange(e.target.value)}
            className="mt-1"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="service-filter-delivery"
          className="block text-xs font-semibold text-neutral-700"
        >
          Max Delivery Time
        </label>
        <select
          id="service-filter-delivery"
          value={maxDeliveryDays}
          onChange={(e) => onMaxDeliveryChange(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-800"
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
