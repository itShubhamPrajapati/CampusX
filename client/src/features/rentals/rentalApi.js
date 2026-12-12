import { api } from '../../services/api.js';

export const rentalApi = {
  async listRentals(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/rentals', { params: cleanParams });
    return res.data;
  },

  async listMyRentals(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/rentals/my-listings', { params: cleanParams });
    return res.data;
  },

  async getRentalDetails(id) {
    const res = await api.get(`/rentals/${id}`);
    return res.data;
  },

  async createRental(payload) {
    const res = await api.post('/rentals', payload);
    return res.data;
  },

  async updateRental(id, payload) {
    const res = await api.patch(`/rentals/${id}`, payload);
    return res.data;
  },

  async uploadRentalImages(id, files, onUploadProgress) {
    const formData = new FormData();
    for (const file of files) {
      formData.append('images', file);
    }

    const res = await api.post(`/rentals/${id}/images`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress,
    });
    return res.data;
  },

  async deleteRentalImage(id, imageId) {
    const res = await api.delete(`/rentals/${id}/images/${imageId}`);
    return res.data;
  },

  async publishRental(id) {
    const res = await api.patch(`/rentals/${id}/publish`);
    return res.data;
  },

  async updateRentalStatus(id, status) {
    const res = await api.patch(`/rentals/${id}/status`, { status });
    return res.data;
  },

  async archiveRental(id) {
    const res = await api.delete(`/rentals/${id}`);
    return res.data;
  },
};
