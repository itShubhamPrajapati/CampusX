import { api } from '../../services/api.js';

export const depositApi = {
  async listMyDeposits(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/deposits/my', { params: cleanParams });
    return res.data;
  },

  async getDepositByBooking(bookingId) {
    const res = await api.get(`/deposits/${bookingId}`);
    return res.data;
  },

  async getDepositLedgerByBooking(bookingId) {
    const res = await api.get(`/deposits/${bookingId}/ledger`);
    return res.data;
  },
};
