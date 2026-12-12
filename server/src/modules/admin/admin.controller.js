import { sendSuccess } from '../../utils/ApiResponse.js';
import * as adminService from './admin.service.js';
import { listVerificationsQuerySchema } from './admin.validation.js';

export async function listVerifications(req, res) {
  const query = listVerificationsQuerySchema.parse(req.query);
  const { verifications, meta } = await adminService.listStudentVerifications({
    ...query,
    adminUser: req.user,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Student verifications retrieved successfully.',
    data: { verifications },
    meta,
  });
}

export async function getVerificationDetails(req, res) {
  const verification = await adminService.getStudentVerificationDetails(
    req.validatedParams.userId,
    req.user
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Student verification details retrieved successfully.',
    data: { verification },
  });
}

export async function approveVerification(req, res) {
  const verification = await adminService.approveStudentVerification({
    adminId: req.user.id,
    adminUser: req.user,
    userId: req.validatedParams.userId,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Student verification approved successfully.',
    data: { verification },
  });
}

export async function rejectVerification(req, res) {
  const verification = await adminService.rejectStudentVerification({
    adminId: req.user.id,
    adminUser: req.user,
    userId: req.validatedParams.userId,
    reason: req.validatedBody.reason,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Student verification rejected.',
    data: { verification },
  });
}
