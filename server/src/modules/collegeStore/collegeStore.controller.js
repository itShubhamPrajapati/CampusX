import { sendSuccess } from '../../utils/ApiResponse.js';
import * as purchaseOrderService from '../purchaseOrders/purchaseOrder.service.js';
import {
  cancelPurchaseOrderSchema,
  updatePurchaseOrderStatusSchema,
} from '../purchaseOrders/purchaseOrder.validation.js';
import * as collegeStoreService from './collegeStore.service.js';
import {
  adminCollegeStoreOrdersQuerySchema,
  adminCollegeStoreProductsQuerySchema,
  listCollegeStoreQuerySchema,
} from './collegeStore.validation.js';

export async function getStoreInfo(req, res) {
  const store = await collegeStoreService.getCollegeStoreInfo(req.user);
  return sendSuccess(res, {
    message: 'Official College Store info retrieved.',
    data: { store },
  });
}

export async function listStoreProducts(req, res) {
  const query = listCollegeStoreQuerySchema.parse(req.query);
  const result = await collegeStoreService.listPublicCollegeStoreProducts(req.user, query);
  return sendSuccess(res, {
    message: 'Official College Store products retrieved.',
    data: result,
  });
}

export async function getStoreProduct(req, res) {
  const item = await collegeStoreService.getPublicCollegeStoreProductById(
    req.user,
    req.params.id
  );
  return sendSuccess(res, {
    message: 'Official College Store product details retrieved.',
    data: { item },
  });
}

export async function adminListProducts(req, res) {
  const query = adminCollegeStoreProductsQuerySchema.parse(req.query);
  const result = await collegeStoreService.adminListCollegeStoreProducts(req.user, query);
  return sendSuccess(res, {
    message: 'College Store inventory retrieved.',
    data: result,
  });
}

export async function adminCreateProduct(req, res) {
  const item = await collegeStoreService.adminCreateCollegeStoreProduct(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'College Store product draft created.',
    data: { item },
  });
}

export async function adminUpdateProduct(req, res) {
  const item = await collegeStoreService.adminUpdateCollegeStoreProduct(
    req.user,
    req.params.id,
    req.body
  );
  return sendSuccess(res, {
    message: 'College Store product updated.',
    data: { item },
  });
}

export async function adminUploadImages(req, res) {
  const item = await collegeStoreService.adminUploadCollegeStoreImages(
    req.user,
    req.params.id,
    req.files
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'College Store product images uploaded.',
    data: { item },
  });
}

export async function adminRemoveImage(req, res) {
  const result = await collegeStoreService.adminRemoveCollegeStoreImage(
    req.user,
    req.params.id,
    req.params.imageId
  );
  return sendSuccess(res, {
    message: 'College Store product image removed.',
    data: result,
  });
}

export async function adminPublishProduct(req, res) {
  const item = await collegeStoreService.adminPublishCollegeStoreProduct(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'College Store product published.',
    data: { item },
  });
}

export async function adminChangeStatus(req, res) {
  const item = await collegeStoreService.adminChangeCollegeStoreProductStatus(
    req.user,
    req.params.id,
    req.body.status
  );
  return sendSuccess(res, {
    message: `College Store product updated to ${item.status}.`,
    data: { item },
  });
}

export async function adminListOrders(req, res) {
  const query = adminCollegeStoreOrdersQuerySchema.parse(req.query);
  const result = await collegeStoreService.adminListCollegeStoreOrders(req.user, query);
  return sendSuccess(res, {
    message: 'College Store orders retrieved.',
    data: result,
  });
}

export async function adminUpdateOrderStatus(req, res) {
  const body = updatePurchaseOrderStatusSchema.parse(req.body);
  const order = await purchaseOrderService.transitionPurchaseOrderStatus(
    req.user,
    req.params.id,
    body
  );
  return sendSuccess(res, {
    message: `Order updated to ${order.orderStatus}.`,
    data: { order },
  });
}

export async function adminCancelOrder(req, res) {
  const body = cancelPurchaseOrderSchema.parse(req.body);
  const idempotencyKey = req.get('Idempotency-Key');
  const result = await purchaseOrderService.cancelPurchaseOrder(req.user, req.params.id, {
    ...body,
    idempotencyKey,
  });
  return sendSuccess(res, {
    message: 'College Store order cancelled cleanly.',
    data: result,
  });
}

export async function adminGetAnalytics(req, res) {
  const collegeId = req.query.collegeId || null;
  const analytics = await collegeStoreService.adminGetCollegeStoreAnalytics(req.user, collegeId);
  return sendSuccess(res, {
    message: 'College Store analytics retrieved.',
    data: analytics,
  });
}

export async function adminListBookings(req, res) {
  const result = await collegeStoreService.adminListCollegeStoreBookings(req.user, req.query);
  return sendSuccess(res, {
    message: 'College Store rental bookings retrieved.',
    data: result,
  });
}
