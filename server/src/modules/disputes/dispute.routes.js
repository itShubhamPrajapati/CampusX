import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { uploadLimiter } from '../../middleware/authRateLimiter.js';
import {
  requireVerifiedStudent,
  requireVerifiedStudentOrAdmin,
} from '../../middleware/requireVerifiedStudent.js';
import { disputeEvidenceUpload } from '../../middleware/upload.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as disputeController from './dispute.controller.js';
import {
  disputeEvidenceParamSchema,
  disputeIdParamSchema,
  respondDisputeSchema,
} from './dispute.validation.js';

const router = Router();

router.use(authenticate);

router.get('/my', requireVerifiedStudent, asyncHandler(disputeController.listMyDisputes));

router.get(
  '/:id',
  requireVerifiedStudentOrAdmin,
  validateParams(disputeIdParamSchema),
  asyncHandler(disputeController.getDisputeById)
);

router.get(
  '/:id/evidence/:evidenceId',
  requireVerifiedStudentOrAdmin,
  validateParams(disputeEvidenceParamSchema),
  asyncHandler(disputeController.streamDisputeEvidence)
);

router.post(
  '/:id/respond',
  requireVerifiedStudent,
  uploadLimiter,
  validateParams(disputeIdParamSchema),
  disputeEvidenceUpload.array('evidence', 3),
  validateBody(respondDisputeSchema),
  asyncHandler(disputeController.respondToDispute)
);

export default router;
