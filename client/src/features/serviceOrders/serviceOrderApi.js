import { api } from '../../services/api.js';

export const serviceOrderApi = {
  async createOrder({ serviceId, description, referenceFiles = [], idempotencyKey }) {
    const headers = {};
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }

    if (referenceFiles.length > 0) {
      const formData = new FormData();
      formData.append('serviceId', serviceId);
      formData.append('requirementsDescription', description);
      referenceFiles.forEach((f) => formData.append('referenceFiles', f));
      headers['Content-Type'] = 'multipart/form-data';
      const res = await api.post('/service-orders', formData, { headers });
      return res.data;
    }

    const res = await api.post(
      '/service-orders',
      { serviceId, requirements: { description } },
      { headers }
    );
    return res.data;
  },

  async listMyOrders(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/service-orders/my', { params: cleanParams });
    return res.data;
  },

  async listReceivedOrders(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/service-orders/received', { params: cleanParams });
    return res.data;
  },

  async getOrderDetails(id) {
    const res = await api.get(`/service-orders/${id}`);
    return res.data;
  },

  async acceptOrder(id) {
    const res = await api.patch(`/service-orders/${id}/accept`);
    return res.data;
  },

  async rejectOrder(id, reason = '') {
    const res = await api.patch(`/service-orders/${id}/reject`, { reason });
    return res.data;
  },

  async cancelOrder(id, reason) {
    const res = await api.patch(`/service-orders/${id}/cancel`, { reason });
    return res.data;
  },

  async initiateCheckout(id, { paymentMethod = 'MOCK_UPI', idempotencyKey } = {}) {
    const config = idempotencyKey
      ? { headers: { 'Idempotency-Key': idempotencyKey } }
      : undefined;
    const res = await api.post(`/service-orders/${id}/checkout`, { paymentMethod }, config);
    return res.data;
  },

  async deliverOrder(id, { message, files = [] }) {
    const formData = new FormData();
    formData.append('message', message);
    files.forEach((file) => formData.append('files', file));
    const res = await api.post(`/service-orders/${id}/deliver`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  async requestRevision(id, reason) {
    const res = await api.post(`/service-orders/${id}/revision`, { reason });
    return res.data;
  },

  async completeOrder(id) {
    const res = await api.post(`/service-orders/${id}/complete`);
    return res.data;
  },

  async downloadOrderFileBlob(orderId, fileId) {
    const res = await api.get(`/service-orders/${orderId}/files/${fileId}`, {
      responseType: 'blob',
    });
    return res.data;
  },
};
