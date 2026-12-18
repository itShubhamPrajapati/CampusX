import { Router } from 'express';
import { authenticate, authenticateFirebaseIdentity } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireTrustedOrigin, noStoreCache } from '../../middleware/csrfOrigin.js';
import {
  authGeneralLimiter,
  loginLimiter,
  mfaLimiter,
  otpLimiter,
  passwordResetLimiter,
  registerLimiter,
} from '../../middleware/authRateLimiter.js';
import { validateBody } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as authController from './auth.controller.js';
import {
  confirmMfaEnrollmentSchema,
  disableMfaSchema,
  firebaseRegisterSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyMfaLoginSchema,
} from './auth.validation.js';

const FORBIDDEN_IDENTITY_BODY_FIELDS = [
  'role',
  'collegeId',
  'emailVerified',
  'isEmailVerified',
  'emailVerifiedAt',
  'firebaseUid',
  'authProvider',
  'verificationStatus',
  'accountStatus',
];

function rejectForgedIdentityFields(req, _res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const attempted = FORBIDDEN_IDENTITY_BODY_FIELDS.filter((field) =>
    Object.prototype.hasOwnProperty.call(body, field)
  );
  if (attempted.length > 0) {
    return next(
      new ApiError(
        403,
        `Client payloads cannot supply protected identity fields (${attempted.join(', ')}).`,
        'FORBIDDEN_IDENTITY_FIELD'
      )
    );
  }
  return next();
}

const router = Router();
router.use(noStoreCache);

router.post(
  '/register',
  registerLimiter,
  validateBody(registerSchema),
  asyncHandler(authController.register)
);

router.post(
  '/firebase/register',
  registerLimiter,
  authenticateFirebaseIdentity,
  rejectForgedIdentityFields,
  validateBody(firebaseRegisterSchema),
  asyncHandler(authController.firebaseRegister)
);

router.post(
  '/verify-email',
  otpLimiter,
  validateBody(verifyEmailSchema),
  asyncHandler(authController.verifyEmail)
);

router.post(
  '/resend-verification',
  otpLimiter,
  validateBody(resendVerificationSchema),
  asyncHandler(authController.resendVerification)
);

router.post(
  '/login',
  loginLimiter,
  validateBody(loginSchema),
  asyncHandler(authController.login)
);

router.post('/refresh', authGeneralLimiter, requireTrustedOrigin, asyncHandler(authController.refresh));

router.post('/logout', authGeneralLimiter, requireTrustedOrigin, asyncHandler(authController.logout));

router.get('/me', authenticate, asyncHandler(authController.me));

router.post(
  '/forgot-password',
  passwordResetLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(authController.forgotPassword)
);

router.post(
  '/reset-password',
  passwordResetLimiter,
  validateBody(resetPasswordSchema),
  asyncHandler(authController.resetPassword)
);

router.post(
  '/mfa/verify',
  mfaLimiter,
  validateBody(verifyMfaLoginSchema),
  asyncHandler(authController.verifyMfaLogin)
);

router.get(
  '/mfa/status',
  authenticate,
  authorize('ADMIN', 'SUPER_ADMIN'),
  asyncHandler(authController.getMfaStatus)
);

router.post(
  '/mfa/enroll',
  authenticate,
  authorize('ADMIN', 'SUPER_ADMIN'),
  mfaLimiter,
  asyncHandler(authController.startMfaEnrollment)
);

router.post(
  '/mfa/confirm',
  authenticate,
  authorize('ADMIN', 'SUPER_ADMIN'),
  mfaLimiter,
  validateBody(confirmMfaEnrollmentSchema),
  asyncHandler(authController.confirmMfaEnrollment)
);

router.post(
  '/mfa/disable',
  authenticate,
  authorize('ADMIN', 'SUPER_ADMIN'),
  mfaLimiter,
  validateBody(disableMfaSchema),
  asyncHandler(authController.disableMfa)
);

router.post(
  '/mfa/recovery-codes',
  authenticate,
  authorize('ADMIN', 'SUPER_ADMIN'),
  mfaLimiter,
  validateBody(confirmMfaEnrollmentSchema),
  asyncHandler(authController.regenerateMfaRecoveryCodes)
);

export default router;
