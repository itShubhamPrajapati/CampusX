import { useQuery } from '@tanstack/react-query';
import { depositApi } from './depositApi.js';

export function useMyDepositsQuery(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['deposits', 'my', params],
    queryFn: () => depositApi.listMyDeposits(params),
    enabled,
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
    refetchInterval,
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
    refetchInterval,
    retry: false,
  });
}
