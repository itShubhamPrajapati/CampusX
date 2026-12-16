import { useQuery } from '@tanstack/react-query';
import { depositApi } from './depositApi.js';

export function useMyDepositsQuery(
  params = {},
  { enabled = true, refetchInterval = false } = {}
) {
  return useQuery({
    queryKey: ['deposits', 'my', params],
    queryFn: () => depositApi.listMyDeposits(params),
    enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval,
    refetchIntervalInBackground: false,
  });
}

export function useDepositByBookingQuery(
  bookingId,
  { enabled = true, refetchInterval = false } = {}
) {
  return useQuery({
    queryKey: ['deposit-detail', bookingId],
    queryFn: () => depositApi.getDepositByBooking(bookingId),
    enabled: Boolean(bookingId) && enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export function useDepositLedgerQuery(
  bookingId,
  { enabled = true, refetchInterval = false } = {}
) {
  return useQuery({
    queryKey: ['deposit-ledger', bookingId],
    queryFn: () => depositApi.getDepositLedgerByBooking(bookingId),
    enabled: Boolean(bookingId) && enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval,
    refetchIntervalInBackground: false,
    retry: false,
  });
}
