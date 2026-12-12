import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rentalApi } from './rentalApi.js';

export function useRentalsQuery(filters, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['rentals', filters],
    queryFn: () => rentalApi.listRentals(filters),
    enabled,
  });
}

export function useMyRentalsQuery(params, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['my-rentals', params],
    queryFn: () => rentalApi.listMyRentals(params),
    enabled,
  });
}

export function useRentalDetailsQuery(id, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['rental-detail', id],
    queryFn: () => rentalApi.getRentalDetails(id),
    enabled: Boolean(id) && enabled,
    retry: false,
  });
}

export function useInvalidateRentals() {
  const queryClient = useQueryClient();
  return (listingId = null) => {
    queryClient.invalidateQueries({ queryKey: ['rentals'] });
    queryClient.invalidateQueries({ queryKey: ['my-rentals'] });
    if (listingId) {
      queryClient.invalidateQueries({ queryKey: ['rental-detail', listingId] });
    }
  };
}

export function useCreateRentalMutation() {
  const invalidate = useInvalidateRentals();
  return useMutation({
    mutationFn: (payload) => rentalApi.createRental(payload),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateRentalMutation() {
  const invalidate = useInvalidateRentals();
  return useMutation({
    mutationFn: ({ id, payload }) => rentalApi.updateRental(id, payload),
    onSuccess: (_data, variables) => invalidate(variables.id),
  });
}

export function useUploadRentalImagesMutation() {
  const invalidate = useInvalidateRentals();
  return useMutation({
    mutationFn: ({ id, files, onUploadProgress }) =>
      rentalApi.uploadRentalImages(id, files, onUploadProgress),
    onSuccess: (_data, variables) => invalidate(variables.id),
  });
}

export function useDeleteRentalImageMutation() {
  const invalidate = useInvalidateRentals();
  return useMutation({
    mutationFn: ({ id, imageId }) => rentalApi.deleteRentalImage(id, imageId),
    onSuccess: (_data, variables) => invalidate(variables.id),
  });
}

export function usePublishRentalMutation() {
  const invalidate = useInvalidateRentals();
  return useMutation({
    mutationFn: (id) => rentalApi.publishRental(id),
    onSuccess: (_data, id) => invalidate(id),
  });
}

export function useUpdateRentalStatusMutation() {
  const invalidate = useInvalidateRentals();
  return useMutation({
    mutationFn: ({ id, status }) => rentalApi.updateRentalStatus(id, status),
    onSuccess: (_data, variables) => invalidate(variables.id),
  });
}

export function useArchiveRentalMutation() {
  const invalidate = useInvalidateRentals();
  return useMutation({
    mutationFn: (id) => rentalApi.archiveRental(id),
    onSuccess: (_data, id) => invalidate(id),
  });
}
