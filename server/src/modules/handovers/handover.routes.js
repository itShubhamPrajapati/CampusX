import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { handoverVerifyLimiter } from '../../middleware/authRateLimiter.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { validateBody } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as handoverController from './handover.controller.js';
import { consumeHandoverCodeSchema } from './handover.validation.js';

const router = Router();

router.use(authenticate, requireVerifiedStudent);

router.post(
  '/pickup/consume',
  handoverVerifyLimiter,
  validateBody(consumeHandoverCodeSchema),
  asyncHandler(handoverController.consumePickupToken)
);

router.post(
  '/return/consume',
  handoverVerifyLimiter,
  validateBody(consumeHandoverCodeSchema),
  asyncHandler(handoverController.consumeReturnToken)
);

export default router;
