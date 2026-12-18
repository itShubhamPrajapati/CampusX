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

const firebaseEnvConfig = {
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

let emulatorConnected = false;

export function isFirebaseClientConfigured() {
  return Boolean(
    firebaseEnvConfig.apiKey &&
      firebaseEnvConfig.authDomain &&
      firebaseEnvConfig.projectId &&
      firebaseEnvConfig.appId
  );
}

function assertFirebaseConfigured() {
  const missing = [];
  if (!firebaseEnvConfig.apiKey) missing.push('VITE_FIREBASE_API_KEY');
  if (!firebaseEnvConfig.authDomain) missing.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!firebaseEnvConfig.projectId) missing.push('VITE_FIREBASE_PROJECT_ID');
  if (!firebaseEnvConfig.appId) missing.push('VITE_FIREBASE_APP_ID');

  if (missing.length > 0) {
    throw new Error(
      `Firebase client authentication is not configured (missing: ${missing.join(', ')}).`
    );
  }
}

export function getFirebaseAuth() {
  assertFirebaseConfigured();
  const app = getApps().length ? getApp() : initializeApp(firebaseEnvConfig);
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

export function buildActionCodeSettings(path = '/login') {
  if (typeof window === 'undefined') return undefined;
  const origin = window.location.origin;
  return {
    url: `${origin}${path.startsWith('/') ? path : `/${path}`}`,
    handleCodeInApp: false,
  };
}

export async function firebaseCreateAccount({ email, password }) {
  const authInstance = getFirebaseAuth();
  return createUserWithEmailAndPassword(authInstance, email, password);
}

export async function firebaseSendVerificationEmail(user) {
  const targetUser = user || getFirebaseAuth().currentUser;
  if (!targetUser) {
    throw new Error('No authenticated Firebase user session found.');
  }
  const actionCodeSettings = buildActionCodeSettings('/verify-email');
  return sendEmailVerification(targetUser, actionCodeSettings);
}

export async function firebaseSignIn({ email, password }) {
  const authInstance = getFirebaseAuth();
  return signInWithEmailAndPassword(authInstance, email, password);
}

export async function firebaseSendPasswordReset(email) {
  const authInstance = getFirebaseAuth();
  const actionCodeSettings = buildActionCodeSettings('/login');
  return sendPasswordResetEmail(authInstance, email, actionCodeSettings);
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
