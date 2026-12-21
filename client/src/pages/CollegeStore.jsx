import { useState } from 'react';
import { Package, Search, ShieldCheck, Store } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { SkeletonGrid } from '../components/ui/Skeleton.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ProductCard } from '../features/marketplace/components/ProductCard.jsx';
import {
  useCollegeStoreInfo,
  useCollegeStoreProducts,
} from '../features/marketplace/marketplaceHooks.js';
import {
  MARKETPLACE_CATEGORY_OPTIONS,
  MARKETPLACE_SORT_OPTIONS,
} from '../features/marketplace/marketplaceSchemas.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDebounce } from '../hooks/useDebounce.js';

export function CollegeStore() {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const [listingType, setListingType] = useState('ALL');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search, 300);

  const isVerifiedStudent =
    isAuthenticated &&
    user?.role === 'STUDENT' &&
    user?.verificationStatus === 'VERIFIED' &&
    user?.accountStatus === 'ACTIVE';

  const storeInfoQuery = useCollegeStoreInfo({ enabled: isVerifiedStudent });
  const storeInfo = storeInfoQuery.data?.data?.store;

  const productsQuery = useCollegeStoreProducts(
    {
      listingType,
      category: category || undefined,
      search: debouncedSearch || undefined,
      inStockOnly: inStockOnly ? 'true' : undefined,
      sort,
      page,
      limit: 12,
    },
    { enabled: isVerifiedStudent }
  );

  const items = productsQuery.data?.data?.items || [];
  const pagination = productsQuery.data?.data?.pagination;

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
          <Badge variant="neutral">Official College Storefront</Badge>
          <h1 className="mt-3 font-display text-2xl font-bold text-on-surface sm:text-3xl">
            Verified Student Access Required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-secondary-text">
            Your Official College Store catalog is available exclusively to verified students enrolled
            at your institution.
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
                Manage Store Inventory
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

  return (
    <div className="bg-background py-8 sm:py-10">
      <PageContainer>
        {/* Official College Store Hero Banner */}
        <section className="overflow-hidden rounded-2xl border border-outline bg-primary p-6 text-on-primary shadow-modal sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Verified Campus Storefront
              </span>
              <h1 className="font-headline text-2xl font-extrabold tracking-tight sm:text-4xl">
                {storeInfo?.storeName || 'Official College Store'}
              </h1>
              <p className="text-sm leading-relaxed text-white/80">
                {storeInfo?.storeDescription ||
                  'Brand-new academic essentials, lab kits, official campus merchandise, and authorized equipment rentals curated directly by your college administration.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:w-auto">
              <div className="rounded-xl border border-white/20 bg-white/10 p-3.5 backdrop-blur-md">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">
                  Buy New
                </p>
                <p className="mt-1 text-sm font-bold text-white">Brand-New Stock</p>
              </div>
              <div className="rounded-xl border border-white/20 bg-white/10 p-3.5 backdrop-blur-md">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">
                  Rent Gear
                </p>
                <p className="mt-1 text-sm font-bold text-white">Authorized Loans</p>
              </div>
            </div>
          </div>
        </section>

        {/* Controls */}
        <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-outline bg-surface p-4 shadow-card lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { value: 'ALL', label: 'All Official Products' },
              { value: 'SALE', label: 'Buy New' },
              { value: 'RENT', label: 'Rent From Store' },
              { value: 'SALE_AND_RENT', label: 'Buy + Rent' },
            ].map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setListingType(tab.value);
                  setPage(1);
                }}
                className={[
                  'min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition-colors',
                  listingType === tab.value
                    ? 'bg-primary text-on-primary'
                    : 'border border-outline bg-background text-on-surface hover:border-primary/40',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[210px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-text"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search official store items..."
                aria-label="Search college store inventory"
                className="min-h-[38px] w-full rounded-xl border border-outline bg-background pl-9 pr-3 text-xs text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter store by category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="min-h-[38px] rounded-xl border border-outline bg-background px-3 text-xs font-semibold text-on-surface"
            >
              {MARKETPLACE_CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value === 'ALL' ? '' : c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort store products"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="min-h-[38px] rounded-xl border border-outline bg-background px-3 text-xs font-semibold text-on-surface"
            >
              {MARKETPLACE_SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>

            <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border border-outline bg-background px-3 text-xs font-semibold text-on-surface">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-3.5 w-3.5 accent-black"
              />
              In Stock
            </label>
          </div>
        </div>

        {/* Store Catalog */}
        <div className="mt-6">
          {productsQuery.isLoading ? (
            <SkeletonGrid count={8} columnsClass="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" />
          ) : productsQuery.isError ? (
            <ErrorState
              title="Store Temporarily Unavailable"
              message={productsQuery.error?.message || 'Unable to load Official College Store inventory.'}
              onRetry={() => productsQuery.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Store}
              title="No Official Store products match your filters"
              description="Your college store admins can publish new products or rental equipment from the Admin Store console."
              actionLabel="Show All Store Items"
              onAction={() => {
                setListingType('ALL');
                setCategory('');
                setSearch('');
                setInStockOnly(false);
                setPage(1);
              }}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {items.map((item) => (
                  <ProductCard
                    key={item.id}
                    item={item}
                    preferenceMode={listingType === 'RENT' ? 'rent' : 'buy'}
                  />
                ))}
              </div>

              {pagination && pagination.totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="text-xs font-semibold tabular-nums text-secondary-text">
                    Page {pagination.page} of {pagination.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="mt-8 flex items-center gap-3 rounded-xl border border-outline bg-surface p-4 text-xs text-secondary-text">
          <Package className="h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
          <span>
            Orders placed with the Official College Store use Test Mode / Simulated checkout and are
            fulfilled at the campus counter with full order tracking.
          </span>
        </div>
      </PageContainer>
    </div>
  );
}
