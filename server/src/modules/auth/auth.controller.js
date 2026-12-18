import {
  REFRESH_COOKIE_NAME,
  getClearRefreshCookieOptions,
  getRefreshCookieOptions,
} from '../../config/auth.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import * as authService from './auth.service.js';

export async function register(req, res) {
  const result = await authService.registerStudent({
    ...req.validatedBody,
    requestId: req.requestId || null,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message:
      'Registration successful. Please check your email for the 6-digit verification code.',
    data: result,
  });
}

export async function firebaseRegister(req, res) {
  const result = await authService.registerOrLinkFirebaseStudent({
    firebaseIdentity: req.firebaseIdentity,
    ...req.validatedBody,
    requestId: req.requestId || null,
  });

  if (result.linkPendingVerification) {
    return sendSuccess(res, {
      statusCode: 202,
      message:
        'Verification link sent. Open the link in your college email inbox, then refresh your status to link your existing CampusX student profile.',
      data: result,
    });
  }

  return sendSuccess(res, {
    statusCode: result.alreadyRegistered || result.linked ? 200 : 201,
    message: result.linked
      ? 'Existing CampusX student profile linked to Firebase Authentication.'
      : result.requiresEmailVerification
        ? 'Account created. Please open the verification link sent to your college email.'
        : 'Registration completed and college email verified.',
    data: result,
  });
}

export async function verifyEmail(req, res) {
  const result = await authService.verifyStudentEmail(req.validatedBody);

  return sendSuccess(res, {
    statusCode: 200,
    message: result.alreadyVerified
      ? 'Email address is already verified.'
      : 'College email verified successfully. You may now submit your student details.',
    data: {
      user: result.user,
    },
  });
}

export async function resendVerification(req, res) {
  await authService.resendVerificationOtp({
    ...req.validatedBody,
    requestId: req.requestId || null,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message:
      'If an unverified account exists for this email, a new verification code has been sent.',
    data: null,
  });
}

export async function login(req, res) {
  const result = await authService.loginUser(req.validatedBody);

  if (result.mfaRequired) {
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Two-factor authentication code required.',
      data: {
        mfaRequired: true,
        mfaChallengeToken: result.mfaChallengeToken,
        user: result.user,
      },
    });
  }

  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Login successful.',
    data: {
      accessToken: result.accessToken,
      user: result.user,
    },
  });
}

export async function refresh(req, res) {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  try {
    const { accessToken, refreshToken, user } = await authService.rotateRefreshSession({
      rawRefreshToken,
    });

    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Session refreshed successfully.',
      data: {
        accessToken,
        user,
      },
    });
  } catch (error) {
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    throw error;
  }
}

export async function logout(req, res) {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  await authService.logoutSession({ rawRefreshToken });

  res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully.',
    data: null,
  });
}

export async function me(req, res) {
  const user = await authService.getCurrentAuthenticatedUser(req.user.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Authenticated user retrieved.',
    data: {
      user,
      authType: req.authType || null,
    },
  });
}

export async function forgotPassword(req, res) {
  await authService.requestPasswordReset({
    ...req.validatedBody,
    requestId: req.requestId || null,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message:
      'If an active account matches that email, password reset instructions have been sent.',
    data: null,
  });
}

export async function resetPassword(req, res) {
  await authService.resetPasswordWithToken(req.validatedBody);

  res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Password reset successful. Please sign in with your new password.',
    data: null,
  });
}

export async function getMfaStatus(req, res) {
  const status = await authService.getAdminMfaStatus(req.user.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'MFA status retrieved.',
    data: status,
  });
}

export async function startMfaEnrollment(req, res) {
  const enrollment = await authService.startAdminMfaEnrollment(req.user.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Scan or enter the authenticator secret and verify a 6-digit code to enable MFA.',
    data: enrollment,
  });
}

export async function confirmMfaEnrollment(req, res) {
  const result = await authService.confirmAdminMfaEnrollment(req.user.id, req.validatedBody);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Two-factor authentication enabled. Save these single-use recovery codes securely.',
    data: result,
  });
}

export async function verifyMfaLogin(req, res) {
  const result = await authService.verifyAdminMfaChallenge(req.validatedBody);
  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Two-factor authentication verified.',
    data: {
      accessToken: result.accessToken,
      user: result.user,
      method: result.method,
    },
  });
}

export async function disableMfa(req, res) {
  const result = await authService.disableAdminMfa(req.user.id, req.validatedBody);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Two-factor authentication disabled.',
    data: result,
  });
}

export async function regenerateMfaRecoveryCodes(req, res) {
  const result = await authService.regenerateAdminRecoveryCodes(req.user.id, req.validatedBody);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Recovery codes regenerated. Previous recovery codes are now invalid.',
    data: result,
  });
}
