import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { AuthContext } from '../context/authContextValue.js';
import { marketplaceApi } from '../features/marketplace/marketplaceApi.js';
import { paymentApi } from '../features/payments/paymentApi.js';
import { adminApi } from '../features/admin/adminApi.js';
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

vi.mock('../features/marketplace/marketplaceApi.js', () => ({
  marketplaceApi: {
    listProducts: vi.fn(),
    getProductDetails: vi.fn(),
    listMyListings: vi.fn(),
    getMySummary: vi.fn(),
    createListing: vi.fn(),
    updateListing: vi.fn(),
    uploadListingImages: vi.fn(),
    deleteListingImage: vi.fn(),
    submitListing: vi.fn(),
    updateListingStatus: vi.fn(),
    archiveListing: vi.fn(),
    getCollegeStoreInfo: vi.fn(),
    listCollegeStoreProducts: vi.fn(),
    getCollegeStoreProduct: vi.fn(),
    createPurchaseOrder: vi.fn(),
    listMyPurchaseOrders: vi.fn(),
    getPurchaseOrder: vi.fn(),
    updatePurchaseOrderStatus: vi.fn(),
    cancelPurchaseOrder: vi.fn(),
    adminGetStoreAnalytics: vi.fn(),
    adminListStoreProducts: vi.fn(),
    adminCreateStoreProduct: vi.fn(),
    adminUpdateStoreProduct: vi.fn(),
    adminUploadStoreImages: vi.fn(),
    adminDeleteStoreImage: vi.fn(),
    adminPublishStoreProduct: vi.fn(),
    adminUpdateStoreProductStatus: vi.fn(),
    adminListStoreOrders: vi.fn(),
    adminUpdateStoreOrderStatus: vi.fn(),
    adminCancelStoreOrder: vi.fn(),
    adminListStoreBookings: vi.fn(),
    adminAcceptStoreBooking: vi.fn(),
    adminRejectStoreBooking: vi.fn(),
    adminGenerateStorePickupToken: vi.fn(),
    adminConsumeStoreReturnToken: vi.fn(),
  },
}));

vi.mock('../features/payments/paymentApi.js', () => ({
  paymentApi: {
    initiateCheckout: vi.fn(),
    initiatePurchaseCheckout: vi.fn(),
    mockComplete: vi.fn(),
    verifyRazorpay: vi.fn(),
    checkPaymentStatus: vi.fn(),
    listPaymentRefunds: vi.fn(),
    createPaymentRefund: vi.fn(),
    listMyPayments: vi.fn(),
    getPaymentById: vi.fn(),
  },
}));

vi.mock('../features/rentals/rentalApi.js', () => ({
  rentalApi: {
    listRentals: vi.fn(),
    listMyRentals: vi.fn(),
    getRentalDetails: vi.fn(),
  },
}));

vi.mock('../features/admin/adminApi.js', () => ({
  adminApi: {
    getColleges: vi.fn(),
    listRentals: vi.fn(),
    moderateRentalStatus: vi.fn(),
    moderateRentalApproval: vi.fn(),
    downloadCsvExport: vi.fn(),
  },
}));

const VERIFIED_STUDENT = {
  id: 'stu-1',
  fullName: 'Riya Student',
  email: 'riya@cxit.edu.in',
  collegeId: 'col-1',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
};

const STORE_ADMIN = {
  id: 'adm-1',
  fullName: 'Campus Admin',
  email: 'admin@cxit.edu.in',
  collegeId: 'col-1',
  role: 'ADMIN',
  accountStatus: 'ACTIVE',
};

function TestRoutes() {
  return useRoutes(routes);
}

function renderRoute(initialEntry, user = VERIFIED_STUDENT) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const authValue = {
    user,
    isAuthenticated: Boolean(user),
    isInitializing: false,
    backendStatus: 'ready',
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

describe('CampusX Hybrid E-Commerce Frontend Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    marketplaceApi.listProducts.mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 'prod-1',
            title: 'Casio fx-991EX Used Calculator',
            category: 'ENGINEERING',
            condition: 'LIKE_NEW',
            listingType: 'SALE_AND_RENT',
            sellerType: 'STUDENT',
            salePricePaise: 65000,
            pricing: { perDayPaise: 4000, perWeekPaise: 20000 },
            depositPaise: 20000,
            availableQuantity: 2,
            pickupLocation: 'Main Library',
            owner: { id: 'seller-1', fullName: 'Aarav Seller' },
            images: [{ id: 'img-1', url: '/uploads/rentals/calc.png', alt: 'Calc' }],
          },
          {
            id: 'prod-2',
            title: 'Official Campus Lab Coat',
            category: 'LABORATORY',
            condition: 'NEW',
            listingType: 'SALE',
            sellerType: 'COLLEGE',
            salePricePaise: 59900,
            availableQuantity: 8,
            pickupLocation: 'College Store Counter',
            owner: { id: null, fullName: 'Official College Store' },
            images: [{ id: 'img-2', url: '/uploads/rentals/coat.png', alt: 'Coat' }],
          },
        ],
        pagination: { page: 1, limit: 12, total: 2, totalPages: 1 },
      },
    });
  });

  it('renders unified hybrid navigation and Home search + tagline', async () => {
    renderRoute('/');
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /Rent\. Buy\. Sell\. Share\. Earn\. Connect\./i,
      })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Open navigation menu/i }));
    expect(screen.getAllByRole('link', { name: /^Buy$/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /^Rentals$/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /College Store/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /^Sell$/i }).length).toBeGreaterThan(0);
  });

  it('renders BuyMarketplace catalog distinguishing Student Used vs Official College Store items', async () => {
    renderRoute('/buy');
    expect(await screen.findByText('Casio fx-991EX Used Calculator')).toBeInTheDocument();
    expect(screen.getByText('Official Campus Lab Coat')).toBeInTheDocument();
    expect(screen.getByText(/₹650/i)).toBeInTheDocument();
    expect(screen.getByText(/₹599/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /New \(College Store\)/i }));
    await waitFor(() => {
      expect(marketplaceApi.listProducts).toHaveBeenLastCalledWith(
        expect.objectContaining({ mode: 'buy', sellerType: 'COLLEGE' })
      );
    });
  });

  it('renders CollegeStore catalog and ProductDetail purchase order flow', async () => {
    marketplaceApi.getCollegeStoreInfo.mockResolvedValue({
      success: true,
      data: {
        store: {
          storeName: 'CXIT Official College Store',
          storeDescription: 'Campus essentials counter.',
        },
      },
    });
    marketplaceApi.listCollegeStoreProducts.mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 'prod-2',
            title: 'Official Campus Lab Coat',
            category: 'LABORATORY',
            condition: 'NEW',
            listingType: 'SALE',
            sellerType: 'COLLEGE',
            salePricePaise: 59900,
            availableQuantity: 8,
            pickupLocation: 'College Store Counter',
            owner: { id: null, fullName: 'CXIT Official College Store' },
            images: [],
          },
        ],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
      },
    });

    renderRoute('/college-store');
    expect(
      await screen.findByRole('heading', { name: 'CXIT Official College Store' })
    ).toBeInTheDocument();
    expect(await screen.findByText('Official Campus Lab Coat')).toBeInTheDocument();
  });

  it('supports ProductDetail quantity buy and redirects cleanly to checkout', async () => {
    marketplaceApi.getProductDetails.mockResolvedValue({
      success: true,
      data: {
        item: {
          id: 'prod-1',
          title: 'Casio fx-991EX Used Calculator',
          description: 'Used one semester, crisp display.',
          category: 'ENGINEERING',
          condition: 'LIKE_NEW',
          listingType: 'SALE_AND_RENT',
          sellerType: 'STUDENT',
          salePricePaise: 65000,
          pricing: { perDayPaise: 4000, perWeekPaise: 20000 },
          depositPaise: 20000,
          minRentalDays: 1,
          maxRentalDays: 14,
          availableQuantity: 3,
          pickupLocation: 'Main Library',
          owner: { id: 'seller-1', fullName: 'Aarav Seller', department: 'CS' },
          images: [{ id: 'img-1', url: '/uploads/rentals/calc.png', alt: 'Calc' }],
        },
      },
    });
    marketplaceApi.createPurchaseOrder.mockResolvedValue({
      success: true,
      data: { order: { id: 'po-99', orderStatus: 'PENDING_PAYMENT' } },
    });
    marketplaceApi.getPurchaseOrder.mockResolvedValue({
      success: true,
      data: {
        order: {
          id: 'po-99',
          orderNumber: 'CXP-20261218-XYZ123',
          orderStatus: 'PENDING_PAYMENT',
          paymentStatus: 'PENDING',
          sellerType: 'STUDENT',
          buyerId: VERIFIED_STUDENT.id,
          totalPaise: 130000,
          items: [{ title: 'Casio fx-991EX Used Calculator', quantity: 2 }],
        },
      },
    });
    paymentApi.listMyPayments.mockResolvedValue({ success: true, data: [] });

    renderRoute('/products/prod-1');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Casio fx-991EX Used Calculator' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Increase quantity/i }));
    fireEvent.click(screen.getByRole('button', { name: /Reserve Stock & Proceed to Checkout/i }));

    await waitFor(() => {
      expect(marketplaceApi.createPurchaseOrder).toHaveBeenCalledWith(
        expect.objectContaining({ listingId: 'prod-1', quantity: 2 }),
        expect.any(String)
      );
    });
    expect(await screen.findByText('CXP-20261218-XYZ123')).toBeInTheDocument();
  });

  it('renders AdminCollegeStore with Test Mode gross sales disclaimer and AdminListings approval controls', async () => {
    marketplaceApi.adminGetStoreAnalytics.mockResolvedValue({
      success: true,
      data: {
        reportingDisclaimer:
          'Test Mode / Simulated reporting only. Figures reflect gross sales and order counts, not settled bank payouts or net earnings.',
        inventory: { totalActiveProducts: 3, availableUnits: 20, lowStockCount: 1 },
        grossReporting: { collegeStoreGrossSalesPaise: 259800 },
      },
    });
    marketplaceApi.adminListStoreProducts.mockResolvedValue({
      success: true,
      data: { items: [] },
    });
    marketplaceApi.adminListStoreOrders.mockResolvedValue({
      success: true,
      data: { orders: [] },
    });
    marketplaceApi.adminListStoreBookings.mockResolvedValue({
      success: true,
      data: { bookings: [] },
    });

    renderRoute('/admin/college-store', STORE_ADMIN);
    expect(await screen.findByText('Official College Store Console')).toBeInTheDocument();
    expect(screen.getByText(/Test Mode \/ Simulated reporting only/i)).toBeInTheDocument();

    adminApi.getColleges.mockResolvedValue({ success: true, data: { colleges: [] } });
    adminApi.listRentals.mockResolvedValue({
      success: true,
      data: {
        listings: [
          {
            id: 'mod-1',
            title: 'Used Study Lamp',
            category: 'HOSTEL',
            listingType: 'SALE',
            moderationStatus: 'PENDING_APPROVAL',
            status: 'DRAFT',
            salePricePaise: 30000,
            owner: { fullName: 'Student Seller' },
          },
        ],
        pagination: { page: 1, totalPages: 1 },
      },
    });
    adminApi.moderateRentalApproval.mockResolvedValue({
      success: true,
      data: { listing: { id: 'mod-1', moderationStatus: 'APPROVED', status: 'ACTIVE' } },
    });

    renderRoute('/admin/listings', STORE_ADMIN);
    expect(await screen.findByText('Used Study Lamp')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Approve Listing/i }));
    await waitFor(() => {
      expect(adminApi.moderateRentalApproval).toHaveBeenCalledWith('mod-1', {
        moderationStatus: 'APPROVED',
        reason: 'Listing verified and approved by CampusX Admin.',
      });
    });
  });

  it('renders MyMarketplace with all 7 seller/buyer tabs and RentalMarketplace sellerType filter', async () => {
    marketplaceApi.getMySummary.mockResolvedValue({
      success: true,
      data: {
        summary: {
          totalListingsCount: 2,
          activeListingsCount: 1,
          purchasesAsBuyerCount: 1,
          salesAsSellerCount: 0,
        },
      },
    });
    marketplaceApi.listMyListings.mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 'mine-1',
            title: 'Used Graphics Tablet',
            listingType: 'SALE',
            moderationStatus: 'APPROVED',
            status: 'ACTIVE',
            salePricePaise: 120000,
            availableQuantity: 1,
            soldQuantity: 0,
          },
        ],
      },
    });
    marketplaceApi.listMyPurchaseOrders.mockResolvedValue({
      success: true,
      data: { orders: [] },
    });

    renderRoute('/dashboard/marketplace');
    expect(await screen.findByText('Used Graphics Tablet')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /My Listings/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /My Orders/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Sales History/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^All \(/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Active \(/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Pending Approval \(/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Sold \(/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Paused \(/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Rentals \(/i })).toBeInTheDocument();

    rentalApi.listRentals.mockResolvedValue({
      success: true,
      data: { items: [] },
      meta: { total: 0, page: 1, totalPages: 1 },
    });

    renderRoute('/rentals');
    const ownerSelect = await screen.findByLabelText('Filter rentals by owner type');
    fireEvent.change(ownerSelect, { target: { value: 'COLLEGE' } });
    await waitFor(() => {
      expect(rentalApi.listRentals).toHaveBeenCalledWith(
        expect.objectContaining({ sellerType: 'COLLEGE' })
      );
    });
  });

  it('guards /buy cleanly for guests and verifies AdminCollegeStore pause/return verification + EditRentalListing hybrid sale support', async () => {
    marketplaceApi.listProducts.mockClear();
    const { unmount } = renderRoute('/buy', null);
    expect(await screen.findByText('Verified Student Access Required')).toBeInTheDocument();
    expect(marketplaceApi.listProducts).not.toHaveBeenCalled();
    unmount();

    marketplaceApi.adminGetStoreAnalytics.mockResolvedValue({
      success: true,
      data: {
        reportingDisclaimer: 'Test Mode / Simulated reporting only.',
        inventory: { totalActiveProducts: 1, availableUnits: 5, lowStockCount: 0 },
        grossReporting: { collegeStoreGrossSalesPaise: 0 },
      },
    });
    marketplaceApi.adminListStoreProducts.mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 'store-p1',
            title: 'Official Graphing Kit',
            listingType: 'SALE_AND_RENT',
            status: 'ACTIVE',
            salePricePaise: 50000,
            pricing: { perDayPaise: 4000 },
            availableQuantity: 5,
            reservedQuantity: 0,
            soldQuantity: 0,
            images: [],
          },
        ],
      },
    });
    marketplaceApi.adminListStoreOrders.mockResolvedValue({ success: true, data: { orders: [] } });
    marketplaceApi.adminListStoreBookings.mockResolvedValue({
      success: true,
      data: {
        bookings: [
          {
            id: 'bk-store-1',
            bookingNumber: 'CXB-STORE-01',
            status: 'ACTIVE',
            startDate: '2026-12-20',
            endDate: '2026-12-22',
            item: { title: 'Official Graphing Kit' },
            renter: { fullName: 'Riya Student' },
          },
        ],
      },
    });
    marketplaceApi.adminUpdateStoreProductStatus.mockResolvedValue({ success: true });
    marketplaceApi.adminConsumeStoreReturnToken.mockResolvedValue({ success: true });

    const { unmount: unmountAdmin } = renderRoute('/admin/college-store', STORE_ADMIN);
    expect(await screen.findByText('Official Graphing Kit')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    await waitFor(() => {
      expect(marketplaceApi.adminUpdateStoreProductStatus).toHaveBeenCalledWith('store-p1', 'PAUSED');
    });

    fireEvent.click(screen.getByRole('button', { name: /College Rentals \(1\)/i }));
    const returnInput = await screen.findByLabelText('Return verification code for CXB-STORE-01');
    fireEvent.change(returnInput, { target: { value: 'RET-9988' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify Return' }));
    await waitFor(() => {
      expect(marketplaceApi.adminConsumeStoreReturnToken).toHaveBeenCalledWith('bk-store-1', {
        code: 'RET-9988',
      });
    });
    unmountAdmin();

    rentalApi.getRentalDetails.mockResolvedValue({
      success: true,
      data: {
        item: {
          id: 'sale-edit-1',
          ownerId: VERIFIED_STUDENT.id,
          title: 'Used Algorithms Textbook',
          description: 'Clean hardcover algorithms book used for one semester.',
          category: 'BOOKS',
          condition: 'LIKE_NEW',
          listingType: 'SALE',
          status: 'ACTIVE',
          salePricePaise: 45000,
          pricing: { perDayPaise: null, perWeekPaise: null },
          depositPaise: 0,
          stockQuantity: 2,
          pickupLocation: 'Library Desk',
          images: [],
        },
      },
    });
    marketplaceApi.updateListing.mockResolvedValue({ success: true, data: { item: { id: 'sale-edit-1' } } });

    renderRoute('/dashboard/listings/sale-edit-1/edit');
    expect(await screen.findByText('Edit Marketplace Listing')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Save Marketplace Changes/i }));
    await waitFor(() => {
      expect(marketplaceApi.updateListing).toHaveBeenCalledWith(
        'sale-edit-1',
        expect.objectContaining({
          listingType: 'SALE',
          salePricePaise: 45000,
          stockQuantity: 2,
        })
      );
    });
  });
});
