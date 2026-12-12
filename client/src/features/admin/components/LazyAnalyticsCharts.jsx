import { Suspense, lazy } from 'react';

export function ChartCard({
  title,
  subtitle = '',
  children,
  isEmpty = false,
  emptyText = 'No activity in selected range.',
}) {
  return (
    <div className="rounded-xl border border-outline bg-surface p-5 shadow-card">
      <div className="mb-4">
        <h3 className="font-display text-sm font-bold text-on-surface">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-secondary-text">{subtitle}</p>}
      </div>
      {isEmpty ? (
        <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-outline bg-background text-xs text-secondary-text">
          {emptyText}
        </div>
      ) : (
        <div className="h-64 w-full">{children}</div>
      )}
    </div>
  );
}

const LazyTimeSeries = lazy(() =>
  import('./AnalyticsCharts.jsx').then((m) => ({ default: m.TimeSeriesAreaChart }))
);
const LazyBar = lazy(() =>
  import('./AnalyticsCharts.jsx').then((m) => ({ default: m.DistributionBarChart }))
);
const LazyPie = lazy(() =>
  import('./AnalyticsCharts.jsx').then((m) => ({ default: m.StatusPieChart }))
);

function ChartFallback() {
  return (
    <div className="flex h-full items-center justify-center text-xs text-secondary-text">
      Rendering chart...
    </div>
  );
}

export function TimeSeriesAreaChart(props) {
  return (
    <Suspense fallback={<ChartFallback />}>
      <LazyTimeSeries {...props} />
    </Suspense>
  );
}

export function DistributionBarChart(props) {
  return (
    <Suspense fallback={<ChartFallback />}>
      <LazyBar {...props} />
    </Suspense>
  );
}

export function StatusPieChart(props) {
  return (
    <Suspense fallback={<ChartFallback />}>
      <LazyPie {...props} />
    </Suspense>
  );
}
