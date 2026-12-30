import { api } from '../../services/api.js';

export const savedItemsApi = {
  async getSavedIds() {
    const res = await api.get('/saved-items/ids');
    return res.data;
  },
  async listSaved({ page = 1, limit = 12 } = {}) {
    const res = await api.get('/saved-items', { params: { page, limit } });
    return res.data;
  },
  async saveItem(itemId) {
    const res = await api.post('/saved-items', { itemId });
    return res.data;
  },
  async removeItem(itemId) {
    const res = await api.delete(`/saved-items/${itemId}`);
    return res.data;
  },
};
