import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { AuthContext } from '../context/authContextValue.js';
import { bookingApi } from '../features/bookings/bookingApi.js';
import { depositApi } from '../features/deposits/depositApi.js';
import { disputeApi } from '../features/disputes/disputeApi.js';
import { handoverApi } from '../features/handovers/handoverApi.js';
import { paymentApi } from '../features/payments/paymentApi.js';

vi.mock('../services/healthService.js', () => ({
  fetchApiHealth: vi.fn().mockResolvedValue({
    success: true,
    data: {
      application: 'CampusX',
      status: 'ok',
      timestamp: '2026-12-05T06:00:00.000Z',
      database: { configured: true, state: 'connected', isReady: true },
    },
  }),
  fetchApiReadiness: vi.fn().mockResolvedValue({ ready: true, statusCode: 200, payload: {} }),
}));

vi.mock('../features/bookings/bookingApi.js', () => ({
  bookingApi: {
    getBookingDetails: vi.fn(),
  },
}));

vi.mock('../features/payments/paymentApi.js', () => ({
  paymentApi: {
    initiateCheckout: vi.fn(),
    mockComplete: vi.fn(),
    listMyPayments: vi.fn(),
    getPaymentById: vi.fn(),
  },
}));

vi.mock('../features/deposits/depositApi.js', () => ({
  depositApi: {
    listMyDeposits: vi.fn(),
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

vi.mock('../features/disputes/disputeApi.js', () => ({
  disputeApi: {
    openDispute: vi.fn(),
    respondToDispute: vi.fn(),
    listMyDisputes: vi.fn(),
    getDisputeById: vi.fn(),
    fetchEvidenceBlobUrl: vi.fn(),
    adminListDisputes: vi.fn(),
    adminGetDisputeById: vi.fn(),
    adminMarkUnderReview: vi.fn(),
    adminResolveDispute: vi.fn(),
  },
}));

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

const ADMIN_USER = {
  id: 'admin-1',
  fullName: 'Prof. Mehta',
  email: 'admin@college.ac.in',
  collegeId: 'college-1',
  role: 'ADMIN',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
};

const ACCEPTED_BOOKING = {
  id: 'booking-501',
  bookingNumber: 'CX-BK-20261205-0501',
  itemId: 'item-1',
  renterId: 'renter-1',
  ownerId: 'owner-1',
  status: 'ACCEPTED',
  startDate: '2026-12-10',
  endDate: '2026-12-12',
  rentalDays: 2,
  timeZone: 'Asia/Kolkata',
  holdExpiresAt: '2026-12-09T18:30:00.000Z',
  item: { title: 'Canon EOS 1500D DSLR Kit', pickupLocation: 'Library Desk' },
  owner: { fullName: 'Aarav Sharma' },
  renter: { fullName: 'Riya Verma' },
  priceSnapshot: {
    rentalTotalPaise: 10000,
    depositPaise: 50000,
    estimatedTotalPaise: 60000,
    pricingMethod: 'PER_DAY',
  },
  statusHistory: [],
};

function RouteHarness() {
  return useRoutes(routes);
}

function renderWithAuth(initialEntry, user) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const authValue = {
    user,
    isAuthenticated: Boolean(user),
    isInitializing: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    refreshProfile: vi.fn(),
    updateUser: vi.fn(),
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <RouteHarness />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe('Phase 5 Frontend Checkout, Handover, Deposit Ledger & Dispute Resolution UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays explicit CAMPUSX DEMO PAYMENT SYSTEM notice and simulates mock checkout', async () => {
    bookingApi.getBookingDetails.mockResolvedValue({ data: { booking: ACCEPTED_BOOKING } });
    paymentApi.listMyPayments.mockResolvedValue({ data: [] });
    paymentApi.initiateCheckout.mockResolvedValue({
      message: 'Initiated',
      data: {
        payment: {
          id: 'pay-1',
          providerPaymentId: 'MOCKPAY_ABC123',
          paymentMethod: 'MOCK_UPI',
          status: 'INITIATED',
          rentalAmountPaise: 10000,
          depositAmountPaise: 50000,
          totalPayablePaise: 60000,
        },
        booking: { ...ACCEPTED_BOOKING, status: 'PAYMENT_PENDING' },
      },
    });

    renderWithAuth('/dashboard/bookings/booking-501/checkout', RENTER_USER);

    expect(await screen.findByText(/CAMPUSX DEMO PAYMENT SYSTEM/i)).toBeInTheDocument();
    expect(screen.getByText(/DEMO SIMULATION – NO REAL MONEY WILL BE CHARGED/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Start Demo Checkout/i }));

    await waitFor(() => {
      expect(paymentApi.initiateCheckout).toHaveBeenCalledWith(
        'booking-501',
        expect.objectContaining({ paymentMethod: 'MOCK_UPI' })
      );
    });
  });

  it('renders QR generator for owner and manual code fallback for renter in Handover Hub', async () => {
    const confirmedBooking = { ...ACCEPTED_BOOKING, status: 'CONFIRMED', holdExpiresAt: null };
    bookingApi.getBookingDetails.mockResolvedValue({ data: { booking: confirmedBooking } });
    handoverApi.getBookingHandoverStatus.mockResolvedValue({
      data: { bookingStatus: 'CONFIRMED', tokens: [] },
    });
    depositApi.getDepositByBooking.mockResolvedValue({
      data: {
        deposit: {
          id: 'dep-1',
          status: 'HELD',
          heldAmountPaise: 50000,
          refundedAmountPaise: 0,
          forfeitedAmountPaise: 0,
          remainingBalancePaise: 50000,
          heldAt: '2026-12-05T10:00:00.000Z',
        },
      },
    });
    depositApi.getDepositLedgerByBooking.mockResolvedValue({
      data: {
        entries: [
          {
            id: 'led-1',
            eventType: 'DEPOSIT_HELD',
            amountPaise: 50000,
            heldBalanceAfterPaise: 50000,
            refundedTotalAfterPaise: 0,
            forfeitedTotalAfterPaise: 0,
            note: 'Held in demo ledger',
            createdAt: '2026-12-05T10:00:00.000Z',
          },
        ],
      },
    });
    handoverApi.generatePickupToken.mockResolvedValue({
      data: {
        qrPayload: 'CAMPUSX:PICKUP:secret_test_token_123456',
        manualCode: 'secret_test_token_123456',
        token: { id: 'tok-1', expiresAt: '2026-12-05T10:15:00.000Z' },
        booking: confirmedBooking,
      },
    });

    renderWithAuth('/dashboard/bookings/booking-501/handover', OWNER_USER);

    expect(await screen.findByText(/Owner Pickup QR Code/i)).toBeInTheDocument();
    expect(screen.getByText(/Security Deposit Held in Ledger/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Generate Pickup QR/i }));
    expect(await screen.findByText(/secret_test_token_123456/i)).toBeInTheDocument();
  });

  it('allows admin to resolve a disputed deposit split cleanly', async () => {
    disputeApi.adminGetDisputeById.mockResolvedValue({
      data: {
        dispute: {
          id: 'disp-1',
          bookingId: 'booking-501',
          reasonCategory: 'DAMAGE_TO_ITEM',
          title: 'Tripod leg bent',
          description: 'Tripod leg bent during rental.',
          raisedByRole: 'OWNER',
          requestedDeductionPaise: 15000,
          status: 'OPEN',
          evidence: [],
          responses: [],
          createdAt: '2026-12-05T12:00:00.000Z',
        },
        depositHold: {
          id: 'dep-1',
          status: 'WITHHELD_PENDING_REVIEW',
          heldAmountPaise: 50000,
          refundedAmountPaise: 0,
          forfeitedAmountPaise: 0,
          remainingBalancePaise: 50000,
          heldAt: '2026-12-05T10:00:00.000Z',
        },
      },
    });
    depositApi.getDepositLedgerByBooking.mockResolvedValue({ data: { entries: [] } });
    disputeApi.adminResolveDispute.mockResolvedValue({
      data: {
        dispute: { id: 'disp-1', status: 'RESOLVED' },
        booking: { id: 'booking-501', status: 'COMPLETED' },
        depositHold: { id: 'dep-1', status: 'REFUNDED' },
      },
    });

    renderWithAuth('/admin/disputes/disp-1', ADMIN_USER);

    expect(await screen.findByText(/Admin Deposit Settlement/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Admin Resolution Note/i), {
      target: { value: 'Verified clean condition; releasing full deposit to renter.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Resolve Dispute/i }));

    await waitFor(() => {
      expect(disputeApi.adminResolveDispute).toHaveBeenCalledWith(
        'disp-1',
        expect.objectContaining({
          resolution: 'FULL_REFUND',
          refundAmountPaise: 50000,
          forfeitedAmountPaise: 0,
        })
      );
    });
  });
});
