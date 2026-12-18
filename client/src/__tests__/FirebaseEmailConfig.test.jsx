import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMocks = vi.hoisted(() => ({
  initializeApp: vi.fn(() => ({ name: '[DEFAULT]', options: { projectId: 'campusx-staging-auth' } })),
  getApp: vi.fn(() => ({ name: '[DEFAULT]', options: { projectId: 'campusx-staging-auth' } })),
  getApps: vi.fn(() => [{ name: '[DEFAULT]', options: { projectId: 'campusx-staging-auth' } }]),
  getAuth: vi.fn(() => ({ currentUser: null })),
  connectAuthEmulator: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  deleteUser: vi.fn(),
  onAuthStateChanged: vi.fn(() => () => {}),
  onIdTokenChanged: vi.fn(() => () => {}),
  reload: vi.fn(),
  sendEmailVerification: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('firebase/app', () => ({
  initializeApp: authMocks.initializeApp,
  getApp: authMocks.getApp,
  getApps: authMocks.getApps,
}));

vi.mock('firebase/auth', () => ({
  getAuth: authMocks.getAuth,
  connectAuthEmulator: authMocks.connectAuthEmulator,
  createUserWithEmailAndPassword: authMocks.createUserWithEmailAndPassword,
  deleteUser: authMocks.deleteUser,
  onAuthStateChanged: authMocks.onAuthStateChanged,
  onIdTokenChanged: authMocks.onIdTokenChanged,
  reload: authMocks.reload,
  sendEmailVerification: authMocks.sendEmailVerification,
  sendPasswordResetEmail: authMocks.sendPasswordResetEmail,
  signInWithEmailAndPassword: authMocks.signInWithEmailAndPassword,
  signOut: authMocks.signOut,
}));

import {
  buildActionCodeSettings,
  firebaseSendVerificationEmail,
  formatFirebaseAuthError,
} from '../config/firebase.js';

describe('Firebase Verification Email Helper & Continue URL Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    authMocks.getAuth.mockReturnValue({ currentUser: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('builds ActionCodeSettings with an HTTPS origin for hosted domains and handleCodeInApp=false', () => {
    vi.stubEnv('VITE_APP_URL', 'http://campusx-frontend-pfvi.onrender.com/some-path');
    const settings = buildActionCodeSettings('/verify-email');
    expect(settings).toEqual({
      url: 'https://campusx-frontend-pfvi.onrender.com/verify-email',
      handleCodeInApp: false,
    });

    vi.stubEnv('VITE_APP_URL', 'http://localhost:5173');
    expect(buildActionCodeSettings('/verify-email')).toEqual({
      url: 'http://localhost:5173/verify-email',
      handleCodeInApp: false,
    });
  });

  it('calls and awaits Firebase sendEmailVerification with continue URL settings on success', async () => {
    vi.stubEnv('VITE_APP_URL', 'https://campusx-frontend-pfvi.onrender.com');
    const mockUser = { uid: 'u-1', email: 'student@campusx.ac.in' };
    authMocks.sendEmailVerification.mockResolvedValueOnce(undefined);

    await expect(firebaseSendVerificationEmail(mockUser)).resolves.toBeUndefined();
    expect(authMocks.sendEmailVerification).toHaveBeenCalledTimes(1);
    expect(authMocks.sendEmailVerification).toHaveBeenCalledWith(mockUser, {
      url: 'https://campusx-frontend-pfvi.onrender.com/verify-email',
      handleCodeInApp: false,
    });
  });

  it('never swallows Firebase quota, unauthorized-continue-uri, or network failures and preserves error codes', async () => {
    const mockUser = { uid: 'u-2', email: 'student@campusx.ac.in' };

    for (const code of [
      'auth/quota-exceeded',
      'auth/unauthorized-continue-uri',
      'auth/network-request-failed',
      'auth/too-many-requests',
    ]) {
      authMocks.sendEmailVerification.mockRejectedValueOnce({
        code,
        message: `Firebase: Error (${code}).`,
      });

      let caught = null;
      try {
        await firebaseSendVerificationEmail(mockUser);
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(Error);
      expect(caught.code).toBe(code);
      expect(caught.message).toContain(code);
    }

    // Unconfigured Firebase throws auth/firebase-not-configured
    let unconfiguredErr = null;
    try {
      await firebaseSendVerificationEmail();
    } catch (err) {
      unconfiguredErr = err;
    }
    expect(unconfiguredErr).toBeInstanceOf(Error);
    expect(unconfiguredErr.code).toBe('auth/firebase-not-configured');

    // Configured Firebase with no signed-in user throws auth/no-current-user
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'test-api-key');
    vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'campusx-staging-auth.firebaseapp.com');
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'campusx-staging-auth');
    vi.stubEnv('VITE_FIREBASE_APP_ID', '1:123:web:456');

    let missingErr = null;
    try {
      await firebaseSendVerificationEmail();
    } catch (err) {
      missingErr = err;
    }
    expect(missingErr).toBeInstanceOf(Error);
    expect(missingErr.code).toBe('auth/no-current-user');
    expect(formatFirebaseAuthError({ code: 'auth/quota-exceeded' }).code).toBe('auth/quota-exceeded');
  });
});
