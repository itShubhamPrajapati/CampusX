import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { disputeApi } from './disputeApi.js';

export function useMyDisputesQuery(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['disputes', 'my', params],
    queryFn: () => disputeApi.listMyDisputes(params),
    enabled,
  });
}

export function useDisputeDetailsQuery(disputeId, { isAdmin = false, enabled = true } = {}) {
  return useQuery({
    queryKey: ['dispute-detail', isAdmin ? 'admin' : 'student', disputeId],
    queryFn: () =>
      isAdmin ? disputeApi.adminGetDisputeById(disputeId) : disputeApi.getDisputeById(disputeId),
    enabled: Boolean(disputeId) && enabled,
    retry: false,
  });
}

export function useAdminDisputesQuery(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['admin-disputes', params],
    queryFn: () => disputeApi.adminListDisputes(params),
    enabled,
  });
}

export function useOpenDisputeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ bookingId, ...payload }) => disputeApi.openDispute(bookingId, payload),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['disputes'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['deposits'] });
      queryClient.invalidateQueries({ queryKey: ['booking-detail', variables.bookingId] });
      queryClient.invalidateQueries({ queryKey: ['deposit-detail', variables.bookingId] });
      queryClient.invalidateQueries({ queryKey: ['deposit-ledger', variables.bookingId] });
      if (data?.data?.dispute?.id) {
        queryClient.invalidateQueries({ queryKey: ['dispute-detail', 'student', data.data.dispute.id] });
      }
    },
  });
}

export function useRespondDisputeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ disputeId, message, files }) =>
      disputeApi.respondToDispute(disputeId, { message, files }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['disputes'] });
      queryClient.invalidateQueries({ queryKey: ['dispute-detail'] });
      queryClient.invalidateQueries({ queryKey: ['admin-disputes'] });
      if (variables.disputeId) {
        queryClient.invalidateQueries({ queryKey: ['dispute-detail', 'student', variables.disputeId] });
      }
    },
  });
}

export function useAdminMarkUnderReviewMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (disputeId) => disputeApi.adminMarkUnderReview(disputeId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-disputes'] });
      queryClient.invalidateQueries({ queryKey: ['dispute-detail'] });
    },
  });
}

export function useAdminResolveDisputeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ disputeId, ...payload }) => disputeApi.adminResolveDispute(disputeId, payload),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin-disputes'] });
      queryClient.invalidateQueries({ queryKey: ['dispute-detail'] });
      queryClient.invalidateQueries({ queryKey: ['disputes'] });
      queryClient.invalidateQueries({ queryKey: ['deposits'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      const bookingId = data?.data?.booking?.id;
      if (bookingId) {
        queryClient.invalidateQueries({ queryKey: ['booking-detail', bookingId] });
        queryClient.invalidateQueries({ queryKey: ['deposit-detail', bookingId] });
        queryClient.invalidateQueries({ queryKey: ['deposit-ledger', bookingId] });
      }
    },
  });
}
