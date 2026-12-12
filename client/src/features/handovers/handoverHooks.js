import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { handoverApi } from './handoverApi.js';

export function useHandoverStatusQuery(bookingId, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['handover-status', bookingId],
    queryFn: () => handoverApi.getBookingHandoverStatus(bookingId),
    enabled: Boolean(bookingId) && enabled,
    retry: false,
  });
}

export function useGeneratePickupTokenMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bookingId) => handoverApi.generatePickupToken(bookingId),
    onSuccess: (_data, bookingId) => {
      queryClient.invalidateQueries({ queryKey: ['handover-status', bookingId] });
    },
  });
}

export function useConsumePickupCodeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code) => handoverApi.consumePickupCode(code),
    onSuccess: (data) => {
      const bookingId = data?.data?.booking?.id;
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
    mutationFn: (code) => handoverApi.consumeReturnCode(code),
    onSuccess: (data) => {
      const bookingId = data?.data?.booking?.id;
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['deposits'] });
      if (bookingId) {
        queryClient.invalidateQueries({ queryKey: ['booking-detail', bookingId] });
        queryClient.invalidateQueries({ queryKey: ['handover-status', bookingId] });
        queryClient.invalidateQueries({ queryKey: ['deposit-detail', bookingId] });
        queryClient.invalidateQueries({ queryKey: ['deposit-ledger', bookingId] });
      }
    },
  });
}
