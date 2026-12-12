import { sendSuccess } from '../../utils/ApiResponse.js';
import * as reviewService from './review.service.js';

export async function createReview(req, res) {
  const review = await reviewService.createReview(req.user, req.validatedBody || req.body);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Review submitted successfully.',
    data: { review },
  });
}

export async function updateReview(req, res) {
  const review = await reviewService.updateReview(
    req.user,
    req.params.id,
    req.validatedBody || req.body
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Review comment updated successfully.',
    data: { review },
  });
}

export async function getEligibility(req, res) {
  const result = await reviewService.checkReviewEligibility(
    req.user,
    req.validatedQuery || req.query
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Review eligibility evaluated.',
    data: result,
  });
}

export async function listUserReviews(req, res) {
  const result = await reviewService.listReviewsForUser(
    req.user,
    req.params.userId,
    req.validatedQuery || req.query
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'User reviews retrieved successfully.',
    data: result,
  });
}

export async function listMyReviews(req, res) {
  const result = await reviewService.listMyAuthoredReviews(
    req.user,
    req.validatedQuery || req.query
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Authored reviews retrieved successfully.',
    data: result,
  });
}

export async function getReview(req, res) {
  const review = await reviewService.getReviewById(req.user, req.params.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Review retrieved successfully.',
    data: { review },
  });
}
