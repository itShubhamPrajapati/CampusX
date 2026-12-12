import { RentalItem } from '../../models/RentalItem.js';
import { Review, sanitizeReview } from '../../models/Review.js';
import { Service } from '../../models/Service.js';
import { ServiceProviderProfile } from '../../models/ServiceProviderProfile.js';
import { User, sanitizeUser } from '../../models/User.js';
import { ApiError } from '../../utils/ApiError.js';
import { getUserReputationStats } from '../reviews/review.service.js';

function getVerificationInstructions({ isEmailVerified, verificationStatus, accountStatus }) {
  if (accountStatus === 'SUSPENDED') {
    return 'Your account is suspended. Contact your campus administrator for assistance.';
  }
  if (!isEmailVerified) {
    return 'Verify your college email address using the 6-digit OTP sent to your inbox before submitting your student ID.';
  }
  switch (verificationStatus) {
    case 'NOT_SUBMITTED':
      return 'Submit your Student ID, department, and academic year for administrator verification.';
    case 'PENDING_VERIFICATION':
      return 'Your student details have been submitted and are awaiting administrator review.';
    case 'REJECTED':
      return 'Review the rejection reason below, correct your student details, and resubmit for approval.';
    case 'VERIFIED':
      return 'Your student account is verified. You have full access to verified student features.';
    default:
      return '';
  }
}

export async function getUserProfile(userId) {
  const user = await User.findById(userId).populate('collegeId', 'name status');
  if (!user) {
    throw new ApiError(404, 'User profile not found.', 'USER_NOT_FOUND');
  }
  return sanitizeUser(user);
}

export async function updateUserProfile(userId, updates) {
  const user = await User.findById(userId).populate('collegeId', 'name status');
  if (!user) {
    throw new ApiError(404, 'User profile not found.', 'USER_NOT_FOUND');
  }

  if (updates.fullName !== undefined) {
    user.fullName = updates.fullName;
  }
  if (updates.department !== undefined) {
    user.department = updates.department;
  }
  if (updates.academicYear !== undefined) {
    user.academicYear = updates.academicYear;
  }
  if (updates.profileImage !== undefined) {
    user.profileImage = updates.profileImage;
  }

  await user.save();
  return sanitizeUser(user);
}

export async function submitStudentVerification(userId, { studentId, department, academicYear }) {
  const user = await User.findById(userId).populate('collegeId', 'name status');
  if (!user) {
    throw new ApiError(404, 'User account not found.', 'USER_NOT_FOUND');
  }

  if (user.role !== 'STUDENT') {
    throw new ApiError(
      403,
      'Only student accounts can submit student verification details.',
      'STUDENT_ROLE_REQUIRED'
    );
  }

  if (!user.emailVerifiedAt) {
    throw new ApiError(
      403,
      'Please verify your college email address before submitting student verification.',
      'EMAIL_NOT_VERIFIED'
    );
  }

  if (user.verificationStatus === 'PENDING_VERIFICATION') {
    throw new ApiError(
      409,
      'Your student verification is already pending administrator review.',
      'VERIFICATION_ALREADY_PENDING'
    );
  }

  if (user.verificationStatus === 'VERIFIED') {
    throw new ApiError(
      409,
      'Your student account is already verified.',
      'VERIFICATION_ALREADY_APPROVED'
    );
  }

  const normalizedStudentId = studentId.trim().toUpperCase();
  const duplicateQuery = {
    collegeId: user.collegeId?._id ?? user.collegeId ?? null,
    studentId: normalizedStudentId,
    _id: { $ne: user._id },
  };
  const duplicate = await User.findOne(duplicateQuery).select('_id');
  if (duplicate) {
    throw new ApiError(
      409,
      'This Student ID is already associated with another account in your college.',
      'STUDENT_ID_ALREADY_EXISTS'
    );
  }

  user.studentId = normalizedStudentId;
  user.department = department.trim();
  user.academicYear = academicYear;
  user.verificationStatus = 'PENDING_VERIFICATION';
  user.verificationSubmittedAt = new Date();
  user.verificationRejectionReason = null;
  user.verificationReviewedAt = null;
  user.verificationReviewedBy = null;

  await user.save();
  return sanitizeUser(user);
}

export async function getStudentVerificationStatus(userId) {
  const user = await User.findById(userId).populate('collegeId', 'name status');
  if (!user) {
    throw new ApiError(404, 'User account not found.', 'USER_NOT_FOUND');
  }

  const safeUser = sanitizeUser(user);
  const resubmissionAllowed =
    safeUser.isEmailVerified &&
    (safeUser.verificationStatus === 'NOT_SUBMITTED' ||
      safeUser.verificationStatus === 'REJECTED');

  return {
    verificationStatus: safeUser.verificationStatus,
    isEmailVerified: safeUser.isEmailVerified,
    emailVerifiedAt: safeUser.emailVerifiedAt,
    accountStatus: safeUser.accountStatus,
    studentId: safeUser.studentId,
    department: safeUser.department,
    academicYear: safeUser.academicYear,
    college: safeUser.college,
    submittedAt: safeUser.verificationSubmittedAt,
    reviewedAt: safeUser.verificationReviewedAt,
    rejectionReason: safeUser.verificationRejectionReason,
    resubmissionAllowed,
    instructions: getVerificationInstructions(safeUser),
  };
}

export async function getStudentPublicProfile(viewerUser, targetUserId) {
  const targetUser = await User.findById(targetUserId).populate('collegeId', 'name status');
  if (!targetUser) {
    throw new ApiError(404, 'Student profile not found.', 'USER_NOT_FOUND');
  }

  const targetCollegeIdStr = targetUser.collegeId?._id
    ? targetUser.collegeId._id.toString()
    : targetUser.collegeId?.toString() || '';

  if (
    viewerUser.role !== 'SUPER_ADMIN' &&
    (!viewerUser.collegeId || !targetCollegeIdStr || targetCollegeIdStr !== String(viewerUser.collegeId))
  ) {
    throw new ApiError(
      403,
      'You can only view student profiles within your verified college.',
      'CROSS_COLLEGE_ACCESS'
    );
  }

  const [reputation, providerProfile, activeRentalListingsCount, activeServiceListingsCount, recentReviewDocs] =
    await Promise.all([
      getUserReputationStats(targetUser._id.toString()),
      ServiceProviderProfile.findOne({ userId: targetUser._id }).select(
        'headline bio skills isAvailable createdAt'
      ),
      RentalItem.countDocuments({ ownerId: targetUser._id, status: 'ACTIVE' }),
      Service.countDocuments({ providerId: targetUser._id, status: 'ACTIVE' }),
      Review.find({ revieweeId: targetUser._id, isHidden: false })
        .sort({ createdAt: -1 })
        .limit(10)
        .populate('reviewerId', 'fullName department academicYear profileImage')
        .populate('revieweeId', 'fullName department academicYear profileImage'),
    ]);

  return {
    profile: {
      id: targetUser._id.toString(),
      fullName: targetUser.fullName,
      department: targetUser.department || '',
      academicYear: targetUser.academicYear || '',
      profileImage: targetUser.profileImage || '',
      verificationStatus: targetUser.verificationStatus,
      accountStatus: targetUser.accountStatus,
      college:
        targetUser.collegeId && typeof targetUser.collegeId === 'object'
          ? {
              id: targetUser.collegeId._id.toString(),
              name: targetUser.collegeId.name,
            }
          : targetCollegeIdStr
            ? { id: targetCollegeIdStr, name: '' }
            : null,
      memberSince: targetUser.createdAt,
      providerProfile: providerProfile
        ? {
            headline: providerProfile.headline,
            bio: providerProfile.bio || '',
            skills: providerProfile.skills || [],
            isAvailable: Boolean(providerProfile.isAvailable),
          }
        : null,
      activeRentalListingsCount,
      activeServiceListingsCount,
    },
    reputation,
    recentReviews: recentReviewDocs.map((doc) => sanitizeReview(doc)),
  };
}
