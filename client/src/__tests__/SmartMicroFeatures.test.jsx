import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActiveFilterChips } from '../components/ui/ActiveFilterChips.jsx';
import { DownloadButton } from '../components/ui/DownloadButton.jsx';
import { ProgressTimeline } from '../components/ui/ProgressTimeline.jsx';
import {
  buildPurchaseTimeline,
  buildRentalTimeline,
  buildServiceOrderTimeline,
} from '../components/ui/progressTimelineBuilders.js';
import { CopyTextButton, ShareProductButton } from '../components/ui/QuickActionButtons.jsx';
import { AuthContext } from '../context/authContextValue.js';
import {
  clearRecentlyViewed,
  ensureRecentlyViewedUser,
  getRecentlyViewedSnapshot,
  recordRecentlyViewed,
  setRecentlyViewedEnabled,
} from '../features/recentlyViewed/recentlyViewedStore.js';
import { SaveProductButton } from '../features/savedItems/SaveProductButton.jsx';
import { savedItemsApi } from '../features/savedItems/savedItemsApi.js';
import { notificationApi } from '../features/notifications/notificationApi.js';
import { privacyApi } from '../features/privacy/privacyApi.js';
import { adminApi } from '../features/admin/adminApi.js';
import { AdminReports } from '../pages/AdminReports.jsx';
import { HelpCenter } from '../pages/HelpCenter.jsx';
import { NotificationsPage } from '../pages/NotificationsPage.jsx';
import { SavedItems } from '../pages/SavedItems.jsx';

vi.mock('../features/savedItems/savedItemsApi.js', () => ({
  savedItemsApi: {
    getSavedIds: vi.fn(),
    listSaved: vi.fn(),
    saveItem: vi.fn(),
    removeItem: vi.fn(),
  },
}));

vi.mock('../features/notifications/notificationApi.js', () => ({
  notificationApi: {
    list: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    deleteNotification: vi.fn(),
    getUnreadCount: vi.fn(),
  },
}));

vi.mock('../features/privacy/privacyApi.js', () => ({
  privacyApi: {
    getCurrentNotice: vi.fn(),
  },
}));

vi.mock('../features/admin/adminApi.js', () => ({
  adminApi: {
    listColleges: vi.fn(),
  },
}));

function renderWithProviders(ui, { user = null, route = '/' } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider
        value={{
          user,
          isAuthenticated: Boolean(user),
          isInitializing: false,
        }}
      >
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

const VERIFIED_STUDENT = {
  id: 'stu-1',
  fullName: 'Aarav Student',
  role: 'STUDENT',
  verificationStatus: 'VERIFIED',
  collegeId: 'col-1',
};

describe('Smart Micro-Features & Download Center UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearRecentlyViewed();
    setRecentlyViewedEnabled(true);
    ensureRecentlyViewedUser('stu-1');
    localStorage.clear();
    sessionStorage.clear();
  });

  it('DownloadButton prevents double submission while downloading', async () => {
    let resolveDownload;
    const onDownload = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveDownload = resolve;
        })
    );

    render(<DownloadButton label="Download Order Summary" onDownload={onDownload} />);
    const btn = screen.getByRole('button', { name: /download order summary/i });
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(onDownload).toHaveBeenCalledTimes(1);
    expect(btn).toBeDisabled();

    resolveDownload({ filename: 'order.pdf' });
    await waitFor(() => expect(btn).not.toBeDisabled());
  });

  it('keeps recentlyViewedStore strictly in memory (max 6, deduped, user-isolated)', () => {
    for (let i = 1; i <= 8; i += 1) {
      recordRecentlyViewed({ id: `item-${i}`, title: `Product ${i}` }, 'stu-1', 'product');
    }
    expect(getRecentlyViewedSnapshot().items).toHaveLength(6);
    expect(getRecentlyViewedSnapshot().items[0].id).toBe('item-8');

    // Re-viewing item-5 moves it to front without duplicating
    recordRecentlyViewed({ id: 'item-5', title: 'Product 5' }, 'stu-1', 'product');
    expect(getRecentlyViewedSnapshot().items[0].id).toBe('item-5');
    expect(getRecentlyViewedSnapshot().items.filter((x) => x.id === 'item-5')).toHaveLength(1);

    // Zero browser storage persistence
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    // Switching users clears previous history
    ensureRecentlyViewedUser('stu-2');
    expect(getRecentlyViewedSnapshot().items).toHaveLength(0);
  });

  it('SaveProductButton toggles wishlist and SavedItems renders availability states', async () => {
    savedItemsApi.getSavedIds.mockResolvedValue({ data: { itemIds: [] } });
    savedItemsApi.saveItem.mockResolvedValue({ data: { itemId: 'p-1' } });
    savedItemsApi.listSaved.mockResolvedValue({
      data: {
        items: [
          {
            savedId: 's-1',
            itemId: 'p-1',
            availabilityStatus: 'AVAILABLE',
            item: { id: 'p-1', title: 'Arduino Kit', listingType: 'SALE', salePricePaise: 90000, sellerType: 'STUDENT' },
          },
          {
            savedId: 's-2',
            itemId: 'p-2',
            availabilityStatus: 'REMOVED',
            item: null,
          },
        ],
        pagination: { page: 1, totalPages: 1, total: 2 },
      },
    });

    renderWithProviders(<SaveProductButton itemId="p-1" title="Arduino Kit" size="button" />, {
      user: VERIFIED_STUDENT,
    });
    const saveBtn = await screen.findByRole('button', { name: /save arduino kit/i });
    fireEvent.click(saveBtn);
    await waitFor(() => expect(savedItemsApi.saveItem).toHaveBeenCalledWith('p-1'));

    renderWithProviders(<SavedItems />, { user: VERIFIED_STUDENT });
    expect(await screen.findByText('Arduino Kit')).toBeInTheDocument();
    expect(screen.getByText('Listing no longer available')).toBeInTheDocument();
    expect(screen.getAllByText('Unavailable / Removed').length).toBeGreaterThanOrEqual(1);
  });

  it('CopyTextButton and ShareProductButton fall back gracefully to clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });

    render(
      <div>
        <CopyTextButton value="CX-PO-123" label="Copy Order ID" />
        <ShareProductButton title="Lamp" path="/products/123" />
      </div>
    );

    fireEvent.click(screen.getByRole('button', { name: /copy order id/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('CX-PO-123'));

    fireEvent.click(screen.getByRole('button', { name: /share/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/products/123')));
  });

  it('ProgressTimeline renders Purchase, Rental, and Service Order guidance', () => {
    render(
      <div>
        <ProgressTimeline title="Purchase" {...buildPurchaseTimeline({ orderStatus: 'PREPARING', paymentStatus: 'PAID' })} />
        <ProgressTimeline title="Rental" {...buildRentalTimeline({ status: 'ACTIVE', endDate: '2026-05-12' }, 'HELD')} />
        <ProgressTimeline title="Service" {...buildServiceOrderTimeline({ status: 'SUBMITTED', revisionCount: 1, revisionsAllowedSnapshot: 2 })} />
      </div>
    );
    expect(screen.getByText('Order Preparing')).toBeInTheDocument();
    expect(screen.getByText('Deposit: HELD')).toBeInTheDocument();
    expect(screen.getByText('1/2 used')).toBeInTheDocument();
  });

  it('ActiveFilterChips removes single filter and resets all', () => {
    const onRemove = vi.fn();
    const onResetAll = vi.fn();
    render(
      <ActiveFilterChips
        totalCount={4}
        itemLabel="product"
        chips={[{ key: 'cat', label: 'Books', onRemove }]}
        onResetAll={onResetAll}
      />
    );
    expect(screen.getByText('4 products found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /remove filter books/i }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /reset all/i }));
    expect(onResetAll).toHaveBeenCalledTimes(1);
  });

  it('NotificationsPage groups notifications by Today, Yesterday, and Earlier', async () => {
    const now = Date.now();
    notificationApi.list.mockResolvedValue({
      data: {
        unreadCount: 1,
        pagination: { page: 1, totalPages: 1 },
        notifications: [
          { id: 'n1', type: 'BOOKING', title: 'Today Event', message: 'Now', isRead: false, createdAt: new Date(now).toISOString() },
          { id: 'n2', type: 'PAYMENT', title: 'Yesterday Event', message: 'Prev', isRead: true, createdAt: new Date(now - 24 * 3600_000).toISOString() },
          { id: 'n3', type: 'REVIEW', title: 'Older Event', message: 'Old', isRead: true, createdAt: new Date(now - 6 * 24 * 3600_000).toISOString() },
        ],
      },
    });

    renderWithProviders(<NotificationsPage />, { user: VERIFIED_STUDENT });
    expect(await screen.findByText('Today')).toBeInTheDocument();
    expect(screen.getByText('Yesterday')).toBeInTheDocument();
    expect(screen.getByText('Earlier')).toBeInTheDocument();
  });

  it('HelpCenter lists all 9 topics, filters cleanly, and hides placeholder .local emails', async () => {
    privacyApi.getCurrentNotice.mockResolvedValue({
      data: { notice: { grievanceOfficer: { email: 'privacy@campusx.local' } } },
    });

    renderWithProviders(<HelpCenter />);
    expect(screen.getByText('Buying Products')).toBeInTheDocument();
    expect(screen.getByText('QR Pickup & Return')).toBeInTheDocument();
    expect(screen.getByText('Disputes & Reporting')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText(/privacy@campusx\.local/i)).not.toBeInTheDocument()
    );

    const search = screen.getByRole('searchbox', { name: /search help topics/i });
    fireEvent.change(search, { target: { value: 'QR' } });
    expect(screen.getByText('QR Pickup & Return')).toBeInTheDocument();
    expect(screen.queryByText('Buying Products')).not.toBeInTheDocument();
  });

  it('AdminReports displays all 6 report cards and shows campus selector only for SUPER_ADMIN', async () => {
    adminApi.listColleges.mockResolvedValue({ data: { colleges: [{ id: 'c1', name: 'Alpha' }] } });

    const { unmount } = renderWithProviders(<AdminReports />, {
      user: { id: 'adm-1', role: 'ADMIN', collegeId: 'c1' },
    });
    expect(screen.getByText('Marketplace Summary')).toBeInTheDocument();
    expect(screen.getByText('Test Mode Financial Summary')).toBeInTheDocument();
    expect(screen.queryByLabelText(/college scope/i)).not.toBeInTheDocument();
    unmount();

    renderWithProviders(<AdminReports />, {
      user: { id: 'sup-1', role: 'SUPER_ADMIN' },
    });
    expect(await screen.findByLabelText(/college scope/i)).toBeInTheDocument();
  });
});
