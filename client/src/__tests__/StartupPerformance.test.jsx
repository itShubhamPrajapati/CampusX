import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiHealthBadge } from '../components/common/ApiHealthBadge.jsx';
import { BackendStatusBanner } from '../components/common/BackendStatusBanner.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { BackendReadinessProvider } from '../context/BackendReadinessContext.jsx';
import { SocketContext } from '../context/socketContextValue.js';
import { authApi } from '../features/auth/authApi.js';
import { depositApi } from '../features/deposits/depositApi.js';
import { useDepositByBookingQuery } from '../features/deposits/depositHooks.js';
import { notificationApi } from '../features/notifications/notificationApi.js';
import { useUnreadNotificationsCountQuery } from '../features/notifications/notificationHooks.js';
import { useMemo } from 'react';
import { paymentApi } from '../features/payments/paymentApi.js';
import {
  createCheckoutPaymentsRefetchInterval,
  useMyPaymentsQuery,
} from '../features/payments/paymentHooks.js';
import { useApiHealth, useApiReadiness } from '../hooks/useApiHealth.js';
import { useAuth } from '../hooks/useAuth.js';
import { useBackendReadiness } from '../hooks/useBackendReadiness.js';
import { Login } from '../pages/Login.jsx';
import { API_BASE_URL, api } from '../services/api.js';
import { fetchApiHealth, fetchApiReadiness } from '../services/healthService.js';

vi.mock('../services/healthService.js', () => ({
  fetchApiHealth: vi.fn(),
  fetchApiReadiness: vi.fn(),
}));

vi.mock('../features/auth/authApi.js', () => ({
  authApi: {
    refresh: vi.fn(),
    login: vi.fn(),
    verifyMfaLogin: vi.fn(),
    register: vi.fn(),
    verifyEmail: vi.fn(),
    getMe: vi.fn(),
    logout: vi.fn(),
  },
}));

vi.mock('../features/notifications/notificationApi.js', () => ({
  notificationApi: {
    list: vi.fn(),
    getUnreadCount: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    deleteNotification: vi.fn(),
  },
}));

vi.mock('../features/payments/paymentApi.js', () => ({
  paymentApi: {
    listMyPayments: vi.fn(),
    getPaymentById: vi.fn(),
    listPaymentRefunds: vi.fn(),
  },
}));

vi.mock('../features/deposits/depositApi.js', () => ({
  depositApi: {
    listMyDeposits: vi.fn(),
    getDepositByBooking: vi.fn(),
    getDepositLedgerByBooking: vi.fn(),
  },
}));

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
}

function MultiConsumerProbe() {
  const readiness = useBackendReadiness();
  const healthHook = useApiHealth();
  const readyHook = useApiReadiness();

  return (
    <div>
      <span data-testid="readiness-status">{readiness.status}</span>
      <span data-testid="health-ready">{String(Boolean(healthHook.data?.data?.database?.isReady))}</span>
      <span data-testid="ready-flag">{String(Boolean(readyHook.data?.ready))}</span>
      <ApiHealthBadge />
      <BackendStatusBanner />
    </div>
  );
}

function AuthStatusProbe() {
  const auth = useAuth();
  const readiness = useBackendReadiness();
  return (
    <div>
      <span data-testid="auth-init">{String(auth.isInitializing)}</span>
      <span data-testid="auth-authed">{String(auth.isAuthenticated)}</span>
      <span data-testid="readiness">{readiness.status}</span>
    </div>
  );
}

function NotificationProbe() {
  const query = useUnreadNotificationsCountQuery();
  return <span data-testid="unread-count">{query.data?.data?.unreadCount ?? 'loading'}</span>;
}

function PaymentDepositProbe({ bookingId, socketDisconnected = false, maxPolls = 8 }) {
  const refetchInterval = useMemo(
    () => (socketDisconnected ? createCheckoutPaymentsRefetchInterval({ maxPolls }) : false),
    [socketDisconnected, maxPolls]
  );
  const paymentsQuery = useMyPaymentsQuery(
    { bookingId },
    {
      enabled: Boolean(bookingId),
      refetchInterval,
    }
  );
  const depositQuery = useDepositByBookingQuery(bookingId);
  const paymentStatus = paymentsQuery.data?.data?.[0]?.status || 'none';
  const depositStatus = depositQuery.data?.data?.depositHold?.status || 'none';
  return (
    <div>
      <span data-testid="payment-status">{paymentStatus}</span>
      <span data-testid="deposit-status">{depositStatus}</span>
    </div>
  );
}

describe('CampusX Cold Start Readiness, Request Deduplication & Login Wake UX', () => {
  let visibilityState = 'visible';

  beforeEach(() => {
    vi.clearAllMocks();
    visibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('executes one single-flight startup readiness request shared across multiple consumers with no overlap', async () => {
    let resolveProbe;
    fetchApiReadiness.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveProbe = resolve;
        })
    );

    const qc = makeQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <BackendReadinessProvider>
          <MultiConsumerProbe />
        </BackendReadinessProvider>
      </QueryClientProvider>
    );

    expect(fetchApiReadiness).toHaveBeenCalledTimes(1);
    expect(fetchApiHealth).not.toHaveBeenCalled();
    expect(screen.getByTestId('readiness-status')).toHaveTextContent('checking');

    await act(async () => {
      resolveProbe({
        ready: true,
        statusCode: 200,
        payload: { success: true, data: { database: { state: 'connected', isReady: true } } },
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('readiness-status')).toHaveTextContent('ready');
      expect(screen.getByTestId('health-ready')).toHaveTextContent('true');
      expect(screen.getByTestId('ready-flag')).toHaveTextContent('true');
    });
    expect(fetchApiReadiness).toHaveBeenCalledTimes(1);
    expect(fetchApiHealth).not.toHaveBeenCalled();
  });

  it('retries cold 503 with bounded backoff honoring Retry-After, pauses when tab hidden, and recovers on visible', async () => {
    vi.useFakeTimers();

    fetchApiReadiness
      .mockResolvedValueOnce({
        ready: false,
        statusCode: 503,
        retryAfterSeconds: 2,
        payload: { code: 'DATABASE_UNAVAILABLE' },
      })
      .mockResolvedValueOnce({
        ready: true,
        statusCode: 200,
        payload: { success: true, data: { database: { state: 'connected', isReady: true } } },
      });

    const qc = makeQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <BackendReadinessProvider backoffStepsMs={[1000, 2000]} maxWaitMs={20000} fallbackIntervalMs={90000}>
          <MultiConsumerProbe />
        </BackendReadinessProvider>
      </QueryClientProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('waking');
    expect(screen.getByText(/Waking up CampusX backend services/i)).toBeInTheDocument();

    // Hide browser tab before retry timer fires -> timer must pause
    visibilityState = 'hidden';
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      vi.advanceTimersByTime(5000);
    });
    expect(fetchApiReadiness).toHaveBeenCalledTimes(1);

    // Tab becomes visible again -> single readiness probe fires and completes transition
    visibilityState = 'visible';
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('ready');
    expect(fetchApiReadiness).toHaveBeenCalledTimes(2);
  });

  it('transitions to unavailable with a manual Retry button after maxWaitMs expires', async () => {
    vi.useFakeTimers();

    fetchApiReadiness
      .mockResolvedValueOnce({ ready: false, statusCode: 503, retryAfterSeconds: null })
      .mockResolvedValueOnce({ ready: false, statusCode: 503, retryAfterSeconds: null })
      .mockResolvedValueOnce({
        ready: true,
        statusCode: 200,
        payload: { success: true, data: { database: { state: 'connected', isReady: true } } },
      });

    const qc = makeQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <BackendReadinessProvider backoffStepsMs={[500]} maxWaitMs={800} fallbackIntervalMs={90000}>
          <MultiConsumerProbe />
        </BackendReadinessProvider>
      </QueryClientProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('readiness-status')).toHaveTextContent('waking');

    await act(async () => {
      vi.advanceTimersByTime(1000);
      await Promise.resolve();
    });

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('unavailable');
    const retryBtn = screen.getByRole('button', { name: 'Retry' });
    expect(retryBtn).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(retryBtn);
      await Promise.resolve();
    });

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('ready');
  });

  it('waits for backend readiness before refreshing session on cold start and skips duplicate login submits', async () => {
    let resolveReady;
    fetchApiReadiness.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveReady = resolve;
        })
    );
    authApi.refresh.mockResolvedValue({
      success: true,
      data: { accessToken: 'tok-1', user: { id: 'u1', fullName: 'Student One', role: 'STUDENT' } },
    });

    const qc = makeQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <BackendReadinessProvider>
            <AuthProvider>
              <AuthStatusProbe />
              <Login />
            </AuthProvider>
          </BackendReadinessProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    // While backend is still waking, auth refresh has not been prematurely fired and Login disables submit
    expect(authApi.refresh).not.toHaveBeenCalled();
    expect(screen.getByText(/Waking up CampusX backend/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Waking CampusX Backend/i })).toBeDisabled();

    await act(async () => {
      resolveReady({
        ready: true,
        statusCode: 200,
        payload: { success: true, data: { database: { state: 'connected', isReady: true } } },
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('readiness')).toHaveTextContent('ready');
      expect(screen.getByTestId('auth-init')).toHaveTextContent('false');
      expect(screen.getByTestId('auth-authed')).toHaveTextContent('true');
    });
    expect(authApi.refresh).toHaveBeenCalledTimes(1);

    const signInBtn = screen.getByRole('button', { name: 'Sign In' });
    expect(signInBtn).toBeEnabled();

    // Guard duplicate submit while login request is in flight
    let resolveLogin;
    authApi.login.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        })
    );

    fireEvent.change(screen.getByLabelText(/College Email/i), {
      target: { value: 'student@college.ac.in' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'StrongPass123!' },
    });

    fireEvent.click(signInBtn);
    fireEvent.click(signInBtn);

    await waitFor(() => {
      expect(authApi.login).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      resolveLogin({
        success: true,
        data: { accessToken: 'tok-2', user: { id: 'u1', fullName: 'Student One', role: 'STUDENT', isEmailVerified: true, verificationStatus: 'VERIFIED' } },
      });
    });
  });

  it('disables unread-count REST polling when Socket.io is connected and falls back to 60s when disconnected', async () => {
    vi.useFakeTimers();
    notificationApi.getUnreadCount.mockResolvedValue({
      success: true,
      data: { unreadCount: 3 },
    });

    const qcConnected = makeQueryClient();
    render(
      <QueryClientProvider client={qcConnected}>
        <SocketContext.Provider
          value={{ socket: null, isConnected: true, connectionState: 'connected', hasProvider: true }}
        >
          <NotificationProbe />
        </SocketContext.Provider>
      </QueryClientProvider>
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(screen.getByTestId('unread-count')).toHaveTextContent('3');
    expect(notificationApi.getUnreadCount).toHaveBeenCalledTimes(1);

    // Advance 2 minutes -> no polling while Socket.io is connected
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(notificationApi.getUnreadCount).toHaveBeenCalledTimes(1);

    cleanup();
    vi.clearAllMocks();
    notificationApi.getUnreadCount.mockResolvedValue({
      success: true,
      data: { unreadCount: 4 },
    });

    const qcDisconnected = makeQueryClient();
    render(
      <QueryClientProvider client={qcDisconnected}>
        <SocketContext.Provider
          value={{ socket: null, isConnected: false, connectionState: 'disconnected', hasProvider: true }}
        >
          <NotificationProbe />
        </SocketContext.Provider>
      </QueryClientProvider>
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(screen.getByTestId('unread-count')).toHaveTextContent('4');
    expect(notificationApi.getUnreadCount).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    expect(notificationApi.getUnreadCount).toHaveBeenCalledTimes(2);
  });

  it('refreshes webhook-updated payments and deposits promptly on navigation without a global polling loop, and stops checkout fallback once captured', async () => {
    vi.useFakeTimers();

    // Reuse a shared QueryClient with global 30s staleTime (same as App.jsx)
    const sharedQc = new QueryClient({
      defaultOptions: {
        queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: false },
      },
    });

    paymentApi.listMyPayments
      .mockResolvedValueOnce({ success: true, data: [{ id: 'p1', status: 'AUTHORIZED' }] })
      .mockResolvedValueOnce({ success: true, data: [{ id: 'p1', status: 'SUCCEEDED' }] });
    depositApi.getDepositByBooking
      .mockResolvedValueOnce({ success: true, data: { depositHold: { status: 'PENDING_HOLD' } } })
      .mockResolvedValueOnce({ success: true, data: { depositHold: { status: 'HELD' } } });

    // Default payment/deposit views use staleTime: 0 and NO background polling loop
    const view1 = render(
      <QueryClientProvider client={sharedQc}>
        <PaymentDepositProbe bookingId="b-1" socketDisconnected={false} />
      </QueryClientProvider>
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(screen.getByTestId('payment-status')).toHaveTextContent('AUTHORIZED');
    expect(screen.getByTestId('deposit-status')).toHaveTextContent('PENDING_HOLD');

    // No global polling timer runs while idle on normal pages
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(1);
    expect(depositApi.getDepositByBooking).toHaveBeenCalledTimes(1);

    // Remounting / navigating back immediately refetches webhook-updated state despite global 30s staleTime
    view1.unmount();
    const view2 = render(
      <QueryClientProvider client={sharedQc}>
        <PaymentDepositProbe bookingId="b-1" socketDisconnected={false} />
      </QueryClientProvider>
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(screen.getByTestId('payment-status')).toHaveTextContent('SUCCEEDED');
    expect(screen.getByTestId('deposit-status')).toHaveTextContent('HELD');
    expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(2);
    expect(depositApi.getDepositByBooking).toHaveBeenCalledTimes(2);
    view2.unmount();

    // Disconnected checkout fallback polls pending/authorized payment until webhook capture, then stops
    vi.clearAllMocks();
    const checkoutQc = makeQueryClient();
    paymentApi.listMyPayments
      .mockResolvedValueOnce({ success: true, data: [{ id: 'p2', status: 'AUTHORIZED' }] })
      .mockResolvedValueOnce({ success: true, data: [{ id: 'p2', status: 'SUCCEEDED' }] });
    depositApi.getDepositByBooking.mockResolvedValue({
      success: true,
      data: { depositHold: { status: 'HELD' } },
    });

    render(
      <QueryClientProvider client={checkoutQc}>
        <PaymentDepositProbe bookingId="b-2" socketDisconnected />
      </QueryClientProvider>
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(screen.getByTestId('payment-status')).toHaveTextContent('AUTHORIZED');
    expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_100);
    });
    expect(screen.getByTestId('payment-status')).toHaveTextContent('SUCCEEDED');
    expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(2);

    // Once SUCCEEDED, checkout polling stops completely
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(2);
  });

  it('calls GET /api/v1/health/ready (not /readyz) from fetchApiReadiness using API_BASE_URL', async () => {
    const actualHealthService = await vi.importActual('../services/healthService.js');
    const getSpy = vi.spyOn(api, 'get').mockResolvedValueOnce({
      status: 200,
      data: { success: true, data: { database: { isReady: true } } },
    });

    const result = await actualHealthService.fetchApiReadiness();
    expect(API_BASE_URL).toMatch(/\/api\/v1$/);
    expect(api.defaults.baseURL).toBe(API_BASE_URL);
    expect(getSpy).toHaveBeenCalledWith(
      '/health/ready',
      expect.objectContaining({ timeout: 20000 })
    );
    expect(api.getUri({ url: '/health/ready' })).toBe(`${API_BASE_URL}/health/ready`);
    expect(result.ready).toBe(true);

    getSpy.mockRestore();
  });

  it('bounds disconnected checkout polling with backoff, pauses when hidden, terminates on failed/refunded states, and cleans up on unmount', async () => {
    vi.useFakeTimers();

    // 1. Bounded backoff stops indefinite polling after maxPolls even if payment stays AUTHORIZED
    paymentApi.listMyPayments.mockResolvedValue({
      success: true,
      data: [{ id: 'p-bound', status: 'AUTHORIZED' }],
    });
    depositApi.getDepositByBooking.mockResolvedValue({
      success: true,
      data: { depositHold: { status: 'PENDING_HOLD' } },
    });

    const qc1 = makeQueryClient();
    const viewBounded = render(
      <QueryClientProvider client={qc1}>
        <PaymentDepositProbe bookingId="b-bound" socketDisconnected maxPolls={2} />
      </QueryClientProvider>
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(1);

    // First backoff step: 5,000ms
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_100);
    });
    expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(2);

    // Pause while hidden: must not fire second step (8,000ms) while tab is hidden
    visibilityState = 'hidden';
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(2);

    // Tab becomes visible again -> 2nd fallback poll completes and hits maxPolls=2 cap
    visibilityState = 'visible';
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(8_500);
    });
    const callsAtCap = paymentApi.listMyPayments.mock.calls.length;
    expect(callsAtCap).toBeGreaterThanOrEqual(3);

    // Advancing another 2 minutes must NOT keep polling beyond maxPolls=2
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(callsAtCap);
    viewBounded.unmount();

    // 2. Terminates on FAILED and REFUNDED states, and cleans up on unmount
    for (const terminalStatus of ['FAILED', 'REFUNDED']) {
      vi.clearAllMocks();
      paymentApi.listMyPayments
        .mockResolvedValueOnce({ success: true, data: [{ id: `p-${terminalStatus}`, status: 'AUTHORIZED' }] })
        .mockResolvedValueOnce({ success: true, data: [{ id: `p-${terminalStatus}`, status: terminalStatus }] });

      const qcTerm = makeQueryClient();
      const v = render(
        <QueryClientProvider client={qcTerm}>
          <PaymentDepositProbe bookingId={`b-${terminalStatus}`} socketDisconnected />
        </QueryClientProvider>
      );

      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_100);
      });
      expect(screen.getByTestId('payment-status')).toHaveTextContent(terminalStatus);
      expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(2);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000);
      });
      expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(2);
      v.unmount();
    }

    // 3. Unmount while still AUTHORIZED cleans up pending timers
    vi.clearAllMocks();
    paymentApi.listMyPayments.mockResolvedValue({
      success: true,
      data: [{ id: 'p-unmount', status: 'AUTHORIZED' }],
    });
    const qcUnmount = makeQueryClient();
    const vUnmount = render(
      <QueryClientProvider client={qcUnmount}>
        <PaymentDepositProbe bookingId="b-unmount" socketDisconnected />
      </QueryClientProvider>
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(1);
    vUnmount.unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(paymentApi.listMyPayments).toHaveBeenCalledTimes(1);
  });
});
