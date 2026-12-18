import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi } from './adminApi.js';

export function useAdminCollegesQuery(options = {}) {
  return useQuery({
    queryKey: ['admin-colleges'],
    queryFn: () => adminApi.getColleges(),
    ...options,
  });
}

export function useAdminOverviewAnalyticsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-analytics-overview', params],
    queryFn: () => adminApi.getOverviewAnalytics(params),
    ...options,
  });
}

export function useAdminUserAnalyticsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-analytics-users', params],
    queryFn: () => adminApi.getUserAnalytics(params),
    ...options,
  });
}

export function useAdminRentalAnalyticsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-analytics-rentals', params],
    queryFn: () => adminApi.getRentalAnalytics(params),
    ...options,
  });
}

export function useAdminServiceAnalyticsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-analytics-services', params],
    queryFn: () => adminApi.getServiceAnalytics(params),
    ...options,
  });
}

export function useAdminBookingAnalyticsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-analytics-bookings', params],
    queryFn: () => adminApi.getBookingAnalytics(params),
    ...options,
  });
}

export function useAdminServiceOrderAnalyticsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-analytics-service-orders', params],
    queryFn: () => adminApi.getServiceOrderAnalytics(params),
    ...options,
  });
}

export function useAdminDisputeAnalyticsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-analytics-disputes', params],
    queryFn: () => adminApi.getDisputeAnalytics(params),
    ...options,
  });
}

export function useAdminReviewAnalyticsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-analytics-reviews', params],
    queryFn: () => adminApi.getReviewAnalytics(params),
    ...options,
  });
}

export function useAdminUsersQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-users', params],
    queryFn: () => adminApi.listUsers(params),
    ...options,
  });
}

export function useAdminUserDetailQuery(userId, options = {}) {
  return useQuery({
    queryKey: ['admin-user-detail', userId],
    queryFn: () => adminApi.getUserDetails(userId),
    enabled: Boolean(userId),
    ...options,
  });
}

export function useUpdateAdminUserStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, payload }) => adminApi.updateUserStatus(userId, payload),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-user-detail', vars.userId] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics-overview'] });
    },
  });
}

export function useAdminRentalsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-rentals', params],
    queryFn: () => adminApi.listRentals(params),
    ...options,
  });
}

export function useModerateRentalStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => adminApi.moderateRentalStatus(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-rentals'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics-overview'] });
    },
  });
}

export function useModerateRentalApprovalMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => adminApi.moderateRentalApproval(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-rentals'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      queryClient.invalidateQueries({ queryKey: ['marketplace'] });
    },
  });
}

export function useAdminServicesQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-services', params],
    queryFn: () => adminApi.listServices(params),
    ...options,
  });
}

export function useModerateServiceStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => adminApi.moderateServiceStatus(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-services'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics-overview'] });
    },
  });
}

export function useAdminTransactionsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-transactions', params],
    queryFn: () => adminApi.listTransactions(params),
    ...options,
  });
}

export function useAdminAuditLogsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-audit-logs', params],
    queryFn: () => adminApi.listAuditLogs(params),
    ...options,
  });
}

export function useAdminSettingsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['admin-settings', params],
    queryFn: () => adminApi.getSettings(params),
    ...options,
  });
}

export function useUpdateAdminSettingsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => adminApi.updateSettings(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    },
  });
}
