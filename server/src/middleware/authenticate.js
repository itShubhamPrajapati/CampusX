import { env } from '../config/env.js';
import {
  hasFirebaseTestHooks,
  isFirebaseAdminConfigured,
  verifyFirebaseIdToken,
} from '../config/firebaseAdmin.js';
import { ConsentRecord } from '../models/ConsentRecord.js';
import { User, sanitizeUser } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/crypto.js';

export function getEffectiveStudentAuthProvider() {
  if (env.NODE_ENV === 'test' && process.env.STUDENT_AUTH_PROVIDER) {
    return process.env.STUDENT_AUTH_PROVIDER;
  }
  return env.STUDENT_AUTH_PROVIDER;
}

function decodeUnverifiedJwtMeta(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return { header, payload };
  } catch {
    return null;
  }
}

function isCampusxIssuedJwt(token) {
  const meta = decodeUnverifiedJwtMeta(token);
  return meta?.header?.alg === 'HS256' && meta?.payload?.iss === 'campusx-api';
}

function assertAccountActiveAndNotErased(user) {
  if (user.privacyPreferences?.deletionStatus === 'ANONYMIZED') {
    throw new ApiError(403, 'This account has been erased and anonymized.', 'ACCOUNT_ERASED');
  }

  if (user.accountStatus === 'SUSPENDED') {
    throw new ApiError(
      403,
      'Your account has been suspended. Please contact an administrator.',
      'ACCOUNT_SUSPENDED'
    );
  }
}

async function loadWithdrawnConsentPurposes(userId) {
  const blockedConsents = await ConsentRecord.find({
    userId,
    status: { $in: ['WITHDRAWN', 'RECONSENT_REQUIRED'] },
  })
    .select('purposeKey -_id')
    .lean();

  return blockedConsents.map((c) => c.purposeKey);
}

/**
 * Dual authentication resolver shared across Express REST middleware and Socket.IO.
 * - ADMIN / SUPER_ADMIN: CampusX HS256 JWT only (never accepts Firebase tokens).
 * - STUDENT (when Firebase mode active or authProvider='firebase'): verified Firebase RS256 ID token resolved strictly by verified firebaseUid.
 * - Never trusts client-supplied role, collegeId, emailVerified, accountStatus, or verificationStatus.
 */
export async function resolveAuthenticatedToken(token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    throw new ApiError(401, 'Authentication token is required.', 'AUTHENTICATION_REQUIRED');
  }

  const studentAuthMode = getEffectiveStudentAuthProvider();

  if (isCampusxIssuedJwt(cleanToken) || (studentAuthMode === 'legacy' && !isFirebaseAdminConfigured() && !hasFirebaseTestHooks())) {
    let payload;
    try {
      payload = verifyAccessToken(cleanToken);
    } catch {
      throw new ApiError(401, 'Invalid or expired access token.', 'INVALID_OR_EXPIRED_TOKEN');
    }

    if (payload?.type !== 'access' || !payload?.sub) {
      throw new ApiError(401, 'Invalid access token payload.', 'INVALID_OR_EXPIRED_TOKEN');
    }

    const user = await User.findById(payload.sub).populate('collegeId', 'name status');
    if (!user) {
      throw new ApiError(401, 'Account no longer exists.', 'INVALID_OR_EXPIRED_TOKEN');
    }

    if (user.role === 'STUDENT' && (user.authProvider === 'firebase' || studentAuthMode === 'firebase')) {
      throw new ApiError(
        401,
        'Student accounts must authenticate using Firebase Authentication.',
        'FIREBASE_AUTH_REQUIRED'
      );
    }

    assertAccountActiveAndNotErased(user);
    const withdrawnConsentPurposes = await loadWithdrawnConsentPurposes(user._id);

    return {
      user: sanitizeUser(user),
      authType: user.role === 'ADMIN' || user.role === 'SUPER_ADMIN' ? 'campusx_admin_jwt' : 'legacy_student_jwt',
      withdrawnConsentPurposes,
      firebaseIdentity: null,
    };
  }

  // Firebase RS256 ID token path (STUDENT accounts only)
  const decoded = await verifyFirebaseIdToken(cleanToken);

  const user = await User.findOne({ firebaseUid: decoded.uid }).populate('collegeId', 'name status');
  if (!user) {
    throw new ApiError(
      401,
      'CampusX student profile is not linked to this Firebase identity yet.',
      'FIREBASE_ACCOUNT_NOT_LINKED'
    );
  }

  if (user.role !== 'STUDENT') {
    throw new ApiError(
      403,
      'Administrator accounts cannot authenticate via Firebase tokens.',
      'ADMIN_FIREBASE_AUTH_FORBIDDEN'
    );
  }

  if (user.authProvider !== 'firebase') {
    throw new ApiError(
      401,
      'This account is not configured for Firebase authentication.',
      'AUTH_PROVIDER_MISMATCH'
    );
  }

  if (decoded.email && user.email !== decoded.email) {
    throw new ApiError(
      401,
      'Authenticated email does not match your CampusX account.',
      'IDENTITY_EMAIL_MISMATCH'
    );
  }

  assertAccountActiveAndNotErased(user);

  // Authoritative verified-email synchronization solely from verified Firebase Admin token claims
  if (decoded.email_verified && !user.emailVerifiedAt) {
    const verifiedAt = new Date();
    await User.updateOne(
      { _id: user._id, emailVerifiedAt: null },
      { $set: { emailVerifiedAt: verifiedAt } }
    );
    user.emailVerifiedAt = verifiedAt;
  }

  const withdrawnConsentPurposes = await loadWithdrawnConsentPurposes(user._id);

  return {
    user: sanitizeUser(user),
    authType: 'firebase_student',
    withdrawnConsentPurposes,
    firebaseIdentity: decoded,
  };
}

export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Authentication token is required.', 'AUTHENTICATION_REQUIRED');
    }

    const token = authHeader.slice(7).trim();
    const resolved = await resolveAuthenticatedToken(token);

    req.user = resolved.user;
    req.authType = resolved.authType;
    req.withdrawnConsentPurposes = resolved.withdrawnConsentPurposes;
    req.firebaseIdentity = resolved.firebaseIdentity;
    return next();
  } catch (error) {
    return next(error);
  }
}

export async function authenticateFirebaseIdentity(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Firebase authentication token is required.', 'AUTHENTICATION_REQUIRED');
    }

    const token = authHeader.slice(7).trim();
    if (!token || isCampusxIssuedJwt(token)) {
      throw new ApiError(401, 'Valid Firebase ID token is required.', 'INVALID_FIREBASE_TOKEN');
    }

    const decoded = await verifyFirebaseIdToken(token);
    req.firebaseIdentity = decoded;
    return next();
  } catch (error) {
    return next(error);
  }
}
