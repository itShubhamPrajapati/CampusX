import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingApi } from './bookingApi.js';

export function useAvailabilityCalendarQuery(itemId, { fromDate, toDate }, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['rental-availability', itemId, fromDate, toDate],
    queryFn: () => bookingApi.getAvailability(itemId, { fromDate, toDate }),
    enabled: Boolean(itemId && fromDate && toDate) && enabled,
    staleTime: 5_000,
    retry: false,
  });
}

export function useAvailabilityCheckQuery(itemId, { startDate, endDate }, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['rental-availability-check', itemId, startDate, endDate],
    queryFn: () => bookingApi.checkAvailability(itemId, { startDate, endDate }),
    enabled: Boolean(itemId && startDate && endDate) && enabled,
    staleTime: 0,
    retry: false,
  });
}

export function useMyBookingsQuery(params, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['bookings', 'my', params],
    queryFn: () => bookingApi.listMyBookings(params),
    enabled,
  });
}

export function useReceivedBookingsQuery(params, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['bookings', 'received', params],
    queryFn: () => bookingApi.listReceivedBookings(params),
    enabled,
  });
}

export function useBookingDetailsQuery(id, { enabled = true, refetchInterval = false } = {}) {
  return useQuery({
    queryKey: ['booking-detail', id],
    queryFn: () => bookingApi.getBookingDetails(id),
    enabled: Boolean(id) && enabled,
    staleTime: 5_000,
    refetchInterval,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export function useInvalidateBookings() {
  const queryClient = useQueryClient();
  return ({ bookingId = null, itemId = null } = {}) => {
    queryClient.invalidateQueries({ queryKey: ['bookings'] });
    if (bookingId) {
      queryClient.invalidateQueries({ queryKey: ['booking-detail', bookingId] });
    }
    if (itemId) {
      queryClient.invalidateQueries({ queryKey: ['rental-availability', itemId] });
      queryClient.invalidateQueries({ queryKey: ['rental-availability-check', itemId] });
    } else {
      queryClient.invalidateQueries({ queryKey: ['rental-availability'] });
      queryClient.invalidateQueries({ queryKey: ['rental-availability-check'] });
    }
  };
}

export function useCreateBookingMutation() {
  const invalidate = useInvalidateBookings();
  return useMutation({
    mutationFn: (payload) => bookingApi.createBooking(payload),
    onSuccess: (_data, variables) => {
      invalidate({ itemId: variables.itemId });
    },
  });
}

export function useAcceptBookingMutation() {
  const invalidate = useInvalidateBookings();
  return useMutation({
    mutationFn: (bookingId) => bookingApi.acceptBooking(bookingId),
    onSuccess: (data, bookingId) => {
      invalidate({ bookingId, itemId: data?.data?.booking?.itemId });
    },
  });
}

export function useRejectBookingMutation() {
  const invalidate = useInvalidateBookings();
  return useMutation({
    mutationFn: ({ bookingId, reason }) => bookingApi.rejectBooking(bookingId, reason),
    onSuccess: (data, variables) => {
      invalidate({ bookingId: variables.bookingId, itemId: data?.data?.booking?.itemId });
    },
  });
}

export function useCancelBookingMutation() {
  const invalidate = useInvalidateBookings();
  return useMutation({
    mutationFn: ({ bookingId, reason }) => bookingApi.cancelBooking(bookingId, reason),
    onSuccess: (data, variables) => {
      invalidate({ bookingId: variables.bookingId, itemId: data?.data?.booking?.itemId });
    },
  });
}
