import { sendSuccess } from '../../utils/ApiResponse.js';
import * as serviceProfileService from './serviceProfile.service.js';

export async function getMyProfile(req, res) {
  const profile = await serviceProfileService.getMyServiceProfile(req.user);
  return sendSuccess(res, {
    message: 'Service provider profile fetched successfully.',
    data: { profile },
  });
}

export async function createProfile(req, res) {
  const profile = await serviceProfileService.createMyServiceProfile(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Service provider profile created successfully.',
    data: { profile },
  });
}

export async function updateMyProfile(req, res) {
  const profile = await serviceProfileService.updateMyServiceProfile(req.user, req.body);
  return sendSuccess(res, {
    message: 'Service provider profile updated successfully.',
    data: { profile },
  });
}

export async function addPortfolioItem(req, res) {
  const profile = await serviceProfileService.addPortfolioItem(req.user, req.body, req.file);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Portfolio item added successfully.',
    data: { profile },
  });
}

export async function removePortfolioItem(req, res) {
  const profile = await serviceProfileService.removePortfolioItem(req.user, req.params.itemId);
  return sendSuccess(res, {
    message: 'Portfolio item removed successfully.',
    data: { profile },
  });
}

export async function getPublicProfile(req, res) {
  const result = await serviceProfileService.getPublicProviderProfile(req.user, req.params.userId);
  return sendSuccess(res, {
    message: 'Service provider profile fetched successfully.',
    data: result,
  });
}
