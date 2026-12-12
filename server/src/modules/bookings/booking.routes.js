import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { paymentLimiter, rentalWriteLimiter, uploadLimiter } from '../../middleware/authRateLimiter.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { disputeEvidenceUpload } from '../../middleware/upload.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as disputeController from '../disputes/dispute.controller.js';
import { openDisputeSchema } from '../disputes/dispute.validation.js';
import * as handoverController from '../handovers/handover.controller.js';
import * as paymentController from '../payments/payment.controller.js';
import { initiateCheckoutSchema } from '../payments/payment.validation.js';
import * as bookingController from './booking.controller.js';
import {
  bookingIdParamSchema,
  cancelBookingSchema,
  createBookingSchema,
  rejectBookingSchema,
} from './booking.validation.js';

const router = Router();

router.use(authenticate, requireVerifiedStudent);

router.post(
  '/',
  rentalWriteLimiter,
  validateBody(createBookingSchema),
  asyncHandler(bookingController.createBooking)
);

router.get('/my', asyncHandler(bookingController.listMyBookings));

router.get('/received', asyncHandler(bookingController.listReceivedBookings));

router.get(
  '/:id',
  validateParams(bookingIdParamSchema),
  asyncHandler(bookingController.getBooking)
);

router.patch(
  '/:id/accept',
  rentalWriteLimiter,
  validateParams(bookingIdParamSchema),
  asyncHandler(bookingController.acceptBooking)
);

router.patch(
  '/:id/reject',
  rentalWriteLimiter,
  validateParams(bookingIdParamSchema),
  validateBody(rejectBookingSchema),
  asyncHandler(bookingController.rejectBooking)
);

router.patch(
  '/:id/cancel',
  rentalWriteLimiter,
  validateParams(bookingIdParamSchema),
  validateBody(cancelBookingSchema),
  asyncHandler(bookingController.cancelBooking)
);

router.post(
  '/:id/checkout',
  paymentLimiter,
  validateParams(bookingIdParamSchema),
  validateBody(initiateCheckoutSchema),
  asyncHandler(paymentController.initiateCheckout)
);

router.get(
  '/:id/handover',
  validateParams(bookingIdParamSchema),
  asyncHandler(handoverController.getHandoverStatus)
);

router.post(
  '/:id/handover/pickup-token',
  rentalWriteLimiter,
  validateParams(bookingIdParamSchema),
  asyncHandler(handoverController.generatePickupToken)
);

router.post(
  '/:id/handover/return-token',
  rentalWriteLimiter,
  validateParams(bookingIdParamSchema),
  asyncHandler(handoverController.generateReturnToken)
);

router.post(
  '/:id/disputes',
  uploadLimiter,
  validateParams(bookingIdParamSchema),
  disputeEvidenceUpload.array('evidence', 3),
  validateBody(openDisputeSchema),
  asyncHandler(disputeController.openDispute)
);

export default router;
