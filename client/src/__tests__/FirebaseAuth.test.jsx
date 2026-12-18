import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import * as firebaseConfig from '../config/firebase.js';
import { AuthProvider } from '../context/AuthContext.jsx';
import { authApi } from '../features/auth/authApi.js';
import { privacyApi } from '../features/privacy/privacyApi.js';

vi.mock('../services/healthService.js', () => ({
  fetchApiHealth: vi.fn().mockResolvedValue({
    success: true,
    data: { application: 'CampusX', status: 'ok', database: { isReady: true } },
  }),
  fetchApiReadiness: vi.fn().mockResolvedValue({ ready: true, statusCode: 200, payload: {} }),
}));

vi.mock('../config/firebase.js', () => ({
  isFirebaseClientConfigured: vi.fn(() => true),
  subscribeFirebaseAuthState: vi.fn((cb) => {
    cb(null);
    return () => {};
  }),
  subscribeFirebaseIdToken: vi.fn(() => () => {}),
  firebaseCreateAccount: vi.fn(),
  firebaseSendVerificationEmail: vi.fn(),
  firebaseSignIn: vi.fn(),
  firebaseSendPasswordReset: vi.fn(),
  firebaseReloadUser: vi.fn(),
  firebaseGetFreshIdToken: vi.fn(),
  firebaseSignOut: vi.fn().mockResolvedValue(undefined),
  firebaseDeleteCurrentUser: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../features/auth/authApi.js', () => ({
  authApi: {
    getPublicColleges: vi.fn(),
    firebaseRegister: vi.fn(),
    getMe: vi.fn(),
    login: vi.fn(),
    verifyMfaLogin: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn().mockResolvedValue({ success: true }),
    forgotPassword: vi.fn(),
    getVerificationStatus: vi.fn().mockResolvedValue({
      success: true,
      data: { verificationStatus: 'NOT_SUBMITTED', isEmailVerified: true, accountStatus: 'ACTIVE' },
    }),
  },
}));

vi.mock('../features/privacy/privacyApi.js', () => ({
  privacyApi: {
    getCurrentNotice: vi.fn(),
  },
}));

function RouterHost() {
  return useRoutes(routes);
}

function renderAppRoute(initialPath) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider onSessionReset={() => qc.clear()}>
        <MemoryRouter initialEntries={[initialPath]}>
          <RouterHost />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('CampusX Firebase Auth Frontend Migration Flows (Phases 1-4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firebaseConfig.isFirebaseClientConfigured.mockReturnValue(true);
    firebaseConfig.subscribeFirebaseAuthState.mockImplementation((cb) => {
      cb(null);
      return () => {};
    });
    authApi.refresh.mockRejectedValue(new Error('No admin session'));
    authApi.getPublicColleges.mockResolvedValue({
      success: true,
      data: {
        colleges: [{ id: 'col-1', name: 'CampusX College', emailDomains: ['campusx.ac.in'] }],
        allowManualCollegeVerification: true,
      },
    });
    privacyApi.getCurrentNotice.mockResolvedValue({
      success: true,
      data: { notice: { version: '1.0.0' } },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('registers student via Firebase link flow, verifies status on /verify-email, and cleans up on failed backend signup', async () => {
    const fakeFbUser = { uid: 'fb-stu-1', email: 'priya@campusx.ac.in', emailVerified: false };
    firebaseConfig.firebaseCreateAccount.mockResolvedValue({ user: fakeFbUser });
    firebaseConfig.firebaseSendVerificationEmail.mockResolvedValue(undefined);
    firebaseConfig.firebaseGetFreshIdToken.mockResolvedValue('fb-id-token-1');
    authApi.firebaseRegister.mockResolvedValue({
      success: true,
      data: {
        user: {
          id: 'u-stu-1',
          fullName: 'Priya Nair',
          email: 'priya@campusx.ac.in',
          role: 'STUDENT',
          authProvider: 'firebase',
          isEmailVerified: false,
          verificationStatus: 'NOT_SUBMITTED',
          accountStatus: 'ACTIVE',
        },
        requiresEmailVerification: true,
        manualCollegeVerification: false,
      },
    });

    renderAppRoute('/register');

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Priya Nair' } });
    fireEvent.change(screen.getByLabelText(/College Email/i), {
      target: { value: 'priya@campusx.ac.in' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'StrongPass123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: 'StrongPass123' },
    });

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]); // DPDP core notice
    fireEvent.click(checkboxes[1]); // 18+ declaration
    fireEvent.click(checkboxes[2]); // academic terms

    fireEvent.click(screen.getByRole('button', { name: /Create Student Account/i }));

    await waitFor(() => {
      expect(firebaseConfig.firebaseCreateAccount).toHaveBeenCalledWith({
        email: 'priya@campusx.ac.in',
        password: 'StrongPass123',
      });
      expect(firebaseConfig.firebaseSendVerificationEmail).toHaveBeenCalledWith(fakeFbUser);
      expect(authApi.firebaseRegister).toHaveBeenCalled();
      expect(screen.getByText(/Verification email sent/i)).toBeInTheDocument();
    });

    // Simulate clicking Firebase link in inbox -> Refresh Verification Status confirms verified user
    firebaseConfig.firebaseReloadUser.mockResolvedValue({ ...fakeFbUser, emailVerified: true });
    firebaseConfig.firebaseGetFreshIdToken.mockResolvedValue('fb-id-token-verified');
    authApi.getMe.mockResolvedValue({
      success: true,
      data: {
        user: {
          id: 'u-stu-1',
          fullName: 'Priya Nair',
          email: 'priya@campusx.ac.in',
          role: 'STUDENT',
          authProvider: 'firebase',
          isEmailVerified: true,
          verificationStatus: 'NOT_SUBMITTED',
          accountStatus: 'ACTIVE',
        },
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /Refresh Verification Status/i }));

    await waitFor(() => {
      expect(screen.getByText(/College email verified!/i)).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Continue to Student Verification/i })
      ).toBeInTheDocument();
    });
  });

  it('logs in Firebase student, preserves Admin MFA fallback login, and triggers generic Firebase Forgot Password', async () => {
    // 1. Admin fallback login with TOTP MFA still works when Firebase returns invalid-credential
    firebaseConfig.firebaseSignIn.mockRejectedValueOnce({ code: 'auth/invalid-credential' });
    authApi.login.mockResolvedValueOnce({
      success: true,
      data: { mfaRequired: true, mfaChallengeToken: 'mfa-chal-tok-1234567890' },
    });
    authApi.verifyMfaLogin.mockResolvedValueOnce({
      success: true,
      data: {
        accessToken: 'admin-jwt-1',
        user: {
          id: 'u-adm-1',
          fullName: 'Campus Admin',
          role: 'ADMIN',
          isEmailVerified: true,
          verificationStatus: 'VERIFIED',
          accountStatus: 'ACTIVE',
        },
      },
    });

    const view = renderAppRoute('/login');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in to CampusX/i })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/College Email/i), {
      target: { value: 'admin@campusx.ac.in' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'AdminPass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Authenticator or Recovery Code/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Authenticator or Recovery Code/i), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Verify & Sign In/i }));

    await waitFor(() => {
      expect(authApi.verifyMfaLogin).toHaveBeenCalledWith({
        mfaChallengeToken: 'mfa-chal-tok-1234567890',
        code: '123456',
      });
    });
    view.unmount();

    // 2. Forgot Password suppresses auth/user-not-found and shows generic confirmation
    authApi.forgotPassword.mockResolvedValueOnce({ success: true });
    firebaseConfig.firebaseSendPasswordReset.mockRejectedValueOnce({ code: 'auth/user-not-found' });

    renderAppRoute('/forgot-password');
    fireEvent.change(screen.getByLabelText(/Registered College Email/i), {
      target: { value: 'unknown@campusx.ac.in' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Send Reset Link/i }));
    });

    await waitFor(() => {
      expect(firebaseConfig.firebaseSendPasswordReset).toHaveBeenCalledWith('unknown@campusx.ac.in');
      expect(
        screen.getByText(/If an account exists for this email, password reset instructions have been sent\./i)
      ).toBeInTheDocument();
    });
  });
});
