import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { paymentLimiter, rentalWriteLimiter, uploadLimiter } from '../../middleware/authRateLimiter.js';
import {
  requireVerifiedStudent,
  requireVerifiedStudentOrAdmin,
} from '../../middleware/requireVerifiedStudent.js';
import { serviceOrderFileUpload } from '../../middleware/upload.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as paymentController from '../payments/payment.controller.js';
import { initiateCheckoutSchema } from '../payments/payment.validation.js';
import * as serviceOrderController from './serviceOrder.controller.js';
import {
  cancelServiceOrderSchema,
  createServiceOrderSchema,
  deliverServiceOrderSchema,
  rejectServiceOrderSchema,
  revisionServiceOrderSchema,
  serviceOrderFileParamSchema,
  serviceOrderIdParamSchema,
} from './serviceOrder.validation.js';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  requireVerifiedStudent,
  uploadLimiter,
  serviceOrderFileUpload.array('referenceFiles', 5),
  validateBody(createServiceOrderSchema),
  asyncHandler(serviceOrderController.createServiceOrder)
);

router.get('/my', requireVerifiedStudent, asyncHandler(serviceOrderController.listMyOrders));

router.get(
  '/received',
  requireVerifiedStudent,
  asyncHandler(serviceOrderController.listReceivedOrders)
);

router.get(
  '/:id',
  requireVerifiedStudentOrAdmin,
  validateParams(serviceOrderIdParamSchema),
  asyncHandler(serviceOrderController.getOrderDetails)
);

router.get(
  '/:id/files/:fileId',
  requireVerifiedStudentOrAdmin,
  validateParams(serviceOrderFileParamSchema),
  asyncHandler(serviceOrderController.downloadOrderFile)
);

router.patch(
  '/:id/accept',
  requireVerifiedStudent,
  rentalWriteLimiter,
  validateParams(serviceOrderIdParamSchema),
  asyncHandler(serviceOrderController.acceptOrder)
);

router.patch(
  '/:id/reject',
  requireVerifiedStudent,
  rentalWriteLimiter,
  validateParams(serviceOrderIdParamSchema),
  validateBody(rejectServiceOrderSchema),
  asyncHandler(serviceOrderController.rejectOrder)
);

router.patch(
  '/:id/cancel',
  requireVerifiedStudent,
  rentalWriteLimiter,
  validateParams(serviceOrderIdParamSchema),
  validateBody(cancelServiceOrderSchema),
  asyncHandler(serviceOrderController.cancelOrder)
);

router.post(
  '/:id/checkout',
  requireVerifiedStudent,
  paymentLimiter,
  validateParams(serviceOrderIdParamSchema),
  validateBody(initiateCheckoutSchema),
  asyncHandler(paymentController.initiateServiceOrderCheckout)
);

router.post(
  '/:id/deliver',
  requireVerifiedStudent,
  uploadLimiter,
  validateParams(serviceOrderIdParamSchema),
  serviceOrderFileUpload.array('files', 5),
  validateBody(deliverServiceOrderSchema),
  asyncHandler(serviceOrderController.deliverOrder)
);

router.post(
  '/:id/revision',
  requireVerifiedStudent,
  rentalWriteLimiter,
  validateParams(serviceOrderIdParamSchema),
  validateBody(revisionServiceOrderSchema),
  asyncHandler(serviceOrderController.requestRevision)
);

router.post(
  '/:id/complete',
  requireVerifiedStudent,
  rentalWriteLimiter,
  validateParams(serviceOrderIdParamSchema),
  asyncHandler(serviceOrderController.completeOrder)
);

export default router;
