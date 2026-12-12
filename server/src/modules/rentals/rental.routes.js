import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { rentalWriteLimiter, uploadLimiter } from '../../middleware/authRateLimiter.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { rentalImageUpload } from '../../middleware/upload.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as rentalController from './rental.controller.js';
import { availabilityCheckSchema } from '../bookings/booking.validation.js';
import {
  createRentalSchema,
  rentalIdParamSchema,
  rentalImageParamsSchema,
  updateRentalSchema,
  updateRentalStatusSchema,
} from './rental.validation.js';

const router = Router();

// All rental marketplace and listing management routes require an authenticated verified student.
router.use(authenticate, requireVerifiedStudent);

router.post(
  '/',
  rentalWriteLimiter,
  validateBody(createRentalSchema),
  asyncHandler(rentalController.createRental)
);

router.get('/', asyncHandler(rentalController.listRentals));

router.get('/my-listings', asyncHandler(rentalController.listMyRentals));

router.get(
  '/:id',
  validateParams(rentalIdParamSchema),
  asyncHandler(rentalController.getRental)
);

router.get(
  '/:id/availability',
  validateParams(rentalIdParamSchema),
  asyncHandler(rentalController.getAvailability)
);

router.post(
  '/:id/availability/check',
  validateParams(rentalIdParamSchema),
  validateBody(availabilityCheckSchema),
  asyncHandler(rentalController.checkAvailability)
);

router.patch(
  '/:id',
  rentalWriteLimiter,
  validateParams(rentalIdParamSchema),
  validateBody(updateRentalSchema),
  asyncHandler(rentalController.updateRental)
);

router.post(
  '/:id/images',
  uploadLimiter,
  validateParams(rentalIdParamSchema),
  rentalImageUpload.array('images', 5),
  asyncHandler(rentalController.uploadRentalImages)
);

router.delete(
  '/:id/images/:imageId',
  rentalWriteLimiter,
  validateParams(rentalImageParamsSchema),
  asyncHandler(rentalController.removeRentalImage)
);

router.patch(
  '/:id/publish',
  rentalWriteLimiter,
  validateParams(rentalIdParamSchema),
  asyncHandler(rentalController.publishRental)
);

router.patch(
  '/:id/status',
  rentalWriteLimiter,
  validateParams(rentalIdParamSchema),
  validateBody(updateRentalStatusSchema),
  asyncHandler(rentalController.changeRentalStatus)
);

router.delete(
  '/:id',
  rentalWriteLimiter,
  validateParams(rentalIdParamSchema),
  asyncHandler(rentalController.archiveRental)
);

export default router;
