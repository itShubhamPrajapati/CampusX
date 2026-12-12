import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { AuthContext } from '../context/authContextValue.js';
import { bookingApi } from '../features/bookings/bookingApi.js';
import { getCampusTodayString } from '../features/bookings/bookingDateUtils.js';
import { rentalApi } from '../features/rentals/rentalApi.js';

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

vi.mock('../features/rentals/rentalApi.js', () => ({
  rentalApi: {
    listRentals: vi.fn(),
    listMyRentals: vi.fn(),
    getRentalDetails: vi.fn(),
    createRental: vi.fn(),
    updateRental: vi.fn(),
    uploadRentalImages: vi.fn(),
    deleteRentalImage: vi.fn(),
    publishRental: vi.fn(),
    updateRentalStatus: vi.fn(),
    archiveRental: vi.fn(),
  },
}));

vi.mock('../features/bookings/bookingApi.js', () => ({
  bookingApi: {
    getAvailability: vi.fn(),
    checkAvailability: vi.fn(),
    createBooking: vi.fn(),
    listMyBookings: vi.fn(),
    listReceivedBookings: vi.fn(),
    getBookingDetails: vi.fn(),
    acceptBooking: vi.fn(),
    rejectBooking: vi.fn(),
    cancelBooking: vi.fn(),
  },
}));

function addDaysToStr(baseStr, delta) {
  const [y, m, d] = baseStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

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

const ITEM_DETAIL = {
  id: 'item-1',
  ownerId: 'owner-1',
  owner: {
    id: 'owner-1',
    fullName: 'Aarav Sharma',
    department: 'Computer Science',
    academicYear: 'SECOND_YEAR',
  },
  collegeId: 'college-1',
  college: { id: 'college-1', name: 'CampusX Institute' },
  title: 'Casio FX-991EX Scientific Calculator',
  description: 'Clean calculator with solar + battery backup, ideal for semester exams.',
  category: 'ACADEMIC',
  brand: 'Casio',
  condition: 'GOOD',
  images: [],
  pricing: { perDayPaise: 5000, perWeekPaise: 25000 },
  depositPaise: 50000,
  minRentalDays: 2,
  maxRentalDays: 14,
  pickupLocation: 'Central Library Desk',
  pickupInstructions: 'Weekdays 10 AM - 4 PM',
  status: 'ACTIVE',
  createdAt: '2026-12-05T06:00:00.000Z',
};

const SAMPLE_BOOKING = {
  id: 'booking-1',
  bookingNumber: 'CXB-20261210-AA11BB',
  itemId: 'item-1',
  item: {
    id: 'item-1',
    title: 'Casio FX-991EX Scientific Calculator',
    pickupLocation: 'Central Library Desk',
    thumbnailUrl: null,
  },
  ownerId: 'owner-1',
  owner: { id: 'owner-1', fullName: 'Aarav Sharma', department: 'Computer Science' },
  renterId: 'renter-1',
  renter: { id: 'renter-1', fullName: 'Riya Verma', department: 'Physics' },
  startDate: addDaysToStr(getCampusTodayString('Asia/Kolkata'), 5),
  endDate: addDaysToStr(getCampusTodayString('Asia/Kolkata'), 10),
  timeZone: 'Asia/Kolkata',
  rentalDays: 5,
  priceSnapshot: {
    currency: 'INR',
    perDayPaise: 5000,
    perWeekPaise: 25000,
    rentalTotalPaise: 25000,
    depositPaise: 50000,
    estimatedTotalPaise: 75000,
    pricingMethod: 'DAILY',
  },
  status: 'REQUESTED',
  holdExpiresAt: '2026-12-06T06:00:00.000Z',
  statusHistory: [
    {
      id: 'h1',
      fromStatus: null,
      toStatus: 'REQUESTED',
      reason: 'Booking request submitted by renter',
      changedAt: '2026-12-05T06:00:00.000Z',
    },
  ],
};

function TestRoutesHost() {
  return useRoutes(routes);
}

function renderWithUser(initialEntry, user = RENTER_USER) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue = {
    user,
    accessToken: user ? 'valid-access-token' : null,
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

describe('Phase 4 Booking Calendar & Dashboards Frontend Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders booking calendar with blocked dates, validates duration, shows price estimate, and handles conflict + submission', async () => {
    const todayStr = getCampusTodayString('Asia/Kolkata');
    // Pick dates safely inside the next month so calendar navigation + day cells always exist cleanly!
    const [y, m] = todayStr.split('-').map(Number);
    const nextMonthStart = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`;
    const blockedStart = addDaysToStr(nextMonthStart, 9); // 10th
    const blockedEnd = addDaysToStr(nextMonthStart, 12); // 13th
    const pickStart = addDaysToStr(nextMonthStart, 1); // 2nd
    const pickTooShortEnd = addDaysToStr(nextMonthStart, 2); // 3rd (1 day < min 2)
    const pickValidEnd = addDaysToStr(nextMonthStart, 6); // 7th (5 days)

    rentalApi.getRentalDetails.mockResolvedValue({
      success: true,
      data: { item: ITEM_DETAIL, relatedItems: [] },
    });
    bookingApi.getAvailability.mockResolvedValue({
      success: true,
      data: {
        itemId: 'item-1',
        itemStatus: 'ACTIVE',
        bookable: true,
        timeZone: 'Asia/Kolkata',
        blockedRanges: [{ startDate: blockedStart, endDate: blockedEnd }],
      },
    });
    bookingApi.checkAvailability.mockResolvedValue({
      success: true,
      data: {
        available: true,
        rentalDays: 5,
        timeZone: 'Asia/Kolkata',
        priceEstimate: {
          currency: 'INR',
          rentalPaise: 25000,
          depositPaise: 50000,
          estimatedTotalPaise: 75000,
          pricingMethod: 'DAILY',
        },
      },
    });
    bookingApi.createBooking
      .mockRejectedValueOnce({ status: 409, message: 'Selected dates conflict with an existing reservation.' })
      .mockResolvedValueOnce({ success: true, data: { booking: SAMPLE_BOOKING } });
    bookingApi.getBookingDetails.mockResolvedValue({
      success: true,
      data: { booking: SAMPLE_BOOKING },
    });

    renderWithUser('/rentals/item-1', RENTER_USER);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Select Rental Dates/i })).toBeInTheDocument();
    });

    // Move to next month where blocked & test dates live
    fireEvent.click(screen.getByRole('button', { name: /Next month/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: `${blockedStart} (Reserved)` })).toBeDisabled();
    });

    // Select start date + invalid 1-day duration -> rejected in UI
    fireEvent.click(screen.getByRole('button', { name: `${pickStart} (Available)` }));
    fireEvent.click(screen.getByRole('button', { name: `${pickTooShortEnd} (Available)` }));
    expect(screen.getByText(/Minimum rental duration is 2 days/i)).toBeInTheDocument();

    // Select valid 5-day range -> price estimate displayed
    fireEvent.click(screen.getByRole('button', { name: `${pickValidEnd} (Available)` }));
    await waitFor(() => {
      expect(screen.getByText(/Estimated Total/i)).toBeInTheDocument();
      expect(screen.getByText('₹750')).toBeInTheDocument();
    });

    // First submit returns 409 conflict -> shows readable error and refreshes availability
    fireEvent.click(screen.getByRole('button', { name: /Request Booking/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Selected dates conflict with an existing reservation/i)
      ).toBeInTheDocument();
    });

    // Re-select valid dates & submit once -> succeeds & navigates to booking detail
    fireEvent.click(screen.getByRole('button', { name: `${pickValidEnd} (Available)` }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Request Booking/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /Request Booking/i }));

    await waitFor(() => {
      expect(bookingApi.createBooking).toHaveBeenCalledTimes(2);
      expect(screen.getByText(SAMPLE_BOOKING.bookingNumber)).toBeInTheDocument();
    });
  });

  it('loads My Bookings and lets renter cancel a booking', async () => {
    bookingApi.listMyBookings.mockResolvedValue({
      success: true,
      data: { bookings: [SAMPLE_BOOKING] },
      meta: { page: 1, limit: 10, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    });
    bookingApi.cancelBooking.mockResolvedValue({
      success: true,
      data: { booking: { ...SAMPLE_BOOKING, status: 'CANCELLED' } },
    });

    renderWithUser('/dashboard/bookings', RENTER_USER);

    await waitFor(() => {
      expect(screen.getByText(SAMPLE_BOOKING.bookingNumber)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cancel Booking/i }));
    fireEvent.change(screen.getByLabelText(/Reason for Cancellation/i), {
      target: { value: 'Lab test postponed' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Cancellation/i }));

    await waitFor(() => {
      expect(bookingApi.cancelBooking).toHaveBeenCalledWith('booking-1', 'Lab test postponed');
    });
  });

  it('lets owner accept and reject incoming booking requests on /dashboard/booking-requests', async () => {
    bookingApi.listReceivedBookings.mockResolvedValue({
      success: true,
      data: { bookings: [SAMPLE_BOOKING] },
      meta: { page: 1, limit: 10, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    });
    bookingApi.acceptBooking.mockResolvedValue({
      success: true,
      data: { booking: { ...SAMPLE_BOOKING, status: 'ACCEPTED' } },
    });
    bookingApi.rejectBooking.mockResolvedValue({
      success: true,
      data: { booking: { ...SAMPLE_BOOKING, status: 'REJECTED' } },
    });

    renderWithUser('/dashboard/booking-requests', OWNER_USER);

    await waitFor(() => {
      expect(screen.getByText(SAMPLE_BOOKING.bookingNumber)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Accept$/i }));
    await waitFor(() => {
      expect(bookingApi.acceptBooking).toHaveBeenCalledWith('booking-1');
    });

    fireEvent.click(screen.getByRole('button', { name: /^Reject$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Rejection/i }));
    await waitFor(() => {
      expect(bookingApi.rejectBooking).toHaveBeenCalledWith('booking-1', '');
    });
  });

  it('handles unauthorized booking details cleanly on /dashboard/bookings/:id', async () => {
    bookingApi.getBookingDetails.mockRejectedValue({
      status: 403,
      message: 'You do not have permission to view this booking.',
    });

    renderWithUser('/dashboard/bookings/booking-999', RENTER_USER);

    await waitFor(() => {
      expect(screen.getByText(/Access Denied/i)).toBeInTheDocument();
      expect(screen.getByText(/You do not have permission to view this booking/i)).toBeInTheDocument();
    });
  });
});
