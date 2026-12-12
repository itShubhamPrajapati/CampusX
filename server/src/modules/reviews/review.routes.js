import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { rentalWriteLimiter } from '../../middleware/authRateLimiter.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as reviewController from './review.controller.js';
import {
  createReviewSchema,
  listReviewsQuerySchema,
  reviewEligibilityQuerySchema,
  reviewIdParamSchema,
  reviewUserIdParamSchema,
  updateReviewSchema,
} from './review.validation.js';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  requireVerifiedStudent,
  rentalWriteLimiter,
  validateBody(createReviewSchema),
  asyncHandler(reviewController.createReview)
);

router.get(
  '/eligible',
  requireVerifiedStudent,
  validateQuery(reviewEligibilityQuerySchema),
  asyncHandler(reviewController.getEligibility)
);

router.get(
  '/my',
  requireVerifiedStudent,
  validateQuery(listReviewsQuerySchema),
  asyncHandler(reviewController.listMyReviews)
);

router.get(
  '/user/:userId',
  validateParams(reviewUserIdParamSchema),
  validateQuery(listReviewsQuerySchema),
  asyncHandler(reviewController.listUserReviews)
);

router.get(
  '/:id',
  validateParams(reviewIdParamSchema),
  asyncHandler(reviewController.getReview)
);

router.patch(
  '/:id',
  requireVerifiedStudent,
  validateParams(reviewIdParamSchema),
  validateBody(updateReviewSchema),
  asyncHandler(reviewController.updateReview)
);

export default router;
