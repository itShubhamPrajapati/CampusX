import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { marketplaceApi } from './marketplaceApi.js';

export const marketplaceKeys = {
  all: ['marketplace'],
  products: (params) => ['marketplace', 'products', params],
  productDetail: (id) => ['marketplace', 'product', id],
  myListings: (params) => ['marketplace', 'my-listings', params],
  mySummary: () => ['marketplace', 'my-summary'],
  storeInfo: () => ['college-store', 'info'],
  storeProducts: (params) => ['college-store', 'products', params],
  purchaseOrders: (params) => ['purchase-orders', 'my', params],
  purchaseOrderDetail: (id) => ['purchase-orders', 'detail', id],
  adminStoreAnalytics: (params) => ['admin-college-store', 'analytics', params],
  adminStoreProducts: (params) => ['admin-college-store', 'products', params],
  adminStoreOrders: (params) => ['admin-college-store', 'orders', params],
  adminStoreBookings: (params) => ['admin-college-store', 'bookings', params],
};

export function useMarketplaceProducts(params, options = {}) {
  return useQuery({
    queryKey: marketplaceKeys.products(params),
    queryFn: () => marketplaceApi.listProducts(params),
    placeholderData: (prev) => prev,
    ...options,
  });
}

export function useProductDetails(id, options = {}) {
  return useQuery({
    queryKey: marketplaceKeys.productDetail(id),
    queryFn: () => marketplaceApi.getProductDetails(id),
    enabled: Boolean(id),
    ...options,
  });
}

export function useCollegeStoreInfo(options = {}) {
  return useQuery({
    queryKey: marketplaceKeys.storeInfo(),
    queryFn: () => marketplaceApi.getCollegeStoreInfo(),
    ...options,
  });
}

export function useCollegeStoreProducts(params, options = {}) {
  return useQuery({
    queryKey: marketplaceKeys.storeProducts(params),
    queryFn: () => marketplaceApi.listCollegeStoreProducts(params),
    placeholderData: (prev) => prev,
    ...options,
  });
}

export function useMyMarketplaceSummary(options = {}) {
  return useQuery({
    queryKey: marketplaceKeys.mySummary(),
    queryFn: () => marketplaceApi.getMySummary(),
    ...options,
  });
}

export function useMyMarketplaceListings(params, options = {}) {
  return useQuery({
    queryKey: marketplaceKeys.myListings(params),
    queryFn: () => marketplaceApi.listMyListings(params),
    ...options,
  });
}

export function useMyPurchaseOrders(params, options = {}) {
  return useQuery({
    queryKey: marketplaceKeys.purchaseOrders(params),
    queryFn: () => marketplaceApi.listMyPurchaseOrders(params),
    ...options,
  });
}

export function usePurchaseOrderDetail(id, options = {}) {
  return useQuery({
    queryKey: marketplaceKeys.purchaseOrderDetail(id),
    queryFn: () => marketplaceApi.getPurchaseOrder(id),
    enabled: Boolean(id),
    ...options,
  });
}

export function useCreatePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ payload, idempotencyKey }) =>
      marketplaceApi.createPurchaseOrder(payload, idempotencyKey),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['marketplace'] });
      qc.invalidateQueries({ queryKey: ['college-store'] });
      qc.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
  });
}

export function useTransitionPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, reason }) =>
      marketplaceApi.updatePurchaseOrderStatus(id, { status, reason }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: marketplaceKeys.purchaseOrderDetail(vars.id) });
      qc.invalidateQueries({ queryKey: ['purchase-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-college-store'] });
    },
  });
}

export function useCancelPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason, idempotencyKey }) =>
      marketplaceApi.cancelPurchaseOrder(id, { reason }, idempotencyKey),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: marketplaceKeys.purchaseOrderDetail(vars.id) });
      qc.invalidateQueries({ queryKey: ['purchase-orders'] });
      qc.invalidateQueries({ queryKey: ['marketplace'] });
      qc.invalidateQueries({ queryKey: ['college-store'] });
      qc.invalidateQueries({ queryKey: ['admin-college-store'] });
    },
  });
}
