import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { AuthContext } from '../context/authContextValue.js';

vi.mock('../features/rentals/rentalApi.js', () => ({
  rentalApi: {
    listRentals: vi.fn().mockResolvedValue({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 12, total: 0, totalPages: 1 },
    }),
    listMyRentals: vi.fn().mockResolvedValue({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 3, total: 4, totalPages: 2 },
    }),
  },
}));

vi.mock('../features/services/serviceApi.js', () => ({
  serviceApi: {
    listServices: vi.fn().mockResolvedValue({
      success: true,
      data: { services: [] },
      meta: { page: 1, limit: 12, total: 0, totalPages: 1 },
    }),
  },
}));

vi.mock('../features/bookings/bookingApi.js', () => ({
  bookingApi: {
    listMyBookings: vi.fn().mockResolvedValue({
      success: true,
      data: { bookings: [] },
      meta: { page: 1, limit: 3, total: 2, totalPages: 1 },
    }),
    listReceivedBookings: vi.fn().mockResolvedValue({
      success: true,
      data: { bookings: [] },
      meta: { page: 1, limit: 3, total: 1, totalPages: 1 },
    }),
  },
}));

vi.mock('../features/serviceOrders/serviceOrderApi.js', () => ({
  serviceOrderApi: {
    listMyOrders: vi.fn().mockResolvedValue({
      success: true,
      data: { orders: [] },
      meta: { page: 1, limit: 3, total: 3, totalPages: 1 },
    }),
  },
}));

vi.mock('../features/notifications/notificationApi.js', () => ({
  notificationApi: {
    getUnreadCount: vi.fn().mockResolvedValue({ success: true, data: { unreadCount: 5 } }),
    list: vi.fn().mockResolvedValue({ success: true, data: { notifications: [] } }),
  },
}));

vi.mock('../features/chat/chatApi.js', () => ({
  chatApi: {
    listConversations: vi.fn().mockResolvedValue({
      success: true,
      data: { conversations: [] },
      meta: { page: 1, limit: 5, total: 2, totalPages: 1 },
    }),
  },
}));

function RouterShell({ user }) {
  const element = useRoutes(routes);
  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isInitializing: false,
        logout: vi.fn(),
        updateUserState: vi.fn(),
      }}
    >
      {element}
    </AuthContext.Provider>
  );
}

function renderRoute(initialEntry, user) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <RouterShell user={user} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const VERIFIED_STUDENT = {
  id: 'student-1',
  fullName: 'Aarav Sharma',
  email: 'aarav@trcac.edu.in',
  studentId: 'TRCAC-204',
  department: 'Computer Science',
  academicYear: 'THIRD_YEAR',
  collegeId: 'col-1',
  college: { id: 'col-1', name: 'TRCAC' },
  role: 'STUDENT',
  accountStatus: 'ACTIVE',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
};

describe('UI/UX Transformation Accessibility & Workspace Integration', () => {
  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
  });

  it('opens and closes Modal with Escape, body scroll lock, and focus restoration', async () => {
    function DemoModalHarness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Launch Dialog
          </button>
          <Modal isOpen={open} onClose={() => setOpen(false)} title="Confirm Action">
            <button type="button">Inner Button</button>
          </Modal>
        </div>
      );
    }

    render(<DemoModalHarness />);
    const trigger = screen.getByRole('button', { name: 'Launch Dialog' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });

  it('renders Student Dashboard live workspace metrics and monochrome Quick Campus Actions with semantic h1', async () => {
    renderRoute('/dashboard', VERIFIED_STUDENT);

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: /Welcome to Your Student Workspace/i,
    });
    expect(heading).toBeInTheDocument();

    const quickActionsHeading = await screen.findByText('Quick Campus Actions');
    const quickActionsSection = quickActionsHeading.closest('section');
    const qaQueries = within(quickActionsSection);
    expect(qaQueries.getByRole('link', { name: /Sell Second-Hand Item/i })).toHaveAttribute(
      'href',
      '/sell'
    );
    expect(qaQueries.getByRole('link', { name: /List for Rent/i })).toHaveAttribute(
      'href',
      '/dashboard/listings/new'
    );
    expect(qaQueries.getByRole('link', { name: /Post a Service/i })).toHaveAttribute(
      'href',
      '/dashboard/services/new'
    );

    await waitFor(() => {
      const metricsRegion = screen.getByRole('region', { name: 'Workspace metrics' });
      expect(metricsRegion).toHaveTextContent('2');
      expect(metricsRegion).toHaveTextContent('5');
      expect(metricsRegion).toHaveTextContent('4');
    });
  });

  it('provides accessible dialog semantics and Escape focus restoration for ServiceMarketplace mobile filters', async () => {
    renderRoute('/services', VERIFIED_STUDENT);

    const filtersBtn = await screen.findByRole('button', { name: /Filters/i });
    filtersBtn.focus();
    fireEvent.click(filtersBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Filter campus services' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Filter campus services' })
      ).not.toBeInTheDocument();
    });
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(filtersBtn);
  });

  it('preserves mobile floating bottom navigation tabs, active state, pointer-event shell isolation, and pb-safe-nav clearance', async () => {
    renderRoute('/dashboard', VERIFIED_STUDENT);

    const nav = await screen.findByRole('navigation', {
      name: 'Mobile quick workspace navigation',
    });
    expect(nav.parentElement).toHaveClass('pointer-events-none', 'cx-bottom-nav-offset', 'lg:hidden');
    expect(nav).toHaveClass('pointer-events-auto', 'rounded-full');

    const navUtils = within(nav);
    const overviewTab = navUtils.getByRole('link', { name: 'Overview' });
    expect(overviewTab).toHaveAttribute('aria-current', 'page');
    expect(navUtils.getByRole('link', { name: 'Rentals' })).toHaveAttribute('href', '/rentals');
    expect(navUtils.getByRole('link', { name: 'Services' })).toHaveAttribute('href', '/services');
    expect(navUtils.getByRole('link', { name: 'Bookings' })).toHaveAttribute(
      'href',
      '/dashboard/bookings'
    );

    const mainEl = document.querySelector('main');
    expect(mainEl).toHaveClass('pb-safe-nav', 'lg:p-8');
  });
});
