import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { rentalWriteLimiter } from '../../middleware/authRateLimiter.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { rentalImageUpload } from '../../middleware/upload.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as serviceController from './service.controller.js';
import {
  createServiceSchema,
  serviceIdParamSchema,
  serviceImageParamsSchema,
  updateServiceSchema,
  updateServiceStatusSchema,
} from './service.validation.js';

const router = Router();

router.use(authenticate, requireVerifiedStudent);

router.post(
  '/',
  rentalWriteLimiter,
  validateBody(createServiceSchema),
  asyncHandler(serviceController.createService)
);

router.get('/', asyncHandler(serviceController.listServices));

router.get('/my-listings', asyncHandler(serviceController.listMyServices));

router.get(
  '/:id',
  validateParams(serviceIdParamSchema),
  asyncHandler(serviceController.getService)
);

router.patch(
  '/:id',
  rentalWriteLimiter,
  validateParams(serviceIdParamSchema),
  validateBody(updateServiceSchema),
  asyncHandler(serviceController.updateService)
);

router.post(
  '/:id/images',
  rentalWriteLimiter,
  validateParams(serviceIdParamSchema),
  rentalImageUpload.array('images', 5),
  asyncHandler(serviceController.uploadServiceImages)
);

router.delete(
  '/:id/images/:imageId',
  rentalWriteLimiter,
  validateParams(serviceImageParamsSchema),
  asyncHandler(serviceController.removeServiceImage)
);

router.patch(
  '/:id/publish',
  rentalWriteLimiter,
  validateParams(serviceIdParamSchema),
  asyncHandler(serviceController.publishService)
);

router.patch(
  '/:id/status',
  rentalWriteLimiter,
  validateParams(serviceIdParamSchema),
  validateBody(updateServiceStatusSchema),
  asyncHandler(serviceController.changeServiceStatus)
);

router.delete(
  '/:id',
  rentalWriteLimiter,
  validateParams(serviceIdParamSchema),
  asyncHandler(serviceController.archiveService)
);

export default router;
