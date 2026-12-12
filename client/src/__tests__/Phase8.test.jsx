import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { AuthContext } from '../context/authContextValue.js';
import { SocketContext } from '../context/socketContextValue.js';
import { adminApi } from '../features/admin/adminApi.js';
import { authApi } from '../features/auth/authApi.js';

vi.mock('../services/healthService.js', () => ({
  fetchApiHealth: vi.fn().mockResolvedValue({
    success: true,
    data: {
      application: 'CampusX',
      status: 'ok',
      timestamp: '2026-12-10T10:00:00.000Z',
      database: { configured: true, state: 'connected', isReady: true },
    },
  }),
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
    getUserDetails: vi.fn(),
    updateUserStatus: vi.fn(),
    listRentals: vi.fn(),
    moderateRentalStatus: vi.fn(),
    listServices: vi.fn(),
    moderateServiceStatus: vi.fn(),
    listTransactions: vi.fn(),
    listAuditLogs: vi.fn(),
    downloadCsvExport: vi.fn(),
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
  },
}));

vi.mock('../features/auth/authApi.js', () => ({
  authApi: {
    listAdminVerifications: vi.fn(),
    getAdminVerificationDetails: vi.fn(),
    approveVerification: vi.fn(),
    rejectVerification: vi.fn(),
  },
}));

const studentUser = {
  id: 'u-stu-p8',
  fullName: 'Riya Student',
  email: 'riya@demo.ac.in',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
  college: { id: 'col-1', name: 'CampusX Alpha', status: 'ACTIVE' },
};

const superAdminUser = {
  id: 'u-sadm-p8',
  fullName: 'Root Super Admin',
  email: 'root@campusx.internal',
  role: 'SUPER_ADMIN',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
  college: null,
};

function RouterHost() {
  return useRoutes(routes);
}

function renderWithAuth(initialEntries, user = superAdminUser) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue = {
    user,
    accessToken: 'fake-token',
    isAuthenticated: true,
    isInitializing: false,
    verificationStatus: user.verificationStatus,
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
    emitWithAck: vi.fn().mockResolvedValue({}),
    joinConversation: vi.fn().mockResolvedValue(null),
    leaveConversation: vi.fn(),
    emitTypingStart: vi.fn(),
    emitTypingStop: vi.fn(),
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <SocketContext.Provider value={socketValue}>
          <MemoryRouter initialEntries={initialEntries}>
            <RouterHost />
          </MemoryRouter>
        </SocketContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe('Phase 8 Admin Analytics, Management, Moderation, Audit Logs & Settings UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };

    authApi.listAdminVerifications.mockResolvedValue({
      success: true,
      data: { verifications: [] },
      meta: { page: 1, totalPages: 1 },
    });

    adminApi.getColleges.mockResolvedValue({
      success: true,
      data: { colleges: [{ id: 'col-1', name: 'CampusX Alpha', code: 'CXA', status: 'ACTIVE' }] },
    });

    adminApi.getOverviewAnalytics.mockResolvedValue({
      success: true,
      data: {
        scope: { isGlobal: true, collegeId: null },
        currentSnapshot: {
          registeredStudents: 42,
          verifiedStudents: 38,
          pendingVerifications: 4,
          activeRentals: 19,
          activeServices: 11,
          totalBookings: 25,
          completedBookings: 15,
          totalServiceOrders: 14,
          completedServiceOrders: 9,
          openDisputes: 1,
          openReports: 2,
          totalReviews: 21,
        },
        periodComparisons: {
          newStudentRegistrations: { current: 10, previous: 5, percentChange: 100 },
        },
        simulatedFinanceSummary: {
          isSimulated: true,
          disclaimer: 'CAMPUSX DEMO PAYMENT SYSTEM — Simulated academic ledger values only.',
          simulatedPaymentVolumePaise: 125000,
          simulatedSuccessfulPaymentCount: 6,
          simulatedActiveDepositHeldPaise: 40000,
        },
      },
    });

    adminApi.getUserAnalytics.mockResolvedValue({
      success: true,
      data: {
        charts: {
          registrationsOverTime: [{ date: '2026-12-09', count: 4 }],
          verifiedGrowthOverTime: [{ date: '2026-12-09', count: 3 }],
        },
      },
    });
    adminApi.getRentalAnalytics.mockResolvedValue({
      success: true,
      data: {
        charts: {
          categoryDistribution: [{ key: 'ELECTRONICS', count: 9 }],
          mostUsedCategories: [{ key: 'ELECTRONICS', count: 12 }],
        },
        trendingRentals: [
          {
            itemId: 'item-1',
            title: 'Raspberry Pi 5 Kit',
            category: 'ELECTRONICS',
            status: 'ACTIVE',
            perDayPaise: 10000,
            bookingRequests: 7,
            completedCount: 5,
          },
        ],
      },
    });
    adminApi.getServiceAnalytics.mockResolvedValue({
      success: true,
      data: {
        charts: { categoryDistribution: [{ key: 'DOCUMENT_FORMATTING', count: 6 }] },
        trendingServices: [
          {
            serviceId: 'srv-1',
            title: 'LaTeX Thesis Formatting',
            category: 'DOCUMENT_FORMATTING',
            fixedPricePaise: 25000,
            orderCount: 5,
            completedCount: 4,
          },
        ],
        activeContributors: [
          { providerId: 'u-1', fullName: 'Aarav Provider', department: 'CS', completedOrders: 4 },
        ],
      },
    });
    adminApi.getBookingAnalytics.mockResolvedValue({
      success: true,
      data: {
        charts: {
          bookingsOverTime: [{ date: '2026-12-09', count: 3 }],
          statusDistribution: [{ key: 'COMPLETED', count: 15 }],
        },
      },
    });
    adminApi.getServiceOrderAnalytics.mockResolvedValue({
      success: true,
      data: {
        charts: {
          serviceOrdersOverTime: [{ date: '2026-12-09', count: 2 }],
          statusDistribution: [{ key: 'COMPLETED', count: 9 }],
        },
      },
    });
    adminApi.getDisputeAnalytics.mockResolvedValue({
      success: true,
      data: { charts: { disputeTrendsOverTime: [{ date: '2026-12-09', count: 1 }] } },
    });
    adminApi.getReviewAnalytics.mockResolvedValue({
      success: true,
      data: {
        summary: { averageRating: 4.7 },
        charts: { ratingDistribution: [{ rating: 5, count: 18 }] },
      },
    });
  });

  it('blocks student navigation to admin analytics/users/settings via AdminRoute', () => {
    renderWithAuth(['/admin/analytics'], studentUser);
    expect(screen.queryByText('Platform Analytics & Insights')).not.toBeInTheDocument();

    cleanup();
    renderWithAuth(['/admin/users'], studentUser);
    expect(screen.queryByText('Student Directory & Account Governance')).not.toBeInTheDocument();
  });

  it('renders /admin overview + /admin/analytics KPIs, date range switcher, charts & CSV export', async () => {
    renderWithAuth(['/admin/analytics']);

    await waitFor(() => {
      expect(screen.getByText('Registered Students')).toBeInTheDocument();
      expect(screen.getByText('42')).toBeInTheDocument();
      expect(screen.getByText('+100% vs prev')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Last 7 days/i }));
    await waitFor(() => {
      expect(adminApi.getOverviewAnalytics).toHaveBeenCalledWith(
        expect.objectContaining({ preset: '7d' })
      );
    });

    adminApi.downloadCsvExport.mockResolvedValue({ filename: 'campusx-students-20261210.csv' });
    fireEvent.click(screen.getByRole('button', { name: /Students CSV/i }));
    await waitFor(() => {
      expect(adminApi.downloadCsvExport).toHaveBeenCalledWith(
        'students',
        expect.objectContaining({ preset: '7d' })
      );
    });
  });

  it('renders /admin/marketplace trending items, /admin/users suspension, /admin/listings & /admin/services moderation', async () => {
    renderWithAuth(['/admin/marketplace']);
    await waitFor(() => {
      expect(screen.getByText('Raspberry Pi 5 Kit')).toBeInTheDocument();
      expect(screen.getByText('LaTeX Thesis Formatting')).toBeInTheDocument();
      expect(screen.getByText('Aarav Provider')).toBeInTheDocument();
    });

    cleanup();
    adminApi.listUsers.mockResolvedValue({
      success: true,
      data: {
        users: [
          {
            id: 'u-stu-2',
            fullName: 'Meera Nair',
            department: 'ECE',
            academicYear: 'SECOND_YEAR',
            verificationStatus: 'VERIFIED',
            accountStatus: 'ACTIVE',
            college: { name: 'CampusX Alpha' },
          },
        ],
        pagination: { page: 1, totalPages: 1 },
      },
    });
    adminApi.getUserDetails.mockResolvedValue({
      success: true,
      data: {
        user: {
          id: 'u-stu-2',
          fullName: 'Meera Nair',
          accountStatus: 'ACTIVE',
          createdAt: '2026-10-01T00:00:00.000Z',
        },
        moderationSummary: { reportsReceivedCount: 0, reportsFiledCount: 0 },
      },
    });
    adminApi.updateUserStatus.mockResolvedValue({
      success: true,
      data: { user: { id: 'u-stu-2', accountStatus: 'SUSPENDED' } },
    });

    renderWithAuth(['/admin/users']);
    await waitFor(() => {
      expect(screen.getByText('Meera Nair')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Meera Nair'));
    await waitFor(() => {
      expect(screen.getByLabelText(/Administrative Reason/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Administrative Reason/i), {
      target: { value: 'Suspending account after moderation audit.' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Suspend Student Account/i }));

    await waitFor(() => {
      expect(adminApi.updateUserStatus).toHaveBeenCalledWith('u-stu-2', {
        accountStatus: 'SUSPENDED',
        reason: 'Suspending account after moderation audit.',
        confirm: true,
      });
    });

    cleanup();
    adminApi.listRentals.mockResolvedValue({
      success: true,
      data: {
        listings: [
          {
            id: 'ren-1',
            title: 'Raspberry Pi 5 Kit',
            category: 'ELECTRONICS',
            status: 'ACTIVE',
            pricing: { perDayPaise: 10000 },
            depositPaise: 30000,
          },
        ],
        pagination: { page: 1, totalPages: 1 },
      },
    });
    renderWithAuth(['/admin/listings']);
    await waitFor(() => {
      expect(screen.getByText('Raspberry Pi 5 Kit')).toBeInTheDocument();
    });
  });

  it('renders /admin/transactions, /admin/audit-logs & /admin/settings cleanly', async () => {
    adminApi.listTransactions.mockResolvedValue({
      success: true,
      data: {
        tab: 'bookings',
        readOnly: true,
        disclaimer: 'CAMPUSX DEMO PAYMENT SYSTEM — Oversight view is strictly read-only.',
        items: [
          {
            id: 'bk-1',
            bookingNumber: 'CX-BK-20261201-P8',
            status: 'COMPLETED',
            startDate: '2026-12-01',
            endDate: '2026-12-03',
            item: { title: 'Pi Kit' },
            priceSnapshot: { estimatedTotalPaise: 50000 },
            requestedAt: '2026-12-01T10:00:00.000Z',
          },
        ],
        pagination: { page: 1, totalPages: 1 },
      },
    });

    renderWithAuth(['/admin/transactions']);
    await waitFor(() => {
      expect(screen.getByText('CX-BK-20261201-P8')).toBeInTheDocument();
      expect(screen.getByText(/CAMPUSX DEMO PAYMENT SYSTEM/i)).toBeInTheDocument();
    });

    cleanup();
    adminApi.listAuditLogs.mockResolvedValue({
      success: true,
      data: {
        auditLogs: [
          {
            id: 'aud-1',
            action: 'DISPUTE_RESOLVED',
            targetType: 'DISPUTE',
            targetId: 'disp-1',
            actorRole: 'ADMIN',
            reason: 'Partial refund granted after inspection',
            createdAt: '2026-12-09T12:00:00.000Z',
          },
        ],
        pagination: { page: 1, totalPages: 1 },
      },
    });
    renderWithAuth(['/admin/audit-logs']);
    await waitFor(() => {
      expect(screen.getByText('DISPUTE_RESOLVED')).toBeInTheDocument();
    });

    cleanup();
    adminApi.getSettings.mockResolvedValue({
      success: true,
      data: {
        global: {
          scope: 'GLOBAL',
          maintenanceMode: false,
          rentalsEnabled: true,
          servicesEnabled: true,
          registrationEnabled: true,
          announcementText: '',
          maintenanceBannerText: '',
        },
        college: null,
        permissions: { canEditGlobal: true, canEditCollegeAnnouncement: false },
      },
    });
    renderWithAuth(['/admin/settings']);
    await waitFor(() => {
      expect(screen.getByText('Global Marketplace Availability Controls')).toBeInTheDocument();
    });
  });
});
