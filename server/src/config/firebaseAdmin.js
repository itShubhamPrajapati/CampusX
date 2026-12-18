import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { ApiError } from '../utils/ApiError.js';
import { env } from './env.js';

let testHooks = null;
let cachedAuthInstance = null;

function normalizePrivateKey(rawKey) {
  return String(rawKey || '')
    .trim()
    .replace(/^"|"$/g, '')
    .replace(/\\n/g, '\n');
}

export function isFirebaseAdminConfigured(config = env) {
  if (config.FIREBASE_AUTH_EMULATOR_HOST && config.APP_ENV === 'development' && config.NODE_ENV !== 'production') {
    return Boolean(config.FIREBASE_PROJECT_ID);
  }
  return Boolean(
    config.FIREBASE_PROJECT_ID &&
      config.FIREBASE_CLIENT_EMAIL &&
      normalizePrivateKey(config.FIREBASE_PRIVATE_KEY)
  );
}

export function getFirebaseAdminAuth() {
  if (testHooks?.auth) {
    return testHooks.auth;
  }

  if (cachedAuthInstance) {
    return cachedAuthInstance;
  }

  const projectId = String(env.FIREBASE_PROJECT_ID || '').trim();
  const useEmulator =
    Boolean(env.FIREBASE_AUTH_EMULATOR_HOST) &&
    env.APP_ENV === 'development' &&
    env.NODE_ENV !== 'production';

  if (useEmulator && projectId) {
    process.env.FIREBASE_AUTH_EMULATOR_HOST = env.FIREBASE_AUTH_EMULATOR_HOST;
    const app = getApps().length ? getApp() : initializeApp({ projectId });
    cachedAuthInstance = getAuth(app);
    return cachedAuthInstance;
  }

  if (!isFirebaseAdminConfigured(env)) {
    throw new ApiError(
      500,
      'Firebase Admin authentication service is not configured on the server.',
      'FIREBASE_CONFIG_ERROR'
    );
  }

  const clientEmail = String(env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = normalizePrivateKey(env.FIREBASE_PRIVATE_KEY);

  const app = getApps().length
    ? getApp()
    : initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
      });

  cachedAuthInstance = getAuth(app);
  return cachedAuthInstance;
}

export function setFirebaseTestHooks(overrides) {
  if (env.NODE_ENV !== 'test') {
    throw new Error('Firebase test hooks may only be registered in test environment.');
  }
  testHooks = overrides || null;
}

export function resetFirebaseTestHooks() {
  testHooks = null;
}

export function hasFirebaseTestHooks() {
  return Boolean(testHooks);
}

function assertDecodedTokenClaims(decoded, expectedProjectId) {
  if (!decoded || typeof decoded !== 'object') {
    throw new ApiError(401, 'Invalid Firebase authentication token.', 'INVALID_FIREBASE_TOKEN');
  }

  const uid = String(decoded.uid || decoded.sub || '').trim();
  if (!uid || (decoded.sub && decoded.sub !== uid)) {
    throw new ApiError(401, 'Invalid Firebase token subject.', 'INVALID_FIREBASE_TOKEN');
  }

  if (expectedProjectId) {
    if (decoded.aud && decoded.aud !== expectedProjectId) {
      throw new ApiError(401, 'Firebase token audience mismatch.', 'FIREBASE_WRONG_PROJECT');
    }
    const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
    if (decoded.iss && decoded.iss !== expectedIssuer) {
      throw new ApiError(401, 'Firebase token issuer mismatch.', 'FIREBASE_WRONG_PROJECT');
    }
  }

  if (typeof decoded.exp === 'number' && decoded.exp * 1000 <= Date.now()) {
    throw new ApiError(401, 'Firebase session has expired. Please sign in again.', 'FIREBASE_TOKEN_EXPIRED');
  }

  if (!decoded.email || typeof decoded.email !== 'string') {
    throw new ApiError(401, 'Firebase token is missing a valid email claim.', 'INVALID_FIREBASE_TOKEN');
  }

  if (decoded.firebase?.sign_in_provider === 'emailLink') {
    throw new ApiError(
      401,
      'Passwordless email-link sign-in is disabled. Sign in with your email and password.',
      'UNSUPPORTED_AUTH_METHOD'
    );
  }

  return {
    ...decoded,
    uid,
    email: decoded.email.trim().toLowerCase(),
    email_verified: Boolean(decoded.email_verified),
  };
}

export async function verifyFirebaseIdToken(
  idToken,
  { checkRevoked = env.FIREBASE_CHECK_REVOKED } = {}
) {
  const token = String(idToken || '').trim();
  if (!token) {
    throw new ApiError(401, 'Authentication token is required.', 'AUTHENTICATION_REQUIRED');
  }

  let decoded;
  try {
    if (typeof testHooks?.verifyIdToken === 'function') {
      decoded = await testHooks.verifyIdToken(token, Boolean(checkRevoked));
    } else {
      const adminAuth = getFirebaseAdminAuth();
      decoded = await adminAuth.verifyIdToken(token, Boolean(checkRevoked));
    }
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    const code = err?.code || '';
    if (code === 'auth/id-token-expired') {
      throw new ApiError(401, 'Your session has expired. Please sign in again.', 'FIREBASE_TOKEN_EXPIRED');
    }
    if (code === 'auth/id-token-revoked' || code === 'auth/user-disabled') {
      throw new ApiError(401, 'Your session has been revoked. Please sign in again.', 'FIREBASE_TOKEN_REVOKED');
    }
    if (code === 'auth/argument-error' && /audience|project|issuer/i.test(err?.message || '')) {
      throw new ApiError(401, 'Firebase token project mismatch.', 'FIREBASE_WRONG_PROJECT');
    }
    throw new ApiError(401, 'Invalid or expired Firebase authentication token.', 'INVALID_FIREBASE_TOKEN');
  }

  const expectedProject = testHooks ? (testHooks.projectId ?? env.FIREBASE_PROJECT_ID ?? '') : env.FIREBASE_PROJECT_ID;
  return assertDecodedTokenClaims(decoded, expectedProject);
}

export async function revokeFirebaseUserTokens(uid) {
  if (!uid) return;
  if (typeof testHooks?.revokeRefreshTokens === 'function') {
    await testHooks.revokeRefreshTokens(uid);
    return;
  }
  if (!isFirebaseAdminConfigured(env)) return;
  const adminAuth = getFirebaseAdminAuth();
  await adminAuth.revokeRefreshTokens(uid);
}

export async function setFirebaseUserDisabled(uid, disabled) {
  if (!uid) return;
  if (typeof testHooks?.updateUser === 'function') {
    await testHooks.updateUser(uid, { disabled: Boolean(disabled) });
    return;
  }
  if (!isFirebaseAdminConfigured(env)) return;
  const adminAuth = getFirebaseAdminAuth();
  await adminAuth.updateUser(uid, { disabled: Boolean(disabled) });
}

export async function deleteFirebaseUser(uid) {
  if (!uid) return;
  if (typeof testHooks?.deleteUser === 'function') {
    await testHooks.deleteUser(uid);
    return;
  }
  if (!isFirebaseAdminConfigured(env)) return;
  const adminAuth = getFirebaseAdminAuth();
  await adminAuth.deleteUser(uid);
}
