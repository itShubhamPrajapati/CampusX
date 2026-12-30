import { sendSuccess } from '../../utils/ApiResponse.js';
import * as marketplaceService from './marketplace.service.js';
import {
  listMarketplaceQuerySchema,
  myMarketplaceQuerySchema,
} from './marketplace.validation.js';

export async function createListing(req, res) {
  const item = await marketplaceService.createStudentMarketplaceListing(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Marketplace listing draft created.',
    data: { item },
  });
}

export async function listProducts(req, res) {
  const query = listMarketplaceQuerySchema.parse(req.query);
  const result = await marketplaceService.listMarketplaceProducts(req.user, query);
  return sendSuccess(res, {
    message: 'Marketplace products retrieved.',
    data: result,
  });
}

export async function getProduct(req, res) {
  const item = await marketplaceService.getMarketplaceProductById(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Product details retrieved.',
    data: { item },
  });
}

export async function listMyListings(req, res) {
  const query = myMarketplaceQuerySchema.parse(req.query);
  const result = await marketplaceService.listStudentMarketplaceListings(req.user, query);
  return sendSuccess(res, {
    message: 'Your marketplace listings retrieved.',
    data: result,
  });
}

export async function getMySummary(req, res) {
  const summary = await marketplaceService.getStudentMarketplaceSummary(req.user);
  return sendSuccess(res, {
    message: 'Marketplace summary retrieved.',
    data: summary,
  });
}

export async function updateListing(req, res) {
  const item = await marketplaceService.updateStudentMarketplaceListing(
    req.user,
    req.params.id,
    req.body
  );
  return sendSuccess(res, {
    message: 'Marketplace listing updated.',
    data: { item },
  });
}

export async function uploadImages(req, res) {
  const item = await marketplaceService.uploadStudentListingImages(
    req.user,
    req.params.id,
    req.files
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Listing images uploaded.',
    data: { item },
  });
}

export async function removeImage(req, res) {
  const result = await marketplaceService.removeStudentListingImage(
    req.user,
    req.params.id,
    req.params.imageId
  );
  return sendSuccess(res, {
    message: result.autoPaused
      ? 'Image removed. Listing was paused because no images remain.'
      : 'Listing image removed.',
    data: result,
  });
}

export async function reorderImages(req, res) {
  const item = await marketplaceService.reorderStudentListingImages(
    req.user,
    req.params.id,
    req.body.imageIds
  );
  return sendSuccess(res, {
    message: 'Listing image order updated.',
    data: { item },
  });
}

export async function submitListing(req, res) {
  const item = await marketplaceService.submitStudentListingForModeration(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Listing submitted for administrator moderation.',
    data: { item },
  });
}

export async function changeStatus(req, res) {
  const item = await marketplaceService.changeStudentListingStatus(
    req.user,
    req.params.id,
    req.body.status
  );
  return sendSuccess(res, {
    message:
      item.status === 'ACTIVE' ? 'Listing is now active.' : 'Listing paused successfully.',
    data: { item },
  });
}

export async function archiveListing(req, res) {
  const item = await marketplaceService.archiveStudentListing(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Listing archived successfully.',
    data: { item },
  });
}
