import { useEffect, useState } from 'react';
import { PlusCircle, Search, ShieldCheck, ShoppingBag, SlidersHorizontal, Store, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ActiveFilterChips } from '../components/ui/ActiveFilterChips.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { PageHeader } from '../components/ui/PageHeader.jsx';
import { SkeletonGrid } from '../components/ui/Skeleton.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { MarketplaceFilters } from '../features/marketplace/components/MarketplaceFilters.jsx';
import { ProductCard } from '../features/marketplace/components/ProductCard.jsx';
import { useMarketplaceProducts } from '../features/marketplace/marketplaceHooks.js';
import {
  MARKETPLACE_SORT_OPTIONS,
  formatCategoryLabel,
  formatConditionLabel,
  rupeesToPaise,
} from '../features/marketplace/marketplaceSchemas.js';
import { RecentlyViewedSection } from '../features/recentlyViewed/RecentlyViewedSection.jsx';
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
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_FILTERS,
    search: searchParams.get('search') || '',
    category: searchParams.get('category') || '',
    condition: searchParams.get('condition') || '',
    sellerType: searchParams.get('sellerType') || '',
    minPriceRupees: searchParams.get('minPrice') || '',
    maxPriceRupees: searchParams.get('maxPrice') || '',
    inStockOnly: searchParams.get('inStockOnly') === 'true',
    sort: searchParams.get('sort') || 'newest',
    page: Math.max(1, parseInt(searchParams.get('page'), 10) || 1),
  }));
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const debouncedSearch = useDebounce(filters.search, 300);

  useEffect(() => {
    const next = new URLSearchParams();
    if (filters.search) next.set('search', filters.search);
    if (filters.category) next.set('category', filters.category);
    if (filters.condition) next.set('condition', filters.condition);
    if (filters.sellerType) next.set('sellerType', filters.sellerType);
    if (filters.minPriceRupees !== '') next.set('minPrice', filters.minPriceRupees);
    if (filters.maxPriceRupees !== '') next.set('maxPrice', filters.maxPriceRupees);
    if (filters.inStockOnly) next.set('inStockOnly', 'true');
    if (filters.sort && filters.sort !== 'newest') next.set('sort', filters.sort);
    if (filters.page > 1) next.set('page', String(filters.page));
    setSearchParams(next, { replace: true });
  }, [filters, setSearchParams]);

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

  const activeChips = [
    filters.search
      ? { key: 'search', label: `"${filters.search}"`, onRemove: () => setFilters({ ...filters, search: '', page: 1 }) }
      : null,
    filters.category
      ? { key: 'category', label: formatCategoryLabel(filters.category), onRemove: () => setFilters({ ...filters, category: '', page: 1 }) }
      : null,
    filters.condition
      ? { key: 'condition', label: formatConditionLabel(filters.condition), onRemove: () => setFilters({ ...filters, condition: '', page: 1 }) }
      : null,
    filters.sellerType
      ? {
          key: 'sellerType',
          label: filters.sellerType === 'COLLEGE' ? 'Official Store' : 'Student Sellers',
          onRemove: () => setFilters({ ...filters, sellerType: '', page: 1 }),
        }
      : null,
    filters.minPriceRupees !== ''
      ? { key: 'minPrice', label: `Min ₹${filters.minPriceRupees}`, onRemove: () => setFilters({ ...filters, minPriceRupees: '', page: 1 }) }
      : null,
    filters.maxPriceRupees !== ''
      ? { key: 'maxPrice', label: `Max ₹${filters.maxPriceRupees}`, onRemove: () => setFilters({ ...filters, maxPriceRupees: '', page: 1 }) }
      : null,
    filters.inStockOnly
      ? { key: 'inStock', label: 'In Stock Only', onRemove: () => setFilters({ ...filters, inStockOnly: false, page: 1 }) }
      : null,
  ].filter(Boolean);

  return (
    <div className="bg-background py-8 sm:py-10">
      <PageContainer>
        <PageHeader
          eyebrow="CampusX Hybrid Marketplace — Buy"
          eyebrowIcon={ShoppingBag}
          eyebrowVariant="outline"
          title="Buy Peer Gear & Official College Essentials"
          description="Shop verified second-hand textbooks, calculators, and tech from campus students alongside brand-new gear directly from your Official College Store."
          actions={
            <>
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
            </>
          }
        />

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
              className="min-h-[42px] w-full rounded-xl border border-outline bg-background pl-10 pr-10 text-sm text-on-surface placeholder:text-secondary-text focus:border-primary focus:outline-none"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => setFilters({ ...filters, search: '', page: 1 })}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-secondary-text hover:bg-surface-container-low hover:text-on-surface"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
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
              <SkeletonGrid count={6} columnsClass="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" />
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
                <div className="mb-4">
                  <ActiveFilterChips
                    chips={activeChips}
                    totalCount={pagination?.total ?? items.length}
                    itemLabel="product"
                    onResetAll={handleResetFilters}
                  />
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

        <div className="mt-8">
          <RecentlyViewedSection />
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
