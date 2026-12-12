import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../context/authContextValue.js';
import { AdminTransactions } from '../pages/AdminTransactions.jsx';
import { BookingCheckout } from '../pages/BookingCheckout.jsx';
import { ServiceOrderCheckout } from '../pages/ServiceOrderCheckout.jsx';
import { TransactionHistory } from '../pages/TransactionHistory.jsx';
import { api } from '../services/api.js';

vi.mock('../services/api.js', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

function renderWithProviders(ui, { user, initialRoute = '/' } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  const authValue = {
    user,
    isAuthenticated: Boolean(user),
    isAuthReady: true,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <Routes>
            <Route path="/dashboard/bookings/:id/checkout" element={ui} />
            <Route path="/dashboard/service-orders/:id/checkout" element={ui} />
            <Route path="/dashboard/transactions" element={ui} />
            <Route path="/admin/transactions" element={ui} />
            <Route path="*" element={ui} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe('Phase 9 Razorpay Test Mode Frontend Flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    delete window.Razorpay;
  });

  it('opens Razorpay Checkout modal, displays test mode disclaimer, and handles dismissal without marking payment failed', async () => {
    const mockOpen = vi.fn();
    let capturedOptions = null;

    window.Razorpay = vi.fn(function RazorpayMock(options) {
      capturedOptions = options;
      return {
        open: mockOpen,
        on: vi.fn(),
      };
    });

    api.get.mockImplementation((url) => {
      if (url === '/bookings/bk1') {
        return Promise.resolve({
          data: {
            data: {
              booking: {
                id: 'bk1',
                bookingNumber: 'CX-BK-901',
                renterId: 'u1',
                status: 'ACCEPTED',
                rentalDays: 2,
                startDate: '2026-12-15',
                endDate: '2026-12-17',
                holdExpiresAt: '2026-12-15T12:00:00.000Z',
                item: { title: 'Canon Camera' },
                priceSnapshot: {
                  rentalTotalPaise: 40000,
                  depositPaise: 50000,
                  estimatedTotalPaise: 90000,
                },
              },
            },
          },
        });
      }
      if (url === '/payments/my') {
        return Promise.resolve({
          data: {
            data: [
              {
                id: 'pmt1',
                provider: 'RAZORPAY',
                providerEnvironment: 'TEST',
                providerOrderId: 'order_test_001',
                status: 'PENDING',
                paymentMethod: 'RAZORPAY_CHECKOUT',
                totalPayablePaise: 90000,
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    api.post.mockImplementation((url) => {
      if (url === '/bookings/bk1/checkout') {
        return Promise.resolve({
          data: {
            data: {
              payment: {
                id: 'pmt1',
                provider: 'RAZORPAY',
                providerOrderId: 'order_test_001',
                status: 'PENDING',
              },
              checkout: {
                provider: 'RAZORPAY',
                mode: 'test',
                keyId: 'rzp_test_001',
                orderId: 'order_test_001',
                amountPaise: 90000,
                currency: 'INR',
                name: 'CampusX',
                description: 'CampusX Booking CX-BK-901',
              },
            },
          },
        });
      }
      if (url === '/payments/razorpay/verify') {
        return Promise.resolve({
          data: {
            message: 'Captured',
            data: {
              verified: true,
              captured: true,
              payment: {
                id: 'pmt1',
                provider: 'RAZORPAY',
                providerOrderId: 'order_test_001',
                providerPaymentId: 'pay_test_001',
                status: 'SUCCEEDED',
                paymentMethod: 'UPI',
                rentalAmountPaise: 40000,
                depositAmountPaise: 50000,
                totalPayablePaise: 90000,
                capturedAt: '2026-12-10T10:00:00.000Z',
              },
              booking: { id: 'bk1', status: 'CONFIRMED' },
            },
          },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    renderWithProviders(<BookingCheckout />, {
      user: { id: 'u1', role: 'STUDENT', verificationStatus: 'VERIFIED' },
      initialRoute: '/dashboard/bookings/bk1/checkout',
    });

    expect(
      await screen.findByText(
        /RAZORPAY TEST MODE – This is a simulated payment. No real money will be charged./i
      )
    ).toBeInTheDocument();

    const payBtn = screen.getByRole('button', { name: /Pay with Razorpay \(Test Mode\)/i });
    fireEvent.click(payBtn);

    await waitFor(() => {
      expect(mockOpen).toHaveBeenCalledTimes(1);
    });
    expect(capturedOptions.order_id).toBe('order_test_001');
    expect(capturedOptions.key).toBe('rzp_test_001');
    expect(capturedOptions.amount).toBe(90000);

    // Dismissing Checkout modal does not fail payment; displays safe guidance
    capturedOptions.modal.ondismiss();
    expect(
      await screen.findByText(/Razorpay Test Checkout was dismissed before completion/i)
    ).toBeInTheDocument();

    // Completing handler triggers server verification before receipt displays
    await capturedOptions.handler({
      razorpay_order_id: 'order_test_001',
      razorpay_payment_id: 'pay_test_001',
      razorpay_signature: 'a'.repeat(64),
    });

    expect(api.post).toHaveBeenCalledWith('/payments/razorpay/verify', {
      razorpay_order_id: 'order_test_001',
      razorpay_payment_id: 'pay_test_001',
      razorpay_signature: 'a'.repeat(64),
    });
    expect(await screen.findByText(/Razorpay Test Mode Receipt/i)).toBeInTheDocument();
  });

  it('keeps ServiceOrderCheckout non-confirmed when Razorpay payment returns AUTHORIZED (not captured)', async () => {
    window.Razorpay = vi.fn(function RazorpayAuthMock(options) {
      return {
        open: () => {
          options.handler({
            razorpay_order_id: options.order_id,
            razorpay_payment_id: 'pay_auth_only',
            razorpay_signature: 'b'.repeat(64),
          });
        },
        on: vi.fn(),
      };
    });

    api.get.mockImplementation((url) => {
      if (url === '/service-orders/so1') {
        return Promise.resolve({
          data: {
            data: {
              order: {
                id: 'so1',
                orderNumber: 'CX-SO-101',
                buyerId: 'u1',
                provider: { fullName: 'Provider One' },
                serviceTitleSnapshot: 'Portfolio Site Design',
                deliveryDaysSnapshot: 3,
                revisionsAllowedSnapshot: 1,
                status: 'PAYMENT_PENDING',
                priceSnapshot: { servicePricePaise: 30000, totalPaise: 30000 },
              },
            },
          },
        });
      }
      if (url === '/payments/my') {
        return Promise.resolve({
          data: {
            data: [
              {
                id: 'pmt_so_1',
                provider: 'RAZORPAY',
                providerOrderId: 'order_so_001',
                status: 'PENDING',
                paymentMethod: 'RAZORPAY_CHECKOUT',
                totalPayablePaise: 30000,
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    api.post.mockImplementation((url) => {
      if (url === '/service-orders/so1/checkout') {
        return Promise.resolve({
          data: {
            data: {
              checkout: {
                provider: 'RAZORPAY',
                mode: 'test',
                keyId: 'rzp_test_001',
                orderId: 'order_so_001',
                amountPaise: 30000,
                currency: 'INR',
                name: 'CampusX',
                description: 'Service Order CX-SO-101',
              },
            },
          },
        });
      }
      if (url === '/payments/razorpay/verify') {
        return Promise.resolve({
          data: {
            message: 'Authorized awaiting capture',
            data: {
              verified: true,
              captured: false,
              authorizedOnly: true,
              payment: { id: 'pmt_so_1', status: 'AUTHORIZED' },
            },
          },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    renderWithProviders(<ServiceOrderCheckout />, {
      user: { id: 'u1', role: 'STUDENT', verificationStatus: 'VERIFIED' },
      initialRoute: '/dashboard/service-orders/so1/checkout',
    });

    const payBtn = await screen.findByRole('button', { name: /Pay with Razorpay \(Test Mode\)/i });
    fireEvent.click(payBtn);

    expect(
      await screen.findByText(/AUTHORIZED in Razorpay Test Mode and awaiting capture/i)
    ).toBeInTheDocument();
  });

  it('distinguishes RAZORPAY TEST and MOCK DEMO in TransactionHistory and AdminTransactions', async () => {
    api.get.mockImplementation((url, config) => {
      if (url === '/payments/my') {
        return Promise.resolve({
          data: {
            data: [
              {
                id: 'p_rzp',
                targetType: 'BOOKING',
                bookingId: 'b1',
                itemId: { title: 'Tripod' },
                provider: 'RAZORPAY',
                providerOrderId: 'order_test_x',
                providerPaymentId: 'pay_test_x',
                paymentMethod: 'UPI',
                status: 'PARTIALLY_REFUNDED',
                rentalAmountPaise: 20000,
                depositAmountPaise: 30000,
                totalPayablePaise: 50000,
                refundedAmountPaise: 20000,
                refundStatus: 'PARTIAL',
                initiatedAt: '2026-12-10T10:00:00.000Z',
              },
              {
                id: 'p_mock',
                targetType: 'SERVICE_ORDER',
                serviceOrderId: 's1',
                serviceId: { title: 'Deck Polish' },
                provider: 'MOCK',
                providerPaymentId: 'MOCKPAY_123',
                paymentMethod: 'MOCK_UPI',
                status: 'SUCCEEDED',
                serviceAmountPaise: 15000,
                totalPayablePaise: 15000,
                refundedAmountPaise: 0,
                refundStatus: 'NONE',
                initiatedAt: '2026-12-10T09:00:00.000Z',
              },
            ],
            meta: { page: 1, totalPages: 1 },
          },
        });
      }
      if (url === '/admin/transactions') {
        return Promise.resolve({
          data: {
            data: {
              tab: config?.params?.tab || 'payments',
              disclaimer:
                'Razorpay Test Mode transactions are simulated and do not represent real collected funds.',
              items: [
                {
                  id: 'p_rzp',
                  transactionReference: 'CX-TXN-RZP1',
                  targetType: 'BOOKING',
                  provider: 'RAZORPAY',
                  providerOrderId: 'order_test_x',
                  providerPaymentId: 'pay_test_x',
                  paymentMethod: 'UPI',
                  status: 'SUCCEEDED',
                  totalPayablePaise: 50000,
                  refundedAmountPaise: 0,
                  createdAt: '2026-12-10T10:00:00.000Z',
                },
              ],
              pagination: { page: 1, totalPages: 1 },
            },
          },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    const histView = renderWithProviders(<TransactionHistory />, {
      user: { id: 'u1', role: 'STUDENT', verificationStatus: 'VERIFIED' },
      initialRoute: '/dashboard/transactions',
    });

    expect(await screen.findByText('RAZORPAY TEST')).toBeInTheDocument();
    expect(screen.getByText('MOCK DEMO')).toBeInTheDocument();
    expect(screen.getByText(/Test Refunded:/i)).toBeInTheDocument();
    histView.unmount();

    renderWithProviders(<AdminTransactions />, {
      user: { id: 'a1', role: 'ADMIN', verificationStatus: 'VERIFIED' },
      initialRoute: '/admin/transactions',
    });

    fireEvent.click(screen.getByRole('button', { name: /Payments & Test Gateway/i }));
    expect(await screen.findByText('RAZORPAY TEST')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Issue Test Refund/i })).toBeInTheDocument();
  });
});
