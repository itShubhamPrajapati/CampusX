import { api } from '../../services/api.js';

function buildEvidenceFormData(fields, files = []) {
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      formData.append(key, String(value));
    }
  });
  (files || []).forEach((file) => {
    formData.append('evidence', file);
  });
  return formData;
}

export const disputeApi = {
  async openDispute(bookingId, { reasonCategory, title, description, requestedDeductionPaise, files }) {
    const formData = buildEvidenceFormData(
      { reasonCategory, title, description, requestedDeductionPaise },
      files
    );
    const res = await api.post(`/bookings/${bookingId}/disputes`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  async respondToDispute(disputeId, { message, files }) {
    const formData = buildEvidenceFormData({ message }, files);
    const res = await api.post(`/disputes/${disputeId}/respond`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  async listMyDisputes(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/disputes/my', { params: cleanParams });
    return res.data;
  },

  async getDisputeById(disputeId) {
    const res = await api.get(`/disputes/${disputeId}`);
    return res.data;
  },

  async fetchEvidenceBlobUrl(disputeId, evidenceId) {
    const res = await api.get(`/disputes/${disputeId}/evidence/${evidenceId}`, {
      responseType: 'blob',
    });
    return URL.createObjectURL(res.data);
  },

  async adminListDisputes(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const res = await api.get('/admin/disputes', { params: cleanParams });
    return res.data;
  },

  async adminGetDisputeById(disputeId) {
    const res = await api.get(`/admin/disputes/${disputeId}`);
    return res.data;
  },

  async adminMarkUnderReview(disputeId) {
    const res = await api.patch(`/admin/disputes/${disputeId}/review`);
    return res.data;
  },

  async adminResolveDispute(disputeId, payload) {
    const res = await api.post(`/admin/disputes/${disputeId}/resolve`, payload);
    return res.data;
  },
};
