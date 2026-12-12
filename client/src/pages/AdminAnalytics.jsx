import { useState } from 'react';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import {
  useAdminBookingAnalyticsQuery,
  useAdminDisputeAnalyticsQuery,
  useAdminOverviewAnalyticsQuery,
  useAdminRentalAnalyticsQuery,
  useAdminReviewAnalyticsQuery,
  useAdminServiceAnalyticsQuery,
  useAdminServiceOrderAnalyticsQuery,
  useAdminUserAnalyticsQuery,
} from '../features/admin/adminHooks.js';
import { AdminDateRangeFilter } from '../features/admin/components/AdminDateRangeFilter.jsx';
import { AdminStatsGrid } from '../features/admin/components/AdminStatsGrid.jsx';
import {
  ChartCard,
  DistributionBarChart,
  StatusPieChart,
  TimeSeriesAreaChart,
} from '../features/admin/components/LazyAnalyticsCharts.jsx';
import { CsvExportButton } from '../features/admin/components/CsvExportButton.jsx';
import { formatPaiseToINR } from '../utils/formatters.js';

export function AdminAnalytics() {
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

  const overviewQuery = useAdminOverviewAnalyticsQuery(queryParams, { enabled: canQuery });
  const userAnalyticsQuery = useAdminUserAnalyticsQuery(queryParams, { enabled: canQuery });
  const bookingAnalyticsQuery = useAdminBookingAnalyticsQuery(queryParams, { enabled: canQuery });
  const orderAnalyticsQuery = useAdminServiceOrderAnalyticsQuery(queryParams, { enabled: canQuery });
  const rentalAnalyticsQuery = useAdminRentalAnalyticsQuery(queryParams, { enabled: canQuery });
  const serviceAnalyticsQuery = useAdminServiceAnalyticsQuery(queryParams, { enabled: canQuery });
  const disputeAnalyticsQuery = useAdminDisputeAnalyticsQuery(queryParams, { enabled: canQuery });
  const reviewAnalyticsQuery = useAdminReviewAnalyticsQuery(queryParams, { enabled: canQuery });

  const overview = overviewQuery.data?.data;
  const userCharts = userAnalyticsQuery.data?.data?.charts;
  const bookingCharts = bookingAnalyticsQuery.data?.data?.charts;
  const orderCharts = orderAnalyticsQuery.data?.data?.charts;
  const rentalCharts = rentalAnalyticsQuery.data?.data?.charts;
  const serviceCharts = serviceAnalyticsQuery.data?.data?.charts;
  const disputeCharts = disputeAnalyticsQuery.data?.data?.charts;
  const reviewCharts = reviewAnalyticsQuery.data?.data?.charts;

  const ratingBars = (reviewCharts?.ratingDistribution || []).map((r) => ({
    key: `${r.rating} Star`,
    count: r.count,
  }));

  const subQueryError =
    overviewQuery.error ||
    userAnalyticsQuery.error ||
    bookingAnalyticsQuery.error ||
    orderAnalyticsQuery.error ||
    rentalAnalyticsQuery.error ||
    serviceAnalyticsQuery.error ||
    disputeAnalyticsQuery.error ||
    reviewAnalyticsQuery.error;

  const isAllLoading =
    overviewQuery.isLoading ||
    userAnalyticsQuery.isLoading ||
    bookingAnalyticsQuery.isLoading ||
    orderAnalyticsQuery.isLoading;

  return (
    <div className="cx-enter space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-outline bg-surface p-6">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-on-surface">
            Platform Analytics & Insights
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Server-computed MongoDB aggregations in Asia/Kolkata calendar windows.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <CsvExportButton dataset="students" label="Students CSV" params={queryParams} />
          <CsvExportButton dataset="bookings" label="Bookings CSV" params={queryParams} />
          <CsvExportButton dataset="reviews" label="Reviews CSV" params={queryParams} />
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
          Select both start and end dates to load custom range analytics.
        </div>
      ) : subQueryError ? (
        <ErrorState
          title="Could Not Load Analytics"
          message={subQueryError?.message || 'Unable to load analytics data.'}
          onRetry={() => {
            overviewQuery.refetch();
            userAnalyticsQuery.refetch();
            bookingAnalyticsQuery.refetch();
            orderAnalyticsQuery.refetch();
            rentalAnalyticsQuery.refetch();
            serviceAnalyticsQuery.refetch();
            disputeAnalyticsQuery.refetch();
            reviewAnalyticsQuery.refetch();
          }}
        />
      ) : isAllLoading ? (
        <Spinner fullHeight label="Aggregating marketplace metrics..." />
      ) : (
        <>
          <AdminStatsGrid
            snapshot={overview?.currentSnapshot}
            comparisons={overview?.periodComparisons}
          />

          {overview?.simulatedFinanceSummary && (
            <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4 text-xs text-neutral-900">
              <p className="font-bold">
                {overview.simulatedFinanceSummary.disclaimer}
              </p>
              <div className="mt-2 flex flex-wrap gap-6">
                <span>
                  Mock Demo Volume:{' '}
                  <strong>
                    {formatPaiseToINR(
                      overview.simulatedFinanceSummary.mockSimulatedPaymentVolumePaise ??
                        overview.simulatedFinanceSummary.simulatedPaymentVolumePaise
                    )}
                  </strong>{' '}
                  ({overview.simulatedFinanceSummary.mockSuccessfulPaymentCount ??
                    overview.simulatedFinanceSummary.simulatedSuccessfulPaymentCount}{' '}
                  tx)
                </span>
                <span>
                  Razorpay Test Volume:{' '}
                  <strong>
                    {formatPaiseToINR(
                      overview.simulatedFinanceSummary.razorpayTestPaymentVolumePaise ?? 0
                    )}
                  </strong>{' '}
                  ({overview.simulatedFinanceSummary.razorpayTestCapturedCount ?? 0} captured)
                </span>
                <span>
                  Razorpay Test Refunds:{' '}
                  <strong>
                    {formatPaiseToINR(
                      overview.simulatedFinanceSummary.razorpayTestRefundedVolumePaise ?? 0
                    )}
                  </strong>{' '}
                  ({overview.simulatedFinanceSummary.razorpayTestRefundCount ?? 0})
                </span>
                <span>
                  Virtual Active Deposit Held:{' '}
                  <strong>
                    {formatPaiseToINR(overview.simulatedFinanceSummary.simulatedActiveDepositHeldPaise)}
                  </strong>
                </span>
              </div>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Student Registrations Over Time"
              subtitle="Based on User.createdAt in Asia/Kolkata"
              isEmpty={!userCharts?.registrationsOverTime?.length}
            >
              <TimeSeriesAreaChart
                data={userCharts?.registrationsOverTime}
                color="#000000"
                name="Registrations"
              />
            </ChartCard>

            <ChartCard
              title="Verified Student Growth"
              subtitle="Based on verificationReviewedAt (VERIFIED)"
              isEmpty={!userCharts?.verifiedGrowthOverTime?.length}
            >
              <TimeSeriesAreaChart
                data={userCharts?.verifiedGrowthOverTime}
                color="#262626"
                name="Verified Students"
              />
            </ChartCard>

            <ChartCard
              title="Rental Bookings Over Time"
              subtitle="Based on Booking.requestedAt"
              isEmpty={!bookingCharts?.bookingsOverTime?.length}
            >
              <TimeSeriesAreaChart
                data={bookingCharts?.bookingsOverTime}
                color="#404040"
                name="Rental Bookings"
              />
            </ChartCard>

            <ChartCard
              title="Service Orders Over Time"
              subtitle="Based on ServiceOrder.requestedAt"
              isEmpty={!orderCharts?.serviceOrdersOverTime?.length}
            >
              <TimeSeriesAreaChart
                data={orderCharts?.serviceOrdersOverTime}
                color="#525252"
                name="Service Orders"
              />
            </ChartCard>

            <ChartCard
              title="Booking Status Distribution"
              isEmpty={!bookingCharts?.statusDistribution?.length}
            >
              <StatusPieChart data={bookingCharts?.statusDistribution} />
            </ChartCard>

            <ChartCard
              title="Service Order Status Distribution"
              isEmpty={!orderCharts?.statusDistribution?.length}
            >
              <StatusPieChart data={orderCharts?.statusDistribution} />
            </ChartCard>

            <ChartCard
              title="Rental Category Distribution"
              isEmpty={!rentalCharts?.categoryDistribution?.length}
            >
              <DistributionBarChart
                data={rentalCharts?.categoryDistribution}
                color="#171717"
                name="Listings"
              />
            </ChartCard>

            <ChartCard
              title="Service Category Distribution"
              isEmpty={!serviceCharts?.categoryDistribution?.length}
            >
              <DistributionBarChart
                data={serviceCharts?.categoryDistribution}
                color="#525252"
                name="Services"
              />
            </ChartCard>

            <ChartCard
              title="Dispute Status Distribution"
              isEmpty={!disputeCharts?.statusDistribution?.length}
            >
              <StatusPieChart data={disputeCharts?.statusDistribution} />
            </ChartCard>

            <ChartCard
              title="Review Rating Distribution"
              subtitle={`Visible Reviews Average: ${reviewAnalyticsQuery.data?.data?.summary?.averageRating ?? 0} / 5.0`}
              isEmpty={!ratingBars.length}
            >
              <DistributionBarChart data={ratingBars} color="#262626" name="Reviews" />
            </ChartCard>

            <ChartCard
              title="Dispute Creation Trends"
              subtitle="Based on Dispute.createdAt"
              isEmpty={!disputeCharts?.disputeTrendsOverTime?.length}
            >
              <TimeSeriesAreaChart
                data={disputeCharts?.disputeTrendsOverTime}
                color="#111111"
                name="Disputes"
              />
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}
