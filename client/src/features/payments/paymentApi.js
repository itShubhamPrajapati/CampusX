import { api } from '../../services/api.js';

export const paymentApi = {
  async initiateCheckout(bookingId, { paymentMethod, idempotencyKey } = {}) {
    const config = idempotencyKey
      ? { headers: { 'Idempotency-Key': idempotencyKey } }
      : undefined;
    const body = paymentMethod ? { paymentMethod } : {};
    const res = await api.post(`/bookings/${bookingId}/checkout`, body, config);
    return res.data;
  },

  async initiatePurchaseCheckout(purchaseOrderId, { paymentMethod, idempotencyKey } = {}) {
    const config = idempotencyKey
      ? { headers: { 'Idempotency-Key': idempotencyKey } }
      : undefined;
    const body = paymentMethod ? { paymentMethod } : {};
    const res = await api.post(`/purchase-orders/${purchaseOrderId}/checkout`, body, config);
    return res.data;
  },

  async mockComplete(paymentId, { outcome, failureReason = '' }) {
    const res = await api.post(`/payments/${paymentId}/mock-complete`, {
      outcome,
      failureReason,
    });
    return res.data;
  },

  async verifyRazorpay({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
    const res = await api.post('/payments/razorpay/verify', {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    });
    return res.data;
  },

  async checkPaymentStatus(paymentId) {
    const res = await api.get(`/payments/${paymentId}/status`);
    return res.data;
  },

  async listPaymentRefunds(paymentId) {
    const res = await api.get(`/payments/${paymentId}/refunds`);
    return res.data;
  },

  async createPaymentRefund(
    paymentId,
    { amountPaise, reasonCategory, reasonNote, idempotencyKey }
  ) {
    const config = idempotencyKey
      ? { headers: { 'Idempotency-Key': idempotencyKey } }
      : undefined;
    const res = await api.post(
      `/payments/${paymentId}/refunds`,
      { amountPaise, reasonCategory, reasonNote },
      config
    );
    return res.data;
  },

  async listMyPayments(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/payments/my', { params: cleanParams });
    return res.data;
  },

  async getPaymentById(id) {
    const res = await api.get(`/payments/${id}`);
    return res.data;
  },
};
