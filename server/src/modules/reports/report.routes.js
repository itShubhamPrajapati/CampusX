import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { rentalWriteLimiter } from '../../middleware/authRateLimiter.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as reportController from './report.controller.js';
import { createReportSchema, listReportsQuerySchema } from './report.validation.js';

const router = Router();

router.use(authenticate, requireVerifiedStudent);

router.post(
  '/',
  rentalWriteLimiter,
  validateBody(createReportSchema),
  asyncHandler(reportController.submitReport)
);

router.get(
  '/my',
  validateQuery(listReportsQuerySchema),
  asyncHandler(reportController.listMyReports)
);

export default router;
