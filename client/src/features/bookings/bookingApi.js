import { api } from '../../services/api.js';

export const bookingApi = {
  async getAvailability(itemId, { fromDate, toDate }) {
    const res = await api.get(`/rentals/${itemId}/availability`, {
      params: { fromDate, toDate },
    });
    return res.data;
  },

  async checkAvailability(itemId, { startDate, endDate }) {
    const res = await api.post(`/rentals/${itemId}/availability/check`, {
      startDate,
      endDate,
    });
    return res.data;
  },

  async createBooking({ itemId, startDate, endDate, idempotencyKey }) {
    const res = await api.post(
      '/bookings',
      { itemId, startDate, endDate },
      {
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
      }
    );
    return res.data;
  },

  async listMyBookings(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/bookings/my', { params: cleanParams });
    return res.data;
  },

  async listReceivedBookings(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/bookings/received', { params: cleanParams });
    return res.data;
  },

  async getBookingDetails(id) {
    const res = await api.get(`/bookings/${id}`);
    return res.data;
  },

  async acceptBooking(id) {
    const res = await api.patch(`/bookings/${id}/accept`);
    return res.data;
  },

  async rejectBooking(id, reason = '') {
    const res = await api.patch(`/bookings/${id}/reject`, { reason });
    return res.data;
  },

  async cancelBooking(id, reason) {
    const res = await api.patch(`/bookings/${id}/cancel`, { reason });
    return res.data;
  },
};
