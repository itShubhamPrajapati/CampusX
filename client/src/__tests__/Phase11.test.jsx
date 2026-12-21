import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { ErrorBoundary } from '../components/common/ErrorBoundary.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AuthContext } from '../context/authContextValue.js';
import { SocketContext } from '../context/socketContextValue.js';
import { useAuth } from '../hooks/useAuth.js';
import { adminApi } from '../features/admin/adminApi.js';
import { authApi } from '../features/auth/authApi.js';
import { chatApi } from '../features/chat/chatApi.js';
import { notificationApi } from '../features/notifications/notificationApi.js';
import { NotificationBell } from '../features/notifications/NotificationBell.jsx';
import { reportApi } from '../features/reports/reportApi.js';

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
    refresh: vi.fn().mockRejectedValue(new Error('No session')),
    login: vi.fn(),
    logout: vi.fn().mockResolvedValue({ success: true }),
    listAdminVerifications: vi.fn(),
    getAdminVerificationDetails: vi.fn(),
    approveVerification: vi.fn(),
    rejectVerification: vi.fn(),
  },
}));

vi.mock('../features/chat/chatApi.js', () => ({
  chatApi: {
    listConversations: vi.fn(),
    getConversation: vi.fn(),
    listMessages: vi.fn(),
    sendMessage: vi.fn(),
    markRead: vi.fn().mockResolvedValue({ success: true }),
  },
}));

vi.mock('../features/notifications/notificationApi.js', () => ({
  notificationApi: {
    list: vi.fn(),
    getUnreadCount: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
  },
}));

vi.mock('../features/reports/reportApi.js', () => ({
  reportApi: {
    adminListReports: vi.fn(),
    adminGetReport: vi.fn(),
    adminUpdateStatus: vi.fn(),
    adminSetReviewVisibility: vi.fn(),
  },
}));

const superAdminUser = {
  id: 'u-sadm-p11',
  fullName: 'Root Super Admin',
  email: 'root@campusx.internal',
  role: 'SUPER_ADMIN',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
  college: null,
};

const studentUser = {
  id: 'u-stu-p11',
  fullName: 'Riya Verified',
  email: 'riya@alpha.ac.in',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
  college: { id: 'col-1', name: 'Alpha Tech', status: 'ACTIVE' },
};

function RouterHost() {
  return useRoutes(routes);
}

function renderRoute(initialEntries, user = superAdminUser, customQueryClient = null) {
  const queryClient =
    customQueryClient ||
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

  const authValue = {
    user,
    accessToken: 'fake-token',
    isAuthenticated: Boolean(user),
    isInitializing: false,
    verificationStatus: user?.verificationStatus || null,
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

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <SocketContext.Provider value={socketValue}>
            <MemoryRouter initialEntries={initialEntries}>
              <RouterHost />
            </MemoryRouter>
          </SocketContext.Provider>
        </AuthContext.Provider>
      </QueryClientProvider>
    ),
  };
}

describe('Phase 11 Product Refinement, Admin Fixes, Security Hardening & Responsive UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };

    adminApi.getColleges.mockResolvedValue({
      success: true,
      data: {
        colleges: [
          { id: 'col-1', name: 'Alpha Tech', code: 'ALP', status: 'ACTIVE' },
          { id: 'col-2', name: 'Beta Arts', code: 'BET', status: 'ACTIVE' },
        ],
      },
    });
    adminApi.getOverviewAnalytics.mockResolvedValue({
      success: true,
      data: {
        currentSnapshot: {
          registeredStudents: 12,
          verifiedStudents: 10,
          pendingVerifications: 2,
          activeRentals: 5,
          activeServices: 3,
          totalBookings: 8,
          completedBookings: 6,
          totalServiceOrders: 4,
          completedServiceOrders: 3,
          openDisputes: 0,
          openReports: 1,
          totalReviews: 9,
        },
        periodComparisons: {},
        simulatedFinanceSummary: {
          disclaimer: 'CAMPUSX DEMO PAYMENT SYSTEM — Simulated academic ledger values only.',
          simulatedPaymentVolumePaise: 50000,
          simulatedSuccessfulPaymentCount: 2,
        },
      },
    });
  });

  it('ErrorBoundary catches runtime crashes and renders recovery fallback UI cleanly', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function BrokenWidget() {
      throw new Error('Boom during render');
    }

    render(
      <ErrorBoundary>
        <BrokenWidget />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/Something went wrong/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reload Page/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Return Home/i })).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('AuthProvider invokes onSessionReset on logout and new login so cached queries cannot leak across sessions', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['my-private-bookings'], { secret: true });
    const spyClear = vi.spyOn(queryClient, 'clear');

    authApi.login.mockResolvedValue({
      success: true,
      data: { accessToken: 'tok-1', user: studentUser },
    });

    function AuthTrigger() {
      const { login, logout, user } = useAuth();
      return (
        <div>
          <span>{user ? user.fullName : 'anon'}</span>
          <button
            type="button"
            onClick={() => login({ email: 'riya@alpha.ac.in', password: 'StrongPassword123' })}
          >
            DoLogin
          </button>
          <button type="button" onClick={() => logout()}>
            DoLogout
          </button>
        </div>
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider onSessionReset={() => queryClient.clear()}>
          <AuthTrigger />
        </AuthProvider>
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByText('anon')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'DoLogin' }));
    await waitFor(() => expect(screen.getByText('Riya Verified')).toBeInTheDocument());
    expect(spyClear).toHaveBeenCalled();
    expect(queryClient.getQueryData(['my-private-bookings'])).toBeUndefined();

    queryClient.setQueryData(['next-secret'], { sensitive: 123 });
    fireEvent.click(screen.getByRole('button', { name: 'DoLogout' }));
    await waitFor(() => expect(screen.getByText('anon')).toBeInTheDocument());
    expect(queryClient.getQueryData(['next-secret'])).toBeUndefined();
  });

  it('AdminDashboard invalidates overview & directory caches on approval and paginates queue', async () => {
    authApi.listAdminVerifications.mockResolvedValue({
      success: true,
      data: {
        verifications: [
          {
            id: 'stu-pend-1',
            fullName: 'Karan Pending',
            email: 'karan@alpha.ac.in',
            studentId: 'ALP-007',
            department: 'ECE',
            academicYear: 'FIRST_YEAR',
            verificationStatus: 'PENDING_VERIFICATION',
            college: { name: 'Alpha Tech' },
            submittedAt: '2026-12-09T10:00:00.000Z',
          },
        ],
      },
      meta: { page: 1, totalPages: 2 },
    });
    authApi.approveVerification.mockResolvedValue({ success: true });

    const { queryClient } = renderRoute(['/admin']);
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    expect(await screen.findByText('Karan Pending')).toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 2/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    await waitFor(() => {
      expect(authApi.listAdminVerifications).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'PENDING_VERIFICATION', page: 2 })
      );
    });

    const approveBtn = await screen.findByRole('button', { name: /Approve/i }, { timeout: 4000 });
    fireEvent.click(approveBtn);
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['admin-analytics-overview'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['admin-users'] });
    });
  });

  it('AdminUsers filters by department, academicYear & SUPER_ADMIN college and resets filters cleanly', async () => {
    adminApi.listUsers.mockResolvedValue({
      success: true,
      data: { users: [], pagination: { page: 1, totalPages: 1 } },
    });

    renderRoute(['/admin/users'], superAdminUser);

    const deptInput = await screen.findByLabelText(/Department filter/i);
    fireEvent.change(deptInput, { target: { value: 'CSE' } });
    fireEvent.change(screen.getByLabelText(/Academic year filter/i), {
      target: { value: 'THIRD_YEAR' },
    });
    fireEvent.change(screen.getByLabelText(/Filter by college/i), {
      target: { value: 'col-2' },
    });

    await waitFor(() => {
      expect(adminApi.listUsers).toHaveBeenCalledWith(
        expect.objectContaining({
          department: 'CSE',
          academicYear: 'THIRD_YEAR',
          collegeId: 'col-2',
        })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Reset Filters/i }));
    await waitFor(() => {
      expect(adminApi.listUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ academicYear: 'ALL', verificationStatus: 'ALL' })
      );
    });
  });

  it('AdminListings restores PAUSED items to ACTIVE & AdminServices requires modal confirmation to ARCHIVE', async () => {
    adminApi.listRentals.mockResolvedValue({
      success: true,
      data: {
        listings: [
          {
            id: 'ren-paused-1',
            title: 'Sony Tripod',
            category: 'PHOTOGRAPHY',
            status: 'PAUSED',
            pricing: { perDayPaise: 12000 },
            depositPaise: 25000,
          },
        ],
        pagination: { page: 1, totalPages: 1 },
      },
    });
    adminApi.moderateRentalStatus.mockResolvedValue({ success: true });

    renderRoute(['/admin/listings'], superAdminUser);
    fireEvent.click(await screen.findByRole('button', { name: /Moderate Status/i }));
    fireEvent.change(screen.getByLabelText(/Listing moderation reason/i), {
      target: { value: 'Verified safety photos updated; restoring listing.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Restore Active/i }));

    await waitFor(() => {
      expect(adminApi.moderateRentalStatus).toHaveBeenCalledWith('ren-paused-1', {
        status: 'ACTIVE',
        reason: 'Verified safety photos updated; restoring listing.',
      });
    });

    cleanup();

    adminApi.listServices.mockResolvedValue({
      success: true,
      data: {
        services: [
          {
            id: 'srv-act-1',
            title: 'CAD Diagram Cleanup',
            category: 'DESIGNING',
            status: 'ACTIVE',
            pricing: { fixedPricePaise: 20000 },
            deliveryDays: 2,
          },
        ],
        pagination: { page: 1, totalPages: 1 },
      },
    });
    adminApi.moderateServiceStatus.mockResolvedValue({ success: true });

    renderRoute(['/admin/services'], superAdminUser);
    fireEvent.click(await screen.findByRole('button', { name: /Moderate Status/i }));
    fireEvent.change(screen.getByLabelText(/Service moderation reason/i), {
      target: { value: 'Violates campus policy after manual review.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Archive Service/i }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Confirm Permanent Archive/i)).toBeInTheDocument();
    expect(adminApi.moderateServiceStatus).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Confirm Archive/i }));
    await waitFor(() => {
      expect(adminApi.moderateServiceStatus).toHaveBeenCalledWith('srv-act-1', {
        status: 'ARCHIVED',
        reason: 'Violates campus policy after manual review.',
      });
    });
  });

  it('AdminTransactions uses tab-specific dropdown + detail inspector & AdminSettings supports SUPER_ADMIN campus picker', async () => {
    adminApi.listTransactions.mockResolvedValue({
      success: true,
      data: {
        tab: 'depositHolds',
        disclaimer: 'CAMPUSX DEMO DEPOSIT LEDGER — Virtual simulated security deposit holds only.',
        items: [
          {
            id: 'hold-1',
            status: 'HELD',
            heldAmountPaise: 50000,
            refundedAmountPaise: 0,
            forfeitedAmountPaise: 0,
            booking: { bookingNumber: 'CX-BK-20261211-HOLD' },
            renter: { fullName: 'Aarav Renter' },
            owner: { fullName: 'Neha Owner' },
          },
        ],
        pagination: { page: 1, totalPages: 1 },
      },
    });

    renderRoute(['/admin/transactions'], superAdminUser);
    fireEvent.click(await screen.findByRole('button', { name: /Virtual Deposit Holds/i }));

    const statusSelect = await screen.findByLabelText(/Status filter/i);
    expect(statusSelect.tagName).toBe('SELECT');
    expect(screen.getByRole('option', { name: 'HELD' })).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: /Inspect/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Oversight Record Detail/i)).toBeInTheDocument();

    cleanup();

    adminApi.getSettings.mockResolvedValue({
      success: true,
      data: {
        global: { maintenanceMode: false, rentalsEnabled: true, servicesEnabled: true, registrationEnabled: true },
        college: { collegeId: 'col-2', announcementText: 'Beta library notice', maintenanceBannerText: '' },
        permissions: { canEditGlobal: true, canEditCollegeAnnouncement: true },
      },
    });

    renderRoute(['/admin/settings'], superAdminUser);
    const campusSelect = await screen.findByLabelText(/Filter by college/i);
    fireEvent.change(campusSelect, { target: { value: 'col-2' } });
    await waitFor(() => {
      expect(adminApi.getSettings).toHaveBeenCalledWith({ collegeId: 'col-2' });
    });
  });

  it('AdminAnalytics renders Service Category & Dispute Status charts, and AdminModeration paginates cleanly', async () => {
    adminApi.getUserAnalytics.mockResolvedValue({ success: true, data: { charts: {} } });
    adminApi.getRentalAnalytics.mockResolvedValue({ success: true, data: { charts: {} } });
    adminApi.getServiceAnalytics.mockResolvedValue({
      success: true,
      data: { charts: { categoryDistribution: [{ key: 'DESIGNING', count: 4 }] } },
    });
    adminApi.getBookingAnalytics.mockResolvedValue({ success: true, data: { charts: {} } });
    adminApi.getServiceOrderAnalytics.mockResolvedValue({ success: true, data: { charts: {} } });
    adminApi.getDisputeAnalytics.mockResolvedValue({
      success: true,
      data: { charts: { statusDistribution: [{ key: 'OPEN', count: 2 }] } },
    });
    adminApi.getReviewAnalytics.mockResolvedValue({ success: true, data: { summary: {}, charts: {} } });

    renderRoute(['/admin/analytics'], superAdminUser);
    expect(await screen.findByText('Service Category Distribution')).toBeInTheDocument();
    expect(screen.getByText('Dispute Status Distribution')).toBeInTheDocument();

    cleanup();

    reportApi.adminListReports.mockResolvedValue({
      success: true,
      data: {
        reports: [
          {
            id: 'rep-1',
            targetType: 'REVIEW',
            status: 'OPEN',
            reason: 'HARASSMENT',
            description: 'Report details',
            createdAt: '2026-12-09T10:00:00.000Z',
          },
        ],
        pagination: { page: 1, totalPages: 3 },
      },
    });

    renderRoute(['/admin/moderation'], superAdminUser);
    expect(await screen.findByText(/Page 1 of 3/i, {}, { timeout: 4000 })).toBeInTheDocument();
  });

  it('removes dev diagnostic wording on Home, uses 320px-safe NotificationBell width, and toggles mobile chat view', async () => {
    renderRoute(['/'], null);
    expect(screen.getByText(/QR Handover & Campus Review/i)).toBeInTheDocument();
    expect(screen.getByText(/Auditable Deposit Ledger/i)).toBeInTheDocument();
    expect(screen.queryByText(/Live check against/i)).not.toBeInTheDocument();

    cleanup();

    notificationApi.getUnreadCount.mockResolvedValue({ data: { unreadCount: 1 } });
    notificationApi.list.mockResolvedValue({ data: { notifications: [] } });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <NotificationBell />
        </MemoryRouter>
      </QueryClientProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /Open notifications/i }));
    const popoverText = await screen.findByText(/1 unread update/i);
    const popoverContainer = popoverText.closest('div.absolute');
    expect(popoverContainer.className).toContain('w-[min(22rem,calc(100vw-2rem))]');

    cleanup();

    chatApi.listConversations.mockResolvedValue({
      data: {
        conversations: [
          {
            id: 'conv-1',
            contextType: 'BOOKING',
            bookingId: 'bk-1',
            otherParticipant: { id: 'u2', fullName: 'Neha Peer' },
            unreadCount: 0,
            lastMessage: 'Hello',
          },
        ],
      },
    });
    chatApi.getConversation.mockResolvedValue({
      data: {
        conversation: {
          id: 'conv-1',
          contextType: 'BOOKING',
          bookingId: 'bk-1',
          otherParticipant: { id: 'u2', fullName: 'Neha Peer' },
        },
      },
    });
    chatApi.listMessages.mockResolvedValue({ data: { messages: [] } });

    renderRoute(['/dashboard/messages/conv-1'], studentUser);
    expect(await screen.findByRole('button', { name: /Back to Inbox/i })).toBeInTheDocument();
  });
});
