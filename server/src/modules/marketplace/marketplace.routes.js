import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { rentalWriteLimiter, uploadLimiter } from '../../middleware/authRateLimiter.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { rentalImageUpload } from '../../middleware/upload.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as marketplaceController from './marketplace.controller.js';
import {
  createMarketplaceListingSchema,
  listingIdParamSchema,
  listingImageParamsSchema,
  reorderListingImagesSchema,
  updateMarketplaceListingSchema,
  updateMarketplaceStatusSchema,
} from './marketplace.validation.js';

const router = Router();

router.use(authenticate, requireVerifiedStudent);

router.get('/products', asyncHandler(marketplaceController.listProducts));
router.get(
  '/products/:id',
  validateParams(listingIdParamSchema),
  asyncHandler(marketplaceController.getProduct)
);

router.get('/my/listings', asyncHandler(marketplaceController.listMyListings));
router.get('/my/summary', asyncHandler(marketplaceController.getMySummary));

router.post(
  '/listings',
  rentalWriteLimiter,
  validateBody(createMarketplaceListingSchema),
  asyncHandler(marketplaceController.createListing)
);
router.patch(
  '/listings/:id',
  rentalWriteLimiter,
  validateParams(listingIdParamSchema),
  validateBody(updateMarketplaceListingSchema),
  asyncHandler(marketplaceController.updateListing)
);
router.post(
  '/listings/:id/images',
  uploadLimiter,
  validateParams(listingIdParamSchema),
  rentalImageUpload.array('images', 5),
  asyncHandler(marketplaceController.uploadImages)
);
router.patch(
  '/listings/:id/images/reorder',
  rentalWriteLimiter,
  validateParams(listingIdParamSchema),
  validateBody(reorderListingImagesSchema),
  asyncHandler(marketplaceController.reorderImages)
);
router.delete(
  '/listings/:id/images/:imageId',
  rentalWriteLimiter,
  validateParams(listingImageParamsSchema),
  asyncHandler(marketplaceController.removeImage)
);
router.patch(
  '/listings/:id/submit',
  rentalWriteLimiter,
  validateParams(listingIdParamSchema),
  asyncHandler(marketplaceController.submitListing)
);
router.patch(
  '/listings/:id/status',
  rentalWriteLimiter,
  validateParams(listingIdParamSchema),
  validateBody(updateMarketplaceStatusSchema),
  asyncHandler(marketplaceController.changeStatus)
);
router.delete(
  '/listings/:id',
  rentalWriteLimiter,
  validateParams(listingIdParamSchema),
  asyncHandler(marketplaceController.archiveListing)
);

export default router;
