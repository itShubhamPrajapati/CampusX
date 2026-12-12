import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { rentalWriteLimiter } from '../../middleware/authRateLimiter.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { rentalImageUpload } from '../../middleware/upload.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as serviceProfileController from './serviceProfile.controller.js';
import {
  addPortfolioItemSchema,
  createServiceProfileSchema,
  portfolioItemIdParamSchema,
  providerUserIdParamSchema,
  updateServiceProfileSchema,
} from './serviceProfile.validation.js';

const router = Router();

router.use(authenticate, requireVerifiedStudent);

router.get('/me', asyncHandler(serviceProfileController.getMyProfile));

router.post(
  '/',
  rentalWriteLimiter,
  validateBody(createServiceProfileSchema),
  asyncHandler(serviceProfileController.createProfile)
);

router.patch(
  '/me',
  rentalWriteLimiter,
  validateBody(updateServiceProfileSchema),
  asyncHandler(serviceProfileController.updateMyProfile)
);

router.post(
  '/me/portfolio',
  rentalWriteLimiter,
  rentalImageUpload.single('image'),
  validateBody(addPortfolioItemSchema),
  asyncHandler(serviceProfileController.addPortfolioItem)
);

router.delete(
  '/me/portfolio/:itemId',
  rentalWriteLimiter,
  validateParams(portfolioItemIdParamSchema),
  asyncHandler(serviceProfileController.removePortfolioItem)
);

router.get(
  '/:userId',
  validateParams(providerUserIdParamSchema),
  asyncHandler(serviceProfileController.getPublicProfile)
);

export default router;
