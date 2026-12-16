import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { serviceOrderApi } from './serviceOrderApi.js';

export function useMyServiceOrdersQuery(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['service-orders', 'my', params],
    queryFn: () => serviceOrderApi.listMyOrders(params),
    enabled,
  });
}

export function useReceivedServiceOrdersQuery(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['service-orders', 'received', params],
    queryFn: () => serviceOrderApi.listReceivedOrders(params),
    enabled,
  });
}

export function useServiceOrderDetailsQuery(
  id,
  { enabled = true, refetchInterval = false } = {}
) {
  return useQuery({
    queryKey: ['service-order-detail', id],
    queryFn: () => serviceOrderApi.getOrderDetails(id),
    enabled: Boolean(id) && enabled,
    staleTime: 5_000,
    refetchOnWindowFocus: true,
    refetchInterval,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

function useInvalidateServiceOrders() {
  const queryClient = useQueryClient();
  return (orderId = null) => {
    queryClient.invalidateQueries({ queryKey: ['service-orders'] });
    queryClient.invalidateQueries({ queryKey: ['my-services'] });
    queryClient.invalidateQueries({ queryKey: ['payments'] });
    if (orderId) {
      queryClient.invalidateQueries({ queryKey: ['service-order-detail', orderId] });
    }
  };
}

export function useCreateServiceOrderMutation() {
  const invalidate = useInvalidateServiceOrders();
  return useMutation({
    mutationFn: (payload) => serviceOrderApi.createOrder(payload),
    onSuccess: (data) => {
      invalidate(data?.data?.order?.id);
    },
  });
}

export function useAcceptServiceOrderMutation() {
  const invalidate = useInvalidateServiceOrders();
  return useMutation({
    mutationFn: (orderId) => serviceOrderApi.acceptOrder(orderId),
    onSuccess: (_data, orderId) => invalidate(orderId),
  });
}

export function useRejectServiceOrderMutation() {
  const invalidate = useInvalidateServiceOrders();
  return useMutation({
    mutationFn: ({ orderId, reason }) => serviceOrderApi.rejectOrder(orderId, reason),
    onSuccess: (_data, variables) => invalidate(variables.orderId),
  });
}

export function useCancelServiceOrderMutation() {
  const invalidate = useInvalidateServiceOrders();
  return useMutation({
    mutationFn: ({ orderId, reason }) => serviceOrderApi.cancelOrder(orderId, reason),
    onSuccess: (_data, variables) => invalidate(variables.orderId),
  });
}

export function useInitiateServiceOrderCheckoutMutation() {
  const invalidate = useInvalidateServiceOrders();
  return useMutation({
    mutationFn: ({ orderId, paymentMethod, idempotencyKey }) =>
      serviceOrderApi.initiateCheckout(orderId, { paymentMethod, idempotencyKey }),
    onSuccess: (_data, variables) => invalidate(variables.orderId),
  });
}

export function useDeliverServiceOrderMutation() {
  const invalidate = useInvalidateServiceOrders();
  return useMutation({
    mutationFn: ({ orderId, message, files }) =>
      serviceOrderApi.deliverOrder(orderId, { message, files }),
    onSuccess: (_data, variables) => invalidate(variables.orderId),
  });
}

export function useRequestServiceRevisionMutation() {
  const invalidate = useInvalidateServiceOrders();
  return useMutation({
    mutationFn: ({ orderId, reason }) => serviceOrderApi.requestRevision(orderId, reason),
    onSuccess: (_data, variables) => invalidate(variables.orderId),
  });
}

export function useCompleteServiceOrderMutation() {
  const invalidate = useInvalidateServiceOrders();
  return useMutation({
    mutationFn: (orderId) => serviceOrderApi.completeOrder(orderId),
    onSuccess: (_data, orderId) => invalidate(orderId),
  });
}
