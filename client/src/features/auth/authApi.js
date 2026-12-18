import { api } from '../../services/api.js';

export const authApi = {
  async register(payload) {
    const res = await api.post('/auth/register', payload);
    return res.data;
  },

  async firebaseRegister(payload = {}, firebaseIdToken = null) {
    const config = firebaseIdToken
      ? { headers: { Authorization: `Bearer ${firebaseIdToken}` } }
      : undefined;
    const res = await api.post('/auth/firebase/register', payload, config);
    return res.data;
  },

  async verifyEmail(payload) {
    const res = await api.post('/auth/verify-email', payload);
    return res.data;
  },

  async resendVerification(payload) {
    const res = await api.post('/auth/resend-verification', payload);
    return res.data;
  },

  async login(payload) {
    const res = await api.post('/auth/login', payload);
    return res.data;
  },

  async verifyMfaLogin(payload) {
    const res = await api.post('/auth/mfa/verify', payload);
    return res.data;
  },

  async getMfaStatus() {
    const res = await api.get('/auth/mfa/status');
    return res.data;
  },

  async startMfaEnrollment() {
    const res = await api.post('/auth/mfa/enroll');
    return res.data;
  },

  async confirmMfaEnrollment(payload) {
    const res = await api.post('/auth/mfa/confirm', payload);
    return res.data;
  },

  async disableMfa(payload) {
    const res = await api.post('/auth/mfa/disable', payload);
    return res.data;
  },

  async regenerateMfaRecoveryCodes(payload) {
    const res = await api.post('/auth/mfa/recovery-codes', payload);
    return res.data;
  },

  async refresh() {
    const res = await api.post('/auth/refresh');
    return res.data;
  },

  async logout() {
    const res = await api.post('/auth/logout');
    return res.data;
  },

  async getMe(overrideToken = null) {
    const config = overrideToken
      ? { headers: { Authorization: `Bearer ${overrideToken}` } }
      : undefined;
    const res = await api.get('/auth/me', config);
    return res.data;
  },

  async forgotPassword(payload) {
    const res = await api.post('/auth/forgot-password', payload);
    return res.data;
  },

  async resetPassword(payload) {
    const res = await api.post('/auth/reset-password', payload);
    return res.data;
  },

  async getProfile() {
    const res = await api.get('/users/profile');
    return res.data;
  },

  async updateProfile(payload) {
    const res = await api.patch('/users/profile', payload);
    return res.data;
  },

  async submitVerification(payload) {
    const res = await api.post('/users/verification', payload);
    return res.data;
  },

  async getVerificationStatus() {
    const res = await api.get('/users/verification-status');
    return res.data;
  },

  async getPublicColleges() {
    const res = await api.get('/colleges/public');
    return res.data;
  },

  async listAdminVerifications(params = {}) {
    const res = await api.get('/admin/verifications', { params });
    return res.data;
  },

  async getAdminVerificationDetails(userId) {
    const res = await api.get(`/admin/verifications/${userId}`);
    return res.data;
  },

  async approveVerification(userId) {
    const res = await api.patch(`/admin/verifications/${userId}/approve`);
    return res.data;
  },

  async rejectVerification(userId, reason) {
    const res = await api.patch(`/admin/verifications/${userId}/reject`, { reason });
    return res.data;
  },
};
