import { sendSuccess } from '../../utils/ApiResponse.js';
import * as serviceOrderService from './serviceOrder.service.js';
import { listServiceOrdersQuerySchema } from './serviceOrder.validation.js';

export async function createServiceOrder(req, res) {
  const idempotencyKey = req.get('Idempotency-Key') || req.get('x-idempotency-key') || null;
  const body = req.validatedBody || req.body;
  const result = await serviceOrderService.createServiceOrder({
    buyerUser: req.user,
    serviceId: body.serviceId,
    description: body.requirements?.description,
    files: req.files || [],
    idempotencyKey,
  });

  return sendSuccess(res, {
    statusCode: result.idempotent ? 200 : 201,
    message: result.idempotent
      ? 'Returned existing service order for this idempotency key.'
      : 'Service order request submitted! Waiting for provider acceptance.',
    data: result,
  });
}

export async function listMyOrders(req, res) {
  const query = listServiceOrdersQuerySchema.parse(req.query);
  const result = await serviceOrderService.listMyServiceOrders(req.user, query);
  return sendSuccess(res, {
    message: 'Your service orders fetched successfully.',
    data: { orders: result.orders },
    meta: result.pagination,
  });
}

export async function listReceivedOrders(req, res) {
  const query = listServiceOrdersQuerySchema.parse(req.query);
  const result = await serviceOrderService.listReceivedServiceOrders(req.user, query);
  return sendSuccess(res, {
    message: 'Incoming service requests fetched successfully.',
    data: { orders: result.orders },
    meta: result.pagination,
  });
}

export async function getOrderDetails(req, res) {
  const order = await serviceOrderService.getServiceOrderById(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Service order details fetched successfully.',
    data: { order },
  });
}

export async function acceptOrder(req, res) {
  const order = await serviceOrderService.acceptServiceOrder(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Service order accepted! Buyer can now proceed to simulated checkout.',
    data: { order },
  });
}

export async function rejectOrder(req, res) {
  const order = await serviceOrderService.rejectServiceOrder(
    req.user,
    req.params.id,
    req.body?.reason
  );
  return sendSuccess(res, {
    message: 'Service order request declined.',
    data: { order },
  });
}

export async function cancelOrder(req, res) {
  const order = await serviceOrderService.cancelServiceOrder(
    req.user,
    req.params.id,
    req.body.reason
  );
  return sendSuccess(res, {
    message: 'Service order cancelled cleanly.',
    data: { order },
  });
}

export async function deliverOrder(req, res) {
  const order = await serviceOrderService.submitServiceDelivery({
    providerUser: req.user,
    orderId: req.params.id,
    message: req.body.message,
    files: req.files || [],
  });
  return sendSuccess(res, {
    message: 'Service deliverables uploaded and submitted for buyer review.',
    data: { order },
  });
}

export async function requestRevision(req, res) {
  const order = await serviceOrderService.requestServiceRevision({
    buyerUser: req.user,
    orderId: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    message: 'Revision request sent to provider.',
    data: { order },
  });
}

export async function completeOrder(req, res) {
  const order = await serviceOrderService.completeServiceOrder({
    buyerUser: req.user,
    orderId: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Delivery approved and service order marked COMPLETED.',
    data: { order },
  });
}

export async function downloadOrderFile(req, res) {
  const delivery = req.query?.delivery === 'signed-url' ? 'signed-url' : 'stream';
  const result = await serviceOrderService.downloadPrivateOrderFile({
    user: req.user,
    orderId: req.params.id,
    fileId: req.params.fileId,
    delivery,
  });

  if (result.signedUrl) {
    res.setHeader('Cache-Control', 'private, no-store');
    return sendSuccess(res, {
      message: 'Signed order file URL issued.',
      data: {
        url: result.signedUrl,
        expiresInSeconds: result.expiresInSeconds,
        storageProvider: result.storageProvider,
        mimeType: result.mimeType,
        originalName: result.originalName,
      },
    });
  }

  const safeFilename = String(result.originalName || 'deliverable').replace(/["\\]/g, '_');
  res.setHeader('Content-Type', result.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(200).send(result.buffer);
}
