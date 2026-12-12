import { ApiError } from '../utils/ApiError.js';

export function requireVerifiedStudent(req, _res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.', 'AUTHENTICATION_REQUIRED'));
  }

  if (req.user.accountStatus !== 'ACTIVE') {
    return next(
      new ApiError(403, 'Your account is not active.', 'ACCOUNT_SUSPENDED')
    );
  }

  if (req.user.role !== 'STUDENT') {
    return next(
      new ApiError(
        403,
        'This marketplace action requires a verified STUDENT account.',
        'STUDENT_ROLE_REQUIRED'
      )
    );
  }

  if (!req.user.isEmailVerified) {
    return next(
      new ApiError(
        403,
        'Please verify your college email address before proceeding.',
        'EMAIL_NOT_VERIFIED'
      )
    );
  }

  if (req.user.verificationStatus !== 'VERIFIED') {
    return next(
      new ApiError(
        403,
        'Student verification approval is required to access marketplace features.',
        'STUDENT_VERIFICATION_REQUIRED'
      )
    );
  }

  return next();
}

export function requireVerifiedStudentOrAdmin(req, res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.', 'AUTHENTICATION_REQUIRED'));
  }

  if (req.user.accountStatus !== 'ACTIVE') {
    return next(
      new ApiError(403, 'Your account is not active.', 'ACCOUNT_SUSPENDED')
    );
  }

  if (req.user.role === 'ADMIN' || req.user.role === 'SUPER_ADMIN') {
    return next();
  }

  return requireVerifiedStudent(req, res, next);
}
