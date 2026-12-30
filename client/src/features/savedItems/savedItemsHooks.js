import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../hooks/useAuth.js';
import { savedItemsApi } from './savedItemsApi.js';

function useIsVerifiedStudent() {
  const { user, isAuthenticated } = useAuth();
  return Boolean(
    isAuthenticated &&
      user?.id &&
      user?.role === 'STUDENT' &&
      user?.verificationStatus === 'VERIFIED'
  );
}

export function useSavedItemIdsQuery() {
  const { user } = useAuth();
  const enabled = useIsVerifiedStudent();

  return useQuery({
    queryKey: ['saved-items', 'ids', user?.id || 'guest'],
    queryFn: () => savedItemsApi.getSavedIds(),
    enabled,
    staleTime: 60_000,
  });
}

export function useSavedItemsQuery({ page = 1, limit = 12 } = {}) {
  const { user } = useAuth();
  const enabled = useIsVerifiedStudent();

  return useQuery({
    queryKey: ['saved-items', 'list', user?.id || 'guest', page, limit],
    queryFn: () => savedItemsApi.listSaved({ page, limit }),
    enabled,
  });
}

export function useToggleSavedItemMutation() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({ itemId, isSaved }) => {
      if (isSaved) {
        return savedItemsApi.removeItem(itemId);
      }
      return savedItemsApi.saveItem(itemId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['saved-items', 'ids', user?.id || 'guest'] });
      queryClient.invalidateQueries({ queryKey: ['saved-items', 'list', user?.id || 'guest'] });
    },
  });
}
