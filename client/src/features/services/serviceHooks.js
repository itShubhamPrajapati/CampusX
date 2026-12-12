import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { serviceApi } from './serviceApi.js';

export function useMyProviderProfileQuery({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['service-profile', 'me'],
    queryFn: () => serviceApi.getMyProviderProfile(),
    enabled,
    retry: false,
  });
}

export function usePublicProviderProfileQuery(userId, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['service-profile', userId],
    queryFn: () => serviceApi.getPublicProviderProfile(userId),
    enabled: Boolean(userId) && enabled,
    retry: false,
  });
}

export function useCreateProviderProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => serviceApi.createProviderProfile(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['service-profile'] });
    },
  });
}

export function useUpdateProviderProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => serviceApi.updateMyProviderProfile(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['service-profile'] });
    },
  });
}

export function useAddPortfolioItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => serviceApi.addPortfolioItem(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['service-profile'] });
    },
  });
}

export function useRemovePortfolioItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId) => serviceApi.removePortfolioItem(itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['service-profile'] });
    },
  });
}

export function useServicesQuery(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['services', params],
    queryFn: () => serviceApi.listServices(params),
    enabled,
  });
}

export function useMyServicesQuery(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['my-services', params],
    queryFn: () => serviceApi.listMyServices(params),
    enabled,
  });
}

export function useServiceDetailsQuery(id, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['service-detail', id],
    queryFn: () => serviceApi.getServiceDetails(id),
    enabled: Boolean(id) && enabled,
    retry: false,
  });
}

export function useCreateServiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => serviceApi.createService(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-services'] });
      queryClient.invalidateQueries({ queryKey: ['services'] });
    },
  });
}

export function useUpdateServiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => serviceApi.updateService(id, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['my-services'] });
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['service-detail', variables.id] });
    },
  });
}

export function useUploadServiceImagesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, files, onUploadProgress }) =>
      serviceApi.uploadServiceImages(id, files, onUploadProgress),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['my-services'] });
      queryClient.invalidateQueries({ queryKey: ['service-detail', variables.id] });
    },
  });
}

export function useDeleteServiceImageMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, imageId }) => serviceApi.deleteServiceImage(id, imageId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['my-services'] });
      queryClient.invalidateQueries({ queryKey: ['service-detail', variables.id] });
    },
  });
}

export function usePublishServiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => serviceApi.publishService(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: ['my-services'] });
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['service-detail', id] });
    },
  });
}

export function useUpdateServiceStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }) => serviceApi.updateServiceStatus(id, status),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['my-services'] });
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['service-detail', variables.id] });
    },
  });
}

export function useArchiveServiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => serviceApi.archiveService(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: ['my-services'] });
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['service-detail', id] });
    },
  });
}
