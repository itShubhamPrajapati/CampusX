import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { AuthContext } from '../context/authContextValue.js';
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

const VERIFIED_STUDENT = {
  id: 'student-1',
  fullName: 'Aarav Sharma',
  email: 'aarav@college.ac.in',
  collegeId: 'college-1',
  college: { id: 'college-1', name: 'CampusX Institute' },
  studentId: 'CS-2026-01',
  department: 'Computer Science',
  academicYear: 'SECOND_YEAR',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
};

const SAMPLE_LISTING = {
  id: 'listing-1',
  ownerId: 'student-1',
  owner: {
    id: 'student-1',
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
  images: [
    {
      id: 'img-1',
      url: '/uploads/rentals/calc.jpg',
      publicId: 'rentals/calc.jpg',
      storageProvider: 'local',
      alt: 'Calculator',
    },
  ],
  pricing: { perDayPaise: 5000, perWeekPaise: 25000 },
  depositPaise: 50000,
  minRentalDays: 1,
  maxRentalDays: 14,
  pickupLocation: 'Central Library Desk',
  pickupInstructions: 'Weekdays 10 AM - 4 PM',
  status: 'ACTIVE',
  createdAt: '2026-12-05T06:00:00.000Z',
};

function TestRoutesHost() {
  return useRoutes(routes);
}

function renderWithStudent(initialEntry, userOverride = VERIFIED_STUDENT) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue = {
    user: userOverride,
    accessToken: userOverride ? 'valid-access-token' : null,
    isAuthenticated: Boolean(userOverride),
    isInitializing: false,
    verificationStatus: userOverride?.verificationStatus || null,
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

describe('CampusX Phase 3 Rental Marketplace & Listing Management UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading and empty state on /rentals, then renders search and filters', async () => {
    rentalApi.listRentals.mockResolvedValue({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 12, total: 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    });

    renderWithStudent('/rentals');

    expect(screen.getByText(/Loading campus rental listings/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/No active listings in your college yet/i)).toBeInTheDocument();
    });

    // Search and category filter trigger updated API query
    const searchInput = screen.getByLabelText(/Search rental items/i);
    fireEvent.change(searchInput, { target: { value: 'Calculator' } });

    const photographyBtn = screen.getByRole('button', { name: 'Photography' });
    fireEvent.click(photographyBtn);

    await waitFor(() => {
      expect(rentalApi.listRentals).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'PHOTOGRAPHY',
          search: 'Calculator',
        })
      );
    });
  });

  it('validates Create Rental Listing form and converts rupee inputs into integer paise', async () => {
    rentalApi.createRental.mockResolvedValue({
      success: true,
      data: { item: { ...SAMPLE_LISTING, status: 'DRAFT', images: [] } },
    });

    renderWithStudent('/dashboard/listings/new');

    // Submit empty form -> validation errors
    fireEvent.click(screen.getByRole('button', { name: /Create Draft & Continue/i }));
    await waitFor(() => {
      expect(screen.getByText(/Title must be at least 5 characters/i)).toBeInTheDocument();
      expect(screen.getByText(/Description must be at least 20 characters/i)).toBeInTheDocument();
    });

    // Fill valid fields
    fireEvent.change(screen.getByLabelText(/Item Title/i), {
      target: { value: 'Casio FX-991EX Scientific Calculator' },
    });
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: 'Clean calculator with solar + battery backup, ideal for exams.' },
    });
    fireEvent.change(screen.getByLabelText(/Per Day Price/i), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText(/Per Week Price/i), { target: { value: '250' } });
    fireEvent.change(screen.getByLabelText(/Security Deposit/i), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText(/Campus Pickup Location/i), {
      target: { value: 'Central Library Desk' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Create Draft & Continue/i }));

    await waitFor(() => {
      expect(rentalApi.createRental).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Casio FX-991EX Scientific Calculator',
          pricing: { perDayPaise: 5000, perWeekPaise: 25000 },
          depositPaise: 50000,
        })
      );
    });
  });

  it('supports editing an existing listing on /dashboard/listings/:id/edit', async () => {
    rentalApi.getRentalDetails.mockResolvedValue({
      success: true,
      data: { item: SAMPLE_LISTING, relatedItems: [] },
    });
    rentalApi.updateRental.mockResolvedValue({
      success: true,
      data: { item: { ...SAMPLE_LISTING, title: 'Updated Casio Calculator' } },
    });

    renderWithStudent('/dashboard/listings/listing-1/edit');

    await waitFor(() => {
      expect(screen.getByDisplayValue('Casio FX-991EX Scientific Calculator')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Item Title/i), {
      target: { value: 'Updated Casio Calculator' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(rentalApi.updateRental).toHaveBeenCalledWith(
        'listing-1',
        expect.objectContaining({ title: 'Updated Casio Calculator' })
      );
    });
  });

  it('supports Pause, Resume, and Archive confirmation on /dashboard/listings', async () => {
    let currentItem = { ...SAMPLE_LISTING };
    rentalApi.listMyRentals.mockImplementation(async () => ({
      success: true,
      data: { items: [currentItem] },
      meta: { page: 1, limit: 12, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    }));
    rentalApi.updateRentalStatus.mockImplementation(async (_id, nextStatus) => {
      currentItem = { ...currentItem, status: nextStatus };
      return { success: true, data: { item: currentItem } };
    });
    rentalApi.archiveRental.mockImplementation(async () => {
      currentItem = { ...currentItem, status: 'ARCHIVED' };
      return { success: true, data: { item: currentItem } };
    });

    renderWithStudent('/dashboard/listings');

    await waitFor(() => {
      expect(screen.getByText('Casio FX-991EX Scientific Calculator')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Pause$/i }));
    await waitFor(() => {
      expect(rentalApi.updateRentalStatus).toHaveBeenCalledWith('listing-1', 'PAUSED');
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Resume$/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Resume$/i }));
    await waitFor(() => {
      expect(rentalApi.updateRentalStatus).toHaveBeenCalledWith('listing-1', 'ACTIVE');
    });

    // Archive requires confirmation
    fireEvent.click(screen.getByRole('button', { name: /^Archive$/i }));
    expect(screen.getByText(/Confirm archive\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Archive/i }));

    await waitFor(() => {
      expect(rentalApi.archiveRental).toHaveBeenCalledWith('listing-1');
    });
  });

  it('redirects unverified/guest users away from protected listing creation route', async () => {
    renderWithStudent('/dashboard/listings/new', null);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in to CampusX/i })).toBeInTheDocument();
    });
  });
});
