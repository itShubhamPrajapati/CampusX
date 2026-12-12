import { api } from '../../services/api.js';

export const serviceApi = {
  async getMyProviderProfile() {
    const res = await api.get('/service-profiles/me');
    return res.data;
  },

  async createProviderProfile(payload) {
    const res = await api.post('/service-profiles', payload);
    return res.data;
  },

  async updateMyProviderProfile(payload) {
    const res = await api.patch('/service-profiles/me', payload);
    return res.data;
  },

  async addPortfolioItem({ title, description, file }) {
    const formData = new FormData();
    formData.append('title', title);
    formData.append('description', description || '');
    formData.append('image', file);
    const res = await api.post('/service-profiles/me/portfolio', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  async removePortfolioItem(itemId) {
    const res = await api.delete(`/service-profiles/me/portfolio/${itemId}`);
    return res.data;
  },

  async getPublicProviderProfile(userId) {
    const res = await api.get(`/service-profiles/${userId}`);
    return res.data;
  },

  async listServices(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/services', { params: cleanParams });
    return res.data;
  },

  async listMyServices(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/services/my-listings', { params: cleanParams });
    return res.data;
  },

  async getServiceDetails(id) {
    const res = await api.get(`/services/${id}`);
    return res.data;
  },

  async createService(payload) {
    const res = await api.post('/services', payload);
    return res.data;
  },

  async updateService(id, payload) {
    const res = await api.patch(`/services/${id}`, payload);
    return res.data;
  },

  async uploadServiceImages(id, files, onUploadProgress) {
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    const res = await api.post(`/services/${id}/images`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
    return res.data;
  },

  async deleteServiceImage(id, imageId) {
    const res = await api.delete(`/services/${id}/images/${imageId}`);
    return res.data;
  },

  async publishService(id) {
    const res = await api.patch(`/services/${id}/publish`);
    return res.data;
  },

  async updateServiceStatus(id, status) {
    const res = await api.patch(`/services/${id}/status`, { status });
    return res.data;
  },

  async archiveService(id) {
    const res = await api.delete(`/services/${id}`);
    return res.data;
  },
};
