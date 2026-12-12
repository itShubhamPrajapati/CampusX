import { useEffect, useState } from 'react';
import { Briefcase, PlusCircle, ShieldCheck, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import GlassSurface from '../components/ui/GlassSurface.jsx';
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

  if (isInitializing) {
    return <Spinner fullHeight label="Checking campus services access..." />;
  }

  const services = servicesQuery.data?.data?.services || [];
  const meta = servicesQuery.data?.meta;

  return (
    <PageContainer className="cx-enter py-8 sm:py-10">
      {/* Hero */}
      <section>
        <GlassSurface
          width="100%"
          height="auto"
          borderRadius={12}
          refraction={false}
          backgroundOpacity={0.85}
          saturation={0}
          redOffset={0}
          greenOffset={0}
          blueOffset={0}
          className="border border-outline shadow-card [&_.glass-surface__content]:!block [&_.glass-surface__content]:!p-0"
        >
          <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-2.5">
              <Badge variant="indigo">CampusX Skills & Micro-Services</Badge>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-on-surface sm:text-4xl">
                Turn Your Campus Skills Into Opportunities.
              </h1>
              <p className="text-sm leading-relaxed text-secondary-text sm:text-base">
                Discover creative and technical services offered by verified students in your college.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {isVerifiedStudent && (
                <>
                  <Button as={Link} to="/profile/services" variant="outline">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Become a Service Provider
                  </Button>
                  <Button as={Link} to="/dashboard/services/new" variant="primary">
                    <PlusCircle className="h-4 w-4" aria-hidden="true" />
                    Post a Service
                  </Button>
                </>
              )}
            </div>
          </div>
        </GlassSurface>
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
          <div className="flex flex-col gap-3 rounded-xl border border-outline bg-surface p-3.5 sm:flex-row sm:items-center">
            <ServiceSearchBar
              value={searchInput}
              onChange={(val) => setSearchInput(val)}
              onClear={() => setSearchInput('')}
            />
            <div className="flex items-center gap-2">
              <ServiceSort
                value={sort}
                onChange={(val) => {
                  setSort(val);
                  setPage(1);
                }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => setMobileFiltersOpen(true)}
                className="lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                Filters
              </Button>
            </div>
          </div>

          {/* Mobile Filters Drawer */}
          {mobileFiltersOpen && (
            <div className="fixed inset-0 z-50 flex justify-end bg-secondary/40 backdrop-blur-[1px] lg:hidden">
              <div className="h-full w-80 max-w-full overflow-y-auto border-l border-outline bg-surface p-5 shadow-modal">
                <div className="mb-4 flex items-center justify-between border-b border-outline pb-2.5">
                  <span className="font-display text-base font-bold text-on-surface">Filters</span>
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(false)}
                    className="rounded-lg p-1.5 text-secondary-text hover:bg-surface-variant"
                    aria-label="Close filters"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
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
                />
              </div>
            </div>
          )}

          {/* Sidebar Filters + Active Listings */}
          <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
            <aside className="hidden lg:block">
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
              />
            </aside>

            <div className="space-y-6">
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
  );
}
