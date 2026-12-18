import { api } from '../../services/api.js';

export const adminApi = {
  async getColleges() {
    const response = await api.get('/admin/colleges');
    return response.data;
  },

  async getOverviewAnalytics(params = {}) {
    const response = await api.get('/admin/analytics/overview', { params });
    return response.data;
  },

  async getUserAnalytics(params = {}) {
    const response = await api.get('/admin/analytics/users', { params });
    return response.data;
  },

  async getRentalAnalytics(params = {}) {
    const response = await api.get('/admin/analytics/rentals', { params });
    return response.data;
  },

  async getServiceAnalytics(params = {}) {
    const response = await api.get('/admin/analytics/services', { params });
    return response.data;
  },

  async getBookingAnalytics(params = {}) {
    const response = await api.get('/admin/analytics/bookings', { params });
    return response.data;
  },

  async getServiceOrderAnalytics(params = {}) {
    const response = await api.get('/admin/analytics/service-orders', { params });
    return response.data;
  },

  async getDisputeAnalytics(params = {}) {
    const response = await api.get('/admin/analytics/disputes', { params });
    return response.data;
  },

  async getReviewAnalytics(params = {}) {
    const response = await api.get('/admin/analytics/reviews', { params });
    return response.data;
  },

  async listUsers(params = {}) {
    const response = await api.get('/admin/users', { params });
    return response.data;
  },

  async getUserDetails(userId) {
    const response = await api.get(`/admin/users/${userId}`);
    return response.data;
  },

  async updateUserStatus(userId, payload) {
    const response = await api.patch(`/admin/users/${userId}/status`, payload);
    return response.data;
  },

  async listRentals(params = {}) {
    const response = await api.get('/admin/rentals', { params });
    return response.data;
  },

  async moderateRentalStatus(id, payload) {
    const response = await api.patch(`/admin/rentals/${id}/status`, payload);
    return response.data;
  },

  async moderateRentalApproval(id, payload) {
    const response = await api.patch(`/admin/rentals/${id}/moderation`, payload);
    return response.data;
  },

  async listServices(params = {}) {
    const response = await api.get('/admin/services', { params });
    return response.data;
  },

  async moderateServiceStatus(id, payload) {
    const response = await api.patch(`/admin/services/${id}/status`, payload);
    return response.data;
  },

  async listTransactions(params = {}) {
    const response = await api.get('/admin/transactions', { params });
    return response.data;
  },

  async listAuditLogs(params = {}) {
    const response = await api.get('/admin/audit-logs', { params });
    return response.data;
  },

  async downloadCsvExport(dataset, params = {}) {
    const response = await api.get(`/admin/exports/${dataset}`, {
      params,
      responseType: 'blob',
    });
    const disposition = response.headers?.['content-disposition'] || '';
    const match = /filename="?([^"]+)"?/i.exec(disposition);
    const filename = match ? match[1] : `campusx-${dataset}.csv`;

    const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    return { filename };
  },

  async getSettings(params = {}) {
    const response = await api.get('/admin/settings', { params });
    return response.data;
  },

  async updateSettings(payload) {
    const response = await api.patch('/admin/settings', payload);
    return response.data;
  },
};
