import { api } from '../../services/api.js';

function cleanQueryParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
  );
}

export const marketplaceApi = {
  // Unified catalog discovery
  async listProducts(params = {}) {
    const res = await api.get('/marketplace/products', { params: cleanQueryParams(params) });
    return res.data;
  },

  async getProductDetails(id) {
    const res = await api.get(`/marketplace/products/${id}`);
    return res.data;
  },

  // Student seller listing lifecycle
  async listMyListings(params = {}) {
    const res = await api.get('/marketplace/my/listings', { params: cleanQueryParams(params) });
    return res.data;
  },

  async getMySummary() {
    const res = await api.get('/marketplace/my/summary');
    return res.data;
  },

  async createListing(payload) {
    const res = await api.post('/marketplace/listings', payload);
    return res.data;
  },

  async updateListing(id, payload) {
    const res = await api.patch(`/marketplace/listings/${id}`, payload);
    return res.data;
  },

  async uploadListingImages(id, files, onUploadProgress) {
    const formData = new FormData();
    for (const file of files) {
      formData.append('images', file);
    }
    const res = await api.post(`/marketplace/listings/${id}/images`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
    return res.data;
  },

  async deleteListingImage(id, imageId) {
    const res = await api.delete(`/marketplace/listings/${id}/images/${imageId}`);
    return res.data;
  },

  async reorderListingImages(id, imageIds) {
    const res = await api.patch(`/marketplace/listings/${id}/images/reorder`, { imageIds });
    return res.data;
  },

  async submitListing(id) {
    const res = await api.patch(`/marketplace/listings/${id}/submit`);
    return res.data;
  },

  async updateListingStatus(id, status) {
    const res = await api.patch(`/marketplace/listings/${id}/status`, { status });
    return res.data;
  },

  async archiveListing(id) {
    const res = await api.delete(`/marketplace/listings/${id}`);
    return res.data;
  },

  // Official College Store public endpoints
  async getCollegeStoreInfo() {
    const res = await api.get('/college-store/info');
    return res.data;
  },

  async listCollegeStoreProducts(params = {}) {
    const res = await api.get('/college-store/products', { params: cleanQueryParams(params) });
    return res.data;
  },

  async getCollegeStoreProduct(id) {
    const res = await api.get(`/college-store/products/${id}`);
    return res.data;
  },

  // Purchase orders
  async createPurchaseOrder(payload, idempotencyKey = null) {
    const config = idempotencyKey
      ? { headers: { 'Idempotency-Key': idempotencyKey } }
      : undefined;
    const res = await api.post('/purchase-orders', payload, config);
    return res.data;
  },

  async listMyPurchaseOrders(params = {}) {
    const res = await api.get('/purchase-orders/my', { params: cleanQueryParams(params) });
    return res.data;
  },

  async getPurchaseOrder(id) {
    const res = await api.get(`/purchase-orders/${id}`);
    return res.data;
  },

  async updatePurchaseOrderStatus(id, payload) {
    const res = await api.patch(`/purchase-orders/${id}/status`, payload);
    return res.data;
  },

  async cancelPurchaseOrder(id, payload, idempotencyKey = null) {
    const config = idempotencyKey
      ? { headers: { 'Idempotency-Key': idempotencyKey } }
      : undefined;
    const res = await api.post(`/purchase-orders/${id}/cancel`, payload, config);
    return res.data;
  },

  // Admin Official College Store endpoints
  async adminGetStoreAnalytics(params = {}) {
    const res = await api.get('/admin/college-store/analytics', { params: cleanQueryParams(params) });
    return res.data;
  },

  async adminListStoreProducts(params = {}) {
    const res = await api.get('/admin/college-store/products', { params: cleanQueryParams(params) });
    return res.data;
  },

  async adminCreateStoreProduct(payload) {
    const res = await api.post('/admin/college-store/products', payload);
    return res.data;
  },

  async adminUpdateStoreProduct(id, payload) {
    const res = await api.patch(`/admin/college-store/products/${id}`, payload);
    return res.data;
  },

  async adminUploadStoreImages(id, files) {
    const formData = new FormData();
    for (const file of files) {
      formData.append('images', file);
    }
    const res = await api.post(`/admin/college-store/products/${id}/images`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  async adminDeleteStoreImage(id, imageId) {
    const res = await api.delete(`/admin/college-store/products/${id}/images/${imageId}`);
    return res.data;
  },

  async adminPublishStoreProduct(id) {
    const res = await api.patch(`/admin/college-store/products/${id}/publish`);
    return res.data;
  },

  async adminUpdateStoreProductStatus(id, status) {
    const res = await api.patch(`/admin/college-store/products/${id}/status`, { status });
    return res.data;
  },

  async adminListStoreOrders(params = {}) {
    const res = await api.get('/admin/college-store/orders', { params: cleanQueryParams(params) });
    return res.data;
  },

  async adminUpdateStoreOrderStatus(id, payload) {
    const res = await api.patch(`/admin/college-store/orders/${id}/status`, payload);
    return res.data;
  },

  async adminCancelStoreOrder(id, payload, idempotencyKey = null) {
    const config = idempotencyKey
      ? { headers: { 'Idempotency-Key': idempotencyKey } }
      : undefined;
    const res = await api.post(`/admin/college-store/orders/${id}/cancel`, payload, config);
    return res.data;
  },

  async adminListStoreBookings(params = {}) {
    const res = await api.get('/admin/college-store/bookings', { params: cleanQueryParams(params) });
    return res.data;
  },

  async adminAcceptStoreBooking(id) {
    const res = await api.patch(`/admin/college-store/bookings/${id}/accept`);
    return res.data;
  },

  async adminRejectStoreBooking(id, reason) {
    const res = await api.patch(`/admin/college-store/bookings/${id}/reject`, { reason });
    return res.data;
  },

  async adminGenerateStorePickupToken(id) {
    const res = await api.post(`/admin/college-store/bookings/${id}/handover/pickup-token`);
    return res.data;
  },

  async adminConsumeStoreReturnToken(payload) {
    const res = await api.post('/admin/college-store/handovers/return/consume', payload);
    return res.data;
  },
};
