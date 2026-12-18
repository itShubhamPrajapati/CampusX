import { useState } from 'react';
import { PlusCircle, Search, ShieldCheck, ShoppingBag, SlidersHorizontal, Store, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { MarketplaceFilters } from '../features/marketplace/components/MarketplaceFilters.jsx';
import { ProductCard } from '../features/marketplace/components/ProductCard.jsx';
import { useMarketplaceProducts } from '../features/marketplace/marketplaceHooks.js';
import {
  MARKETPLACE_SORT_OPTIONS,
  rupeesToPaise,
} from '../features/marketplace/marketplaceSchemas.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDebounce } from '../hooks/useDebounce.js';

const DEFAULT_FILTERS = {
  search: '',
  category: '',
  condition: '',
  sellerType: '',
  minPriceRupees: '',
  maxPriceRupees: '',
  inStockOnly: false,
  sort: 'newest',
  page: 1,
};

export function BuyMarketplace() {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_FILTERS,
    search: searchParams.get('search') || '',
    category: searchParams.get('category') || '',
    sellerType: searchParams.get('sellerType') || '',
  }));
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const debouncedSearch = useDebounce(filters.search, 300);

  const isVerifiedStudent =
    isAuthenticated &&
    user?.role === 'STUDENT' &&
    user?.verificationStatus === 'VERIFIED' &&
    user?.accountStatus === 'ACTIVE';

  const queryParams = {
    mode: 'buy',
    search: debouncedSearch || undefined,
    category: filters.category || undefined,
    condition: filters.condition || undefined,
    sellerType: filters.sellerType || undefined,
    minPrice: filters.minPriceRupees !== '' ? rupeesToPaise(filters.minPriceRupees) : undefined,
    maxPrice: filters.maxPriceRupees !== '' ? rupeesToPaise(filters.maxPriceRupees) : undefined,
    inStockOnly: filters.inStockOnly ? 'true' : undefined,
    sort: filters.sort || 'newest',
    page: filters.page,
    limit: 12,
  };

  const productsQuery = useMarketplaceProducts(queryParams, { enabled: isVerifiedStudent });
  const items = productsQuery.data?.data?.items || [];
  const pagination = productsQuery.data?.meta?.pagination || productsQuery.data?.data?.pagination;

  if (isInitializing) {
    return <Spinner fullHeight label="Checking student access..." />;
  }

  if (!isVerifiedStudent) {
    return (
      <PageContainer className="py-10 sm:py-16">
        <div className="mx-auto max-w-2xl rounded-xl border border-outline bg-surface p-6 text-center shadow-card sm:p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-container text-primary">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <Badge variant="neutral">College-Exclusive Marketplace</Badge>
          <h1 className="mt-3 font-display text-2xl font-bold text-on-surface sm:text-3xl">
            Verified Student Access Required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-secondary-text">
            CampusX product sales are strictly isolated within your verified college campus. Sign in
            with your verified student account to browse peer deals and the Official College Store.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {!isAuthenticated ? (
              <>
                <Button as={Link} to="/login" variant="primary" size="md">
                  Sign In
                </Button>
                <Button as={Link} to="/register" variant="outline" size="md">
                  Register Student Account
                </Button>
              </>
            ) : user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN' ? (
              <Button as={Link} to="/admin/college-store" variant="primary" size="md">
                Open Admin Store Console
              </Button>
            ) : (
              <Button as={Link} to="/verification-pending" variant="primary" size="md">
                Check Verification Status
              </Button>
            )}
          </div>
        </div>
      </PageContainer>
    );
  }

  function handleResetFilters() {
    setFilters(DEFAULT_FILTERS);
    setMobileFilterOpen(false);
  }

  return (
    <div className="bg-background py-8 sm:py-10">
      <PageContainer>
        <div className="flex flex-col gap-4 border-b border-outline pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-outline bg-surface px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-on-surface">
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              CampusX Hybrid Marketplace — Buy
            </span>
            <h1 className="font-headline text-2xl font-extrabold tracking-tight text-on-surface sm:text-4xl">
              Buy Peer Gear &amp; Official College Essentials
            </h1>
            <p className="max-w-2xl text-sm text-secondary-text">
              Shop verified second-hand textbooks, calculators, and tech from campus students alongside
              brand-new gear directly from your Official College Store.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button as={Link} to="/college-store" variant="outline" size="sm">
              <Store className="h-4 w-4" aria-hidden="true" />
              College Store
            </Button>
            {isVerifiedStudent && (
              <Button as={Link} to="/sell" variant="primary" size="sm">
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Sell an Item
              </Button>
            )}
          </div>
        </div>

        {/* Search & Seller Switch Toolbar */}
        <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-outline bg-surface p-4 shadow-card lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-text"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })}
              placeholder="Search textbooks, lab coats, calculators, electronics..."
              aria-label="Search buyable products"
              className="min-h-[42px] w-full rounded-xl border border-outline bg-background pl-10 pr-4 text-sm text-on-surface placeholder:text-secondary-text focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-outline bg-background px-3.5 text-xs font-semibold text-on-surface lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Filters
            </button>

            <div className="flex items-center gap-1 rounded-xl border border-outline bg-background p-1">
              {[
                { value: '', label: 'All' },
                { value: 'STUDENT', label: 'Used (Students)' },
                { value: 'COLLEGE', label: 'New (College Store)' },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setFilters({ ...filters, sellerType: opt.value, page: 1 })}
                  className={[
                    'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors',
                    filters.sellerType === opt.value
                      ? 'bg-primary text-on-primary'
                      : 'text-secondary-text hover:text-on-surface',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Sort buyable products"
              value={filters.sort}
              onChange={(e) => setFilters({ ...filters, sort: e.target.value, page: 1 })}
              className="min-h-[40px] rounded-xl border border-outline bg-background px-3 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none"
            >
              {MARKETPLACE_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-24 rounded-2xl border border-outline bg-surface p-5 shadow-card">
              <MarketplaceFilters
                filters={filters}
                onChange={setFilters}
                onReset={handleResetFilters}
                showSellerTypeFilter={false}
              />
            </div>
          </aside>

          <main className="min-w-0 lg:col-span-9">
            {productsQuery.isLoading ? (
              <Spinner fullHeight label="Loading campus items for sale..." />
            ) : productsQuery.isError ? (
              <ErrorState
                title="Could Not Load Products"
                message={productsQuery.error?.message || 'Unable to load buyable marketplace items.'}
                onRetry={() => productsQuery.refetch()}
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon={ShoppingBag}
                title="No matching items found"
                description="Try adjusting your category, condition, price range, or search keywords."
                actionLabel="Reset All Filters"
                onAction={handleResetFilters}
              />
            ) : (
              <>
                <div className="mb-4 flex items-center justify-between text-xs text-secondary-text">
                  <span>
                    Showing <strong className="text-on-surface">{items.length}</strong> of{' '}
                    <strong className="text-on-surface">{pagination?.total ?? items.length}</strong>{' '}
                    campus products
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((item) => (
                    <ProductCard key={item.id} item={item} preferenceMode="buy" />
                  ))}
                </div>

                {pagination && pagination.totalPages > 1 && (
                  <div className="mt-8 flex items-center justify-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={filters.page <= 1}
                      onClick={() => setFilters({ ...filters, page: Math.max(1, filters.page - 1) })}
                    >
                      Previous
                    </Button>
                    <span className="text-xs font-semibold tabular-nums text-secondary-text">
                      Page {pagination.page} of {pagination.totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={filters.page >= pagination.totalPages}
                      onClick={() =>
                        setFilters({
                          ...filters,
                          page: Math.min(pagination.totalPages, filters.page + 1),
                        })
                      }
                    >
                      Next
                    </Button>
                  </div>
                )}
              </>
            )}
          </main>
        </div>

        {/* Mobile Filter Modal */}
        {mobileFilterOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm lg:hidden">
            <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-outline bg-surface p-5 shadow-modal">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-on-surface">Filters</h2>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  aria-label="Close filters"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-outline text-on-surface"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <MarketplaceFilters
                filters={filters}
                onChange={setFilters}
                onReset={handleResetFilters}
                compactMobile
              />
              <Button
                type="button"
                variant="primary"
                className="mt-5 w-full"
                onClick={() => setMobileFilterOpen(false)}
              >
                Apply Filters
              </Button>
            </div>
          </div>
        )}
      </PageContainer>
    </div>
  );
}
