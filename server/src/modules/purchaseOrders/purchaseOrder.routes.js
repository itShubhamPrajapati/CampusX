import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { paymentLimiter, rentalWriteLimiter } from '../../middleware/authRateLimiter.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as paymentController from '../payments/payment.controller.js';
import { initiateCheckoutSchema } from '../payments/payment.validation.js';
import * as purchaseOrderController from './purchaseOrder.controller.js';
import {
  cancelPurchaseOrderSchema,
  createPurchaseOrderSchema,
  purchaseOrderIdParamSchema,
  updatePurchaseOrderStatusSchema,
} from './purchaseOrder.validation.js';

const router = Router();

router.use(authenticate, requireVerifiedStudent);

router.post(
  '/',
  rentalWriteLimiter,
  validateBody(createPurchaseOrderSchema),
  asyncHandler(purchaseOrderController.createOrder)
);

router.get('/my', asyncHandler(purchaseOrderController.listMyOrders));

router.get(
  '/:id',
  validateParams(purchaseOrderIdParamSchema),
  asyncHandler(purchaseOrderController.getOrder)
);

router.patch(
  '/:id/status',
  rentalWriteLimiter,
  validateParams(purchaseOrderIdParamSchema),
  validateBody(updatePurchaseOrderStatusSchema),
  asyncHandler(purchaseOrderController.updateOrderStatus)
);

router.post(
  '/:id/cancel',
  rentalWriteLimiter,
  validateParams(purchaseOrderIdParamSchema),
  validateBody(cancelPurchaseOrderSchema),
  asyncHandler(purchaseOrderController.cancelOrder)
);

router.post(
  '/:id/checkout',
  paymentLimiter,
  validateParams(purchaseOrderIdParamSchema),
  validateBody(initiateCheckoutSchema),
  asyncHandler(paymentController.initiatePurchaseOrderCheckout)
);

export default router;
