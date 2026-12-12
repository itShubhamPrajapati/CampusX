import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { AuthContext } from '../context/authContextValue.js';
import { SocketContext } from '../context/socketContextValue.js';
import { chatApi } from '../features/chat/chatApi.js';
import { notificationApi } from '../features/notifications/notificationApi.js';
import { reportApi } from '../features/reports/reportApi.js';
import { reviewApi } from '../features/reviews/reviewApi.js';

vi.mock('../services/healthService.js', () => ({
  fetchApiHealth: vi.fn().mockResolvedValue({
    success: true,
    data: {
      application: 'CampusX',
      status: 'ok',
      timestamp: '2026-12-06T12:00:00.000Z',
      database: { configured: true, state: 'connected', isReady: true },
    },
  }),
  fetchApiReadiness: vi.fn().mockResolvedValue({ ready: true, statusCode: 200, payload: {} }),
}));

vi.mock('../features/chat/chatApi.js', () => ({
  chatApi: {
    ensureConversation: vi.fn(),
    listConversations: vi.fn(),
    getConversation: vi.fn(),
    listMessages: vi.fn(),
    sendMessage: vi.fn(),
    markRead: vi.fn(),
    archiveConversation: vi.fn(),
  },
}));

vi.mock('../features/notifications/notificationApi.js', () => ({
  notificationApi: {
    list: vi.fn(),
    getUnreadCount: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    deleteNotification: vi.fn(),
  },
}));

vi.mock('../features/reviews/reviewApi.js', () => ({
  reviewApi: {
    createReview: vi.fn(),
    updateReview: vi.fn(),
    getEligibility: vi.fn(),
    listUserReviews: vi.fn(),
    listMyReviews: vi.fn(),
    getPublicProfile: vi.fn(),
  },
}));

vi.mock('../features/reports/reportApi.js', () => ({
  reportApi: {
    submitReport: vi.fn(),
    listMyReports: vi.fn(),
    adminListReports: vi.fn(),
    adminGetReport: vi.fn(),
    adminUpdateStatus: vi.fn(),
    adminSetReviewVisibility: vi.fn(),
  },
}));

const verifiedStudent = {
  id: 'u-stu-1',
  fullName: 'Riya Sharma',
  email: 'riya@demo.ac.in',
  role: 'STUDENT',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
  college: { id: 'col-1', name: 'CampusX Demo Institute', status: 'ACTIVE' },
};

const adminUser = {
  id: 'u-adm-1',
  fullName: 'Prof Admin',
  email: 'admin@demo.ac.in',
  role: 'ADMIN',
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
  college: { id: 'col-1', name: 'CampusX Demo Institute', status: 'ACTIVE' },
};

function RouterHost() {
  return useRoutes(routes);
}

function renderWithAuth(
  initialEntries,
  authOverrides = {},
  socketOverrides = { isConnected: false, connectionState: 'disconnected' }
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue = {
    user: verifiedStudent,
    accessToken: 'fake-access-token',
    isAuthenticated: true,
    isInitializing: false,
    verificationStatus: verifiedStudent.verificationStatus,
    login: vi.fn(),
    register: vi.fn(),
    verifyEmail: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    refreshAccessToken: vi.fn(),
    updateUserState: vi.fn(),
    clearSession: vi.fn(),
    ...authOverrides,
  };

  const socketValue = {
    socket: null,
    isConnected: false,
    connectionState: 'disconnected',
    emitWithAck: vi.fn().mockResolvedValue({}),
    joinConversation: vi.fn().mockResolvedValue(null),
    leaveConversation: vi.fn(),
    emitTypingStart: vi.fn(),
    emitTypingStop: vi.fn(),
    ...socketOverrides,
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <SocketContext.Provider value={socketValue}>
          <MemoryRouter initialEntries={initialEntries}>
            <RouterHost />
          </MemoryRouter>
        </SocketContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe('Phase 7 Frontend Chat, Notifications, Reviews, Reputation & Moderation Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();

    notificationApi.getUnreadCount.mockResolvedValue({
      success: true,
      data: { unreadCount: 2 },
    });
    notificationApi.list.mockResolvedValue({
      success: true,
      data: {
        notifications: [
          {
            id: 'notif-1',
            type: 'RENTAL_BOOKING_ACCEPTED',
            title: 'Rental booking accepted',
            message: 'Your camera tripod booking request was accepted.',
            entityType: 'BOOKING',
            entityId: 'bk-1',
            isRead: false,
            createdAt: '2026-12-06T10:00:00.000Z',
          },
        ],
        unreadCount: 1,
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    });
    notificationApi.markRead.mockResolvedValue({
      success: true,
      data: { notification: { id: 'notif-1', isRead: true } },
    });
    notificationApi.markAllRead.mockResolvedValue({
      success: true,
      data: { markedCount: 1, unreadCount: 0 },
    });
  });

  it('renders MessagesPage, loads conversations & messages, and sends text message cleanly via REST fallback', async () => {
    chatApi.listConversations.mockResolvedValue({
      success: true,
      data: {
        conversations: [
          {
            id: 'conv-1',
            contextType: 'BOOKING',
            bookingId: 'bk-1',
            booking: { itemTitle: 'Nikon Tripod Pro' },
            otherParticipant: { id: 'u-peer-1', fullName: 'Aarav Verma' },
            lastMessage: 'Can we meet at CS reception?',
            lastMessageAt: '2026-12-06T09:00:00.000Z',
            unreadCount: 1,
          },
        ],
      },
    });
    chatApi.getConversation.mockResolvedValue({
      success: true,
      data: {
        conversation: {
          id: 'conv-1',
          contextType: 'BOOKING',
          bookingId: 'bk-1',
          booking: { itemTitle: 'Nikon Tripod Pro' },
          otherParticipant: { id: 'u-peer-1', fullName: 'Aarav Verma' },
        },
      },
    });
    chatApi.listMessages.mockResolvedValue({
      success: true,
      data: {
        messages: [
          {
            id: 'msg-1',
            conversationId: 'conv-1',
            senderId: 'u-peer-1',
            text: 'Can we meet at CS reception?',
            readAt: null,
            createdAt: '2026-12-06T09:00:00.000Z',
          },
        ],
        pagination: { page: 1, totalPages: 1 },
      },
    });
    chatApi.markRead.mockResolvedValue({ success: true, data: { markedCount: 1 } });
    chatApi.sendMessage.mockResolvedValue({
      success: true,
      data: {
        message: {
          id: 'msg-2',
          conversationId: 'conv-1',
          senderId: 'u-stu-1',
          text: 'Yes, 4 PM works great!',
          createdAt: '2026-12-06T09:05:00.000Z',
        },
      },
    });

    renderWithAuth(['/dashboard/messages/conv-1']);

    await waitFor(() => {
      expect(screen.getAllByText('Aarav Verma').length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText('Can we meet at CS reception?').length).toBeGreaterThan(0);
    expect(screen.getByText(/REST mode/i)).toBeInTheDocument();

    const textarea = screen.getByLabelText(/Message text/i);
    fireEvent.change(textarea, { target: { value: 'Yes, 4 PM works great!' } });
    fireEvent.submit(textarea.closest('form'));

    await waitFor(() => {
      expect(chatApi.sendMessage).toHaveBeenCalledWith(
        'conv-1',
        expect.objectContaining({ text: 'Yes, 4 PM works great!' })
      );
    });

    // Socket connected/reconnected indicator & NotificationBell badge + dropdown
    cleanup();
    renderWithAuth(['/dashboard/messages/conv-1'], {}, { isConnected: true, connectionState: 'connected' });
    await waitFor(() => {
      expect(screen.getByText('Live')).toBeInTheDocument();
    });
    const bellBtn = screen.getByRole('button', { name: /Open notifications/i });
    await waitFor(() => {
      expect(bellBtn).toHaveTextContent('2');
    });
    fireEvent.click(bellBtn);
    await waitFor(() => {
      expect(screen.getByText('Rental booking accepted')).toBeInTheDocument();
    });
  });

  it('renders NotificationsPage with unread count and marks notifications read', async () => {
    renderWithAuth(['/dashboard/notifications']);

    await waitFor(() => {
      expect(screen.getByText('Rental booking accepted')).toBeInTheDocument();
    });

    const markAllBtn = screen.getByRole('button', { name: /Mark All Read/i });
    fireEvent.click(markAllBtn);

    await waitFor(() => {
      expect(notificationApi.markAllRead).toHaveBeenCalledTimes(1);
    });
  });

  it('renders MyReviews pending transactions, submits a verified review, and displays PublicStudentProfile safely without PII', async () => {
    reviewApi.getEligibility.mockResolvedValue({
      success: true,
      data: {
        pendingItems: [
          {
            targetType: 'RENTAL_BOOKING',
            targetId: 'bk-comp-1',
            bookingId: 'bk-comp-1',
            serviceOrderId: null,
            title: 'Oscilloscope Portable',
            subtitle: '2026-12-01 to 2026-12-03',
            roleLabel: 'Rate Owner',
            completedAt: '2026-12-04T10:00:00.000Z',
            reviewee: { id: 'u-peer-2', fullName: 'Vikram Rao' },
          },
        ],
        pendingCount: 1,
        editWindowMinutes: 15,
      },
    });
    reviewApi.listUserReviews.mockResolvedValue({
      success: true,
      data: {
        reviews: [],
        reputation: {
          averageRating: 4.8,
          totalReviews: 4,
          completedRentalCount: 3,
          completedServiceOrderCount: 1,
          ratingBreakdown: { 5: 3, 4: 1, 3: 0, 2: 0, 1: 0 },
        },
      },
    });
    reviewApi.listMyReviews.mockResolvedValue({ success: true, data: { reviews: [] } });
    reviewApi.createReview.mockResolvedValue({
      success: true,
      data: { review: { id: 'rev-1', rating: 5, comment: 'Smooth handover!' } },
    });

    renderWithAuth(['/dashboard/reviews']);

    await waitFor(() => {
      expect(screen.getByText('Oscilloscope Portable')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Leave Review/i }));
    fireEvent.change(screen.getByLabelText(/Written feedback/i), {
      target: { value: 'Smooth handover!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Review/i }));

    await waitFor(() => {
      expect(reviewApi.createReview).toHaveBeenCalledWith({
        targetType: 'RENTAL_BOOKING',
        bookingId: 'bk-comp-1',
        rating: 5,
        comment: 'Smooth handover!',
      });
    });

    cleanup();
    // Public profile safety verification
    reviewApi.getPublicProfile.mockResolvedValue({
      success: true,
      data: {
        profile: {
          id: 'u-peer-2',
          fullName: 'Vikram Rao',
          department: 'Electronics Engineering',
          verificationStatus: 'VERIFIED',
          college: { id: 'col-1', name: 'CampusX Demo Institute' },
          memberSince: '2026-08-01T00:00:00.000Z',
          activeRentalListingsCount: 2,
          activeServiceListingsCount: 1,
        },
        reputation: {
          averageRating: 4.9,
          totalReviews: 8,
          completedRentalCount: 5,
          completedServiceOrderCount: 3,
          ratingBreakdown: { 5: 7, 4: 1, 3: 0, 2: 0, 1: 0 },
        },
        recentReviews: [
          {
            id: 'rev-public-1',
            reviewerId: 'u-other',
            reviewer: { id: 'u-other', fullName: 'Sneha Kulkarni', department: 'IT' },
            targetType: 'SERVICE_ORDER',
            rating: 5,
            comment: 'Great circuit debugging!',
            createdAt: '2026-12-03T10:00:00.000Z',
          },
        ],
      },
    });

    renderWithAuth(['/profile/u-peer-2']);

    await waitFor(() => {
      expect(screen.getByText('Vikram Rao')).toBeInTheDocument();
    });
    expect(screen.getByText('Great circuit debugging!')).toBeInTheDocument();
    expect(screen.queryByText(/@/i)).not.toBeInTheDocument();
  });

  it('guards /admin/moderation for students and lets college admins inspect & resolve reports', async () => {
    // Student blocked from admin moderation route
    renderWithAuth(['/admin/moderation'], { user: verifiedStudent });
    expect(screen.queryByText('Trust & Safety Moderation')).not.toBeInTheDocument();

    reportApi.adminListReports.mockResolvedValue({
      success: true,
      data: {
        reports: [
          {
            id: 'rep-1',
            targetType: 'REVIEW',
            targetId: 'rev-bad-1',
            reason: 'ABUSIVE_REVIEW',
            description: 'Offensive review language violating campus conduct.',
            status: 'OPEN',
            reporter: { id: 'u-1', fullName: 'Vikram Rao' },
            reportedUser: { id: 'u-2', fullName: 'Anonymous Peer' },
            createdAt: '2026-12-06T08:00:00.000Z',
          },
        ],
        pagination: { page: 1, totalPages: 1 },
      },
    });

    reportApi.adminGetReport.mockResolvedValue({
      success: true,
      data: {
        report: {
          id: 'rep-1',
          targetType: 'REVIEW',
          targetId: 'rev-bad-1',
          reason: 'ABUSIVE_REVIEW',
          description: 'Offensive review language violating campus conduct.',
          status: 'OPEN',
          auditLog: [],
        },
        targetContext: {
          type: 'REVIEW',
          review: {
            id: 'rev-bad-1',
            rating: 1,
            comment: 'Abusive text...',
            isHidden: false,
          },
        },
      },
    });

    reportApi.adminUpdateStatus.mockResolvedValue({
      success: true,
      data: {
        report: { id: 'rep-1', status: 'RESOLVED' },
        reviewModerated: true,
      },
    });

    renderWithAuth(['/admin/moderation'], {
      user: adminUser,
      verificationStatus: 'VERIFIED',
    });

    await waitFor(() => {
      expect(screen.getByText('Trust & Safety Moderation')).toBeInTheDocument();
      expect(screen.getByText(/Offensive review language/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/Offensive review language/i));

    await waitFor(() => {
      expect(screen.getByText(/Abusive text/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Moderator Resolution Note/i), {
      target: { value: 'Confirmed policy breach and hid review.' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /^Resolve$/i }));

    await waitFor(() => {
      expect(reportApi.adminUpdateStatus).toHaveBeenCalledWith('rep-1', {
        status: 'RESOLVED',
        resolutionNote: 'Confirmed policy breach and hid review.',
        hideTargetReview: true,
      });
    });
  });
});
