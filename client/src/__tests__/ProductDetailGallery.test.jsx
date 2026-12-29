import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { ProductImageGallery } from '../components/ui/ProductImageGallery.jsx';
import { AuthContext } from '../context/authContextValue.js';
import { bookingApi } from '../features/bookings/bookingApi.js';
import { marketplaceApi } from '../features/marketplace/marketplaceApi.js';
import { rentalApi } from '../features/rentals/rentalApi.js';

vi.mock('../services/healthService.js', () => ({
  fetchApiHealth: vi.fn().mockResolvedValue({
    success: true,
    data: { application: 'CampusX', status: 'ok', database: { isReady: true } },
  }),
  fetchApiReadiness: vi.fn().mockResolvedValue({ ready: true, statusCode: 200, payload: {} }),
}));

vi.mock('../features/rentals/rentalApi.js', () => ({
  rentalApi: {
    listRentals: vi.fn(),
    listMyRentals: vi.fn(),
    getRentalDetails: vi.fn(),
    updateRentalStatus: vi.fn(),
  },
}));

vi.mock('../features/bookings/bookingApi.js', () => ({
  bookingApi: {
    getAvailability: vi.fn(),
    checkAvailability: vi.fn(),
    createBooking: vi.fn(),
  },
}));

vi.mock('../features/marketplace/marketplaceApi.js', () => ({
  marketplaceApi: {
    getProductDetails: vi.fn(),
    createPurchaseOrder: vi.fn(),
  },
}));

const OWNER = {
  id: 'owner-1',
  fullName: 'Shubham Seller',
  email: 'seller@college.ac.in',
  collegeId: 'col-1',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
};

const BUYER = {
  id: 'buyer-1',
  fullName: 'Ananya Buyer',
  email: 'buyer@college.ac.in',
  collegeId: 'col-1',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
};

const UNVERIFIED = {
  id: 'pending-1',
  fullName: 'Pending Student',
  email: 'pending@college.ac.in',
  collegeId: 'col-1',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'PENDING',
  accountStatus: 'ACTIVE',
};

const SAMPLE_IMAGES = [
  { id: 'i1', url: 'https://example.com/calc-front.png', alt: 'Calculator Front' },
  { id: 'i2', url: 'https://example.com/calc-side.jpg', alt: 'Calculator Side' },
  { id: 'i3', url: 'https://example.com/calc-back.webp', alt: 'Calculator Back' },
];

const LONG_DESCRIPTION = [
  'Original Casio FX-100MS 2nd Edition scientific calculator kept in excellent condition for BSc Computer Science and engineering exams.',
  'Includes slide-on hard cover, crisp two-line display, and freshly replaced battery tested across all scientific modes.',
  'Functions verified: matrices, complex numbers, regression statistics, base-n conversion, vector algebra, and equation solving.',
  'Return in clean condition without stickers or marks. Pickup available on weekdays at Central Library Entrance.',
].join('\n\n');

function TestRoutes() {
  return useRoutes(routes);
}

function renderWithAuth(initialEntry, user) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const authValue = {
    user,
    accessToken: user ? 'token' : null,
    isAuthenticated: Boolean(user),
    isInitializing: false,
    verificationStatus: user?.verificationStatus || null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    retryReadiness: vi.fn(),
  };

  return render(
    <QueryClientProvider client={qc}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <TestRoutes />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe('Product Detail Gallery, Lightbox & Owner/Buyer UX Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.style.overflow = '';
  });

  it('preserves object-contain and natural colors, supports lightbox open/nav/zoom/swipe/Escape/backdrop/scroll-lock, and falls back on broken images', () => {
    const { rerender } = render(
      <ProductImageGallery images={SAMPLE_IMAGES} title="Casio FX-100MS" resetKey="item-a" />
    );

    const mainImg = screen.getAllByRole('img', { name: 'Calculator Front' })[0];
    expect(mainImg).toHaveClass('object-contain');
    expect(mainImg).not.toHaveClass('grayscale');
    expect(mainImg).toHaveStyle({ filter: 'none', mixBlendMode: 'normal' });

    // Open lightbox by clicking main image
    fireEvent.click(screen.getByRole('button', { name: /Inspect Casio FX-100MS photo 1 full screen/i }));
    const dialog = screen.getByRole('dialog', { name: /Casio FX-100MS image viewer/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');

    // Clicking inside the image must NOT close viewer
    const lightboxImg = within(dialog).getAllByRole('img', { name: 'Calculator Front' })[0];
    expect(lightboxImg).toHaveClass('object-contain');
    expect(lightboxImg).toHaveStyle({ filter: 'none' });
    fireEvent.click(lightboxImg);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Next / keyboard right navigation
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next image' }));
    expect(within(dialog).getByText('2 / 3')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(within(dialog).getByText('3 / 3')).toBeInTheDocument();

    // Zoom in / reset controls
    fireEvent.click(within(dialog).getByRole('button', { name: 'Zoom in' }));
    expect(within(dialog).getByText('150%')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset zoom' }));
    expect(within(dialog).getByText('100%')).toBeInTheDocument();

    // Mobile swipe left advances/wraps image when zoom is 100%
    const stage = within(dialog).getByRole('button', { name: 'Previous image' }).parentElement;
    fireEvent.touchStart(stage, { touches: [{ clientX: 250, clientY: 120 }] });
    fireEvent.touchEnd(stage, { changedTouches: [{ clientX: 120, clientY: 124 }] });
    expect(within(dialog).getByText('1 / 3')).toBeInTheDocument();

    // Escape closes viewer and restores body scroll
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');

    // Open via expand icon and close by clicking backdrop
    fireEvent.click(screen.getByRole('button', { name: 'Open full-screen image viewer' }));
    const reopened = screen.getByRole('dialog');
    fireEvent.click(reopened);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Broken image fallback renders without crashing
    fireEvent.error(screen.getAllByRole('img', { name: 'Calculator Front' })[0]);
    expect(screen.getByText('Image failed to load')).toBeInTheDocument();

    // State resets cleanly when resetKey changes to a different product
    rerender(
      <ProductImageGallery
        images={[{ id: 'b1', url: 'https://example.com/other.png', alt: 'Other Product' }]}
        title="Other Item"
        resetKey="item-b"
      />
    );
    expect(screen.queryByText('Image failed to load')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Other Product' })).toBeInTheDocument();
  });

  it('shows owner management controls (Edit, Pause, Incoming Requests) and hides booking calendar on RentalDetail', async () => {
    rentalApi.getRentalDetails.mockResolvedValue({
      success: true,
      data: {
        item: {
          id: 'rent-1',
          ownerId: OWNER.id,
          owner: { id: OWNER.id, fullName: OWNER.fullName, department: 'Computer Science', academicYear: 'THIRD_YEAR' },
          college: { id: 'col-1', name: 'CampusX Institute' },
          sellerType: 'STUDENT',
          listingType: 'RENT',
          title: 'Casio FX-100MS 2nd Edition',
          description: LONG_DESCRIPTION,
          category: 'ELECTRONICS',
          brand: '',
          condition: 'LIKE_NEW',
          images: SAMPLE_IMAGES,
          pricing: { perDayPaise: 5000, perWeekPaise: 25000 },
          depositPaise: 50000,
          minRentalDays: 1,
          maxRentalDays: 14,
          pickupLocation: 'Central Library Desk',
          status: 'ACTIVE',
          createdAt: '2026-12-20T10:00:00.000Z',
        },
        relatedItems: [],
      },
    });
    rentalApi.updateRentalStatus.mockResolvedValue({ success: true });

    renderWithAuth('/rentals/rent-1', OWNER);

    expect(await screen.findByText('You own this rental listing')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Edit Listing/i })).toHaveAttribute(
      'href',
      '/dashboard/listings/rent-1/edit'
    );
    expect(screen.getByRole('link', { name: /Incoming Requests/i })).toHaveAttribute(
      'href',
      '/dashboard/booking-requests'
    );
    expect(screen.queryByRole('heading', { name: /Select Rental Dates/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Request Booking/i })).not.toBeInTheDocument();

    // Pause action works
    fireEvent.click(screen.getByRole('button', { name: /Pause Listing/i }));
    await waitFor(() => {
      expect(rentalApi.updateRentalStatus).toHaveBeenCalledWith('rent-1', 'PAUSED');
    });

    // Empty optional Brand field is hidden from specifications
    expect(screen.queryByText('Brand')).not.toBeInTheDocument();
    expect(screen.queryByText('Not specified')).not.toBeInTheDocument();

    // Read More / Read Less expands long description
    const readMore = screen.getByRole('button', { name: /Read More/i });
    fireEvent.click(readMore);
    expect(screen.getByRole('button', { name: /Read Less/i })).toBeInTheDocument();
  });

  it('shows disabled booking reason to another verified student and protects unverified students', async () => {
    rentalApi.getRentalDetails.mockResolvedValue({
      success: true,
      data: {
        item: {
          id: 'rent-1',
          ownerId: OWNER.id,
          owner: { id: OWNER.id, fullName: OWNER.fullName, department: 'Computer Science' },
          college: { id: 'col-1', name: 'CampusX Institute' },
          sellerType: 'STUDENT',
          listingType: 'RENT',
          title: 'Casio FX-100MS',
          description: LONG_DESCRIPTION,
          category: 'ELECTRONICS',
          brand: 'CASIO',
          condition: 'LIKE_NEW',
          images: SAMPLE_IMAGES,
          pricing: { perDayPaise: 5000 },
          depositPaise: 50000,
          minRentalDays: 1,
          maxRentalDays: 10,
          pickupLocation: 'Library Entrance',
          status: 'ACTIVE',
          createdAt: '2026-12-20T10:00:00.000Z',
        },
        relatedItems: [],
      },
    });
    bookingApi.getAvailability.mockResolvedValue({
      success: true,
      data: { itemId: 'rent-1', itemStatus: 'ACTIVE', bookable: true, timeZone: 'Asia/Kolkata', blockedRanges: [] },
    });

    const { unmount } = renderWithAuth('/rentals/rent-1', BUYER);
    expect(await screen.findByRole('heading', { name: /Select Rental Dates/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Request Booking/i })).toBeDisabled();
    expect(
      screen.getByText(/Select an available start date above to begin your booking/i)
    ).toBeInTheDocument();
    unmount();

    // Unverified student is redirected away from rental booking detail
    renderWithAuth('/rentals/rent-1', UNVERIFIED);
    expect(screen.queryByRole('button', { name: /Request Booking/i })).not.toBeInTheDocument();
  });

  it('hides buyer checkout on ProductDetail for listing owner and preserves College Store identity', async () => {
    marketplaceApi.getProductDetails.mockResolvedValueOnce({
      success: true,
      data: {
        item: {
          id: 'prod-own',
          ownerId: OWNER.id,
          owner: { id: OWNER.id, fullName: OWNER.fullName, department: 'Computer Science' },
          sellerType: 'STUDENT',
          listingType: 'SALE_AND_RENT',
          title: 'My ClassWiz Calculator',
          description: 'Excellent condition calculator.',
          category: 'ENGINEERING',
          condition: 'LIKE_NEW',
          salePricePaise: 85000,
          pricing: { perDayPaise: 6000 },
          depositPaise: 40000,
          availableQuantity: 2,
          pickupLocation: 'Canteen',
          status: 'ACTIVE',
          images: SAMPLE_IMAGES,
        },
      },
    });

    const { unmount } = renderWithAuth('/products/prod-own', OWNER);
    expect(await screen.findByText(/Buyer checkout and rental booking controls are hidden/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reserve Stock/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Buy Now/i })).not.toBeInTheDocument();
    unmount();

    marketplaceApi.getProductDetails.mockResolvedValueOnce({
      success: true,
      data: {
        item: {
          id: 'prod-college',
          ownerId: null,
          sellerType: 'COLLEGE',
          listingType: 'SALE',
          storeIdentity: { isOfficialStore: true, storeName: 'TRCAC Official Store' },
          owner: { id: null, fullName: 'TRCAC Official Store', isOfficialStore: true },
          title: 'Official Cotton Lab Coat',
          description: 'Brand-new official lab coat.',
          category: 'LABORATORY',
          condition: 'NEW',
          salePricePaise: 49900,
          availableQuantity: 10,
          pickupLocation: 'College Store Counter',
          status: 'ACTIVE',
          images: SAMPLE_IMAGES,
        },
      },
    });

    renderWithAuth('/products/prod-college', BUYER);
    expect((await screen.findAllByText('TRCAC Official Store')).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Seller Reputation/i)).not.toBeInTheDocument();
  });
});
