import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { paymentApi } from './paymentApi.js';

export function useMyPaymentsQuery(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['payments', 'my', params],
    queryFn: () => paymentApi.listMyPayments(params),
    enabled,
  });
}

export function usePaymentByIdQuery(id, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['payment-detail', id],
    queryFn: () => paymentApi.getPaymentById(id),
    enabled: Boolean(id) && enabled,
    retry: false,
  });
}

export function usePaymentRefundsQuery(paymentId, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['payment-refunds', paymentId],
    queryFn: () => paymentApi.listPaymentRefunds(paymentId),
    enabled: Boolean(paymentId) && enabled,
    retry: false,
  });
}

function invalidatePaymentRelatedQueries(queryClient, data) {
  queryClient.invalidateQueries({ queryKey: ['payments'] });
  queryClient.invalidateQueries({ queryKey: ['deposits'] });
  queryClient.invalidateQueries({ queryKey: ['bookings'] });
  queryClient.invalidateQueries({ queryKey: ['service-orders'] });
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
