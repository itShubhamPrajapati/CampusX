import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { AuthContext } from '../context/authContextValue.js';

vi.mock('../services/healthService.js', () => ({
  fetchApiHealth: vi.fn().mockResolvedValue({
    success: true,
    message: 'CampusX API is operational',
    data: {
      application: 'CampusX',
      tagline: 'Rent. Share. Earn. Connect.',
      status: 'ok',
      timestamp: '2026-12-05T05:00:00.000Z',
      database: {
        configured: true,
        state: 'connected',
        isReady: true,
        message: 'MongoDB connection is active.',
      },
    },
    meta: null,
  }),
  fetchApiReadiness: vi.fn().mockResolvedValue({
    ready: true,
    statusCode: 200,
    payload: {
      success: true,
      message: 'CampusX API is ready to accept traffic',
    },
  }),
}));

vi.mock('../features/auth/authApi.js', () => ({
  authApi: {
    getPublicColleges: vi.fn().mockResolvedValue({
      success: true,
      data: { colleges: [], allowManualCollegeVerification: true },
    }),
    getVerificationStatus: vi.fn().mockResolvedValue({
      success: true,
      data: {
        verificationStatus: 'PENDING_VERIFICATION',
        isEmailVerified: true,
        accountStatus: 'ACTIVE',
        studentId: 'DEMO-CS-001',
        department: 'Computer Science',
        academicYear: 'SECOND_YEAR',
        submittedAt: '2026-12-05T05:00:00.000Z',
        instructions: 'Your student details have been submitted and are awaiting administrator review.',
      },
    }),
    listAdminVerifications: vi.fn().mockResolvedValue({
      success: true,
      data: { verifications: [] },
      meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
    }),
  },
}));

function buildAuthContextValue(overrides = {}) {
  return {
    user: null,
    accessToken: null,
    isAuthenticated: false,
    isInitializing: false,
    verificationStatus: null,
    login: vi.fn(),
    register: vi.fn(),
    verifyEmail: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    refreshAccessToken: vi.fn(),
    updateUserState: vi.fn(),
    clearSession: vi.fn(),
    ...overrides,
  };
}

function TestRoutesHost() {
  return useRoutes(routes);
}

function renderWithAuth(initialEntry, authOverrides = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue = buildAuthContextValue(authOverrides);

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <TestRoutesHost />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe('CampusX Phase 2 Routing, Auth Screens & Access Control', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders public Home, Rentals, Services, Auth pages, and 404 NotFound', () => {
    renderWithAuth('/');
    expect(
      screen.getByRole('heading', { name: /Campus\s*X — Rent\. Buy\. Sell\. Share\. Earn\. Connect\./i })
    ).toBeInTheDocument();

    renderWithAuth('/login');
    expect(screen.getByRole('heading', { name: /Sign in to CampusX/i })).toBeInTheDocument();

    renderWithAuth('/register');
    expect(screen.getByRole('heading', { name: /Create Your CampusX Account/i })).toBeInTheDocument();

    renderWithAuth('/verify-email');
    expect(screen.getByRole('heading', { name: /Verify Your College Email/i })).toBeInTheDocument();

    renderWithAuth('/forgot-password');
    expect(screen.getByRole('heading', { name: /Forgot Password/i })).toBeInTheDocument();

    renderWithAuth('/reset-password?token=12345678901234567890');
    expect(screen.getByRole('heading', { name: /Reset Your Password/i })).toBeInTheDocument();

    renderWithAuth('/does-not-exist');
    expect(screen.getByRole('heading', { name: /Page Not Found/i })).toBeInTheDocument();
  });

  it('redirects guests away from protected /dashboard and /admin routes to /login', async () => {
    renderWithAuth('/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in to CampusX/i })).toBeInTheDocument();
    });

    cleanup();
    renderWithAuth('/admin');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in to CampusX/i })).toBeInTheDocument();
    });
  });

  it('redirects pending student away from /dashboard to /verification-pending', async () => {
    renderWithAuth('/dashboard', {
      isAuthenticated: true,
      accessToken: 'mock-access-token',
      user: {
        id: 'u1',
        fullName: 'Pending Student',
        email: 'pending@college.ac.in',
        role: 'STUDENT',
        isEmailVerified: true,
        verificationStatus: 'PENDING_VERIFICATION',
        accountStatus: 'ACTIVE',
      },
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Student Verification Status/i })).toBeInTheDocument();
    });
  });

  it('allows verified student on /dashboard and blocks them from /admin', async () => {
    const verifiedAuth = {
      isAuthenticated: true,
      accessToken: 'mock-access-token',
      user: {
        id: 'u2',
        fullName: 'Verified Student',
        email: 'verified@college.ac.in',
        role: 'STUDENT',
        studentId: 'DEMO-CS-001',
        department: 'Computer Science',
        academicYear: 'SECOND_YEAR',
        isEmailVerified: true,
        verificationStatus: 'VERIFIED',
        accountStatus: 'ACTIVE',
      },
    };

    renderWithAuth('/dashboard', verifiedAuth);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Welcome to Your Student Workspace/i })
      ).toBeInTheDocument();
    });

    cleanup();
    renderWithAuth('/admin', verifiedAuth);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Welcome to Your Student Workspace/i })
      ).toBeInTheDocument();
    });
  });

  it('allows ADMIN user on /admin console', async () => {
    renderWithAuth('/admin', {
      isAuthenticated: true,
      accessToken: 'mock-admin-token',
      user: {
        id: 'a1',
        fullName: 'Campus Admin',
        email: 'admin@college.ac.in',
        role: 'ADMIN',
        isEmailVerified: true,
        verificationStatus: 'VERIFIED',
        accountStatus: 'ACTIVE',
      },
    });

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /CampusX Moderation & Governance/i })
      ).toBeInTheDocument();
    });
  });
});
