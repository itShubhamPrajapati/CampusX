import { env } from '../config/env.js';
import { logStructured } from './logger.js';

const SUMMARY_INTERVAL_MS = 5 * 60 * 1000;

const metricsState = {
  startedAt: new Date().toISOString(),
  totalRequests: 0,
  healthRequests: 0,
  userFacingRequests: 0,
  byGroup: {},
  byStatusBucket: {
    '2xx': 0,
    '3xx': 0,
    '4xx': 0,
    '5xx': 0,
  },
};

let summaryTimer = null;

function resolveRouteGroup(path = '') {
  const clean = String(path).split('?')[0];
  if (clean.startsWith('/api/v1/health')) return 'health';
  if (clean.startsWith('/api/v1/auth')) return 'auth';
  if (clean.startsWith('/api/v1/notifications')) return 'notifications';
  if (clean.startsWith('/api/v1/rentals')) return 'rentals';
  if (clean.startsWith('/api/v1/bookings')) return 'bookings';
  if (clean.startsWith('/api/v1/payments')) return 'payments';
  if (clean.startsWith('/api/v1/webhooks')) return 'webhooks';
  if (clean.startsWith('/api/v1/deposits')) return 'deposits';
  if (clean.startsWith('/api/v1/handovers')) return 'handovers';
  if (clean.startsWith('/api/v1/disputes')) return 'disputes';
  if (clean.startsWith('/api/v1/services')) return 'services';
  if (clean.startsWith('/api/v1/service-profiles')) return 'service-profiles';
  if (clean.startsWith('/api/v1/service-orders')) return 'service-orders';
  if (clean.startsWith('/api/v1/conversations')) return 'chat';
  if (clean.startsWith('/api/v1/reviews')) return 'reviews';
  if (clean.startsWith('/api/v1/reports')) return 'reports';
  if (clean.startsWith('/api/v1/admin')) return 'admin';
  if (clean.startsWith('/api/v1/users')) return 'users';
  if (clean.startsWith('/api/v1/colleges')) return 'colleges';
  if (clean.startsWith('/api/v1/platform-settings')) return 'platform-settings';
  return 'other';
}

function getStatusBucket(statusCode) {
  if (statusCode >= 500) return '5xx';
  if (statusCode >= 400) return '4xx';
  if (statusCode >= 300) return '3xx';
  return '2xx';
}

/**
 * Records non-PII in-memory counters for HTTP requests by route group, method, status, and duration.
 * Counters are scoped to the current Node process and reset on container restart or spin-down.
 */
export function recordHttpMetric({ method = 'GET', path = '', statusCode = 200, durationMs = 0 }) {
  const group = resolveRouteGroup(path);
  const bucket = getStatusBucket(statusCode);
  const upperMethod = String(method || 'GET').toUpperCase();
  const safeDuration = Math.max(0, Number(durationMs) || 0);

  metricsState.totalRequests += 1;
  if (group === 'health') {
    metricsState.healthRequests += 1;
  } else {
    metricsState.userFacingRequests += 1;
  }
  metricsState.byStatusBucket[bucket] += 1;

  if (!metricsState.byGroup[group]) {
    metricsState.byGroup[group] = {
      count: 0,
      totalDurationMs: 0,
      maxDurationMs: 0,
      methods: {},
      statusBuckets: { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 },
    };
  }

  const entry = metricsState.byGroup[group];
  entry.count += 1;
  entry.totalDurationMs += safeDuration;
  if (safeDuration > entry.maxDurationMs) {
    entry.maxDurationMs = safeDuration;
  }
  entry.methods[upperMethod] = (entry.methods[upperMethod] || 0) + 1;
  entry.statusBuckets[bucket] += 1;
}

export function getRequestMetricsSnapshot() {
  const groups = {};
  for (const [group, entry] of Object.entries(metricsState.byGroup)) {
    groups[group] = {
      count: entry.count,
      avgDurationMs: entry.count > 0 ? Math.round((entry.totalDurationMs / entry.count) * 10) / 10 : 0,
      maxDurationMs: entry.maxDurationMs,
      methods: { ...entry.methods },
      statusBuckets: { ...entry.statusBuckets },
    };
  }

  return {
    scope: 'process-memory-ephemeral',
    startedAt: metricsState.startedAt,
    uptimeSeconds: Math.floor(process.uptime()),
    totalRequests: metricsState.totalRequests,
    healthRequests: metricsState.healthRequests,
    userFacingRequests: metricsState.userFacingRequests,
    byStatusBucket: { ...metricsState.byStatusBucket },
    groups,
  };
}

export function flushRequestMetricsSummary() {
  if (env.NODE_ENV === 'test' || metricsState.totalRequests === 0) {
    return;
  }
  logStructured('info', 'http_metrics_summary', getRequestMetricsSnapshot());
}

export function startRequestMetricsReporter() {
  if (env.NODE_ENV === 'test' || summaryTimer) {
    return;
  }
  summaryTimer = setInterval(flushRequestMetricsSummary, SUMMARY_INTERVAL_MS);
  if (typeof summaryTimer.unref === 'function') {
    summaryTimer.unref();
  }
}

export function stopRequestMetricsReporter() {
  if (summaryTimer) {
    clearInterval(summaryTimer);
    summaryTimer = null;
  }
}

export function resetRequestMetricsForTest() {
  metricsState.startedAt = new Date().toISOString();
  metricsState.totalRequests = 0;
  metricsState.healthRequests = 0;
  metricsState.userFacingRequests = 0;
  metricsState.byStatusBucket = { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 };
  metricsState.byGroup = {};
}
