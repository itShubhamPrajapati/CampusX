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
      <div className="cx-surface flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold text-on-surface">
            Marketplace Performance &amp; Trending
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
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5 text-brand-700" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-neutral-900">
                  Popular Rental Items
                </h2>
              </div>
              <Badge variant="info">
                <TrendingUp className="mr-1 h-3 w-3" aria-hidden="true" />
                Ranked by Booking Requests
              </Badge>
            </div>

            {rentalData?.trendingRentals?.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-neutral-200 text-left text-xs">
                  <thead className="bg-neutral-50 text-neutral-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Title</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Daily Rate</th>
                      <th className="px-4 py-2.5">Requests</th>
                      <th className="px-4 py-2.5">Completed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {rentalData.trendingRentals.map((item) => (
                      <tr key={item.itemId}>
                        <td className="px-4 py-3 font-semibold text-neutral-900">{item.title}</td>
                        <td className="px-4 py-3 text-neutral-600">{item.category}</td>
                        <td className="px-4 py-3">
                          <Badge variant={item.status === 'ACTIVE' ? 'success' : 'neutral'}>
                            {item.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-neutral-700">
                          {formatPaiseToINR(item.perDayPaise)}
                        </td>
                        <td className="px-4 py-3 font-bold text-brand-700">
                          {item.bookingRequests}
                        </td>
                        <td className="px-4 py-3 font-semibold text-neutral-700">
                          {item.completedCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-neutral-500">No rental booking activity in this period.</p>
            )}
          </div>

          {/* Trending Services & Contributors */}
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Briefcase className="h-5 w-5 text-brand-700" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-neutral-900">
                  Popular Micro-Services
                </h2>
              </div>

              {serviceData?.trendingServices?.length ? (
                <div className="space-y-2.5">
                  {serviceData.trendingServices.map((srv) => (
                    <div
                      key={srv.serviceId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-100 bg-neutral-50 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-neutral-900">{srv.title}</p>
                        <p className="text-neutral-500">
                          {srv.category} • {formatPaiseToINR(srv.fixedPricePaise)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-brand-700">{srv.orderCount} orders</p>
                        <p className="text-neutral-700">{srv.completedCount} completed</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-neutral-500">No service order activity in this period.</p>
              )}
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Award className="h-5 w-5 text-neutral-500" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-neutral-900">
                  Active Contributors
                </h2>
              </div>

              {serviceData?.activeContributors?.length ? (
                <div className="space-y-2.5">
                  {serviceData.activeContributors.map((c) => (
                    <div
                      key={c.providerId}
                      className="flex items-center justify-between rounded-xl border border-neutral-100 bg-neutral-50 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-neutral-900">{c.fullName}</p>
                        <p className="text-neutral-500">{c.department || 'Verified Student'}</p>
                      </div>
                      <Badge variant="success">{c.completedOrders} completed</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-neutral-500">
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
