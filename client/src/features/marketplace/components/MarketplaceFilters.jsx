import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '../../../components/ui/Button.jsx';
import {
  MARKETPLACE_CATEGORY_OPTIONS,
  PRODUCT_CONDITION_OPTIONS,
} from '../marketplaceSchemas.js';

export function MarketplaceFilters({
  filters,
  onChange,
  onReset,
  showSellerTypeFilter = true,
  showInStockFilter = true,
  compactMobile = false,
}) {
  return (
    <div className={compactMobile ? 'space-y-4' : 'space-y-5'}>
      <div className="flex items-center justify-between border-b border-outline pb-3">
        <span className="inline-flex items-center gap-2 font-display text-sm font-bold text-on-surface">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          Filter Catalog
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={onReset} className="h-8 px-2 text-xs">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </Button>
      </div>

      {showSellerTypeFilter && (
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-secondary-text">
            Seller
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { value: '', label: 'All' },
              { value: 'COLLEGE', label: 'Store' },
              { value: 'STUDENT', label: 'Students' },
            ].map((opt) => {
              const active = (filters.sellerType || '') === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onChange({ ...filters, sellerType: opt.value, page: 1 })}
                  className={[
                    'min-h-[36px] rounded-lg border px-2 text-xs font-semibold transition-colors',
                    active
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-outline bg-background text-on-surface hover:border-primary/40',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <label
          htmlFor="marketplace-filter-category"
          className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-secondary-text"
        >
          Category
        </label>
        <select
          id="marketplace-filter-category"
          value={filters.category || ''}
          onChange={(e) => onChange({ ...filters, category: e.target.value, page: 1 })}
          className="min-h-[40px] w-full rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface focus:border-primary focus:outline-none"
        >
          {MARKETPLACE_CATEGORY_OPTIONS.map((cat) => (
            <option key={cat.value} value={cat.value === 'ALL' ? '' : cat.value}>
              {cat.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="marketplace-filter-condition"
          className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-secondary-text"
        >
          Condition
        </label>
        <select
          id="marketplace-filter-condition"
          value={filters.condition || ''}
          onChange={(e) => onChange({ ...filters, condition: e.target.value, page: 1 })}
          className="min-h-[40px] w-full rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface focus:border-primary focus:outline-none"
        >
          <option value="">Any Condition</option>
          {PRODUCT_CONDITION_OPTIONS.map((cond) => (
            <option key={cond.value} value={cond.value}>
              {cond.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-secondary-text">
          Price Range (₹)
        </p>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            inputMode="numeric"
            placeholder="Min ₹"
            aria-label="Minimum price in rupees"
            value={filters.minPriceRupees || ''}
            onChange={(e) => onChange({ ...filters, minPriceRupees: e.target.value, page: 1 })}
            className="min-h-[40px] w-full rounded-lg border border-outline bg-surface px-3 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
          />
          <input
            type="number"
            min="0"
            inputMode="numeric"
            placeholder="Max ₹"
            aria-label="Maximum price in rupees"
            value={filters.maxPriceRupees || ''}
            onChange={(e) => onChange({ ...filters, maxPriceRupees: e.target.value, page: 1 })}
            className="min-h-[40px] w-full rounded-lg border border-outline bg-surface px-3 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {showInStockFilter && (
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-outline bg-background px-3 py-2.5">
          <span className="text-xs font-semibold text-on-surface">In Stock Only</span>
          <input
            type="checkbox"
            checked={Boolean(filters.inStockOnly)}
            onChange={(e) => onChange({ ...filters, inStockOnly: e.target.checked, page: 1 })}
            className="h-4 w-4 accent-black"
          />
        </label>
      )}
    </div>
  );
}
