import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { paymentLimiter } from '../../middleware/authRateLimiter.js';
import { authorize } from '../../middleware/authorize.js';
import {
  requireVerifiedStudent,
  requireVerifiedStudentOrAdmin,
} from '../../middleware/requireVerifiedStudent.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as paymentController from './payment.controller.js';
import {
  createRefundSchema,
  mockCompletePaymentSchema,
  paymentIdParamSchema,
  singlePaymentParamSchema,
  verifyRazorpayCheckoutSchema,
} from './payment.validation.js';

const router = Router();

router.use(authenticate);

router.get('/my', requireVerifiedStudent, asyncHandler(paymentController.listMyPayments));

router.post(
  '/razorpay/verify',
  requireVerifiedStudent,
  paymentLimiter,
  validateBody(verifyRazorpayCheckoutSchema),
  asyncHandler(paymentController.verifyRazorpayCheckout)
);

router.get(
  '/:paymentId/status',
  requireVerifiedStudentOrAdmin,
  validateParams(paymentIdParamSchema),
  asyncHandler(paymentController.reconcilePaymentStatus)
);

router.get(
  '/:paymentId/refunds',
  requireVerifiedStudentOrAdmin,
  validateParams(paymentIdParamSchema),
  asyncHandler(paymentController.listPaymentRefunds)
);

router.post(
  '/:paymentId/refunds',
  authorize('ADMIN', 'SUPER_ADMIN'),
  paymentLimiter,
  validateParams(paymentIdParamSchema),
  validateBody(createRefundSchema),
  asyncHandler(paymentController.createPaymentRefund)
);

router.get(
  '/:id',
  requireVerifiedStudentOrAdmin,
  validateParams(singlePaymentParamSchema),
  asyncHandler(paymentController.getPaymentById)
);

router.post(
  '/:paymentId/mock-complete',
  requireVerifiedStudent,
  paymentLimiter,
  validateParams(paymentIdParamSchema),
  validateBody(mockCompletePaymentSchema),
  asyncHandler(paymentController.mockCompletePayment)
);

export default router;
