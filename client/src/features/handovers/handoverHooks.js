import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { handoverApi } from './handoverApi.js';

export function useHandoverStatusQuery(
  bookingId,
  { enabled = true, refetchInterval = false } = {}
) {
  return useQuery({
    queryKey: ['handover-status', bookingId],
    queryFn: () => handoverApi.getBookingHandoverStatus(bookingId),
    enabled: Boolean(bookingId) && enabled,
    refetchInterval,
    retry: false,
  });
}

export function useGeneratePickupTokenMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bookingId) => handoverApi.generatePickupToken(bookingId),
    onSuccess: (_data, bookingId) => {
      queryClient.invalidateQueries({ queryKey: ['handover-status', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['booking-detail', bookingId] });
    },
  });
}

export function useConsumePickupCodeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => handoverApi.consumePickupCode(payload),
    onSuccess: (data, variables) => {
      const bookingId =
        data?.data?.booking?.id || (typeof variables === 'object' ? variables?.bookingId : null);
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      if (bookingId) {
        queryClient.invalidateQueries({ queryKey: ['booking-detail', bookingId] });
        queryClient.invalidateQueries({ queryKey: ['handover-status', bookingId] });
      }
    },
  });
}

export function useGenerateReturnTokenMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bookingId) => handoverApi.generateReturnToken(bookingId),
    onSuccess: (_data, bookingId) => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['booking-detail', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['handover-status', bookingId] });
    },
  });
}

export function useConsumeReturnCodeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => handoverApi.consumeReturnCode(payload),
    onSuccess: (data, variables) => {
      const bookingId =
        data?.data?.booking?.id || (typeof variables === 'object' ? variables?.bookingId : null);
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['deposits'] });
      queryClient.invalidateQueries({ queryKey: ['rental-availability'] });
      if (bookingId) {
        queryClient.invalidateQueries({ queryKey: ['booking-detail', bookingId] });
        queryClient.invalidateQueries({ queryKey: ['handover-status', bookingId] });
        queryClient.invalidateQueries({ queryKey: ['deposit-detail', bookingId] });
        queryClient.invalidateQueries({ queryKey: ['deposit-ledger', bookingId] });
      }
    },
  });
}
