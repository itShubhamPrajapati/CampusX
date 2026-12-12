import { sendSuccess } from '../../utils/ApiResponse.js';
import * as disputeService from './dispute.service.js';
import { listDisputesQuerySchema } from './dispute.validation.js';

export async function openDispute(req, res) {
  const result = await disputeService.openDispute({
    user: req.user,
    bookingId: req.params.id,
    payload: req.body,
    files: req.files || [],
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Dispute opened and security deposit placed under review.',
    data: result,
  });
}

export async function respondToDispute(req, res) {
  const dispute = await disputeService.respondToDispute({
    user: req.user,
    disputeId: req.params.id,
    message: req.body.message,
    files: req.files || [],
  });

  return sendSuccess(res, {
    message: 'Response added to dispute thread.',
    data: { dispute },
  });
}

export async function listMyDisputes(req, res) {
  const query = listDisputesQuerySchema.parse(req.query);
  const result = await disputeService.listMyDisputes(req.user, query);

  return sendSuccess(res, {
    message: 'Disputes fetched successfully.',
    data: result.disputes,
    meta: result.pagination,
  });
}

export async function getDisputeById(req, res) {
  const result = await disputeService.getDisputeById(req.user, req.params.id);

  return sendSuccess(res, {
    message: 'Dispute details fetched successfully.',
    data: result,
  });
}

export async function streamDisputeEvidence(req, res) {
  const delivery = req.query?.delivery === 'signed-url' ? 'signed-url' : 'stream';
  const result = await disputeService.getProtectedDisputeEvidence({
    user: req.user,
    disputeId: req.params.id,
    evidenceId: req.params.evidenceId,
    delivery,
  });

  if (result.signedUrl) {
    res.setHeader('Cache-Control', 'private, no-store');
    return sendSuccess(res, {
      message: 'Signed evidence URL issued.',
      data: {
        url: result.signedUrl,
        expiresInSeconds: result.expiresInSeconds,
        storageProvider: result.storageProvider,
        mimeType: result.mimeType,
      },
    });
  }

  res.setHeader('Content-Type', result.mimeType);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(200).send(result.buffer);
}

export async function adminListDisputes(req, res) {
  const query = listDisputesQuerySchema.parse(req.query);
  const result = await disputeService.adminListDisputes(req.user, query);

  return sendSuccess(res, {
    message: 'Admin disputes fetched successfully.',
    data: result.disputes,
    meta: result.pagination,
  });
}

export async function adminGetDispute(req, res) {
  const result = await disputeService.getDisputeById(req.user, req.params.id);

  return sendSuccess(res, {
    message: 'Dispute details fetched successfully.',
    data: result,
  });
}

export async function adminMarkUnderReview(req, res) {
  const dispute = await disputeService.adminMarkDisputeUnderReview(req.user, req.params.id);

  return sendSuccess(res, {
    message: 'Dispute marked as UNDER_REVIEW.',
    data: { dispute },
  });
}

export async function adminResolveDispute(req, res) {
  const result = await disputeService.adminResolveDispute({
    adminUser: req.user,
    disputeId: req.params.id,
    resolution: req.body.resolution,
    refundAmountPaise: req.body.refundAmountPaise,
    forfeitedAmountPaise: req.body.forfeitedAmountPaise,
    resolutionNote: req.body.resolutionNote,
  });

  return sendSuccess(res, {
    message: 'Dispute resolved and security deposit settled cleanly.',
    data: result,
  });
}
