import { useState } from 'react';
import { Award, Briefcase, Package, TrendingUp } from 'lucide-react';
import { Badge } from '../components/ui/Badge.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import {
  useAdminRentalAnalyticsQuery,
  useAdminServiceAnalyticsQuery,
} from '../features/admin/adminHooks.js';
import { AdminDateRangeFilter } from '../features/admin/components/AdminDateRangeFilter.jsx';
import {
  ChartCard,
  DistributionBarChart,
} from '../features/admin/components/LazyAnalyticsCharts.jsx';
import { CsvExportButton } from '../features/admin/components/CsvExportButton.jsx';
import { formatPaiseToINR } from '../utils/formatters.js';

export function AdminMarketplace() {
  const [preset, setPreset] = useState('30d');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [collegeId, setCollegeId] = useState('');

  const queryParams = {
    preset,
    ...(preset === 'custom' && fromDate && toDate ? { fromDate, toDate } : {}),
    ...(collegeId ? { collegeId } : {}),
  };

  const canQuery = preset !== 'custom' || Boolean(fromDate && toDate);
  const rentalQuery = useAdminRentalAnalyticsQuery(queryParams, { enabled: canQuery });
  const serviceQuery = useAdminServiceAnalyticsQuery(queryParams, { enabled: canQuery });

  const rentalData = rentalQuery.data?.data;
  const serviceData = serviceQuery.data?.data;

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-outline bg-surface p-5 shadow-card sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-extrabold text-on-surface sm:text-2xl">
            Marketplace Performance & Trending
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Popularity rankings computed strictly from verified booking requests and service order
            completions.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <CsvExportButton dataset="rentals" label="Rentals CSV" params={queryParams} />
          <CsvExportButton dataset="services" label="Services CSV" params={queryParams} />
        </div>
      </div>

      <AdminDateRangeFilter
        preset={preset}
        onPresetChange={setPreset}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        collegeId={collegeId}
        onCollegeIdChange={setCollegeId}
      />

      {!canQuery ? (
        <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
          Select both dates for custom marketplace performance queries.
        </div>
      ) : rentalQuery.isLoading || serviceQuery.isLoading ? (
        <Spinner fullHeight label="Calculating marketplace trends..." />
      ) : rentalQuery.isError || serviceQuery.isError ? (
        <ErrorState
          title="Could Not Load Marketplace Analytics"
          message={rentalQuery.error?.message || serviceQuery.error?.message}
          onRetry={() => {
            rentalQuery.refetch();
            serviceQuery.refetch();
          }}
        />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Most-Booked Rental Categories"
              subtitle="Based on Booking requests in window"
              isEmpty={!rentalData?.charts?.mostUsedCategories?.length}
            >
              <DistributionBarChart
                data={rentalData?.charts?.mostUsedCategories}
                color="#000000"
                name="Bookings"
              />
            </ChartCard>

            <ChartCard
              title="Service Category Distribution"
              subtitle="Active and catalog services by category"
              isEmpty={!serviceData?.charts?.categoryDistribution?.length}
            >
              <DistributionBarChart
                data={serviceData?.charts?.categoryDistribution}
                color="#525252"
                name="Services"
              />
            </ChartCard>
          </div>

          {/* Trending Rentals */}
          <div className="min-w-0 rounded-xl border border-outline bg-surface p-5 shadow-card">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-on-surface">
                  Popular Rental Items
                </h2>
              </div>
              <Badge variant="info">
                <TrendingUp className="mr-1 h-3 w-3" aria-hidden="true" />
                Ranked by Booking Requests
              </Badge>
            </div>

            {rentalData?.trendingRentals?.length ? (
              <div className="max-w-full overflow-x-auto">
                <table className="block min-w-full text-left text-xs md:table md:divide-y md:divide-outline">
                  <thead className="hidden bg-background uppercase text-secondary-text md:table-header-group">
                    <tr>
                      <th className="px-4 py-2.5">Title</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Daily Rate</th>
                      <th className="px-4 py-2.5">Requests</th>
                      <th className="px-4 py-2.5">Completed</th>
                    </tr>
                  </thead>
                  <tbody className="block space-y-2.5 md:table-row-group md:space-y-0 md:divide-y md:divide-outline">
                    {rentalData.trendingRentals.map((item) => (
                      <tr
                        key={item.itemId}
                        className="block rounded-xl border border-outline bg-background p-3.5 md:table-row md:rounded-none md:border-0 md:bg-transparent md:p-0"
                      >
                        <td className="flex items-start justify-between gap-2 pb-2 font-semibold text-on-surface md:table-cell md:px-4 md:py-3">
                          <span className="font-medium text-secondary-text md:hidden">Item</span>
                          <span className="text-right md:text-left">{item.title}</span>
                        </td>
                        <td className="flex items-center justify-between gap-2 py-1 text-secondary-text md:table-cell md:px-4 md:py-3">
                          <span className="font-medium md:hidden">Category</span>
                          <span>{item.category}</span>
                        </td>
                        <td className="flex items-center justify-between gap-2 py-1 md:table-cell md:px-4 md:py-3">
                          <span className="font-medium text-secondary-text md:hidden">Status</span>
                          <Badge variant={item.status === 'ACTIVE' ? 'success' : 'neutral'}>
                            {item.status}
                          </Badge>
                        </td>
                        <td className="flex items-center justify-between gap-2 py-1 tabular-nums text-on-surface md:table-cell md:px-4 md:py-3">
                          <span className="font-medium text-secondary-text md:hidden">Daily Rate</span>
                          <span>{formatPaiseToINR(item.perDayPaise)}</span>
                        </td>
                        <td className="flex items-center justify-between gap-2 py-1 font-bold tabular-nums text-primary md:table-cell md:px-4 md:py-3">
                          <span className="font-medium text-secondary-text md:hidden">Requests</span>
                          <span>{item.bookingRequests}</span>
                        </td>
                        <td className="flex items-center justify-between gap-2 pt-1 font-semibold tabular-nums text-secondary-text md:table-cell md:px-4 md:py-3">
                          <span className="font-medium md:hidden">Completed</span>
                          <span>{item.completedCount}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-secondary-text">No rental booking activity in this period.</p>
            )}
          </div>

          {/* Trending Services & Contributors */}
          <div className="grid min-w-0 gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div className="min-w-0 rounded-xl border border-outline bg-surface p-5 shadow-card">
              <div className="mb-4 flex items-center gap-2">
                <Briefcase className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-on-surface">
                  Popular Micro-Services
                </h2>
              </div>

              {serviceData?.trendingServices?.length ? (
                <div className="space-y-2.5">
                  {serviceData.trendingServices.map((srv) => (
                    <div
                      key={srv.serviceId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline bg-background px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-on-surface">{srv.title}</p>
                        <p className="text-secondary-text">
                          {srv.category} • {formatPaiseToINR(srv.fixedPricePaise)}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="font-bold text-primary">{srv.orderCount} orders</p>
                        <p className="text-secondary-text">{srv.completedCount} completed</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-secondary-text">No service order activity in this period.</p>
              )}
            </div>

            <div className="min-w-0 rounded-xl border border-outline bg-surface p-5 shadow-card">
              <div className="mb-4 flex items-center gap-2">
                <Award className="h-5 w-5 shrink-0 text-secondary-text" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-on-surface">
                  Active Contributors
                </h2>
              </div>

              {serviceData?.activeContributors?.length ? (
                <div className="space-y-2.5">
                  {serviceData.activeContributors.map((c) => (
                    <div
                      key={c.providerId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-outline bg-background px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-on-surface">{c.fullName}</p>
                        <p className="truncate text-secondary-text">
                          {c.department || 'Verified Student'}
                        </p>
                      </div>
                      <Badge variant="success" className="shrink-0">
                        {c.completedOrders} completed
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-secondary-text">
                  No completed contributor orders in this window.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
