import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { reportApi } from './reportApi.js';

export function useMyReportsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['my-reports', params],
    queryFn: () => reportApi.listMyReports(params),
    ...options,
  });
}

export function useSubmitReportMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => reportApi.submitReport(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-reports'] });
    },
  });
}

export function useAdminReportsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-reports', params],
    queryFn: () => reportApi.adminListReports(params),
    ...options,
  });
}

export function useAdminReportDetailQuery(id, options = {}) {
  return useQuery({
    queryKey: ['admin-report-detail', id],
    queryFn: () => reportApi.adminGetReport(id),
    enabled: Boolean(id),
    ...options,
  });
}

export function useAdminUpdateReportStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => reportApi.adminUpdateStatus(id, payload),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      queryClient.invalidateQueries({ queryKey: ['admin-report-detail', vars.id] });
      queryClient.invalidateQueries({ queryKey: ['public-profile'] });
      queryClient.invalidateQueries({ queryKey: ['user-reviews'] });
    },
  });
}

export function useAdminSetReviewVisibilityMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reviewId, payload }) => reportApi.adminSetReviewVisibility(reviewId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      queryClient.invalidateQueries({ queryKey: ['admin-report-detail'] });
      queryClient.invalidateQueries({ queryKey: ['public-profile'] });
      queryClient.invalidateQueries({ queryKey: ['user-reviews'] });
    },
  });
}
