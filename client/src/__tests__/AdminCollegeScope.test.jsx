import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { AuthContext } from '../context/authContextValue.js';
import { SocketContext } from '../context/socketContextValue.js';
import { adminApi } from '../features/admin/adminApi.js';
import { authApi } from '../features/auth/authApi.js';
import { disputeApi } from '../features/disputes/disputeApi.js';
import { reportApi } from '../features/reports/reportApi.js';

vi.mock('../services/healthService.js', () => ({
  fetchApiHealth: vi.fn().mockResolvedValue({ success: true, data: { status: 'ok', database: { isReady: true } } }),
  fetchApiReadiness: vi.fn().mockResolvedValue({ ready: true, statusCode: 200, payload: {} }),
}));

vi.mock('../features/admin/adminApi.js', () => ({
  adminApi: {
    getColleges: vi.fn(),
    getOverviewAnalytics: vi.fn(),
    getUserAnalytics: vi.fn(),
    getRentalAnalytics: vi.fn(),
    getServiceAnalytics: vi.fn(),
    getBookingAnalytics: vi.fn(),
    getServiceOrderAnalytics: vi.fn(),
    getDisputeAnalytics: vi.fn(),
    getReviewAnalytics: vi.fn(),
    listUsers: vi.fn(),
    listRentals: vi.fn(),
    listServices: vi.fn(),
    listTransactions: vi.fn(),
    listAuditLogs: vi.fn(),
    getSettings: vi.fn(),
  },
}));

vi.mock('../features/auth/authApi.js', () => ({
  authApi: {
    listAdminVerifications: vi.fn(),
  },
}));

vi.mock('../features/disputes/disputeApi.js', () => ({
  disputeApi: {
    adminListDisputes: vi.fn(),
  },
}));

vi.mock('../features/reports/reportApi.js', () => ({
  reportApi: {
    adminListReports: vi.fn(),
  },
}));

const SCOPE_ERROR = {
  status: 403,
  code: 'ADMIN_COLLEGE_SCOPE_REQUIRED',
  message: 'Administrator account is missing an assigned college scope.',
};

const unscopedAdmin = {
  id: 'adm-noscope',
  fullName: 'Unscoped Admin',
  email: 'admin@alpha.ac.in',
  role: 'ADMIN',
  collegeId: null,
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
};

function RouterHost() {
  return useRoutes(routes);
}

function renderWithAppQueryRules(initialEntry, user = unscopedAdmin) {
  // Mirrors production App.jsx retry config: fail fast on 4xx instead of retrying 3 times
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => {
          if (error?.status >= 400 && error?.status < 500) {
            return false;
          }
          return failureCount < 2;
        },
      },
    },
  });

  const authValue = {
    user,
    accessToken: 'fake-token',
    isAuthenticated: true,
    isInitializing: false,
    verificationStatus: 'VERIFIED',
    login: vi.fn(),
    register: vi.fn(),
    verifyEmail: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    refreshAccessToken: vi.fn(),
    updateUserState: vi.fn(),
    clearSession: vi.fn(),
  };

  const socketValue = {
    socket: null,
    isConnected: false,
    connectionState: 'disconnected',
    emitWithAck: vi.fn(),
    joinConversation: vi.fn(),
    leaveConversation: vi.fn(),
    emitTypingStart: vi.fn(),
    emitTypingStop: vi.fn(),
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <SocketContext.Provider value={socketValue}>
          <MemoryRouter initialEntries={[initialEntry]}>
            <RouterHost />
          </MemoryRouter>
        </SocketContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe('Admin Frontend 403 & Missing College Scope Error Handling (No Infinite Loading)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminApi.getOverviewAnalytics.mockRejectedValue(SCOPE_ERROR);
    adminApi.getUserAnalytics.mockRejectedValue(SCOPE_ERROR);
    adminApi.getRentalAnalytics.mockRejectedValue(SCOPE_ERROR);
    adminApi.getServiceAnalytics.mockRejectedValue(SCOPE_ERROR);
    adminApi.getBookingAnalytics.mockRejectedValue(SCOPE_ERROR);
    adminApi.getServiceOrderAnalytics.mockRejectedValue(SCOPE_ERROR);
    adminApi.getDisputeAnalytics.mockRejectedValue(SCOPE_ERROR);
    adminApi.getReviewAnalytics.mockRejectedValue(SCOPE_ERROR);
    adminApi.listUsers.mockRejectedValue(SCOPE_ERROR);
    adminApi.listRentals.mockRejectedValue(SCOPE_ERROR);
    adminApi.listServices.mockRejectedValue(SCOPE_ERROR);
    adminApi.listTransactions.mockRejectedValue(SCOPE_ERROR);
    adminApi.listAuditLogs.mockRejectedValue(SCOPE_ERROR);
    adminApi.getSettings.mockRejectedValue(SCOPE_ERROR);
    authApi.listAdminVerifications.mockRejectedValue(SCOPE_ERROR);
    disputeApi.adminListDisputes.mockRejectedValue(SCOPE_ERROR);
    reportApi.adminListReports.mockRejectedValue(SCOPE_ERROR);
  });

  it('shows AdminLayout scope banner and renders immediate error state with Retry across /admin routes on 403', async () => {
    const cases = [
      { path: '/admin', heading: 'Could Not Load Admin Metrics' },
      { path: '/admin/analytics', heading: 'Could Not Load Analytics' },
      { path: '/admin/marketplace', heading: 'Could Not Load Marketplace Analytics' },
      { path: '/admin/users', heading: 'Could Not Load Students' },
      { path: '/admin/listings', heading: 'Could Not Load Rental Listings' },
      { path: '/admin/services', heading: 'Could Not Load Services' },
      { path: '/admin/transactions', heading: 'Could Not Load Oversight Records' },
      { path: '/admin/disputes', heading: 'Could Not Load Disputes' },
      { path: '/admin/moderation', heading: 'Could Not Load Reports' },
      { path: '/admin/audit-logs', heading: 'Could Not Load Audit Logs' },
      { path: '/admin/settings', heading: 'Could Not Load Settings' },
    ];

    for (const testCase of cases) {
      renderWithAppQueryRules(testCase.path);

      expect(await screen.findByText(/Missing College Scope:/i)).toBeInTheDocument();
      expect(await screen.findByText(testCase.heading)).toBeInTheDocument();
      const scopeMessages = await screen.findAllByText(
        /Administrator account is missing an assigned college scope\./i
      );
      expect(scopeMessages.length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByRole('button', { name: /Retry/i }).length).toBeGreaterThanOrEqual(1);

      cleanup();
    }
  });
});
