import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as userController from './user.controller.js';
import {
  publicUserIdParamSchema,
  submitVerificationSchema,
  updateProfileSchema,
} from './user.validation.js';

const router = Router();

router.use(authenticate);

router.get('/profile', asyncHandler(userController.getProfile));
router.patch('/profile', validateBody(updateProfileSchema), asyncHandler(userController.updateProfile));

router.post(
  '/verification',
  authorize('STUDENT'),
  validateBody(submitVerificationSchema),
  asyncHandler(userController.submitVerification)
);

router.get(
  '/verification-status',
  authorize('STUDENT'),
  asyncHandler(userController.getVerificationStatus)
);

router.get(
  '/marketplace-eligibility',
  requireVerifiedStudent,
  asyncHandler(userController.getMarketplaceEligibility)
);

router.get(
  '/:userId/public-profile',
  validateParams(publicUserIdParamSchema),
  asyncHandler(userController.getPublicProfile)
);

export default router;
