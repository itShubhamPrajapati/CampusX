import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { listingIdParamSchema } from '../marketplace/marketplace.validation.js';
import * as collegeStoreController from './collegeStore.controller.js';

const router = Router();

router.use(authenticate, requireVerifiedStudent);

router.get('/info', asyncHandler(collegeStoreController.getStoreInfo));
router.get('/products', asyncHandler(collegeStoreController.listStoreProducts));
router.get(
  '/products/:id',
  validateParams(listingIdParamSchema),
  asyncHandler(collegeStoreController.getStoreProduct)
);

export default router;
