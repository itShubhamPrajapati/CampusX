import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { uploadLimiter } from '../../middleware/authRateLimiter.js';
import { authorize } from '../../middleware/authorize.js';
import { rentalImageUpload } from '../../middleware/upload.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  listingIdParamSchema,
  listingImageParamsSchema,
} from '../marketplace/marketplace.validation.js';
import { purchaseOrderIdParamSchema } from '../purchaseOrders/purchaseOrder.validation.js';
import { bookingIdParamSchema, rejectBookingSchema } from '../bookings/booking.validation.js';
import * as bookingController from '../bookings/booking.controller.js';
import * as handoverController from '../handovers/handover.controller.js';
import { consumeHandoverCodeSchema } from '../handovers/handover.validation.js';
import * as collegeStoreController from './collegeStore.controller.js';
import {
  collegeStoreProductStatusSchema,
  createCollegeStoreProductSchema,
  updateCollegeStoreProductSchema,
} from './collegeStore.validation.js';

const router = Router();

router.use(authenticate, authorize('ADMIN', 'SUPER_ADMIN'));

router.get('/analytics', asyncHandler(collegeStoreController.adminGetAnalytics));
router.get('/products', asyncHandler(collegeStoreController.adminListProducts));
router.post(
  '/products',
  validateBody(createCollegeStoreProductSchema),
  asyncHandler(collegeStoreController.adminCreateProduct)
);
router.patch(
  '/products/:id',
  validateParams(listingIdParamSchema),
  validateBody(updateCollegeStoreProductSchema),
  asyncHandler(collegeStoreController.adminUpdateProduct)
);
router.post(
  '/products/:id/images',
  uploadLimiter,
  validateParams(listingIdParamSchema),
  rentalImageUpload.array('images', 5),
  asyncHandler(collegeStoreController.adminUploadImages)
);
router.delete(
  '/products/:id/images/:imageId',
  validateParams(listingImageParamsSchema),
  asyncHandler(collegeStoreController.adminRemoveImage)
);
router.patch(
  '/products/:id/publish',
  validateParams(listingIdParamSchema),
  asyncHandler(collegeStoreController.adminPublishProduct)
);
router.patch(
  '/products/:id/status',
  validateParams(listingIdParamSchema),
  validateBody(collegeStoreProductStatusSchema),
  asyncHandler(collegeStoreController.adminChangeStatus)
);

router.get('/orders', asyncHandler(collegeStoreController.adminListOrders));
router.patch(
  '/orders/:id/status',
  validateParams(purchaseOrderIdParamSchema),
  asyncHandler(collegeStoreController.adminUpdateOrderStatus)
);
router.post(
  '/orders/:id/cancel',
  validateParams(purchaseOrderIdParamSchema),
  asyncHandler(collegeStoreController.adminCancelOrder)
);

router.get('/bookings', asyncHandler(collegeStoreController.adminListBookings));
router.patch(
  '/bookings/:id/accept',
  validateParams(bookingIdParamSchema),
  asyncHandler(bookingController.acceptBooking)
);
router.patch(
  '/bookings/:id/reject',
  validateParams(bookingIdParamSchema),
  validateBody(rejectBookingSchema),
  asyncHandler(bookingController.rejectBooking)
);
router.get(
  '/bookings/:id/handover',
  validateParams(bookingIdParamSchema),
  asyncHandler(handoverController.getHandoverStatus)
);
router.post(
  '/bookings/:id/handover/pickup-token',
  validateParams(bookingIdParamSchema),
  asyncHandler(handoverController.generatePickupToken)
);
router.post(
  '/handovers/return/consume',
  validateBody(consumeHandoverCodeSchema),
  asyncHandler(handoverController.consumeReturnToken)
);

export default router;
