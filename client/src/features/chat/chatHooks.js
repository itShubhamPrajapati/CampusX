import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chatApi } from './chatApi.js';

export function useConversationsQuery(params = {}, options = {}) {
  return useQuery({
    queryKey: ['conversations', params],
    queryFn: () => chatApi.listConversations(params),
    ...options,
  });
}

export function useConversationDetailQuery(conversationId, options = {}) {
  return useQuery({
    queryKey: ['conversation-detail', conversationId],
    queryFn: () => chatApi.getConversation(conversationId),
    enabled: Boolean(conversationId),
    ...options,
  });
}

export function useConversationMessagesQuery(conversationId, params = {}, options = {}) {
  return useQuery({
    queryKey: ['conversation-messages', conversationId, params],
    queryFn: () => chatApi.listMessages(conversationId, params),
    enabled: Boolean(conversationId),
    ...options,
  });
}

export function useEnsureConversationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => chatApi.ensureConversation(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
}

export function useSendMessageMutation(conversationId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => chatApi.sendMessage(conversationId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      queryClient.invalidateQueries({ queryKey: ['conversation-messages', conversationId] });
    },
  });
}

export function useMarkConversationReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conversationId) => chatApi.markRead(conversationId),
    onSuccess: (_res, conversationId) => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      queryClient.invalidateQueries({ queryKey: ['conversation-messages', conversationId] });
    },
  });
}
