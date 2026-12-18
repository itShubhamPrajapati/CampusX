import jwt from 'jsonwebtoken';
import { AUTH_CONFIG, assertAuthSecretsConfigured } from '../../config/auth.js';
import { env } from '../../config/env.js';
import { deleteFirebaseUser } from '../../config/firebaseAdmin.js';
import { getEffectiveStudentAuthProvider } from '../../middleware/authenticate.js';
import { AuditLog } from '../../models/AuditLog.js';
import { ConsentRecord } from '../../models/ConsentRecord.js';
import { EmailOTP } from '../../models/EmailOTP.js';
import { PasswordResetToken } from '../../models/PasswordResetToken.js';
import { RefreshSession } from '../../models/RefreshSession.js';
import { User, sanitizeUser } from '../../models/User.js';
import { mailService } from '../../services/mail/mail.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { getEffectivePlatformSettings } from '../admin/platformSettings.service.js';
import {
  buildOtpAuthUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateBase32Secret,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyTotpCode,
} from '../../utils/totp.js';
import {
  comparePassword,
  generateNumericOtp,
  generateOpaqueToken,
  hashOpaqueToken,
  hashOtp,
  hashPassword,
  signAccessToken,
  verifyOtpHash,
} from '../../utils/crypto.js';
import {
  findActiveCollegeByEmail,
  isManualCollegeVerificationEnabled,
} from '../colleges/college.service.js';
import { recordConsentChoices } from '../privacy/consent.service.js';
import { DPDP_PURPOSE_KEYS } from '../privacy/privacy.config.js';

// Precomputed valid bcrypt hash used to keep timing consistent for unknown emails.
const DUMMY_PASSWORD_HASH = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8h7Z3bD3iV2M0lP3yZ6u4w2Q5i9G6e';

async function recordAuthAuditEvent({ actor, action, reason = '', metadata = null }) {
  if (!actor?._id && !actor?.id) return;
  try {
    const collegeId = actor.collegeId?._id || actor.collegeId || null;
    await AuditLog.create({
      actorId: actor._id || actor.id,
      actorRole: actor.role || 'STUDENT',
      collegeId,
      action,
      targetType: 'USER',
      targetId: String(actor._id || actor.id),
      reason,
      metadata,
    });
  } catch {
    // Audit telemetry must never break authentication availability or leak internals
  }
}

async function issueEmailVerificationOtp(user) {
  const now = new Date();
  await EmailOTP.updateMany(
    {
      userId: user._id,
      purpose: 'EMAIL_VERIFICATION',
      consumedAt: null,
      invalidatedAt: null,
    },
    { $set: { invalidatedAt: now } }
  );

  const otp = generateNumericOtp();
  const otpHash = hashOtp({
    email: user.email,
    purpose: 'EMAIL_VERIFICATION',
    otp,
  });

  const otpRecord = await EmailOTP.create({
    userId: user._id,
    email: user.email,
    otpHash,
    purpose: 'EMAIL_VERIFICATION',
    expiresAt: new Date(now.getTime() + AUTH_CONFIG.otpTtlMs),
  });

  return { otp, otpRecord };
}

export async function registerStudent({
  fullName,
  email,
  password,
  coreNoticeAccepted,
  noticeVersion,
  declaredAdult,
  optionalConsents,
  requestId = null,
}) {
  if (getEffectiveStudentAuthProvider() === 'firebase') {
    throw new ApiError(
      409,
      'Student registration now uses Firebase Authentication with verification links.',
      'FIREBASE_REGISTRATION_REQUIRED'
    );
  }

  const settings = await getEffectivePlatformSettings();
  if (!settings.registrationEnabled) {
    throw new ApiError(
      403,
      'New student registrations are temporarily paused by platform administrators.',
      'REGISTRATION_DISABLED'
    );
  }

  const requireSignupPrivacy =
    env.NODE_ENV === 'test' && process.env.DPDP_REQUIRE_SIGNUP_PRIVACY !== undefined
      ? process.env.DPDP_REQUIRE_SIGNUP_PRIVACY === 'true'
      : env.DPDP_REQUIRE_SIGNUP_PRIVACY;

  if (coreNoticeAccepted === false || (requireSignupPrivacy && coreNoticeAccepted !== true)) {
    throw new ApiError(
      422,
      'Please review and acknowledge the CampusX Privacy Notice for essential account processing before registering.',
      'MISSING_REQUIRED_CONSENT'
    );
  }

  if (requireSignupPrivacy && typeof declaredAdult !== 'boolean') {
    throw new ApiError(
      422,
      'Please confirm your age eligibility declaration (18+ or under-18 status) before registering.',
      'AGE_DECLARATION_REQUIRED'
    );
  }

  if (declaredAdult === false && !env.DPDP_ALLOW_UNDER_18_REGISTRATION) {
    throw new ApiError(
      403,
      'Registration for individuals under 18 is currently disabled pending India DPDP Rules 2025 Section 9 / Rules 10-11 verifiable parental consent review.',
      'UNDER_18_REGISTRATION_DISABLED'
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const matchedCollege = await findActiveCollegeByEmail(normalizedEmail);

  if (!matchedCollege && !isManualCollegeVerificationEnabled()) {
    throw new ApiError(
      400,
      'This email domain is not on the approved college allowlist.',
      'UNAPPROVED_COLLEGE_DOMAIN'
    );
  }

  const existingUser = await User.findOne({ email: normalizedEmail }).select('_id');
  if (existingUser) {
    throw new ApiError(
      409,
      'Unable to complete registration with this email address.',
      'EMAIL_ALREADY_EXISTS'
    );
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();

  // Registration always assigns STUDENT role and unverified initial statuses.
  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    collegeId: matchedCollege?._id ?? null,
    role: 'STUDENT',
    emailVerifiedAt: null,
    verificationStatus: 'NOT_SUBMITTED',
    accountStatus: 'ACTIVE',
    ...(declaredAdult === true
      ? {
          ageDeclaration: {
            declaredAdult: true,
            declaredAt: now,
            ageVerificationStatus: 'SELF_DECLARED_ADULT',
          },
        }
      : declaredAdult === false
        ? {
            ageDeclaration: {
              declaredAdult: false,
              declaredAt: now,
              ageVerificationStatus: 'CHILD_PENDING_PARENTAL_CONSENT',
            },
          }
        : {}),
  });

  if (coreNoticeAccepted === true) {
    const signupChoices = [
      { purposeKey: DPDP_PURPOSE_KEYS.CORE_ACCOUNT, granted: true },
      { purposeKey: DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS, granted: true },
      { purposeKey: DPDP_PURPOSE_KEYS.PEER_CHAT_AND_NOTIFICATIONS, granted: true },
      {
        purposeKey: DPDP_PURPOSE_KEYS.PUBLIC_REPUTATION_PROFILE,
        granted: Boolean(optionalConsents?.publicReputationProfile),
      },
      {
        purposeKey: DPDP_PURPOSE_KEYS.PLATFORM_UPDATES_EMAIL,
        granted: Boolean(optionalConsents?.platformUpdatesEmail),
      },
    ];
    await recordConsentChoices({
      user: { id: user._id.toString(), role: user.role, collegeId: user.collegeId },
      choices: signupChoices,
      noticeVersion: noticeVersion || null,
      collectionMethod: 'SIGNUP_NOTICE',
      reason: 'Explicit purpose-specific consent choices during account registration',
    });
  }

  const { otp, otpRecord } = await issueEmailVerificationOtp(user);

  try {
    await mailService.sendVerificationEmail({
      to: user.email,
      fullName: user.fullName,
      otp,
      requestId,
    });
  } catch {
    // Clean up newly created user, consent records, and OTP so failed mail delivery never leaves orphaned state.
    await Promise.all([
      EmailOTP.deleteOne({ _id: otpRecord._id }),
      ConsentRecord.deleteMany({ userId: user._id }),
      User.deleteOne({ _id: user._id }),
    ]);
    throw new ApiError(
      502,
      'Unable to send verification email right now. Please try registering again.',
      'EMAIL_DELIVERY_FAILED'
    );
  }

  if (matchedCollege) {
    await user.populate('collegeId', 'name status');
  }

  return {
    user: sanitizeUser(user),
    requiresEmailVerification: true,
    manualCollegeVerification: !matchedCollege,
  };
}

export async function verifyStudentEmail({ email, otp }) {
  if (getEffectiveStudentAuthProvider() === 'firebase') {
    throw new ApiError(
      409,
      '6-digit OTP verification is disabled. Please click the verification link in your college email.',
      'FIREBASE_VERIFICATION_REQUIRED'
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).populate('collegeId', 'name status');

  if (!user) {
    throw new ApiError(400, 'Invalid or expired verification code.', 'INVALID_OR_EXPIRED_OTP');
  }

  if (user.accountStatus === 'SUSPENDED') {
    throw new ApiError(
      403,
      'This account is suspended. Contact an administrator.',
      'ACCOUNT_SUSPENDED'
    );
  }

  if (user.emailVerifiedAt) {
    return {
      user: sanitizeUser(user),
      alreadyVerified: true,
    };
  }

  const now = new Date();
  const latestOtp = await EmailOTP.findOne({
    userId: user._id,
    purpose: 'EMAIL_VERIFICATION',
    consumedAt: null,
    invalidatedAt: null,
  }).sort({ createdAt: -1 });

  if (!latestOtp) {
    throw new ApiError(400, 'Invalid or expired verification code.', 'INVALID_OR_EXPIRED_OTP');
  }

  if (latestOtp.expiresAt <= now) {
    throw new ApiError(
      400,
      'Your verification code has expired. Please request a new code.',
      'OTP_EXPIRED'
    );
  }

  if (latestOtp.attempts >= AUTH_CONFIG.otpMaxAttempts) {
    throw new ApiError(
      429,
      'Maximum verification attempts reached. Please request a new code.',
      'OTP_MAX_ATTEMPTS_EXCEEDED'
    );
  }

  const isValidOtp = verifyOtpHash({
    email: normalizedEmail,
    purpose: 'EMAIL_VERIFICATION',
    otp,
    expectedHash: latestOtp.otpHash,
  });

  if (!isValidOtp) {
    const updated = await EmailOTP.findOneAndUpdate(
      {
        _id: latestOtp._id,
        consumedAt: null,
        invalidatedAt: null,
        attempts: { $lt: AUTH_CONFIG.otpMaxAttempts },
      },
      { $inc: { attempts: 1 } },
      { new: true }
    );

    if (!updated || updated.attempts >= AUTH_CONFIG.otpMaxAttempts) {
      throw new ApiError(
        429,
        'Maximum verification attempts reached. Please request a new code.',
        'OTP_MAX_ATTEMPTS_EXCEEDED'
      );
    }

    throw new ApiError(400, 'Invalid verification code.', 'INVALID_OTP');
  }

  // Atomic consumption prevents concurrent duplicate verification attempts from succeeding twice.
  const consumed = await EmailOTP.findOneAndUpdate(
    {
      _id: latestOtp._id,
      consumedAt: null,
      invalidatedAt: null,
      attempts: { $lt: AUTH_CONFIG.otpMaxAttempts },
      expiresAt: { $gt: now },
    },
    { $set: { consumedAt: now } },
    { new: true }
  );

  if (!consumed) {
    throw new ApiError(
      409,
      'This verification code has already been used or expired.',
      'OTP_ALREADY_CONSUMED'
    );
  }

  user.emailVerifiedAt = now;
  await user.save();

  return {
    user: sanitizeUser(user),
    alreadyVerified: false,
  };
}

export async function resendVerificationOtp({ email, requestId = null }) {
  if (getEffectiveStudentAuthProvider() === 'firebase') {
    throw new ApiError(
      409,
      '6-digit OTP verification is disabled. Request a new Firebase verification link from the verification screen.',
      'FIREBASE_VERIFICATION_REQUIRED'
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  // Return generic success for unknown or already-verified users to prevent enumeration.
  if (!user || user.emailVerifiedAt || user.accountStatus === 'SUSPENDED') {
    return { sent: true };
  }

  const now = new Date();
  const latestOtp = await EmailOTP.findOne({
    userId: user._id,
    purpose: 'EMAIL_VERIFICATION',
  }).sort({ createdAt: -1 });

  if (latestOtp) {
    const elapsedMs = now.getTime() - latestOtp.createdAt.getTime();
    if (elapsedMs < AUTH_CONFIG.otpResendCooldownMs) {
      const waitSeconds = Math.ceil((AUTH_CONFIG.otpResendCooldownMs - elapsedMs) / 1000);
      throw new ApiError(
        429,
        `Please wait ${waitSeconds} seconds before requesting another verification code.`,
        'OTP_RESEND_COOLDOWN',
        { retryAfterSeconds: waitSeconds }
      );
    }
  }

  const { otp, otpRecord } = await issueEmailVerificationOtp(user);

  try {
    await mailService.sendVerificationEmail({
      to: user.email,
      fullName: user.fullName,
      otp,
      requestId,
    });
  } catch {
    await EmailOTP.deleteOne({ _id: otpRecord._id });
    throw new ApiError(
      502,
      'Unable to deliver verification email. Please try again later.',
      'EMAIL_DELIVERY_FAILED'
    );
  }

  return { sent: true };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail })
    .select('+passwordHash')
    .populate('collegeId', 'name status');

  const passwordHashToCheck = user?.passwordHash || DUMMY_PASSWORD_HASH;
  const passwordValid = await comparePassword(password, passwordHashToCheck);

  if (!user || !passwordValid) {
    if (user) {
      await recordAuthAuditEvent({
        actor: user,
        action: 'AUTH_LOGIN_FAILED',
        reason: 'Invalid password supplied',
      });
    }
    throw new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  if (user.privacyPreferences?.deletionStatus === 'ANONYMIZED') {
    throw new ApiError(403, 'This account has been erased and anonymized.', 'ACCOUNT_ERASED');
  }

  if (user.accountStatus === 'SUSPENDED') {
    await recordAuthAuditEvent({
      actor: user,
      action: 'AUTH_LOGIN_BLOCKED_SUSPENDED',
      reason: 'Suspended account login attempted',
    });
    throw new ApiError(
      403,
      'Your account has been suspended. Please contact an administrator.',
      'ACCOUNT_SUSPENDED'
    );
  }

  if (
    user.role === 'STUDENT' &&
    (user.authProvider === 'firebase' || getEffectiveStudentAuthProvider() === 'firebase')
  ) {
    throw new ApiError(
      409,
      'Student accounts now sign in via Firebase Authentication. If you are a returning student, reset your password or re-register with your college email and verify the link to migrate cleanly.',
      'STUDENT_FIREBASE_MIGRATION_REQUIRED'
    );
  }

  if ((user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && user.mfa?.enabled) {
    assertAuthSecretsConfigured();
    const mfaChallengeToken = jwt.sign(
      {
        sub: String(user._id),
        role: user.role,
        purpose: 'ADMIN_MFA_CHALLENGE',
      },
      env.JWT_ACCESS_SECRET,
      {
        expiresIn: '5m',
        issuer: 'campusx-api',
      }
    );

    await recordAuthAuditEvent({
      actor: user,
      action: 'ADMIN_MFA_CHALLENGE_ISSUED',
      reason: 'Admin MFA verification required before session issuance',
    });

    return {
      mfaRequired: true,
      mfaChallengeToken,
      user: sanitizeUser(user),
    };
  }

  const rawRefreshToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawRefreshToken);

  await RefreshSession.create({
    userId: user._id,
    tokenHash,
    expiresAt: new Date(Date.now() + AUTH_CONFIG.refreshTokenTtlMs),
  });

  const accessToken = signAccessToken(user);

  await recordAuthAuditEvent({
    actor: user,
    action: 'AUTH_LOGIN_SUCCESS',
    reason: 'Authenticated session started',
  });

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    user: sanitizeUser(user),
  };
}

export async function rotateRefreshSession({ rawRefreshToken }) {
  if (!rawRefreshToken) {
    throw new ApiError(401, 'Refresh session cookie is missing.', 'REFRESH_TOKEN_MISSING');
  }

  const now = new Date();
  const currentHash = hashOpaqueToken(rawRefreshToken);
  const nextRawToken = generateOpaqueToken();
  const nextTokenHash = hashOpaqueToken(nextRawToken);

  const rotatedFrom = await RefreshSession.findOneAndUpdate(
    {
      tokenHash: currentHash,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        revokedAt: now,
        lastUsedAt: now,
        replacedByTokenHash: nextTokenHash,
      },
    },
    { new: true }
  );

  if (!rotatedFrom) {
    const existingSession = await RefreshSession.findOne({ tokenHash: currentHash });
    if (existingSession?.revokedAt) {
      // Refresh token reuse indicates theft or replay: revoke all sessions for that user.
      await RefreshSession.updateMany(
        { userId: existingSession.userId, revokedAt: null },
        { $set: { revokedAt: now } }
      );
      await recordAuthAuditEvent({
        actor: { id: existingSession.userId, role: 'STUDENT' },
        action: 'AUTH_REFRESH_TOKEN_REUSED',
        reason: 'Rotated refresh token replay detected; all active sessions revoked',
      });
      throw new ApiError(
        401,
        'Session security violation detected. Please sign in again.',
        'REFRESH_TOKEN_REUSED'
      );
    }

    throw new ApiError(
      401,
      'Your session has expired or is invalid. Please sign in again.',
      'INVALID_REFRESH_TOKEN'
    );
  }

  const user = await User.findById(rotatedFrom.userId).populate('collegeId', 'name status');
  if (!user) {
    throw new ApiError(401, 'Account no longer exists.', 'INVALID_REFRESH_TOKEN');
  }

  if (user.accountStatus === 'SUSPENDED') {
    throw new ApiError(
      403,
      'Your account has been suspended. Please contact an administrator.',
      'ACCOUNT_SUSPENDED'
    );
  }

  await RefreshSession.create({
    userId: user._id,
    tokenHash: nextTokenHash,
    expiresAt: new Date(now.getTime() + AUTH_CONFIG.refreshTokenTtlMs),
  });

  const accessToken = signAccessToken(user);

  return {
    accessToken,
    refreshToken: nextRawToken,
    user: sanitizeUser(user),
  };
}

export async function logoutSession({ rawRefreshToken }) {
  if (!rawRefreshToken) {
    return { loggedOut: true };
  }

  const tokenHash = hashOpaqueToken(rawRefreshToken);
  const revokedSession = await RefreshSession.findOneAndUpdate(
    { tokenHash, revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { new: true }
  );
  if (revokedSession?.userId) {
    await recordAuthAuditEvent({
      actor: { id: revokedSession.userId, role: 'STUDENT' },
      action: 'AUTH_LOGOUT',
      reason: 'User session revoked on logout',
    });
  }

  return { loggedOut: true };
}

export async function getCurrentAuthenticatedUser(userId) {
  const user = await User.findById(userId).populate('collegeId', 'name status');
  if (!user) {
    throw new ApiError(404, 'User account not found.', 'USER_NOT_FOUND');
  }
  return sanitizeUser(user);
}

export async function requestPasswordReset({ email, requestId = null }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  if (
    !user ||
    user.accountStatus === 'SUSPENDED' ||
    user.privacyPreferences?.deletionStatus === 'ANONYMIZED'
  ) {
    return { requested: true };
  }

  if (
    user.role === 'STUDENT' &&
    (user.authProvider === 'firebase' || getEffectiveStudentAuthProvider() === 'firebase')
  ) {
    // Firebase Student accounts use Firebase Authentication's password-reset flow only.
    return { requested: true };
  }

  const now = new Date();
  await PasswordResetToken.updateMany(
    { userId: user._id, usedAt: null },
    { $set: { usedAt: now } }
  );

  const rawResetToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawResetToken);

  const resetRecord = await PasswordResetToken.create({
    userId: user._id,
    tokenHash,
    expiresAt: new Date(now.getTime() + AUTH_CONFIG.passwordResetTtlMs),
  });

  const baseClientUrl = env.ALLOWED_ORIGINS[0] || 'http://localhost:5173';
  const resetUrl = `${baseClientUrl.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(rawResetToken)}`;

  try {
    await mailService.sendPasswordResetEmail({
      to: user.email,
      fullName: user.fullName,
      resetUrl,
      requestId,
    });
  } catch {
    await PasswordResetToken.deleteOne({ _id: resetRecord._id });
    throw new ApiError(
      502,
      'Unable to deliver password reset instructions right now.',
      'EMAIL_DELIVERY_FAILED'
    );
  }

  return { requested: true };
}

export async function resetPasswordWithToken({ token, password }) {
  const now = new Date();
  const tokenHash = hashOpaqueToken(token);

  const resetRecord = await PasswordResetToken.findOneAndUpdate(
    {
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: now },
    },
    { $set: { usedAt: now } },
    { new: true }
  );

  if (!resetRecord) {
    throw new ApiError(
      400,
      'Password reset link is invalid or has expired.',
      'INVALID_OR_EXPIRED_RESET_TOKEN'
    );
  }

  const user = await User.findById(resetRecord.userId);
  if (!user) {
    throw new ApiError(404, 'Account not found.', 'USER_NOT_FOUND');
  }
  if (
    user.role === 'STUDENT' &&
    (user.authProvider === 'firebase' || getEffectiveStudentAuthProvider() === 'firebase')
  ) {
    throw new ApiError(
      403,
      'Student password resets must be completed using the Firebase password reset link.',
      'FIREBASE_PASSWORD_RESET_REQUIRED'
    );
  }
  if (user.accountStatus === 'SUSPENDED') {
    throw new ApiError(
      403,
      'Your account has been suspended. Please contact an administrator.',
      'ACCOUNT_SUSPENDED'
    );
  }

  user.passwordHash = await hashPassword(password);
  await user.save();

  // Revoke all active refresh sessions so old tokens cannot be used after password reset.
  await RefreshSession.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: now } }
  );

  await recordAuthAuditEvent({
    actor: user,
    action: 'AUTH_PASSWORD_RESET',
    reason: 'Password updated via reset token and existing refresh sessions revoked',
  });

  return { reset: true };
}

function assertAdminRoleForMfa(user) {
  if (!user || (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')) {
    throw new ApiError(
      403,
      'TOTP two-factor authentication management is restricted to administrator accounts.',
      'MFA_ADMIN_ONLY'
    );
  }
}

async function verifyTotpOrConsumeRecoveryCode(user, code) {
  const secret = decryptMfaSecret(user.mfa?.secretEncrypted);
  if (verifyTotpCode({ secret, code })) {
    return { method: 'TOTP' };
  }

  const candidateHash = hashRecoveryCode(code);
  const hashes = Array.isArray(user.mfa?.recoveryCodeHashes) ? user.mfa.recoveryCodeHashes : [];
  const matchedIndex = hashes.indexOf(candidateHash);
  if (matchedIndex !== -1) {
    // Atomic single-use removal protects against concurrent replay of the same recovery code.
    const consumed = await User.findOneAndUpdate(
      {
        _id: user._id,
        'mfa.enabled': true,
        'mfa.recoveryCodeHashes': candidateHash,
      },
      {
        $pull: { 'mfa.recoveryCodeHashes': candidateHash },
        $set: { 'mfa.lastVerifiedAt': new Date() },
      },
      { returnDocument: 'after' }
    ).select('+mfa.recoveryCodeHashes');

    if (consumed) {
      return {
        method: 'RECOVERY_CODE',
        remainingRecoveryCodes: consumed.mfa?.recoveryCodeHashes?.length || 0,
      };
    }
  }

  return null;
}

export async function getAdminMfaStatus(adminUserId) {
  const user = await User.findById(adminUserId).select('+mfa.recoveryCodeHashes');
  if (!user) {
    throw new ApiError(404, 'Account not found.', 'USER_NOT_FOUND');
  }
  assertAdminRoleForMfa(user);
  return {
    enabled: Boolean(user.mfa?.enabled),
    enrolledAt: user.mfa?.enrolledAt || null,
    lastVerifiedAt: user.mfa?.lastVerifiedAt || null,
    remainingRecoveryCodes: Array.isArray(user.mfa?.recoveryCodeHashes)
      ? user.mfa.recoveryCodeHashes.length
      : 0,
  };
}

export async function startAdminMfaEnrollment(adminUserId) {
  const user = await User.findById(adminUserId).select('+mfa.secretEncrypted +mfa.pendingSecretEncrypted');
  if (!user) {
    throw new ApiError(404, 'Account not found.', 'USER_NOT_FOUND');
  }
  assertAdminRoleForMfa(user);

  if (user.mfa?.enabled) {
    throw new ApiError(
      409,
      'Two-factor authentication is already enabled on this administrator account.',
      'MFA_ALREADY_ENABLED'
    );
  }

  const secret = generateBase32Secret();
  user.mfa = {
    ...(user.mfa?.toObject?.() || user.mfa || {}),
    enabled: false,
    pendingSecretEncrypted: encryptMfaSecret(secret),
  };
  await user.save();

  await recordAuthAuditEvent({
    actor: user,
    action: 'ADMIN_MFA_ENROLL_STARTED',
    reason: 'Admin generated a pending TOTP MFA secret',
  });

  return {
    manualSecret: secret,
    otpauthUri: buildOtpAuthUri({ email: user.email, secret }),
  };
}

export async function confirmAdminMfaEnrollment(adminUserId, { password, code }) {
  const user = await User.findById(adminUserId).select(
    '+passwordHash +mfa.pendingSecretEncrypted +mfa.secretEncrypted +mfa.recoveryCodeHashes'
  );
  if (!user) {
    throw new ApiError(404, 'Account not found.', 'USER_NOT_FOUND');
  }
  assertAdminRoleForMfa(user);

  const passwordValid = await comparePassword(password, user.passwordHash);
  if (!passwordValid) {
    throw new ApiError(401, 'Current password is incorrect.', 'INVALID_CREDENTIALS');
  }

  if (!user.mfa?.pendingSecretEncrypted) {
    throw new ApiError(
      400,
      'No pending MFA enrollment found. Start MFA setup first.',
      'MFA_ENROLLMENT_NOT_STARTED'
    );
  }

  const pendingSecret = decryptMfaSecret(user.mfa.pendingSecretEncrypted);
  if (!verifyTotpCode({ secret: pendingSecret, code })) {
    await recordAuthAuditEvent({
      actor: user,
      action: 'ADMIN_MFA_ENROLL_FAILED',
      reason: 'Invalid TOTP verification code during enrollment confirmation',
    });
    throw new ApiError(400, 'Invalid 6-digit authenticator code.', 'INVALID_MFA_CODE');
  }

  const { plainCodes, hashes } = generateRecoveryCodes(8);
  const now = new Date();
  user.mfa = {
    enabled: true,
    secretEncrypted: encryptMfaSecret(pendingSecret),
    pendingSecretEncrypted: null,
    recoveryCodeHashes: hashes,
    enrolledAt: now,
    lastVerifiedAt: now,
  };
  await user.save();

  await recordAuthAuditEvent({
    actor: user,
    action: 'ADMIN_MFA_ENABLED',
    reason: 'Admin TOTP MFA confirmed and single-use recovery codes generated',
  });

  return {
    enabled: true,
    enrolledAt: now,
    recoveryCodes: plainCodes,
  };
}

export async function verifyAdminMfaChallenge({ mfaChallengeToken, code }) {
  assertAuthSecretsConfigured();
  let decoded;
  try {
    decoded = jwt.verify(mfaChallengeToken, env.JWT_ACCESS_SECRET, {
      issuer: 'campusx-api',
    });
  } catch {
    throw new ApiError(401, 'MFA verification session expired. Please sign in again.', 'MFA_CHALLENGE_INVALID');
  }

  if (decoded?.purpose !== 'ADMIN_MFA_CHALLENGE' || !decoded?.sub) {
    throw new ApiError(401, 'Invalid MFA verification challenge.', 'MFA_CHALLENGE_INVALID');
  }

  const user = await User.findById(decoded.sub)
    .select('+mfa.secretEncrypted +mfa.recoveryCodeHashes')
    .populate('collegeId', 'name status');

  if (!user || !user.mfa?.enabled) {
    throw new ApiError(401, 'MFA verification is unavailable for this account.', 'MFA_CHALLENGE_INVALID');
  }
  assertAdminRoleForMfa(user);

  if (user.accountStatus === 'SUSPENDED') {
    throw new ApiError(
      403,
      'Your account has been suspended. Please contact an administrator.',
      'ACCOUNT_SUSPENDED'
    );
  }

  const verified = await verifyTotpOrConsumeRecoveryCode(user, code);
  if (!verified) {
    await recordAuthAuditEvent({
      actor: user,
      action: 'ADMIN_MFA_LOGIN_FAILED',
      reason: 'Invalid TOTP or recovery code supplied during login challenge',
    });
    throw new ApiError(401, 'Invalid authenticator or recovery code.', 'INVALID_MFA_CODE');
  }

  if (verified.method === 'TOTP') {
    user.mfa.lastVerifiedAt = new Date();
    await user.save();
  }

  const rawRefreshToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawRefreshToken);

  await RefreshSession.create({
    userId: user._id,
    tokenHash,
    expiresAt: new Date(Date.now() + AUTH_CONFIG.refreshTokenTtlMs),
  });

  const accessToken = signAccessToken(user);

  await recordAuthAuditEvent({
    actor: user,
    action: verified.method === 'RECOVERY_CODE' ? 'ADMIN_MFA_RECOVERY_USED' : 'ADMIN_MFA_LOGIN_SUCCESS',
    reason:
      verified.method === 'RECOVERY_CODE'
        ? 'Admin completed MFA login using a single-use recovery code'
        : 'Admin completed TOTP MFA login',
    metadata:
      verified.method === 'RECOVERY_CODE'
        ? { remainingRecoveryCodes: verified.remainingRecoveryCodes }
        : null,
  });

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    user: sanitizeUser(user),
    method: verified.method,
  };
}

export async function disableAdminMfa(adminUserId, { password, code }) {
  const user = await User.findById(adminUserId).select(
    '+passwordHash +mfa.secretEncrypted +mfa.recoveryCodeHashes'
  );
  if (!user) {
    throw new ApiError(404, 'Account not found.', 'USER_NOT_FOUND');
  }
  assertAdminRoleForMfa(user);

  if (!user.mfa?.enabled) {
    throw new ApiError(400, 'Two-factor authentication is not enabled.', 'MFA_NOT_ENABLED');
  }

  const passwordValid = await comparePassword(password, user.passwordHash);
  if (!passwordValid) {
    throw new ApiError(401, 'Current password is incorrect.', 'INVALID_CREDENTIALS');
  }

  const verified = await verifyTotpOrConsumeRecoveryCode(user, code);
  if (!verified) {
    await recordAuthAuditEvent({
      actor: user,
      action: 'ADMIN_MFA_DISABLE_FAILED',
      reason: 'Invalid MFA verification code supplied while attempting to disable MFA',
    });
    throw new ApiError(401, 'Invalid authenticator or recovery code.', 'INVALID_MFA_CODE');
  }

  user.mfa = {
    enabled: false,
    secretEncrypted: null,
    pendingSecretEncrypted: null,
    recoveryCodeHashes: [],
    enrolledAt: null,
    lastVerifiedAt: null,
  };
  await user.save();

  await recordAuthAuditEvent({
    actor: user,
    action: 'ADMIN_MFA_DISABLED',
    reason: `Admin disabled TOTP MFA via ${verified.method}`,
  });

  return { enabled: false };
}

export async function regenerateAdminRecoveryCodes(adminUserId, { password, code }) {
  const user = await User.findById(adminUserId).select(
    '+passwordHash +mfa.secretEncrypted +mfa.recoveryCodeHashes'
  );
  if (!user) {
    throw new ApiError(404, 'Account not found.', 'USER_NOT_FOUND');
  }
  assertAdminRoleForMfa(user);

  if (!user.mfa?.enabled) {
    throw new ApiError(400, 'Enable TOTP MFA before regenerating recovery codes.', 'MFA_NOT_ENABLED');
  }

  const passwordValid = await comparePassword(password, user.passwordHash);
  if (!passwordValid) {
    throw new ApiError(401, 'Current password is incorrect.', 'INVALID_CREDENTIALS');
  }

  const secret = decryptMfaSecret(user.mfa.secretEncrypted);
  if (!verifyTotpCode({ secret, code })) {
    throw new ApiError(401, 'Invalid 6-digit authenticator code.', 'INVALID_MFA_CODE');
  }

  const { plainCodes, hashes } = generateRecoveryCodes(8);
  user.mfa.recoveryCodeHashes = hashes;
  user.mfa.lastVerifiedAt = new Date();
  await user.save();

  await recordAuthAuditEvent({
    actor: user,
    action: 'ADMIN_MFA_RECOVERY_REGENERATED',
    reason: 'Admin regenerated single-use MFA recovery codes',
  });

  return { recoveryCodes: plainCodes };
}

export async function registerOrLinkFirebaseStudent({
  firebaseIdentity,
  fullName,
  coreNoticeAccepted,
  noticeVersion,
  declaredAdult,
  optionalConsents,
}) {
  if (!firebaseIdentity?.uid || !firebaseIdentity?.email) {
    throw new ApiError(401, 'Verified Firebase identity is required.', 'INVALID_FIREBASE_TOKEN');
  }

  const uid = String(firebaseIdentity.uid).trim();
  const normalizedEmail = String(firebaseIdentity.email).trim().toLowerCase();
  const firebaseEmailVerified = Boolean(firebaseIdentity.email_verified);
  const now = new Date();

  const existingByUid = await User.findOne({ firebaseUid: uid }).populate('collegeId', 'name status');
  if (existingByUid) {
    if (existingByUid.email !== normalizedEmail) {
      throw new ApiError(
        409,
        'Firebase identity is already bound to a different CampusX email.',
        'FIREBASE_UID_CONFLICT'
      );
    }
    if (existingByUid.privacyPreferences?.deletionStatus === 'ANONYMIZED') {
      throw new ApiError(403, 'This account has been erased and anonymized.', 'ACCOUNT_ERASED');
    }
    if (existingByUid.accountStatus === 'SUSPENDED') {
      throw new ApiError(403, 'This account is suspended. Contact an administrator.', 'ACCOUNT_SUSPENDED');
    }
    if (existingByUid.role !== 'STUDENT') {
      throw new ApiError(
        409,
        'Administrator accounts cannot be registered or linked via student Firebase signup.',
        'ACCOUNT_LINKING_FORBIDDEN'
      );
    }

    if (firebaseEmailVerified && !existingByUid.emailVerifiedAt) {
      await User.updateOne(
        { _id: existingByUid._id, emailVerifiedAt: null },
        { $set: { emailVerifiedAt: now } }
      );
      existingByUid.emailVerifiedAt = now;
    }

    return {
      user: sanitizeUser(existingByUid),
      linked: false,
      alreadyRegistered: true,
      linkPendingVerification: false,
      requiresEmailVerification: !existingByUid.emailVerifiedAt,
      manualCollegeVerification: !existingByUid.collegeId,
    };
  }

  const existingByEmail = await User.findOne({ email: normalizedEmail }).populate('collegeId', 'name status');
  if (existingByEmail) {
    if (existingByEmail.privacyPreferences?.deletionStatus === 'ANONYMIZED') {
      throw new ApiError(403, 'This account has been erased and anonymized.', 'ACCOUNT_ERASED');
    }
    if (existingByEmail.accountStatus === 'SUSPENDED') {
      throw new ApiError(403, 'This account is suspended. Contact an administrator.', 'ACCOUNT_SUSPENDED');
    }
    if (existingByEmail.role !== 'STUDENT') {
      throw new ApiError(
        409,
        'This email belongs to a restricted account and cannot be linked via public student signup.',
        'ACCOUNT_LINKING_FORBIDDEN'
      );
    }
    if (existingByEmail.firebaseUid && existingByEmail.firebaseUid !== uid) {
      throw new ApiError(
        409,
        'This student profile is already linked to a different Firebase identity.',
        'FIREBASE_UID_CONFLICT'
      );
    }

    if (!firebaseEmailVerified) {
      return {
        user: null,
        linked: false,
        alreadyRegistered: false,
        linkPendingVerification: true,
        requiresEmailVerification: true,
        manualCollegeVerification: !existingByEmail.collegeId,
      };
    }

    const updateSet = {
      firebaseUid: uid,
      authProvider: 'firebase',
    };
    if (!existingByEmail.emailVerifiedAt) {
      updateSet.emailVerifiedAt = now;
    }

    const linkedDoc = await User.findOneAndUpdate(
      {
        _id: existingByEmail._id,
        role: 'STUDENT',
        accountStatus: 'ACTIVE',
        $or: [{ firebaseUid: { $exists: false } }, { firebaseUid: null }, { firebaseUid: uid }],
      },
      { $set: updateSet },
      { new: true }
    ).populate('collegeId', 'name status');

    if (!linkedDoc) {
      throw new ApiError(
        409,
        'Unable to link this student account safely due to a concurrent state conflict.',
        'FIREBASE_LINK_CONFLICT'
      );
    }

    await recordAuthAuditEvent({
      actor: linkedDoc,
      action: 'AUTH_FIREBASE_ACCOUNT_LINKED',
      reason: 'Verified Firebase email matched eligible existing legacy STUDENT profile',
    });

    return {
      user: sanitizeUser(linkedDoc),
      linked: true,
      alreadyRegistered: false,
      linkPendingVerification: false,
      requiresEmailVerification: false,
      manualCollegeVerification: !linkedDoc.collegeId,
    };
  }

  // Genuinely new Firebase student onboarding: fail safely and clean up newly created Firebase identity on rejection.
  const failWithFirebaseCleanup = async (apiError) => {
    await deleteFirebaseUser(uid).catch(() => {});
    throw apiError;
  };

  const settings = await getEffectivePlatformSettings();
  if (!settings.registrationEnabled) {
    return failWithFirebaseCleanup(
      new ApiError(
        403,
        'New student registrations are temporarily paused by platform administrators.',
        'REGISTRATION_DISABLED'
      )
    );
  }

  const trimmedName = String(fullName || firebaseIdentity.name || '').trim();
  if (trimmedName.length < 2) {
    return failWithFirebaseCleanup(
      new ApiError(422, 'Full name (minimum 2 characters) is required.', 'VALIDATION_ERROR')
    );
  }

  const requireSignupPrivacy =
    env.NODE_ENV === 'test' && process.env.DPDP_REQUIRE_SIGNUP_PRIVACY !== undefined
      ? process.env.DPDP_REQUIRE_SIGNUP_PRIVACY === 'true'
      : env.DPDP_REQUIRE_SIGNUP_PRIVACY;

  if (coreNoticeAccepted === false || (requireSignupPrivacy && coreNoticeAccepted !== true)) {
    return failWithFirebaseCleanup(
      new ApiError(
        422,
        'Please review and acknowledge the CampusX Privacy Notice for essential account processing before registering.',
        'MISSING_REQUIRED_CONSENT'
      )
    );
  }

  if (requireSignupPrivacy && typeof declaredAdult !== 'boolean') {
    return failWithFirebaseCleanup(
      new ApiError(
        422,
        'Please confirm your age eligibility declaration (18+ or under-18 status) before registering.',
        'AGE_DECLARATION_REQUIRED'
      )
    );
  }

  if (declaredAdult === false && !env.DPDP_ALLOW_UNDER_18_REGISTRATION) {
    return failWithFirebaseCleanup(
      new ApiError(
        403,
        'Registration for individuals under 18 is currently disabled pending India DPDP Rules 2025 Section 9 / Rules 10-11 verifiable parental consent review.',
        'UNDER_18_REGISTRATION_DISABLED'
      )
    );
  }

  const matchedCollege = await findActiveCollegeByEmail(normalizedEmail);
  if (!matchedCollege && !isManualCollegeVerificationEnabled()) {
    return failWithFirebaseCleanup(
      new ApiError(
        400,
        'This email domain is not on the approved college allowlist.',
        'UNAPPROVED_COLLEGE_DOMAIN'
      )
    );
  }

  let createdUser;
  try {
    createdUser = await User.create({
      fullName: trimmedName,
      email: normalizedEmail,
      firebaseUid: uid,
      authProvider: 'firebase',
      collegeId: matchedCollege?._id ?? null,
      role: 'STUDENT',
      emailVerifiedAt: firebaseEmailVerified ? now : null,
      verificationStatus: 'NOT_SUBMITTED',
      accountStatus: 'ACTIVE',
      ...(declaredAdult === true
        ? {
            ageDeclaration: {
              declaredAdult: true,
              declaredAt: now,
              ageVerificationStatus: 'SELF_DECLARED_ADULT',
            },
          }
        : declaredAdult === false
          ? {
              ageDeclaration: {
                declaredAdult: false,
                declaredAt: now,
                ageVerificationStatus: 'CHILD_PENDING_PARENTAL_CONSENT',
              },
            }
          : {}),
    });
  } catch (err) {
    await deleteFirebaseUser(uid).catch(() => {});
    if (err?.code === 11000) {
      throw new ApiError(
        409,
        'Unable to complete registration with this email or identity.',
        'EMAIL_ALREADY_EXISTS'
      );
    }
    throw err;
  }

  if (coreNoticeAccepted === true) {
    try {
      const signupChoices = [
        { purposeKey: DPDP_PURPOSE_KEYS.CORE_ACCOUNT, granted: true },
        { purposeKey: DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS, granted: true },
        { purposeKey: DPDP_PURPOSE_KEYS.PEER_CHAT_AND_NOTIFICATIONS, granted: true },
        {
          purposeKey: DPDP_PURPOSE_KEYS.PUBLIC_REPUTATION_PROFILE,
          granted: Boolean(optionalConsents?.publicReputationProfile),
        },
        {
          purposeKey: DPDP_PURPOSE_KEYS.PLATFORM_UPDATES_EMAIL,
          granted: Boolean(optionalConsents?.platformUpdatesEmail),
        },
      ];
      await recordConsentChoices({
        user: {
          id: createdUser._id.toString(),
          role: createdUser.role,
          collegeId: createdUser.collegeId,
        },
        choices: signupChoices,
        noticeVersion: noticeVersion || null,
        collectionMethod: 'SIGNUP_NOTICE',
        reason: 'Explicit purpose-specific consent choices during Firebase student registration',
      });
    } catch (err) {
      await ConsentRecord.deleteMany({ userId: createdUser._id }).catch(() => {});
      await User.deleteOne({ _id: createdUser._id }).catch(() => {});
      await deleteFirebaseUser(uid).catch(() => {});
      throw err;
    }
  }

  await recordAuthAuditEvent({
    actor: createdUser,
    action: 'AUTH_FIREBASE_REGISTERED',
    reason: 'New student account registered via Firebase Authentication',
  });

  if (matchedCollege) {
    await createdUser.populate('collegeId', 'name status');
  }

  return {
    user: sanitizeUser(createdUser),
    linked: false,
    alreadyRegistered: false,
    linkPendingVerification: false,
    requiresEmailVerification: !firebaseEmailVerified,
    manualCollegeVerification: !matchedCollege,
  };
}
