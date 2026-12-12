import { api } from '../../services/api.js';

export const handoverApi = {
  async getBookingHandoverStatus(bookingId) {
    const res = await api.get(`/bookings/${bookingId}/handover`);
    return res.data;
  },

  async generatePickupToken(bookingId) {
    const res = await api.post(`/bookings/${bookingId}/handover/pickup-token`);
    return res.data;
  },

  async consumePickupCode(code) {
    const res = await api.post('/handovers/pickup/consume', { code });
    return res.data;
  },

  async generateReturnToken(bookingId) {
    const res = await api.post(`/bookings/${bookingId}/handover/return-token`);
    return res.data;
  },

  async consumeReturnCode(code) {
    const res = await api.post('/handovers/return/consume', { code });
    return res.data;
  },
};
