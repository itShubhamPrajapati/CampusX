import { useEffect, useRef, useState } from 'react';
import { Package, PlusCircle, RotateCcw, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { ActiveFilterChips } from '../components/ui/ActiveFilterChips.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { SkeletonGrid } from '../components/ui/Skeleton.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { RecentlyViewedSection } from '../features/recentlyViewed/RecentlyViewedSection.jsx';
import { RentalEmptyState } from '../features/rentals/components/RentalEmptyState.jsx';
import { RentalFilters } from '../features/rentals/components/RentalFilters.jsx';
import { RentalGrid } from '../features/rentals/components/RentalGrid.jsx';
import { RentalPagination } from '../features/rentals/components/RentalPagination.jsx';
import { RentalSearchBar } from '../features/rentals/components/RentalSearchBar.jsx';
import { RentalSort } from '../features/rentals/components/RentalSort.jsx';
import { useRentalsQuery } from '../features/rentals/rentalHooks.js';
import { formatCategoryLabel, formatConditionLabel, rupeesToPaise } from '../features/rentals/rentalSchemas.js';
import { useAuth } from '../hooks/useAuth.js';

export function RentalMarketplace() {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [condition, setCondition] = useState(searchParams.get('condition') || '');
  const [sellerType, setSellerType] = useState(searchParams.get('sellerType') || '');
  const [minPriceRupees, setMinPriceRupees] = useState(searchParams.get('minPrice') || '');
  const [maxPriceRupees, setMaxPriceRupees] = useState(searchParams.get('maxPrice') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest');
  const [page, setPage] = useState(Math.max(1, parseInt(searchParams.get('page'), 10) || 1));

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [draftCategory, setDraftCategory] = useState('');
  const [draftCondition, setDraftCondition] = useState('');
  const [draftMinPriceRupees, setDraftMinPriceRupees] = useState('');
  const [draftMaxPriceRupees, setDraftMaxPriceRupees] = useState('');

  const filterTriggerRef = useRef(null);
  const mobileDialogRef = useRef(null);
  const mobileCloseBtnRef = useRef(null);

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

  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedSearch) next.set('q', debouncedSearch);
    if (category) next.set('category', category);
    if (condition) next.set('condition', condition);
    if (sellerType) next.set('sellerType', sellerType);
    if (minPriceRupees !== '') next.set('minPrice', minPriceRupees);
    if (maxPriceRupees !== '') next.set('maxPrice', maxPriceRupees);
    if (sort && sort !== 'newest') next.set('sort', sort);
    if (page > 1) next.set('page', String(page));
    setSearchParams(next, { replace: true });
  }, [debouncedSearch, category, condition, sellerType, minPriceRupees, maxPriceRupees, sort, page, setSearchParams]);

  useEffect(() => {
    if (!mobileFiltersOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      mobileCloseBtnRef.current?.focus();
    }, 0);

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileFiltersOpen(false);
        filterTriggerRef.current?.focus();
        return;
      }

      if (event.key === 'Tab' && mobileDialogRef.current) {
        const focusable = mobileDialogRef.current.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileFiltersOpen]);

  const minPricePaise = minPriceRupees !== '' ? rupeesToPaise(minPriceRupees) : undefined;
  const maxPricePaise = maxPriceRupees !== '' ? rupeesToPaise(maxPriceRupees) : undefined;

  const queryParams = {
    search: debouncedSearch || undefined,
    category: category || undefined,
    condition: condition || undefined,
    sellerType: sellerType || undefined,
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
    setSellerType('');
    setMinPriceRupees('');
    setMaxPriceRupees('');
    setDraftCategory('');
    setDraftCondition('');
    setDraftMinPriceRupees('');
    setDraftMaxPriceRupees('');
    setSort('newest');
    setPage(1);
    setSearchParams({});
  }

  function openMobileFilters() {
    setDraftCategory(category);
    setDraftCondition(condition);
    setDraftMinPriceRupees(minPriceRupees);
    setDraftMaxPriceRupees(maxPriceRupees);
    setMobileFiltersOpen(true);
  }

  function closeMobileFilters() {
    setMobileFiltersOpen(false);
    filterTriggerRef.current?.focus();
  }

  function applyMobileFilters() {
    setCategory(draftCategory);
    setCondition(draftCondition);
    setMinPriceRupees(draftMinPriceRupees);
    setMaxPriceRupees(draftMaxPriceRupees);
    setPage(1);
    setMobileFiltersOpen(false);
    filterTriggerRef.current?.focus();
  }

  function clearMobileDraftAndApply() {
    setDraftCategory('');
    setDraftCondition('');
    setDraftMinPriceRupees('');
    setDraftMaxPriceRupees('');
    setCategory('');
    setCondition('');
    setSellerType('');
    setMinPriceRupees('');
    setMaxPriceRupees('');
    setPage(1);
    setSearchParams({});
  }

  const activeFilterCount = [
    Boolean(category),
    Boolean(condition),
    Boolean(sellerType),
    minPriceRupees !== '' || maxPriceRupees !== '',
  ].filter(Boolean).length;

  const hasActiveFilters = Boolean(
    debouncedSearch ||
      category ||
      condition ||
      sellerType ||
      minPriceRupees ||
      maxPriceRupees ||
      sort !== 'newest'
  );
  const hasDraftFilters = Boolean(
    draftCategory || draftCondition || draftMinPriceRupees || draftMaxPriceRupees
  );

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
    <>
      <PageContainer className="cx-enter py-6 sm:py-8 lg:py-10">
      <div className="flex flex-col justify-between gap-4 border-b border-outline pb-5 sm:pb-6 md:flex-row md:items-end">
        <div className="min-w-0">
          <Badge variant="indigo" className="max-w-full whitespace-normal text-left leading-snug">
            {user?.college?.name ? `${user.college.name} Marketplace` : 'Campus Rental Catalog'}
          </Badge>
          <h1 className="mt-2.5 font-display text-2xl font-bold leading-tight tracking-tight text-on-surface sm:text-3xl">
            Peer-to-Peer Rental Marketplace
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-secondary-text">
            Rent academic gear, electronics, lab equipment, and camera kits from verified peers in
            your college.
          </p>
        </div>

        <div className="grid w-full shrink-0 grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <Button
            as={Link}
            to="/dashboard/listings"
            variant="outline"
            size="md"
            className="w-full sm:w-auto"
          >
            <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
            My Listings
          </Button>
          <Button
            as={Link}
            to="/dashboard/listings/new"
            variant="primary"
            size="md"
            className="w-full sm:w-auto"
          >
            <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            List an Item
          </Button>
        </div>
      </div>

      {/* Top Search & Sort Bar */}
      <div className="mt-5 flex min-w-0 flex-col gap-2.5 rounded-xl border border-outline bg-surface/85 p-3 shadow-card backdrop-blur-md sm:mt-6 sm:flex-row sm:items-center sm:gap-3 sm:p-3.5">
        <RentalSearchBar
          value={searchInput}
          onChange={setSearchInput}
          onClear={() => {
            setSearchInput('');
            setDebouncedSearch('');
          }}
        />
        <div className="flex min-w-0 items-center justify-between gap-2.5 sm:shrink-0">
          <Button
            ref={filterTriggerRef}
            type="button"
            variant="outline"
            size="md"
            className="shrink-0 lg:hidden"
            onClick={openMobileFilters}
            aria-expanded={mobileFiltersOpen}
            aria-controls="mobile-rental-filters-sheet"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold tabular-nums text-on-primary">
                {activeFilterCount}
              </span>
            )}
          </Button>
          <RentalSort
            value={sort}
            onChange={(nextSort) => {
              setSort(nextSort);
              setPage(1);
            }}
          />
          <select
            aria-label="Filter rentals by owner type"
            value={sellerType}
            onChange={(e) => {
              setSellerType(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] rounded-xl border border-outline bg-surface px-3 text-xs font-semibold text-on-surface"
          >
            <option value="">All Owners</option>
            <option value="STUDENT">Peer Students</option>
            <option value="COLLEGE">Official College Store</option>
          </select>
        </div>
      </div>

      <div className="mt-6 grid min-w-0 gap-6 lg:grid-cols-12">
        {/* Desktop Sidebar Filters */}
        <aside className="hidden min-w-0 lg:col-span-3 lg:block">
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
            idPrefix="desktop"
          />
        </aside>

          {/* Main Marketplace Grid */}
          <div className="min-w-0 lg:col-span-9">
            {rentalsQuery.isLoading ? (
              <div className="space-y-4">
                <p className="text-xs font-medium text-secondary-text">
                  Loading campus rental listings...
                </p>
                <SkeletonGrid
                  count={6}
                  columnsClass="grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
                />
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
                <div className="mb-4">
                  <ActiveFilterChips
                    totalCount={meta?.total ?? items.length}
                    itemLabel="rental"
                    onResetAll={handleClearAll}
                    chips={[
                      debouncedSearch
                        ? { key: 'q', label: `"${debouncedSearch}"`, onRemove: () => { setSearchInput(''); setDebouncedSearch(''); setPage(1); } }
                        : null,
                      category
                        ? { key: 'cat', label: formatCategoryLabel(category), onRemove: () => { setCategory(''); setPage(1); } }
                        : null,
                      condition
                        ? { key: 'cond', label: formatConditionLabel(condition), onRemove: () => { setCondition(''); setPage(1); } }
                        : null,
                      sellerType
                        ? { key: 'seller', label: sellerType === 'COLLEGE' ? 'Official Store' : 'Peer Students', onRemove: () => { setSellerType(''); setPage(1); } }
                        : null,
                      minPriceRupees !== ''
                        ? { key: 'min', label: `Min ₹${minPriceRupees}/day`, onRemove: () => { setMinPriceRupees(''); setPage(1); } }
                        : null,
                      maxPriceRupees !== ''
                        ? { key: 'max', label: `Max ₹${maxPriceRupees}/day`, onRemove: () => { setMaxPriceRupees(''); setPage(1); } }
                        : null,
                    ].filter(Boolean)}
                  />
                </div>
                <RentalGrid items={items} />
                <RentalPagination meta={meta} onPageChange={setPage} />
              </>
            )}
          </div>
        </div>

        <div className="mt-8">
          <RecentlyViewedSection />
        </div>
      </PageContainer>

      {/* Mobile Bottom Sheet Filter Drawer (outside .cx-enter so fixed anchors to viewport) */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeMobileFilters();
            }
          }}
        >
          <div
            ref={mobileDialogRef}
            id="mobile-rental-filters-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-filters-heading"
            className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-2xl border-t border-outline bg-surface/95 shadow-modal backdrop-blur-md"
          >
            <div className="flex justify-center pt-2.5">
              <span className="h-1 w-10 rounded-full bg-outline-variant/60" aria-hidden="true" />
            </div>
            <div className="flex items-center justify-between border-b border-outline px-5 py-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2
                  id="mobile-filters-heading"
                  className="font-display text-base font-bold text-on-surface"
                >
                  Filter Listings
                </h2>
              </div>
              <button
                ref={mobileCloseBtnRef}
                type="button"
                onClick={closeMobileFilters}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-surface-container-low hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label="Close filters"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              <RentalFilters
                category={draftCategory}
                condition={draftCondition}
                minPriceRupees={draftMinPriceRupees}
                maxPriceRupees={draftMaxPriceRupees}
                onCategoryChange={setDraftCategory}
                onConditionChange={setDraftCondition}
                onMinPriceChange={setDraftMinPriceRupees}
                onMaxPriceChange={setDraftMaxPriceRupees}
                onClearAll={clearMobileDraftAndApply}
                hasActiveFilters={hasDraftFilters || hasActiveFilters}
                embedded
                idPrefix="mobile"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-outline bg-surface px-5 py-3.5">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={clearMobileDraftAndApply}
                disabled={!hasDraftFilters && !hasActiveFilters}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Clear Filters
              </Button>
              <Button type="button" variant="primary" size="lg" onClick={applyMobileFilters}>
                Apply Filters
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
