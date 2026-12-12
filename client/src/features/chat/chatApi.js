import { api } from '../../services/api.js';

export const chatApi = {
  async ensureConversation(payload) {
    const response = await api.post('/conversations', payload);
    return response.data;
  },

  async listConversations(params = {}) {
    const response = await api.get('/conversations', { params });
    return response.data;
  },

  async getConversation(id) {
    const response = await api.get(`/conversations/${id}`);
    return response.data;
  },

  async listMessages(conversationId, params = {}) {
    const response = await api.get(`/conversations/${conversationId}/messages`, { params });
    return response.data;
  },

  async sendMessage(conversationId, payload) {
    const response = await api.post(`/conversations/${conversationId}/messages`, payload);
    return response.data;
  },

  async markRead(conversationId) {
    const response = await api.patch(`/conversations/${conversationId}/read`);
    return response.data;
  },

  async archiveConversation(conversationId) {
    const response = await api.post(`/conversations/${conversationId}/archive`);
    return response.data;
  },
};
