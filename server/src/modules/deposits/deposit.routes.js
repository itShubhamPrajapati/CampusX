import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import {
  requireVerifiedStudent,
  requireVerifiedStudentOrAdmin,
} from '../../middleware/requireVerifiedStudent.js';
import { validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as depositController from './deposit.controller.js';
import { bookingIdParamOnlySchema } from './deposit.validation.js';

const router = Router();

router.use(authenticate);

router.get('/my', requireVerifiedStudent, asyncHandler(depositController.listMyDeposits));

router.get(
  '/:bookingId',
  requireVerifiedStudentOrAdmin,
  validateParams(bookingIdParamOnlySchema),
  asyncHandler(depositController.getDepositByBooking)
);

router.get(
  '/:bookingId/ledger',
  requireVerifiedStudentOrAdmin,
  validateParams(bookingIdParamOnlySchema),
  asyncHandler(depositController.getDepositLedgerByBooking)
);

export default router;
