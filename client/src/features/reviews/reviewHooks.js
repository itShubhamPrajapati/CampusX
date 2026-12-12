import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { reviewApi } from './reviewApi.js';

export function useReviewEligibilityQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['review-eligibility', params],
    queryFn: () => reviewApi.getEligibility(params),
    ...options,
  });
}

export function useMyReviewsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['my-reviews', params],
    queryFn: () => reviewApi.listMyReviews(params),
    ...options,
  });
}

export function useUserReviewsQuery(userId, params = {}, options = {}) {
  return useQuery({
    queryKey: ['user-reviews', userId, params],
    queryFn: () => reviewApi.listUserReviews(userId, params),
    enabled: Boolean(userId),
    ...options,
  });
}

export function usePublicProfileQuery(userId, options = {}) {
  return useQuery({
    queryKey: ['public-profile', userId],
    queryFn: () => reviewApi.getPublicProfile(userId),
    enabled: Boolean(userId),
    ...options,
  });
}

export function useCreateReviewMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => reviewApi.createReview(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['review-eligibility'] });
      queryClient.invalidateQueries({ queryKey: ['my-reviews'] });
      queryClient.invalidateQueries({ queryKey: ['user-reviews'] });
      queryClient.invalidateQueries({ queryKey: ['public-profile'] });
    },
  });
}

export function useUpdateReviewMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => reviewApi.updateReview(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['review-eligibility'] });
      queryClient.invalidateQueries({ queryKey: ['my-reviews'] });
      queryClient.invalidateQueries({ queryKey: ['user-reviews'] });
      queryClient.invalidateQueries({ queryKey: ['public-profile'] });
    },
  });
}
