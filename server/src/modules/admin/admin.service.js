import { User } from '../../models/User.js';
import { mailService } from '../../services/mail/mail.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { logStructured } from '../../utils/logger.js';
import { recordAuditLog } from './adminAudit.service.js';
import { applyScopeMatch, resolveAdminCollegeScope } from './adminScope.js';

function assertVerificationCollegeScope(adminUser, studentDoc) {
  const scope = resolveAdminCollegeScope(adminUser);
  if (scope.isGlobal) return;

  const studentCollegeId = studentDoc.collegeId?._id || studentDoc.collegeId;
  if (!studentCollegeId || String(studentCollegeId) !== scope.collegeIdStr) {
    throw new ApiError(
      403,
      'Administrators cannot review verifications outside their assigned college.',
      'CROSS_COLLEGE_ADMIN_FORBIDDEN'
    );
  }
}

function formatAdminVerificationItem(userDoc) {
  return {
    id: String(userDoc._id),
    fullName: userDoc.fullName,
    email: userDoc.email,
    college: userDoc.collegeId
      ? {
          id: String(userDoc.collegeId._id),
          name: userDoc.collegeId.name,
        }
      : null,
    studentId: userDoc.studentId ?? null,
    department: userDoc.department ?? null,
    academicYear: userDoc.academicYear ?? null,
    isEmailVerified: Boolean(userDoc.emailVerifiedAt),
    submittedAt: userDoc.verificationSubmittedAt ?? null,
    verificationStatus: userDoc.verificationStatus,
    reviewedAt: userDoc.verificationReviewedAt ?? null,
    reviewedBy: userDoc.verificationReviewedBy
      ? {
          id: String(userDoc.verificationReviewedBy._id || userDoc.verificationReviewedBy),
          fullName: userDoc.verificationReviewedBy.fullName ?? null,
        }
      : null,
    rejectionReason: userDoc.verificationRejectionReason ?? null,
    accountStatus: userDoc.accountStatus,
  };
}

export async function listStudentVerifications({ status, page, limit, adminUser = null }) {
  const scope = resolveAdminCollegeScope(adminUser);
  const filter = applyScopeMatch({ role: 'STUDENT' }, scope);
  if (status && status !== 'ALL') {
    filter.verificationStatus = status;
  }

  const skip = (page - 1) * limit;

  const [students, total] = await Promise.all([
    User.find(filter)
      .select(
        'fullName email collegeId studentId department academicYear emailVerifiedAt verificationStatus verificationSubmittedAt verificationReviewedAt verificationReviewedBy verificationRejectionReason accountStatus createdAt'
      )
      .populate('collegeId', 'name')
      .populate('verificationReviewedBy', 'fullName')
      .sort({ verificationSubmittedAt: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    verifications: students.map(formatAdminVerificationItem),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getStudentVerificationDetails(userId, adminUser = null) {
  const student = await User.findOne({ _id: userId, role: 'STUDENT' })
    .select(
      'fullName email collegeId studentId department academicYear emailVerifiedAt verificationStatus verificationSubmittedAt verificationReviewedAt verificationReviewedBy verificationRejectionReason accountStatus'
    )
    .populate('collegeId', 'name')
    .populate('verificationReviewedBy', 'fullName')
    .lean();

  if (!student) {
    throw new ApiError(404, 'Student verification record not found.', 'STUDENT_NOT_FOUND');
  }

  assertVerificationCollegeScope(adminUser, student);

  return formatAdminVerificationItem(student);
}

export async function approveStudentVerification({ adminId, adminUser = null, userId }) {
  const student = await User.findOne({ _id: userId, role: 'STUDENT' });
  if (!student) {
    throw new ApiError(404, 'Student account not found.', 'STUDENT_NOT_FOUND');
  }

  assertVerificationCollegeScope(adminUser, student);

  if (student.verificationStatus !== 'PENDING_VERIFICATION') {
    throw new ApiError(
      409,
      `Only pending submissions can be approved. Current status: ${student.verificationStatus}.`,
      'INVALID_VERIFICATION_STATE'
    );
  }

  student.verificationStatus = 'VERIFIED';
  student.verificationReviewedAt = new Date();
  student.verificationReviewedBy = adminId;
  student.verificationRejectionReason = null;
  await student.save();

  await recordAuditLog({
    actorId: adminId,
    actorRole: adminUser?.role || 'ADMIN',
    action: 'STUDENT_VERIFICATION_APPROVED',
    targetType: 'USER',
    targetId: student._id,
    collegeId: student.collegeId,
    reason: 'Approved pending student ID verification submission',
  });

  await student.populate('collegeId', 'name');
  await student.populate('verificationReviewedBy', 'fullName');

  try {
    await mailService.sendAccountNotificationEmail({
      to: student.email,
      fullName: student.fullName,
      title: 'Student Verification Approved',
      message:
        'Your CampusX student verification has been approved! You now have access to verified student features.',
    });
  } catch (err) {
    logStructured('warn', 'account_notification_mail_failed', {
      category: 'account_notification',
      action: 'STUDENT_VERIFICATION_APPROVED',
      code: err?.code || 'EMAIL_DELIVERY_FAILED',
    });
  }

  return formatAdminVerificationItem(student);
}

export async function rejectStudentVerification({ adminId, adminUser = null, userId, reason }) {
  const student = await User.findOne({ _id: userId, role: 'STUDENT' });
  if (!student) {
    throw new ApiError(404, 'Student account not found.', 'STUDENT_NOT_FOUND');
  }

  assertVerificationCollegeScope(adminUser, student);

  if (student.verificationStatus !== 'PENDING_VERIFICATION') {
    throw new ApiError(
      409,
      `Only pending submissions can be rejected. Current status: ${student.verificationStatus}.`,
      'INVALID_VERIFICATION_STATE'
    );
  }

  student.verificationStatus = 'REJECTED';
  student.verificationReviewedAt = new Date();
  student.verificationReviewedBy = adminId;
  student.verificationRejectionReason = reason.trim();
  await student.save();

  await recordAuditLog({
    actorId: adminId,
    actorRole: adminUser?.role || 'ADMIN',
    action: 'STUDENT_VERIFICATION_REJECTED',
    targetType: 'USER',
    targetId: student._id,
    collegeId: student.collegeId,
    reason: student.verificationRejectionReason,
  });

  await student.populate('collegeId', 'name');
  await student.populate('verificationReviewedBy', 'fullName');

  try {
    await mailService.sendAccountNotificationEmail({
      to: student.email,
      fullName: student.fullName,
      title: 'Student Verification Requires Attention',
      message:
        'Your student verification submission was not approved. Please review the reason below and resubmit your details.',
      reason: student.verificationRejectionReason,
    });
  } catch (err) {
    logStructured('warn', 'account_notification_mail_failed', {
      category: 'account_notification',
      action: 'STUDENT_VERIFICATION_REJECTED',
      code: err?.code || 'EMAIL_DELIVERY_FAILED',
    });
  }

  return formatAdminVerificationItem(student);
}
