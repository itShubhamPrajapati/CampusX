import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSocket } from '../../hooks/useSocket.js';
import { notificationApi } from './notificationApi.js';

export function useNotificationsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['notifications', params],
    queryFn: () => notificationApi.list(params),
    ...options,
  });
}

export function useUnreadNotificationsCountQuery(options = {}) {
  const { isConnected, hasProvider } = useSocket();
  const fallbackInterval = hasProvider && isConnected ? false : 60_000;

  return useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationApi.getUnreadCount(),
    staleTime: 30_000,
    refetchInterval: options.refetchInterval !== undefined ? options.refetchInterval : fallbackInterval,
    refetchIntervalInBackground: false,
    ...options,
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => notificationApi.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => notificationApi.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useDeleteNotificationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => notificationApi.deleteNotification(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
