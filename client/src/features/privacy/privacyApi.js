import { api } from '../../services/api.js';

export const privacyApi = {
  // Public notices
  getCurrentNotice() {
    return api.get('/privacy/notices/current').then((r) => r.data);
  },
  getNoticeHistory() {
    return api.get('/privacy/notices/history').then((r) => r.data);
  },

  // Data Principal Privacy Center
  getOverview() {
    return api.get('/privacy/overview').then((r) => r.data);
  },
  getMyConsents() {
    return api.get('/privacy/consents').then((r) => r.data);
  },
  saveMyConsents(payload) {
    return api.post('/privacy/consents', payload).then((r) => r.data);
  },
  withdrawMyConsent(payload) {
    return api.post('/privacy/consents/withdraw', payload).then((r) => r.data);
  },
  exportPersonalData() {
    return api.get('/privacy/export').then((r) => r.data);
  },
  listMyRequests() {
    return api.get('/privacy/requests').then((r) => r.data);
  },
  createRequest(payload) {
    return api.post('/privacy/requests', payload).then((r) => r.data);
  },
  getRequestById(id) {
    return api.get(`/privacy/requests/${id}`).then((r) => r.data);
  },
  submitAccountDeletion(payload) {
    return api.post('/privacy/account-deletion', payload).then((r) => r.data);
  },
  getNomination() {
    return api.get('/privacy/nomination').then((r) => r.data);
  },
  upsertNomination(payload) {
    return api.put('/privacy/nomination', payload).then((r) => r.data);
  },
  revokeNomination() {
    return api.delete('/privacy/nomination').then((r) => r.data);
  },
  listMyGrievances() {
    return api.get('/privacy/grievances').then((r) => r.data);
  },
  createGrievance(payload) {
    return api.post('/privacy/grievances', payload).then((r) => r.data);
  },
  getParentalConsent() {
    return api.get('/privacy/parental-consent').then((r) => r.data);
  },
  submitParentalConsent(payload) {
    return api.post('/privacy/parental-consent', payload).then((r) => r.data);
  },

  // Admin Privacy Governance
  adminGetOverview(params = {}) {
    return api.get('/admin/privacy/overview', { params }).then((r) => r.data);
  },
  adminListRequests(params = {}) {
    return api.get('/admin/privacy/requests', { params }).then((r) => r.data);
  },
  adminReviewRequest(id, payload) {
    return api.patch(`/admin/privacy/requests/${id}`, payload).then((r) => r.data);
  },
  adminListGrievances(params = {}) {
    return api.get('/admin/privacy/grievances', { params }).then((r) => r.data);
  },
  adminUpdateGrievance(id, payload) {
    return api.patch(`/admin/privacy/grievances/${id}`, payload).then((r) => r.data);
  },
  adminListIncidents(params = {}) {
    return api.get('/admin/privacy/incidents', { params }).then((r) => r.data);
  },
  adminCreateIncident(payload) {
    return api.post('/admin/privacy/incidents', payload).then((r) => r.data);
  },
  adminUpdateIncident(id, payload) {
    return api.patch(`/admin/privacy/incidents/${id}`, payload).then((r) => r.data);
  },
  adminListVendors() {
    return api.get('/admin/privacy/vendors').then((r) => r.data);
  },
  adminUpsertVendor(payload) {
    return api.post('/admin/privacy/vendors', payload).then((r) => r.data);
  },
  adminListRetention() {
    return api.get('/admin/privacy/retention').then((r) => r.data);
  },
  adminUpdateRetentionRule(categoryKey, payload) {
    return api.patch(`/admin/privacy/retention/${categoryKey}`, payload).then((r) => r.data);
  },
  adminRunRetention(payload) {
    return api.post('/admin/privacy/retention/run', payload).then((r) => r.data);
  },
  adminPublishNotice(payload) {
    return api.post('/admin/privacy/notices', payload).then((r) => r.data);
  },
  adminSetUserLegalHold(userId, payload) {
    return api.patch(`/admin/privacy/users/${userId}/legal-hold`, payload).then((r) => r.data);
  },
};
