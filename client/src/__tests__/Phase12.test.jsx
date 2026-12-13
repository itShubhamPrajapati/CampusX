import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { AuthContext } from '../context/authContextValue.js';
import { SocketProvider } from '../context/SocketContext.jsx';
import { bookingApi } from '../features/bookings/bookingApi.js';
import { depositApi } from '../features/deposits/depositApi.js';
import { handoverApi } from '../features/handovers/handoverApi.js';

const mockSocketHandlers = {};
const mockIoManagerHandlers = {};
const mockSocketInstance = {
  connected: true,
  on: vi.fn((event, handler) => {
    mockSocketHandlers[event] = handler;
  }),
  off: vi.fn(),
  disconnect: vi.fn(),
  emit: vi.fn(),
  io: {
    on: vi.fn((event, handler) => {
      mockIoManagerHandlers[event] = handler;
    }),
  },
};

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => mockSocketInstance),
}));

vi.mock('../services/healthService.js', () => ({
  fetchApiHealth: vi.fn().mockResolvedValue({
    success: true,
    data: { application: 'CampusX', status: 'ok', database: { isReady: true } },
  }),
  fetchApiReadiness: vi.fn().mockResolvedValue({ ready: true, statusCode: 200, payload: {} }),
}));

vi.mock('../features/bookings/bookingApi.js', () => ({
  bookingApi: {
    getBookingDetails: vi.fn(),
  },
}));

vi.mock('../features/deposits/depositApi.js', () => ({
  depositApi: {
    getDepositByBooking: vi.fn(),
    getDepositLedgerByBooking: vi.fn(),
  },
}));

vi.mock('../features/handovers/handoverApi.js', () => ({
  handoverApi: {
    getBookingHandoverStatus: vi.fn(),
    generatePickupToken: vi.fn(),
    consumePickupCode: vi.fn(),
    generateReturnToken: vi.fn(),
    consumeReturnCode: vi.fn(),
  },
}));

const OWNER_USER = {
  id: 'owner-1',
  fullName: 'Aarav Sharma',
  email: 'aarav@college.ac.in',
  collegeId: 'college-1',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
};

const RENTER_USER = {
  id: 'renter-1',
  fullName: 'Riya Verma',
  email: 'riya@college.ac.in',
  collegeId: 'college-1',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
};

const ACTIVE_BOOKING = {
  id: 'booking-12',
  bookingNumber: 'CX-BK-20261213-0012',
  itemId: 'item-12',
  renterId: 'renter-1',
  ownerId: 'owner-1',
  status: 'RETURN_REQUESTED',
  startDate: '2026-12-13',
  endDate: '2026-12-14',
  rentalDays: 1,
  timeZone: 'Asia/Kolkata',
  item: { title: 'Casio FX-991EX Calculator', pickupLocation: 'Central Library' },
  owner: { fullName: 'Aarav Sharma' },
  renter: { fullName: 'Riya Verma' },
  priceSnapshot: { rentalTotalPaise: 5000, depositPaise: 50000, estimatedTotalPaise: 55000 },
  statusHistory: [],
};

function RouteHost() {
  return useRoutes(routes);
}

function renderWithProviders(initialEntry, user, { withSocketProvider = false } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const authValue = {
    user,
    accessToken: user ? 'valid-jwt-access-token' : null,
    isAuthenticated: Boolean(user),
    isInitializing: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshAccessToken: vi.fn(),
    refreshUser: vi.fn(),
    updateUserState: vi.fn(),
    clearSession: vi.fn(),
  };

  const inner = (
    <MemoryRouter initialEntries={[initialEntry]}>
      <RouteHost />
    </MemoryRouter>
  );

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          {withSocketProvider ? <SocketProvider>{inner}</SocketProvider> : inner}
        </AuthContext.Provider>
      </QueryClientProvider>
    ),
  };
}

describe('Phase 12 Handover UX, Short Manual Codes & Real-Time Socket Updates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockSocketHandlers).forEach((k) => delete mockSocketHandlers[k]);
    Object.keys(mockIoManagerHandlers).forEach((k) => delete mockIoManagerHandlers[k]);
  });

  it('auto-formats short XXXXX-XXXXX manual return code, shows confirmation summary, and renders honest errors', async () => {
    bookingApi.getBookingDetails.mockResolvedValue({ data: { booking: ACTIVE_BOOKING } });
    handoverApi.getBookingHandoverStatus.mockResolvedValue({
      data: { bookingStatus: 'RETURN_REQUESTED', tokens: [] },
    });
    depositApi.getDepositByBooking.mockResolvedValue({
      data: {
        deposit: {
          id: 'dep-12',
          status: 'HELD',
          heldAmountPaise: 50000,
          refundedAmountPaise: 0,
          forfeitedAmountPaise: 0,
          remainingBalancePaise: 50000,
          heldAt: '2026-12-13T08:00:00.000Z',
        },
      },
    });
    depositApi.getDepositLedgerByBooking.mockResolvedValue({ data: { entries: [] } });
    handoverApi.consumeReturnCode
      .mockRejectedValueOnce({
        status: 400,
        code: 'INVALID_MANUAL_CODE',
        message: 'Invalid manual handover code. 4 attempts remaining before this code locks.',
      })
      .mockResolvedValueOnce({
        data: {
          booking: { ...ACTIVE_BOOKING, status: 'COMPLETED' },
          token: { id: 'tok-9', status: 'CONSUMED' },
        },
      });

    renderWithProviders('/dashboard/bookings/booking-12/handover', OWNER_USER);

    expect(
      await screen.findByRole('heading', { name: /CampusX Virtual Deposit Ledger/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/not a bank escrow or real-money account/i)).toBeInTheDocument();

    const input = screen.getByLabelText(/Enter Return Code/i);
    fireEvent.change(input, { target: { value: 'ab23c45d6e' } });
    expect(input).toHaveValue('AB23C-45D6E');

    // Submitting displays Confirmation Summary before calling backend
    fireEvent.click(screen.getByRole('button', { name: /^Confirm Return$/i }));
    expect(screen.getByText(/Confirm Item Return & Deposit Release/i)).toBeInTheDocument();
    expect(handoverApi.consumeReturnCode).not.toHaveBeenCalled();

    // First confirmed submit rejects -> readable inline error
    fireEvent.click(screen.getByRole('button', { name: /Confirm Return & Release Deposit/i }));
    expect(
      await screen.findByText(/4 attempts remaining before this code locks/i)
    ).toBeInTheDocument();

    // Re-enter valid code -> confirm succeeds with bookingId + formatted code
    fireEvent.change(input, { target: { value: 'xy78z92w3k' } });
    fireEvent.click(screen.getByRole('button', { name: /^Confirm Return$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Return & Release Deposit/i }));

    await waitFor(() => {
      expect(handoverApi.consumeReturnCode).toHaveBeenLastCalledWith({
        code: 'XY78Z-92W3K',
        bookingId: 'booking-12',
      });
    });
  });

  it('requires regeneration confirmation warning on renter ReturnQRCode after code is issued', async () => {
    bookingApi.getBookingDetails.mockResolvedValue({ data: { booking: ACTIVE_BOOKING } });
    handoverApi.getBookingHandoverStatus.mockResolvedValue({
      data: { bookingStatus: 'RETURN_REQUESTED', tokens: [] },
    });
    depositApi.getDepositByBooking.mockResolvedValue({ data: { deposit: null } });
    depositApi.getDepositLedgerByBooking.mockResolvedValue({ data: { entries: [] } });
    handoverApi.generateReturnToken
      .mockResolvedValueOnce({
        data: {
          qrPayload: 'CAMPUSX:RETURN:qr_payload_one',
          manualCode: 'AB23C-45D6E',
          token: {
            id: 'tok-1',
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
            manualCodeExpiresAt: new Date(Date.now() + 300_000).toISOString(),
          },
          booking: ACTIVE_BOOKING,
        },
      })
      .mockResolvedValueOnce({
        data: {
          qrPayload: 'CAMPUSX:RETURN:qr_payload_two',
          manualCode: 'ZX98V-76B5N',
          token: {
            id: 'tok-2',
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
            manualCodeExpiresAt: new Date(Date.now() + 300_000).toISOString(),
          },
          booking: ACTIVE_BOOKING,
        },
      });

    renderWithProviders('/dashboard/bookings/booking-12/handover', RENTER_USER);

    fireEvent.click(await screen.findByRole('button', { name: /Generate Return QR/i }));
    expect(await screen.findByText('AB23C-45D6E')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy Code/i })).toBeInTheDocument();

    // Clicking Regenerate shows warning dialog and does not call API yet
    fireEvent.click(screen.getByRole('button', { name: /Regenerate Return QR/i }));
    expect(
      screen.getByText(/immediately invalidate your previous active QR and manual code/i)
    ).toBeInTheDocument();
    expect(handoverApi.generateReturnToken).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Confirm Regenerate/i }));
    expect(await screen.findByText('ZX98V-76B5N')).toBeInTheDocument();
    expect(handoverApi.generateReturnToken).toHaveBeenCalledTimes(2);
  });

  it('syncs handover/booking/deposit caches in real time on Socket.IO events without duplicate refetches and cleans up on unmount', async () => {
    bookingApi.getBookingDetails.mockResolvedValue({ data: { booking: ACTIVE_BOOKING } });
    handoverApi.getBookingHandoverStatus.mockResolvedValue({
      data: { bookingStatus: 'RETURN_REQUESTED', tokens: [] },
    });
    depositApi.getDepositByBooking.mockResolvedValue({ data: { deposit: null } });
    depositApi.getDepositLedgerByBooking.mockResolvedValue({ data: { entries: [] } });

    const { unmount, queryClient } = renderWithProviders(
      '/dashboard/bookings/booking-12/handover',
      OWNER_USER,
      { withSocketProvider: true }
    );

    await screen.findByText(/Casio FX-991EX Calculator/i);
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    // Socket emits handover:updated with eventId -> triggers targeted invalidation once
    act(() => {
      mockSocketHandlers['handover:updated']?.({
        eventId: 'evt-unique-1',
        bookingId: 'booking-12',
        action: 'RETURN_CONFIRMED',
      });
    });

    const firstCallCount = invalidateSpy.mock.calls.length;
    expect(firstCallCount).toBeGreaterThan(0);

    // Duplicate delivery with same eventId must be ignored
    act(() => {
      mockSocketHandlers['handover:updated']?.({
        eventId: 'evt-unique-1',
        bookingId: 'booking-12',
        action: 'RETURN_CONFIRMED',
      });
    });
    expect(invalidateSpy.mock.calls.length).toBe(firstCallCount);

    // Reconnect invalidates active handover/booking/deposit queries
    act(() => {
      mockIoManagerHandlers.reconnect?.();
    });
    expect(invalidateSpy.mock.calls.length).toBeGreaterThan(firstCallCount);

    // Unmount disconnects cleanly without leaks
    unmount();
    expect(mockSocketInstance.disconnect).toHaveBeenCalled();
  });
});
