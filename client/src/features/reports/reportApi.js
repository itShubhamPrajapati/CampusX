import { api } from '../../services/api.js';

export const reportApi = {
  async submitReport(payload) {
    const response = await api.post('/reports', payload);
    return response.data;
  },

  async listMyReports(params = {}) {
    const response = await api.get('/reports/my', { params });
    return response.data;
  },

  async adminListReports(params = {}) {
    const response = await api.get('/admin/reports', { params });
    return response.data;
  },

  async adminGetReport(id) {
    const response = await api.get(`/admin/reports/${id}`);
    return response.data;
  },

  async adminUpdateStatus(id, payload) {
    const response = await api.patch(`/admin/reports/${id}/status`, payload);
    return response.data;
  },

  async adminSetReviewVisibility(reviewId, payload) {
    const response = await api.patch(`/admin/reviews/${reviewId}/visibility`, payload);
    return response.data;
  },
};
