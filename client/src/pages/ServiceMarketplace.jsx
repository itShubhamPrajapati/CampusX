import { useEffect, useRef, useState } from 'react';
import { Briefcase, PlusCircle, RotateCcw, ShieldCheck, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { SkeletonGrid } from '../components/ui/Skeleton.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { ServiceCategoryCard } from '../features/services/components/ServiceCategoryCard.jsx';
import { ServiceEmptyState } from '../features/services/components/ServiceEmptyState.jsx';
import { ServiceFilters } from '../features/services/components/ServiceFilters.jsx';
import { ServiceGrid } from '../features/services/components/ServiceGrid.jsx';
import { ServicePagination } from '../features/services/components/ServicePagination.jsx';
import { ServiceSearchBar } from '../features/services/components/ServiceSearchBar.jsx';
import { ServiceSort } from '../features/services/components/ServiceSort.jsx';
import { SERVICE_CATEGORY_CONFIG } from '../features/services/serviceCategories.js';
import { useServicesQuery } from '../features/services/serviceHooks.js';
import { serviceRupeesToPaise } from '../features/services/serviceSchemas.js';
import { useAuth } from '../hooks/useAuth.js';

export function ServiceMarketplace() {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [minPriceRupees, setMinPriceRupees] = useState('');
  const [maxPriceRupees, setMaxPriceRupees] = useState('');
  const [maxDeliveryDays, setMaxDeliveryDays] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [draftCategory, setDraftCategory] = useState('');
  const [draftMinPriceRupees, setDraftMinPriceRupees] = useState('');
  const [draftMaxPriceRupees, setDraftMaxPriceRupees] = useState('');
  const [draftMaxDeliveryDays, setDraftMaxDeliveryDays] = useState('');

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

  function openMobileFilters() {
    setDraftCategory(category);
    setDraftMinPriceRupees(minPriceRupees);
    setDraftMaxPriceRupees(maxPriceRupees);
    setDraftMaxDeliveryDays(maxDeliveryDays);
    setMobileFiltersOpen(true);
  }

  function closeMobileFilters() {
    setMobileFiltersOpen(false);
    filterTriggerRef.current?.focus();
  }

  function applyMobileFilters() {
    setCategory(draftCategory);
    setMinPriceRupees(draftMinPriceRupees);
    setMaxPriceRupees(draftMaxPriceRupees);
    setMaxDeliveryDays(draftMaxDeliveryDays);
    setPage(1);
    setMobileFiltersOpen(false);
    filterTriggerRef.current?.focus();
  }

  const minPricePaise = minPriceRupees !== '' ? serviceRupeesToPaise(minPriceRupees) : undefined;
  const maxPricePaise = maxPriceRupees !== '' ? serviceRupeesToPaise(maxPriceRupees) : undefined;

  const queryParams = {
    search: debouncedSearch || undefined,
    category: category || undefined,
    minPrice: Number.isInteger(minPricePaise) ? minPricePaise : undefined,
    maxPrice: Number.isInteger(maxPricePaise) ? maxPricePaise : undefined,
    maxDeliveryDays: maxDeliveryDays ? Number(maxDeliveryDays) : undefined,
    sort,
    page,
    limit: 12,
  };

  const servicesQuery = useServicesQuery(queryParams, { enabled: isVerifiedStudent });

  function handleReset() {
    setSearchInput('');
    setDebouncedSearch('');
    setCategory('');
    setMinPriceRupees('');
    setMaxPriceRupees('');
    setMaxDeliveryDays('');
    setSort('newest');
    setPage(1);
    setSearchParams({});
  }

  const hasActiveFilters = Boolean(
    debouncedSearch ||
      category ||
      minPriceRupees ||
      maxPriceRupees ||
      maxDeliveryDays ||
      sort !== 'newest'
  );
  const activeFilterCount = [category, minPriceRupees, maxPriceRupees, maxDeliveryDays].filter(Boolean).length;

  if (isInitializing) {
    return <Spinner fullHeight label="Checking campus services access..." />;
  }

  const services = servicesQuery.data?.data?.services || [];
  const meta = servicesQuery.data?.meta;

  return (
    <>
      <PageContainer className="cx-enter py-6 sm:py-10">
        {/* Hero */}
        <section className="rounded-xl border border-outline bg-surface p-5 shadow-card sm:p-8">
          <div className="flex min-w-0 flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="min-w-0 max-w-2xl space-y-2.5">
              <Badge variant="indigo">CampusX Skills &amp; Micro-Services</Badge>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-on-surface sm:text-4xl">
                Turn Your Campus Skills Into Opportunities.
              </h1>
              <p className="text-sm leading-relaxed text-secondary-text sm:text-base">
                Discover creative and technical services offered by verified students in your college.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5 sm:shrink-0">
              {isVerifiedStudent && (
                <>
                  <Button as={Link} to="/profile/services" variant="outline" className="w-full sm:w-auto">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Become a Service Provider
                  </Button>
                  <Button as={Link} to="/dashboard/services/new" variant="primary" className="w-full sm:w-auto">
                    <PlusCircle className="h-4 w-4" aria-hidden="true" />
                    Post a Service
                  </Button>
                </>
              )}
            </div>
          </div>
        </section>

      {!isVerifiedStudent ? (
        <div className="mx-auto mt-10 max-w-2xl rounded-xl border border-outline bg-surface p-8 text-center shadow-card">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-container text-primary">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-2xl font-bold text-on-surface">
            Verified Campus Account Required
          </h2>
          <p className="mt-2 text-sm text-secondary-text">
            Student micro-services are isolated exclusively per college campus. Sign in with a
            verified student account to browse, order, or publish campus skills.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {!isAuthenticated ? (
              <>
                <Button as={Link} to="/login" variant="primary">
                  Login
                </Button>
                <Button as={Link} to="/register" variant="outline">
                  Register with College Email
                </Button>
              </>
            ) : (
              <Button as={Link} to="/profile" variant="primary">
                Complete Student Verification
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          {/* Popular Categories */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-neutral-900">Popular Categories</h2>
              {category && (
                <button
                  type="button"
                  onClick={() => {
                    setCategory('');
                    setPage(1);
                  }}
                  className="text-xs font-semibold text-brand-700 hover:underline"
                >
                  Show All Categories
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {SERVICE_CATEGORY_CONFIG.slice(0, 6).map((cat) => (
                <ServiceCategoryCard
                  key={cat.key}
                  category={cat}
                  isSelected={category === cat.key}
                  onSelect={(nextKey) => {
                    setCategory((prev) => (prev === nextKey ? '' : nextKey));
                    setPage(1);
                  }}
                />
              ))}
            </div>
          </section>

          {/* Search & Sort Bar */}
          <div className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-outline bg-surface/85 p-3 shadow-card backdrop-blur-md sm:flex-row sm:items-center sm:gap-3 sm:p-3.5">
            <ServiceSearchBar
              value={searchInput}
              onChange={(val) => setSearchInput(val)}
              onClear={() => setSearchInput('')}
            />
            <div className="flex min-w-0 items-center justify-between gap-2.5 sm:shrink-0">
              <Button
                ref={filterTriggerRef}
                type="button"
                variant="outline"
                size="md"
                onClick={openMobileFilters}
                aria-expanded={mobileFiltersOpen}
                aria-controls="mobile-service-filters-sheet"
                className="shrink-0 lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold tabular-nums text-on-primary">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
              <ServiceSort
                value={sort}
                onChange={(val) => {
                  setSort(val);
                  setPage(1);
                }}
              />
            </div>
          </div>

          {/* Sidebar Filters + Active Listings */}
          <div className="grid min-w-0 gap-6 lg:grid-cols-[260px_1fr]">
            <aside className="hidden min-w-0 lg:block">
              <ServiceFilters
                category={category}
                minPriceRupees={minPriceRupees}
                maxPriceRupees={maxPriceRupees}
                maxDeliveryDays={maxDeliveryDays}
                onCategoryChange={(v) => {
                  setCategory(v);
                  setPage(1);
                }}
                onMinPriceChange={(v) => {
                  setMinPriceRupees(v);
                  setPage(1);
                }}
                onMaxPriceChange={(v) => {
                  setMaxPriceRupees(v);
                  setPage(1);
                }}
                onMaxDeliveryChange={(v) => {
                  setMaxDeliveryDays(v);
                  setPage(1);
                }}
                onReset={handleReset}
                idPrefix="desktop"
              />
            </aside>

            <div className="min-w-0 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-on-surface">
                  <Briefcase className="h-5 w-5 text-primary" aria-hidden="true" />
                  Available Campus Services
                </h2>
                {meta && (
                  <span className="text-xs font-medium tabular-nums text-secondary-text">
                    Showing {services.length} of {meta.total} active{' '}
                    {meta.total === 1 ? 'service' : 'services'}
                  </span>
                )}
              </div>

              {servicesQuery.isLoading ? (
                <div className="space-y-4">
                  <p className="text-xs font-medium text-secondary-text">
                    Loading campus micro-services...
                  </p>
                  <SkeletonGrid count={6} columnsClass="grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3" />
                </div>
              ) : servicesQuery.isError ? (
                <ErrorState
                  title="Could Not Load Services"
                  message={servicesQuery.error?.message}
                  onRetry={() => servicesQuery.refetch()}
                />
              ) : services.length === 0 ? (
                <ServiceEmptyState hasFilters={hasActiveFilters} onReset={handleReset} />
              ) : (
                <>
                  <ServiceGrid services={services} />
                  {meta && <ServicePagination meta={meta} onPageChange={setPage} />}
                </>
              )}
            </div>
          </div>

          {/* Become a Provider CTA */}
          <section className="flex flex-col items-start justify-between gap-4 rounded-xl border border-outline bg-surface p-6 shadow-card sm:flex-row sm:items-center sm:p-8">
            <div className="space-y-1">
              <h3 className="font-display text-xl font-bold text-on-surface">
                Have design, editing, formatting, or coding skills?
              </h3>
              <p className="text-sm text-secondary-text">
                Build your campus provider profile, upload portfolio samples, and post legitimate
                student services.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button as={Link} to="/profile/services" variant="outline">
                Set Up Provider Profile
              </Button>
              <Button as={Link} to="/dashboard/services/new" variant="primary">
                Create Service Listing
              </Button>
            </div>
          </section>
        </div>
      )}
    </PageContainer>

    {/* Accessible Mobile Bottom Sheet Filter Drawer */}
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
          id="mobile-service-filters-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Filter campus services"
          className="flex max-h-[85vh] w-full flex-col rounded-t-2xl border-t border-outline bg-surface shadow-modal"
        >
          <div className="flex items-center justify-between border-b border-outline px-5 py-4">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="font-display text-base font-bold text-on-surface">
                Filter Services
              </span>
            </div>
            <button
              ref={mobileCloseBtnRef}
              type="button"
              onClick={closeMobileFilters}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-outline text-secondary-text hover:bg-surface-container-low hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label="Close filters"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            <ServiceFilters
              embedded
              idPrefix="mobile"
              category={draftCategory}
              minPriceRupees={draftMinPriceRupees}
              maxPriceRupees={draftMaxPriceRupees}
              maxDeliveryDays={draftMaxDeliveryDays}
              onCategoryChange={setDraftCategory}
              onMinPriceChange={setDraftMinPriceRupees}
              onMaxPriceChange={setDraftMaxPriceRupees}
              onMaxDeliveryChange={setDraftMaxDeliveryDays}
              onReset={() => {
                setDraftCategory('');
                setDraftMinPriceRupees('');
                setDraftMaxPriceRupees('');
                setDraftMaxDeliveryDays('');
              }}
            />
          </div>

          <div className="flex items-center gap-3 border-t border-outline bg-surface px-5 py-3.5">
            <Button
              type="button"
              variant="outline"
              size="md"
              className="flex-1"
              onClick={() => {
                handleReset();
                setMobileFiltersOpen(false);
                filterTriggerRef.current?.focus();
              }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Clear All
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              className="flex-1"
              onClick={applyMobileFilters}
            >
              Apply Filters
            </Button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
