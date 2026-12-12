import { sendSuccess } from '../../utils/ApiResponse.js';
import * as userService from './user.service.js';

export async function getProfile(req, res) {
  const user = await userService.getUserProfile(req.user.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Profile retrieved successfully.',
    data: { user },
  });
}

export async function updateProfile(req, res) {
  const user = await userService.updateUserProfile(req.user.id, req.validatedBody);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Profile updated successfully.',
    data: { user },
  });
}

export async function submitVerification(req, res) {
  const user = await userService.submitStudentVerification(req.user.id, req.validatedBody);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Student verification details submitted for administrator review.',
    data: { user },
  });
}

export async function getVerificationStatus(req, res) {
  const status = await userService.getStudentVerificationStatus(req.user.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Verification status retrieved successfully.',
    data: status,
  });
}

export async function getMarketplaceEligibility(req, res) {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Student account is verified and eligible for marketplace access.',
    data: {
      eligible: true,
      userId: req.user.id,
      verificationStatus: req.user.verificationStatus,
    },
  });
}

export async function getPublicProfile(req, res) {
  const result = await userService.getStudentPublicProfile(req.user, req.params.userId);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Student public profile retrieved successfully.',
    data: result,
  });
}
