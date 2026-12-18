import { sendSuccess } from '../../utils/ApiResponse.js';
import * as purchaseOrderService from './purchaseOrder.service.js';
import { listPurchaseOrdersQuerySchema } from './purchaseOrder.validation.js';

export async function createOrder(req, res) {
  const idempotencyKey = req.get('Idempotency-Key');
  const result = await purchaseOrderService.createPurchaseOrder(
    req.user,
    req.body,
    idempotencyKey
  );
  return sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Existing purchase order returned for Idempotency-Key.'
      : 'Purchase order created with inventory reserved.',
    data: result,
  });
}

export async function listMyOrders(req, res) {
  const query = listPurchaseOrdersQuerySchema.parse(req.query);
  const result = await purchaseOrderService.listMyPurchaseOrders(req.user, query);
  return sendSuccess(res, {
    message: 'Purchase orders retrieved.',
    data: result,
  });
}

export async function getOrder(req, res) {
  const order = await purchaseOrderService.getPurchaseOrderById(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Purchase order retrieved.',
    data: { order },
  });
}

export async function updateOrderStatus(req, res) {
  const order = await purchaseOrderService.transitionPurchaseOrderStatus(
    req.user,
    req.params.id,
    req.body
  );
  return sendSuccess(res, {
    message: `Purchase order marked as ${order.orderStatus}.`,
    data: { order },
  });
}

export async function cancelOrder(req, res) {
  const idempotencyKey = req.get('Idempotency-Key');
  const result = await purchaseOrderService.cancelPurchaseOrder(req.user, req.params.id, {
    ...req.body,
    idempotencyKey,
  });
  return sendSuccess(res, {
    message:
      result.order.orderStatus === 'REFUNDED'
        ? 'Purchase order cancelled and refund processed.'
        : result.order.orderStatus === 'REFUND_PENDING'
          ? 'Purchase order cancelled and refund initiated.'
          : 'Purchase order cancelled cleanly.',
    data: result,
  });
}
