import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { paymentApi } from './paymentApi.js';

export const CHECKOUT_FALLBACK_AUTHORIZED_BACKOFF_MS = [5_000, 8_000, 12_000, 18_000, 25_000, 30_000];
export const CHECKOUT_FALLBACK_PENDING_BACKOFF_MS = [8_000, 12_000, 18_000, 25_000, 30_000];
export const CHECKOUT_FALLBACK_MAX_POLLS = 8;
export const CHECKOUT_FALLBACK_MAX_DURATION_MS = 3 * 60_000;

const OPEN_PAYMENT_STATUSES = new Set(['CREATED', 'INITIATED', 'PENDING', 'AUTHORIZED']);
const SETTLED_PAYMENT_STATUSES = new Set([
  'SUCCEEDED',
  'REFUND_PENDING',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
]);
const ACTIVE_CHECKOUT_TARGET_STATUSES = new Set(['PAYMENT_PENDING', 'PENDING_PAYMENT']);

function createBoundedBackoffTracker({
  maxPolls = CHECKOUT_FALLBACK_MAX_POLLS,
  maxDurationMs = CHECKOUT_FALLBACK_MAX_DURATION_MS,
} = {}) {
  let activeKey = null;
  let startedAt = null;
  let baselineUpdateCount = null;

  return {
    reset() {
      activeKey = null;
      startedAt = null;
      baselineUpdateCount = null;
    },
    nextDelayMs(query, { key, stepsMs }) {
      const now = Date.now();
      const totalUpdates =
        (query?.state?.dataUpdateCount || 0) + (query?.state?.errorUpdateCount || 0);

      if (activeKey !== key || startedAt === null || baselineUpdateCount === null) {
        activeKey = key;
        startedAt = now;
        baselineUpdateCount = totalUpdates;
      }

      const pollsElapsed = Math.max(0, totalUpdates - baselineUpdateCount);
      if (pollsElapsed >= maxPolls || now - startedAt >= maxDurationMs) {
        return false;
      }

      const idx = Math.min(pollsElapsed, stepsMs.length - 1);
      return stepsMs[idx];
    },
  };
}

export function createCheckoutPaymentsRefetchInterval({
  maxPolls = CHECKOUT_FALLBACK_MAX_POLLS,
  maxDurationMs = CHECKOUT_FALLBACK_MAX_DURATION_MS,
  authorizedStepsMs = CHECKOUT_FALLBACK_AUTHORIZED_BACKOFF_MS,
  pendingStepsMs = CHECKOUT_FALLBACK_PENDING_BACKOFF_MS,
} = {}) {
  const tracker = createBoundedBackoffTracker({ maxPolls, maxDurationMs });

  return (query) => {
    const list = query?.state?.data?.data;
    if (!Array.isArray(list) || list.length === 0) {
      tracker.reset();
      return false;
    }

    const hasSettled = list.some((p) => SETTLED_PAYMENT_STATUSES.has(p.status));
    if (hasSettled) {
      tracker.reset();
      return false;
    }

    const openPayment = list.find((p) => OPEN_PAYMENT_STATUSES.has(p.status));
    if (!openPayment) {
      tracker.reset();
      return false;
    }

    const stepsMs = openPayment.status === 'AUTHORIZED' ? authorizedStepsMs : pendingStepsMs;
    return tracker.nextDelayMs(query, {
      key: `${openPayment.id || 'open'}:${openPayment.status}`,
      stepsMs,
    });
  };
}

export function createCheckoutTargetRefetchInterval({
  extractStatus,
  maxPolls = CHECKOUT_FALLBACK_MAX_POLLS,
  maxDurationMs = CHECKOUT_FALLBACK_MAX_DURATION_MS,
  stepsMs = CHECKOUT_FALLBACK_PENDING_BACKOFF_MS,
} = {}) {
  const tracker = createBoundedBackoffTracker({ maxPolls, maxDurationMs });

  return (query) => {
    const status = extractStatus?.(query?.state?.data);
    if (!status || !ACTIVE_CHECKOUT_TARGET_STATUSES.has(status)) {
      tracker.reset();
      return false;
    }

    return tracker.nextDelayMs(query, {
      key: `target:${status}`,
      stepsMs,
    });
  };
}

export function useMyPaymentsQuery(
  params = {},
  { enabled = true, refetchInterval = false } = {}
) {
  return useQuery({
    queryKey: ['payments', 'my', params],
    queryFn: () => paymentApi.listMyPayments(params),
    enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval,
    refetchIntervalInBackground: false,
  });
}

export function usePaymentByIdQuery(
  id,
  { enabled = true, refetchInterval = false } = {}
) {
  return useQuery({
    queryKey: ['payment-detail', id],
    queryFn: () => paymentApi.getPaymentById(id),
    enabled: Boolean(id) && enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export function usePaymentRefundsQuery(
  paymentId,
  { enabled = true, refetchInterval = false } = {}
) {
  return useQuery({
    queryKey: ['payment-refunds', paymentId],
    queryFn: () => paymentApi.listPaymentRefunds(paymentId),
    enabled: Boolean(paymentId) && enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

function invalidatePaymentRelatedQueries(queryClient, data) {
  queryClient.invalidateQueries({ queryKey: ['payments'] });
  queryClient.invalidateQueries({ queryKey: ['deposits'] });
  queryClient.invalidateQueries({ queryKey: ['bookings'] });
  queryClient.invalidateQueries({ queryKey: ['service-orders'] });
  queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
  queryClient.invalidateQueries({ queryKey: ['marketplace'] });
  queryClient.invalidateQueries({ queryKey: ['college-store'] });
  queryClient.invalidateQueries({ queryKey: ['admin-transactions'] });
  queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });

  const bookingId = data?.data?.booking?.id || data?.data?.payment?.bookingId?.id || data?.data?.payment?.bookingId;
  if (bookingId) {
    queryClient.invalidateQueries({ queryKey: ['booking-detail', String(bookingId)] });
    queryClient.invalidateQueries({ queryKey: ['deposit-detail', String(bookingId)] });
    queryClient.invalidateQueries({ queryKey: ['deposit-ledger', String(bookingId)] });
  }

  const orderId =
    data?.data?.serviceOrder?.id ||
    data?.data?.payment?.serviceOrderId?.id ||
    data?.data?.payment?.serviceOrderId;
  if (orderId) {
    queryClient.invalidateQueries({ queryKey: ['service-order-detail', String(orderId)] });
  }

  const purchaseOrderId =
    data?.data?.purchaseOrder?.id ||
    data?.data?.payment?.purchaseOrderId?.id ||
    data?.data?.payment?.purchaseOrderId;
  if (purchaseOrderId) {
    queryClient.invalidateQueries({ queryKey: ['purchase-orders', 'detail', String(purchaseOrderId)] });
  }

  if (data?.data?.payment?.id) {
    queryClient.invalidateQueries({ queryKey: ['payment-detail', data.data.payment.id] });
    queryClient.invalidateQueries({ queryKey: ['payment-refunds', data.data.payment.id] });
  }
}

export function useInitiateCheckoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ bookingId, paymentMethod, idempotencyKey }) =>
      paymentApi.initiateCheckout(bookingId, { paymentMethod, idempotencyKey }),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['booking-detail', variables.bookingId] });
      if (data?.data?.payment?.id) {
        queryClient.invalidateQueries({ queryKey: ['payment-detail', data.data.payment.id] });
      }
    },
  });
}

export function useInitiatePurchaseCheckoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ purchaseOrderId, paymentMethod, idempotencyKey }) =>
      paymentApi.initiatePurchaseCheckout(purchaseOrderId, { paymentMethod, idempotencyKey }),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      queryClient.invalidateQueries({
        queryKey: ['purchase-orders', 'detail', variables.purchaseOrderId],
      });
      if (data?.data?.payment?.id) {
        queryClient.invalidateQueries({ queryKey: ['payment-detail', data.data.payment.id] });
      }
    },
  });
}

export function useMockCompletePaymentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ paymentId, outcome, failureReason }) =>
      paymentApi.mockComplete(paymentId, { outcome, failureReason }),
    onSuccess: (data) => invalidatePaymentRelatedQueries(queryClient, data),
  });
}

export function useVerifyRazorpayPaymentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => paymentApi.verifyRazorpay(payload),
    onSuccess: (data) => invalidatePaymentRelatedQueries(queryClient, data),
  });
}

export function useCheckPaymentStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (paymentId) => paymentApi.checkPaymentStatus(paymentId),
    onSuccess: (data) => invalidatePaymentRelatedQueries(queryClient, data),
  });
}

export function useCreatePaymentRefundMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ paymentId, amountPaise, reasonCategory, reasonNote, idempotencyKey }) =>
      paymentApi.createPaymentRefund(paymentId, {
        amountPaise,
        reasonCategory,
        reasonNote,
        idempotencyKey,
      }),
    onSuccess: (data) => invalidatePaymentRelatedQueries(queryClient, data),
  });
}
