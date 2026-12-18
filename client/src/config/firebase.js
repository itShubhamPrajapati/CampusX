import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  onIdTokenChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';

function getFirebaseEnvConfig() {
  return {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
    ...(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET
      ? { storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET }
      : {}),
    ...(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID
      ? { messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID }
      : {}),
    ...(import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
      ? { measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID }
      : {}),
  };
}

let emulatorConnected = false;

export function isFirebaseClientConfigured() {
  const cfg = getFirebaseEnvConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
}

function assertFirebaseConfigured() {
  const cfg = getFirebaseEnvConfig();
  const missing = [];
  if (!cfg.apiKey) missing.push('VITE_FIREBASE_API_KEY');
  if (!cfg.authDomain) missing.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!cfg.projectId) missing.push('VITE_FIREBASE_PROJECT_ID');
  if (!cfg.appId) missing.push('VITE_FIREBASE_APP_ID');

  if (missing.length > 0) {
    const err = new Error(
      `Firebase client authentication is not configured (missing: ${missing.join(', ')}).`
    );
    err.code = 'auth/firebase-not-configured';
    throw err;
  }
  return cfg;
}

export function getFirebaseAuth() {
  const cfg = assertFirebaseConfigured();
  const app = getApps().length ? getApp() : initializeApp(cfg);
  const authInstance = getAuth(app);

  const isDevOrTest = Boolean(import.meta.env.DEV || import.meta.env.MODE === 'test');
  const useEmulator = import.meta.env.VITE_FIREBASE_USE_EMULATOR === 'true';
  const emulatorHost = import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_HOST || 'http://127.0.0.1:9099';

  if (isDevOrTest && useEmulator && !emulatorConnected) {
    connectAuthEmulator(authInstance, emulatorHost, { disableWarnings: true });
    emulatorConnected = true;
  }

  return authInstance;
}

export const auth = isFirebaseClientConfigured() ? getFirebaseAuth() : null;

export function getFirebaseClientProjectConfig() {
  const cfg = getFirebaseEnvConfig();
  return {
    projectId: cfg.projectId,
    authDomain: cfg.authDomain,
    configured: isFirebaseClientConfigured(),
  };
}

const FIREBASE_ERROR_MESSAGES = {
  'auth/unauthorized-continue-uri':
    'Verification email domain is not authorized in Firebase Authentication (auth/unauthorized-continue-uri). Add this frontend domain to Firebase Authorized Domains.',
  'auth/invalid-continue-uri':
    'Verification continue URL is invalid (auth/invalid-continue-uri). Ensure the frontend is served from a valid HTTPS origin.',
  'auth/missing-continue-uri':
    'Verification continue URL is missing (auth/missing-continue-uri).',
  'auth/too-many-requests':
    'Too many email requests were sent to Firebase Authentication (auth/too-many-requests). Please wait a few minutes before trying again.',
  'auth/quota-exceeded':
    'Firebase Authentication email quota has been exceeded (auth/quota-exceeded). Please try again later or contact your administrator.',
  'auth/network-request-failed':
    'Network error while contacting Firebase Authentication (auth/network-request-failed). Check your internet connection and retry.',
  'auth/user-token-expired':
    'Your Firebase verification session expired (auth/user-token-expired). Sign in again to request a fresh verification link.',
  'auth/requires-recent-login':
    'Please sign in again before requesting a fresh verification email (auth/requires-recent-login).',
  'auth/no-current-user':
    'No active Firebase session found (auth/no-current-user). Sign in with your college email to send a verification link.',
  'auth/firebase-not-configured':
    'Firebase client authentication is not configured in this build (auth/firebase-not-configured).',
  'auth/email-already-in-use':
    'An account with this email already exists (auth/email-already-in-use). Please sign in or reset your password.',
  'auth/weak-password':
    'Password does not meet security requirements (auth/weak-password).',
};

export function formatFirebaseAuthError(error, fallbackMessage = 'Authentication request failed.') {
  const code = typeof error?.code === 'string' ? error.code.trim() : '';
  if (code && FIREBASE_ERROR_MESSAGES[code]) {
    const formatted = new Error(FIREBASE_ERROR_MESSAGES[code]);
    formatted.code = code;
    return formatted;
  }

  const baseMessage = String(error?.message || fallbackMessage).trim() || fallbackMessage;
  const messageWithCode =
    code && !baseMessage.includes(code) ? `${baseMessage} (${code})` : baseMessage;
  const formatted = new Error(messageWithCode);
  if (code) {
    formatted.code = code;
  }
  return formatted;
}

export function resolveFrontendOrigin() {
  const configuredOrigin = String(import.meta.env.VITE_APP_URL || '').trim();
  const rawOrigin =
    configuredOrigin || (typeof window !== 'undefined' ? window.location.origin : '');
  if (!rawOrigin) return null;

  try {
    const parsed = new URL(rawOrigin);
    const isLocalHost =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (!isLocalHost && parsed.protocol === 'http:') {
      parsed.protocol = 'https:';
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function buildActionCodeSettings(path = '/login') {
  const origin = resolveFrontendOrigin();
  if (!origin) return undefined;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return {
    url: `${origin}${normalizedPath}`,
    handleCodeInApp: false,
  };
}

export async function firebaseCreateAccount({ email, password }) {
  const authInstance = getFirebaseAuth();
  try {
    return await createUserWithEmailAndPassword(authInstance, email, password);
  } catch (error) {
    throw formatFirebaseAuthError(error, 'Unable to create Firebase account.');
  }
}

export async function firebaseSendVerificationEmail(user) {
  const targetUser = user || getFirebaseAuth().currentUser;
  if (!targetUser) {
    throw formatFirebaseAuthError({ code: 'auth/no-current-user' });
  }
  const actionCodeSettings = buildActionCodeSettings('/verify-email');
  try {
    await sendEmailVerification(targetUser, actionCodeSettings);
  } catch (error) {
    throw formatFirebaseAuthError(error, 'Unable to send Firebase verification email.');
  }
}

export async function firebaseSignIn({ email, password }) {
  const authInstance = getFirebaseAuth();
  return signInWithEmailAndPassword(authInstance, email, password);
}

export async function firebaseSendPasswordReset(email) {
  const authInstance = getFirebaseAuth();
  const actionCodeSettings = buildActionCodeSettings('/login');
  try {
    await sendPasswordResetEmail(authInstance, email, actionCodeSettings);
  } catch (error) {
    throw formatFirebaseAuthError(error, 'Unable to send password reset email.');
  }
}

export async function firebaseReloadUser(user) {
  const targetUser = user || getFirebaseAuth().currentUser;
  if (!targetUser) return null;
  await reload(targetUser);
  return targetUser;
}

export async function firebaseGetFreshIdToken(user, forceRefresh = false) {
  const targetUser = user || (isFirebaseClientConfigured() ? getFirebaseAuth().currentUser : null);
  if (!targetUser) return null;
  return targetUser.getIdToken(forceRefresh);
}

export async function firebaseSignOut() {
  if (!isFirebaseClientConfigured()) return;
  const authInstance = getFirebaseAuth();
  await signOut(authInstance);
}

export async function firebaseDeleteCurrentUser(user) {
  const targetUser = user || (isFirebaseClientConfigured() ? getFirebaseAuth().currentUser : null);
  if (!targetUser) return;
  await deleteUser(targetUser);
}

export function subscribeFirebaseAuthState(callback) {
  if (!isFirebaseClientConfigured()) return () => {};
  const authInstance = getFirebaseAuth();
  return onAuthStateChanged(authInstance, callback);
}

export function subscribeFirebaseIdToken(callback) {
  if (!isFirebaseClientConfigured()) return () => {};
  const authInstance = getFirebaseAuth();
  return onIdTokenChanged(authInstance, callback);
}
