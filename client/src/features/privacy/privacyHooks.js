import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { privacyApi } from './privacyApi.js';

export function useCurrentPrivacyNoticeQuery() {
  return useQuery({
    queryKey: ['privacy', 'notice', 'current'],
    queryFn: () => privacyApi.getCurrentNotice(),
    staleTime: 60_000,
  });
}

export function usePrivacyNoticeHistoryQuery() {
  return useQuery({
    queryKey: ['privacy', 'notice', 'history'],
    queryFn: () => privacyApi.getNoticeHistory(),
    staleTime: 60_000,
  });
}

export function usePrivacyOverviewQuery(enabled = true) {
  return useQuery({
    queryKey: ['privacy', 'overview'],
    queryFn: () => privacyApi.getOverview(),
    enabled,
    staleTime: 0,
  });
}

function useInvalidatePrivacyUser() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ['privacy'] });
    queryClient.invalidateQueries({ queryKey: ['service-profiles'] });
  };
}

export function useSaveConsentsMutation() {
  const invalidate = useInvalidatePrivacyUser();
  return useMutation({
    mutationFn: (payload) => privacyApi.saveMyConsents(payload),
    onSuccess: invalidate,
  });
}

export function useWithdrawConsentMutation() {
  const invalidate = useInvalidatePrivacyUser();
  return useMutation({
    mutationFn: (payload) => privacyApi.withdrawMyConsent(payload),
    onSuccess: invalidate,
  });
}

export function useCreatePrivacyRequestMutation() {
  const invalidate = useInvalidatePrivacyUser();
  return useMutation({
    mutationFn: (payload) => privacyApi.createRequest(payload),
    onSuccess: invalidate,
  });
}

export function useSubmitAccountDeletionMutation() {
  const invalidate = useInvalidatePrivacyUser();
  return useMutation({
    mutationFn: (payload) => privacyApi.submitAccountDeletion(payload),
    onSuccess: invalidate,
  });
}

export function useUpsertNominationMutation() {
  const invalidate = useInvalidatePrivacyUser();
  return useMutation({
    mutationFn: (payload) => privacyApi.upsertNomination(payload),
    onSuccess: invalidate,
  });
}

export function useRevokeNominationMutation() {
  const invalidate = useInvalidatePrivacyUser();
  return useMutation({
    mutationFn: () => privacyApi.revokeNomination(),
    onSuccess: invalidate,
  });
}

export function useCreateGrievanceMutation() {
  const invalidate = useInvalidatePrivacyUser();
  return useMutation({
    mutationFn: (payload) => privacyApi.createGrievance(payload),
    onSuccess: invalidate,
  });
}

// ---- Admin Privacy Hooks ----

export function useAdminPrivacyOverviewQuery(enabled = true) {
  return useQuery({
    queryKey: ['admin-privacy', 'overview'],
    queryFn: () => privacyApi.adminGetOverview(),
    enabled,
    staleTime: 0,
    retry: false,
  });
}

export function useAdminPrivacyRequestsQuery(params = {}, enabled = true) {
  return useQuery({
    queryKey: ['admin-privacy', 'requests', params],
    queryFn: () => privacyApi.adminListRequests(params),
    enabled,
    staleTime: 0,
    retry: false,
  });
}

export function useAdminPrivacyGrievancesQuery(params = {}, enabled = true) {
  return useQuery({
    queryKey: ['admin-privacy', 'grievances', params],
    queryFn: () => privacyApi.adminListGrievances(params),
    enabled,
    staleTime: 0,
    retry: false,
  });
}

export function useAdminPrivacyIncidentsQuery(params = {}, enabled = true) {
  return useQuery({
    queryKey: ['admin-privacy', 'incidents', params],
    queryFn: () => privacyApi.adminListIncidents(params),
    enabled,
    staleTime: 0,
    retry: false,
  });
}

export function useAdminPrivacyVendorsQuery(enabled = true) {
  return useQuery({
    queryKey: ['admin-privacy', 'vendors'],
    queryFn: () => privacyApi.adminListVendors(),
    enabled,
    staleTime: 0,
    retry: false,
  });
}

export function useAdminPrivacyRetentionQuery(enabled = true) {
  return useQuery({
    queryKey: ['admin-privacy', 'retention'],
    queryFn: () => privacyApi.adminListRetention(),
    enabled,
    staleTime: 0,
    retry: false,
  });
}

function useInvalidateAdminPrivacy() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ['admin-privacy'] });
    queryClient.invalidateQueries({ queryKey: ['privacy'] });
  };
}

export function useAdminReviewPrivacyRequestMutation() {
  const invalidate = useInvalidateAdminPrivacy();
  return useMutation({
    mutationFn: ({ id, payload }) => privacyApi.adminReviewRequest(id, payload),
    onSuccess: invalidate,
  });
}

export function useAdminUpdatePrivacyGrievanceMutation() {
  const invalidate = useInvalidateAdminPrivacy();
  return useMutation({
    mutationFn: ({ id, payload }) => privacyApi.adminUpdateGrievance(id, payload),
    onSuccess: invalidate,
  });
}

export function useAdminCreateIncidentMutation() {
  const invalidate = useInvalidateAdminPrivacy();
  return useMutation({
    mutationFn: (payload) => privacyApi.adminCreateIncident(payload),
    onSuccess: invalidate,
  });
}

export function useAdminUpdateIncidentMutation() {
  const invalidate = useInvalidateAdminPrivacy();
  return useMutation({
    mutationFn: ({ id, payload }) => privacyApi.adminUpdateIncident(id, payload),
    onSuccess: invalidate,
  });
}

export function useAdminRunRetentionMutation() {
  const invalidate = useInvalidateAdminPrivacy();
  return useMutation({
    mutationFn: (payload) => privacyApi.adminRunRetention(payload),
    onSuccess: invalidate,
  });
}

export function useAdminUpdateRetentionRuleMutation() {
  const invalidate = useInvalidateAdminPrivacy();
  return useMutation({
    mutationFn: ({ categoryKey, payload }) => privacyApi.adminUpdateRetentionRule(categoryKey, payload),
    onSuccess: invalidate,
  });
}

export function useAdminPublishNoticeMutation() {
  const invalidate = useInvalidateAdminPrivacy();
  return useMutation({
    mutationFn: (payload) => privacyApi.adminPublishNotice(payload),
    onSuccess: invalidate,
  });
}

export function useAdminSetLegalHoldMutation() {
  const invalidate = useInvalidateAdminPrivacy();
  return useMutation({
    mutationFn: ({ userId, payload }) => privacyApi.adminSetUserLegalHold(userId, payload),
    onSuccess: invalidate,
  });
}
