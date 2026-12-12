import { useEffect, useState } from 'react';
import { Package, PlusCircle, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { SkeletonGrid } from '../components/ui/Skeleton.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { RentalEmptyState } from '../features/rentals/components/RentalEmptyState.jsx';
import { RentalFilters } from '../features/rentals/components/RentalFilters.jsx';
import { RentalGrid } from '../features/rentals/components/RentalGrid.jsx';
import { RentalPagination } from '../features/rentals/components/RentalPagination.jsx';
import { RentalSearchBar } from '../features/rentals/components/RentalSearchBar.jsx';
import { RentalSort } from '../features/rentals/components/RentalSort.jsx';
import { useRentalsQuery } from '../features/rentals/rentalHooks.js';
import { rupeesToPaise } from '../features/rentals/rentalSchemas.js';
import { useAuth } from '../hooks/useAuth.js';

export function RentalMarketplace() {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [condition, setCondition] = useState(searchParams.get('condition') || '');
  const [minPriceRupees, setMinPriceRupees] = useState('');
  const [maxPriceRupees, setMaxPriceRupees] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const isVerifiedStudent =
    isAuthenticated &&
    user?.role === 'STUDENT' &&
    user?.accountStatus === 'ACTIVE' &&
    user?.isEmailVerified &&
    user?.verificationStatus === 'VERIFIED';

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const minPricePaise = minPriceRupees !== '' ? rupeesToPaise(minPriceRupees) : undefined;
  const maxPricePaise = maxPriceRupees !== '' ? rupeesToPaise(maxPriceRupees) : undefined;

  const queryParams = {
    search: debouncedSearch || undefined,
    category: category || undefined,
    condition: condition || undefined,
    minPrice: Number.isInteger(minPricePaise) ? minPricePaise : undefined,
    maxPrice: Number.isInteger(maxPricePaise) ? maxPricePaise : undefined,
    sort,
    page,
    limit: 12,
  };

  const rentalsQuery = useRentalsQuery(queryParams, { enabled: isVerifiedStudent });

  function handleClearAll() {
    setSearchInput('');
    setDebouncedSearch('');
    setCategory('');
    setCondition('');
    setMinPriceRupees('');
    setMaxPriceRupees('');
    setSort('newest');
    setPage(1);
    setSearchParams({});
  }

  const hasActiveFilters = Boolean(
    debouncedSearch || category || condition || minPriceRupees || maxPriceRupees || sort !== 'newest'
  );

  if (isInitializing) {
    return <Spinner fullHeight label="Checking student access..." />;
  }

  if (!isVerifiedStudent) {
    return (
      <PageContainer className="py-12 sm:py-16">
        <div className="mx-auto max-w-2xl rounded-xl border border-outline bg-surface p-8 text-center shadow-card">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-container text-primary">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <Badge variant="indigo">College-Exclusive Marketplace</Badge>
          <h1 className="mt-3 font-display text-2xl font-bold text-on-surface sm:text-3xl">
            Verified Student Access Required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-secondary-text">
            CampusX rental listings are strictly isolated per verified college community. Sign in
            with a verified student account to browse equipment available on your campus.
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
              <Button as={Link} to="/admin" variant="primary" size="md">
                Open Admin Console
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

  const items = rentalsQuery.data?.data?.items || [];
  const meta = rentalsQuery.data?.meta;

  return (
    <PageContainer className="cx-enter py-8 sm:py-10">
      <div className="flex flex-col justify-between gap-4 border-b border-outline pb-6 md:flex-row md:items-end">
        <div>
          <Badge variant="indigo">
            {user?.college?.name ? `${user.college.name} Marketplace` : 'Campus Rental Catalog'}
          </Badge>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-on-surface">
            Peer-to-Peer Rental Marketplace
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Rent academic gear, electronics, lab equipment, and camera kits from verified peers in
            your college.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button as={Link} to="/dashboard/listings" variant="outline" size="sm">
            <Package className="h-4 w-4" aria-hidden="true" />
            My Listings
          </Button>
          <Button as={Link} to="/dashboard/listings/new" variant="primary" size="sm">
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            List an Item
          </Button>
        </div>
      </div>

      {/* Top Search & Sort Bar */}
      <div className="mt-6 flex flex-col gap-3 rounded-xl border border-outline bg-surface/85 p-3.5 shadow-card backdrop-blur-md sm:flex-row sm:items-center">
        <RentalSearchBar
          value={searchInput}
          onChange={setSearchInput}
          onClear={() => {
            setSearchInput('');
            setDebouncedSearch('');
          }}
        />
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="lg:hidden"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filters
          </Button>
          <RentalSort
            value={sort}
            onChange={(nextSort) => {
              setSort(nextSort);
              setPage(1);
            }}
          />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Desktop Sidebar Filters */}
        <aside className="hidden lg:col-span-3 lg:block">
          <RentalFilters
            category={category}
            condition={condition}
            minPriceRupees={minPriceRupees}
            maxPriceRupees={maxPriceRupees}
            onCategoryChange={(next) => {
              setCategory(next);
              setPage(1);
            }}
            onConditionChange={(next) => {
              setCondition(next);
              setPage(1);
            }}
            onMinPriceChange={(next) => {
              setMinPriceRupees(next);
              setPage(1);
            }}
            onMaxPriceChange={(next) => {
              setMaxPriceRupees(next);
              setPage(1);
            }}
            onClearAll={handleClearAll}
            hasActiveFilters={hasActiveFilters}
          />
        </aside>

        {/* Mobile Filter Drawer */}
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-40 flex justify-end bg-secondary/40 backdrop-blur-sm lg:hidden">
            <div className="h-full w-full max-w-xs overflow-y-auto border-l border-outline bg-surface/95 p-4 shadow-modal backdrop-blur-md">
              <div className="mb-3 flex items-center justify-between border-b border-outline pb-2.5">
                <span className="font-display text-base font-bold text-on-surface">
                  Filter Listings
                </span>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="rounded-lg p-1.5 text-secondary-text hover:bg-surface-variant"
                  aria-label="Close filters"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <RentalFilters
                category={category}
                condition={condition}
                minPriceRupees={minPriceRupees}
                maxPriceRupees={maxPriceRupees}
                onCategoryChange={(next) => {
                  setCategory(next);
                  setPage(1);
                }}
                onConditionChange={(next) => {
                  setCondition(next);
                  setPage(1);
                }}
                onMinPriceChange={(next) => {
                  setMinPriceRupees(next);
                  setPage(1);
                }}
                onMaxPriceChange={(next) => {
                  setMaxPriceRupees(next);
                  setPage(1);
                }}
                onClearAll={handleClearAll}
                hasActiveFilters={hasActiveFilters}
              />
            </div>
          </div>
        )}

        {/* Main Marketplace Grid */}
        <div className="lg:col-span-9">
          {rentalsQuery.isLoading ? (
            <div className="space-y-4">
              <p className="text-xs font-medium text-secondary-text">
                Loading campus rental listings...
              </p>
              <SkeletonGrid count={6} columnsClass="grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3" />
            </div>
          ) : rentalsQuery.isError ? (
            <ErrorState
              title="Unable to Load Rental Listings"
              message={rentalsQuery.error?.message || 'Check your connection and try again.'}
              onRetry={() => rentalsQuery.refetch()}
            />
          ) : items.length === 0 ? (
            <RentalEmptyState hasFilters={hasActiveFilters} onClearFilters={handleClearAll} />
          ) : (
            <>
              <RentalGrid items={items} />
              <RentalPagination meta={meta} onPageChange={setPage} />
            </>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
