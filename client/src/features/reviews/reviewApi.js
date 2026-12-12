import { api } from '../../services/api.js';

export const reviewApi = {
  async createReview(payload) {
    const response = await api.post('/reviews', payload);
    return response.data;
  },

  async updateReview(id, payload) {
    const response = await api.patch(`/reviews/${id}`, payload);
    return response.data;
  },

  async getEligibility(params = {}) {
    const response = await api.get('/reviews/eligible', { params });
    return response.data;
  },

  async listUserReviews(userId, params = {}) {
    const response = await api.get(`/reviews/user/${userId}`, { params });
    return response.data;
  },

  async listMyReviews(params = {}) {
    const response = await api.get('/reviews/my', { params });
    return response.data;
  },

  async getPublicProfile(userId) {
    const response = await api.get(`/users/${userId}/public-profile`);
    return response.data;
  },
};
