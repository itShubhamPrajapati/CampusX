import { sendSuccess } from '../../utils/ApiResponse.js';
import * as reportService from './report.service.js';

export async function submitReport(req, res) {
  const report = await reportService.submitReport(req.user, req.validatedBody || req.body);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Report submitted successfully for moderation review.',
    data: { report },
  });
}

export async function listMyReports(req, res) {
  const result = await reportService.listMyReports(req.user, req.validatedQuery || req.query);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Submitted reports retrieved successfully.',
    data: result,
  });
}

export async function adminListReports(req, res) {
  const result = await reportService.adminListReports(req.user, req.validatedQuery || req.query);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Moderation reports retrieved successfully.',
    data: result,
  });
}

export async function adminGetReport(req, res) {
  const result = await reportService.adminGetReportDetails(req.user, req.params.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Report details retrieved successfully.',
    data: result,
  });
}

export async function adminUpdateReportStatus(req, res) {
  const result = await reportService.adminUpdateReportStatus(
    req.user,
    req.params.id,
    req.validatedBody || req.body
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Report moderation status updated successfully.',
    data: result,
  });
}

export async function adminSetReviewVisibility(req, res) {
  const review = await reportService.adminSetReviewVisibility(
    req.user,
    req.params.id,
    req.validatedBody || req.body
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: review.isHidden ? 'Review hidden from public profiles.' : 'Review restored to public visibility.',
    data: { review },
  });
}
