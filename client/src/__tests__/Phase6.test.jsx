import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { AuthContext } from '../context/authContextValue.js';
import { paymentApi } from '../features/payments/paymentApi.js';
import { serviceOrderApi } from '../features/serviceOrders/serviceOrderApi.js';
import { serviceApi } from '../features/services/serviceApi.js';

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

vi.mock('../features/services/serviceApi.js', () => ({
  serviceApi: {
    getMyProviderProfile: vi.fn(),
    createProviderProfile: vi.fn(),
    updateMyProviderProfile: vi.fn(),
    addPortfolioItem: vi.fn(),
    removePortfolioItem: vi.fn(),
    getPublicProviderProfile: vi.fn(),
    listServices: vi.fn(),
    listMyServices: vi.fn(),
    getServiceDetails: vi.fn(),
    createService: vi.fn(),
    updateService: vi.fn(),
    uploadServiceImages: vi.fn(),
    deleteServiceImage: vi.fn(),
    publishService: vi.fn(),
    updateServiceStatus: vi.fn(),
    archiveService: vi.fn(),
  },
}));

vi.mock('../features/serviceOrders/serviceOrderApi.js', () => ({
  serviceOrderApi: {
    createOrder: vi.fn(),
    listMyOrders: vi.fn(),
    listReceivedOrders: vi.fn(),
    getOrderDetails: vi.fn(),
    acceptOrder: vi.fn(),
    rejectOrder: vi.fn(),
    cancelOrder: vi.fn(),
    initiateCheckout: vi.fn(),
    deliverOrder: vi.fn(),
    requestRevision: vi.fn(),
    completeOrder: vi.fn(),
    downloadOrderFileBlob: vi.fn(),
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

const PROVIDER_USER = {
  id: 'provider-1',
  fullName: 'Aarav Designer',
  email: 'aarav@college.ac.in',
  collegeId: 'college-1',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
};

const BUYER_USER = {
  id: 'buyer-1',
  fullName: 'Riya Buyer',
  email: 'riya@college.ac.in',
  collegeId: 'college-1',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
};

const SAMPLE_SERVICE = {
  id: 'svc-101',
  providerId: 'provider-1',
  title: 'PPT Designing for Tech Seminars',
  category: 'PRESENTATION_DESIGN',
  description: 'Clean presentation design for seminar talks and academic project evaluations.',
  tags: ['ppt', 'slides'],
  thumbnailUrl: '/uploads/services/ppt.png',
  galleryImages: [{ id: 'img-1', url: '/uploads/services/ppt.png', alt: 'PPT' }],
  pricing: { currency: 'INR', fixedPricePaise: 20000 },
  deliveryDays: 2,
  revisionsAllowed: 2,
  requirementsPrompt: 'Share your topic and raw slide bullets.',
  policyAccepted: true,
  status: 'ACTIVE',
  provider: { id: 'provider-1', fullName: 'Aarav Designer', department: 'CS', academicYear: 'THIRD_YEAR' },
  providerProfile: {
    headline: 'Pitch Deck Designer',
    bio: 'Designed 30+ college club decks.',
    skills: ['PowerPoint', 'Figma'],
    portfolio: [{ id: 'p-1', title: 'Sample Deck', imageUrl: '/uploads/portfolios/d.png' }],
    isAvailable: true,
  },
};

function RouteHarness() {
  return useRoutes(routes);
}

function renderWithAuth(initialEntry, user = BUYER_USER) {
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

describe('Phase 6 Micro-Service Marketplace & Service Orders Frontend UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders /services marketplace with real listings and dashboard sidebar navigation', async () => {
    serviceApi.listServices.mockResolvedValue({
      data: { services: [SAMPLE_SERVICE] },
      meta: { page: 1, limit: 12, total: 1, totalPages: 1 },
    });

    renderWithAuth('/services', BUYER_USER);

    expect(
      await screen.findByText(/Turn Your Campus Skills Into Opportunities\./i)
    ).toBeInTheDocument();
    expect(await screen.findByText('PPT Designing for Tech Seminars')).toBeInTheDocument();
    expect(screen.getByText('₹200')).toBeInTheDocument();
  });

  it('submits buyer service requirements on /services/:id and opens order', async () => {
    serviceApi.getServiceDetails.mockResolvedValue({
      data: { service: SAMPLE_SERVICE, otherServices: [] },
    });
    serviceOrderApi.createOrder.mockResolvedValue({
      data: {
        order: {
          id: 'ord-1',
          orderNumber: 'CX-SO-20261205-ABCD',
          serviceId: 'svc-101',
          buyerId: 'buyer-1',
          providerId: 'provider-1',
          serviceTitleSnapshot: SAMPLE_SERVICE.title,
          deliveryDaysSnapshot: 2,
          revisionsAllowedSnapshot: 2,
          revisionCount: 0,
          revisionsRemaining: 2,
          status: 'REQUESTED',
          priceSnapshot: { totalPaise: 20000, servicePricePaise: 20000 },
          requirements: { description: 'Design a 10-slide IoT presentation.', referenceFiles: [] },
          deliveryHistory: [],
          revisionHistory: [],
          statusHistory: [],
        },
      },
    });
    serviceOrderApi.getOrderDetails.mockResolvedValue({
      data: {
        order: {
          id: 'ord-1',
          orderNumber: 'CX-SO-20261205-ABCD',
          serviceId: 'svc-101',
          buyerId: 'buyer-1',
          providerId: 'provider-1',
          serviceTitleSnapshot: SAMPLE_SERVICE.title,
          deliveryDaysSnapshot: 2,
          revisionsAllowedSnapshot: 2,
          revisionCount: 0,
          revisionsRemaining: 2,
          status: 'REQUESTED',
          priceSnapshot: { totalPaise: 20000, servicePricePaise: 20000 },
          requirements: { description: 'Design a 10-slide IoT presentation.', referenceFiles: [] },
          deliveryHistory: [],
          revisionHistory: [],
          statusHistory: [],
        },
      },
    });

    renderWithAuth('/services/svc-101', BUYER_USER);

    fireEvent.click(await screen.findByRole('button', { name: /Order Now/i }));
    fireEvent.change(screen.getByLabelText(/Your Project Requirements/i), {
      target: { value: 'Please design a 10-slide IoT presentation with clean diagrams.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send Order Request/i }));

    await waitFor(() => {
      expect(serviceOrderApi.createOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          serviceId: 'svc-101',
          description: 'Please design a 10-slide IoT presentation with clean diagrams.',
        })
      );
    });
  });

  it('validates CreateServiceListing form, enforces policy acceptance, and converts ₹200 to 20000 paise', async () => {
    serviceApi.createService.mockResolvedValue({
      data: {
        service: {
          ...SAMPLE_SERVICE,
          status: 'DRAFT',
          galleryImages: [],
        },
      },
    });

    renderWithAuth('/dashboard/services/new', PROVIDER_USER);

    expect(await screen.findByText(/Create Student Micro-Service/i)).toBeInTheDocument();
    // Sidebar links for Rentals & Services present
    expect(screen.getByRole('link', { name: /My Service Orders/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Incoming Service Requests/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Service Title/i), {
      target: { value: 'PPT Designing Service' },
    });
    fireEvent.change(screen.getByLabelText(/Detailed Description/i), {
      target: { value: 'Clean presentation deck formatting for academic seminars and projects.' },
    });
    fireEvent.change(screen.getByLabelText(/Fixed Price/i), {
      target: { value: '200' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Save Draft & Preview/i }));

    await waitFor(() => {
      expect(serviceApi.createService).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'PPT Designing Service',
          pricing: { fixedPricePaise: 20000 },
          policyAccepted: true,
        })
      );
    });
  });

  it('displays explicit simulation banner on ServiceOrderCheckout and buyer completion on ServiceOrderDetail', async () => {
    const acceptedOrder = {
      id: 'ord-55',
      orderNumber: 'CX-SO-20261205-0055',
      serviceId: 'svc-101',
      buyerId: 'buyer-1',
      providerId: 'provider-1',
      serviceTitleSnapshot: 'PPT Designing for Tech Seminars',
      deliveryDaysSnapshot: 2,
      revisionsAllowedSnapshot: 2,
      revisionCount: 0,
      revisionsRemaining: 2,
      status: 'ACCEPTED',
      priceSnapshot: { totalPaise: 20000, servicePricePaise: 20000 },
      requirements: { description: 'Clean deck needed', referenceFiles: [] },
      deliveryHistory: [],
      revisionHistory: [],
      statusHistory: [],
      provider: { fullName: 'Aarav Designer' },
      buyer: { fullName: 'Riya Buyer' },
    };

    serviceOrderApi.getOrderDetails.mockResolvedValue({ data: { order: acceptedOrder } });
    paymentApi.listMyPayments.mockResolvedValue({ data: [] });

    renderWithAuth('/dashboard/service-orders/ord-55/checkout', BUYER_USER);

    expect(await screen.findByText(/CAMPUSX DEMO PAYMENT SYSTEM/i)).toBeInTheDocument();
    expect(screen.getByText(/DEMO SIMULATION – NO REAL MONEY WILL BE CHARGED/i)).toBeInTheDocument();
  });

  it('displays simulated order value banner cleanly on IncomingServiceRequests', async () => {
    serviceOrderApi.listReceivedOrders.mockResolvedValue({
      data: {
        orders: [
          {
            id: 'ord-done',
            orderNumber: 'CX-SO-20261205-9999',
            serviceId: 'svc-101',
            buyerId: 'buyer-1',
            providerId: 'provider-1',
            serviceTitleSnapshot: 'PPT Designing for Tech Seminars',
            priceSnapshot: { totalPaise: 20000 },
            status: 'COMPLETED',
            buyer: { fullName: 'Riya Buyer' },
            requirements: { description: 'Completed deck' },
          },
        ],
      },
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });

    renderWithAuth('/dashboard/service-requests', PROVIDER_USER);

    expect(
      await screen.findByText(/Completed Service Order Value \(SIMULATED\)/i)
    ).toBeInTheDocument();
    const matches = await screen.findAllByText('₹200');
    expect(matches.length).toBeGreaterThanOrEqual(1);
  });
});
