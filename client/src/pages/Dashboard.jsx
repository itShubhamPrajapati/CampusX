import {
  ArrowRight,
  Briefcase,
  CalendarCheck,
  Inbox,
  MessageSquare,
  Package,
  PlusCircle,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Star,
  User,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import GlassSurface from '../components/ui/GlassSurface.jsx';
import { formatAcademicYear } from '../features/auth/authUtils.js';
import { useMyBookingsQuery, useReceivedBookingsQuery } from '../features/bookings/bookingHooks.js';
import { useConversationsQuery } from '../features/chat/chatHooks.js';
import { useMyServiceOrdersQuery } from '../features/serviceOrders/serviceOrderHooks.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatISTTimestamp } from '../utils/formatters.js';

const ROLE_CAPABILITIES = [
  {
    icon: Package,
    title: 'Renter & Item Owner',
    description: 'Rent academic & campus gear from verified peers or list your own equipment.',
  },
  {
    icon: Briefcase,
    title: 'Service Buyer & Provider',
    description: 'Commission student micro-services or publish creative & tech gigs with clear revisions.',
  },
  {
    icon: Wallet,
    title: 'Simulated Deposit Ledger',
    description: 'Transparent booking totals and refundable virtual security deposit tracking.',
  },
  {
    icon: ShieldCheck,
    title: 'Campus Verification',
    description: 'Verified college email and administrator Student ID approval active.',
  },
];

const QUICK_ACTIONS = [
  {
    id: 'dash-add-rental',
    to: '/dashboard/listings/new',
    label: 'Add Item',
    hint: 'List gear',
    icon: PlusCircle,
  },
  {
    id: 'dash-post-service',
    to: '/dashboard/services/new',
    label: 'Post Skill',
    hint: 'Offer service',
    icon: Briefcase,
  },
  {
    id: 'dash-bookings',
    to: '/dashboard/bookings',
    label: 'Bookings',
    hint: 'Rental trips',
    icon: CalendarCheck,
  },
  {
    id: 'dash-deposits',
    to: '/dashboard/deposits',
    label: 'Deposits',
    hint: 'Ledger holds',
    icon: Shield,
  },
  {
    id: 'dash-messages',
    to: '/dashboard/messages',
    label: 'Messages',
    hint: 'Peer chats',
    icon: MessageSquare,
  },
  {
    id: 'dash-reviews',
    to: '/dashboard/reviews',
    label: 'Reviews',
    hint: 'Reputation',
    icon: Star,
  },
];

const INACTIVE_BOOKING_STATUSES = new Set(['COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED']);
const INACTIVE_ORDER_STATUSES = new Set(['COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED']);

export function Dashboard() {
  const { user, isAuthenticated } = useAuth();
  const isVerifiedStudent =
    isAuthenticated &&
    user?.role === 'STUDENT' &&
    user?.accountStatus === 'ACTIVE' &&
    user?.isEmailVerified &&
    user?.verificationStatus === 'VERIFIED';

  const myBookingsQuery = useMyBookingsQuery(
    { status: 'ALL', page: 1, limit: 20 },
    { enabled: isVerifiedStudent, retry: false, staleTime: 60_000 }
  );
  const receivedRequestsQuery = useReceivedBookingsQuery(
    { status: 'REQUESTED', page: 1, limit: 10 },
    { enabled: isVerifiedStudent, retry: false, staleTime: 60_000 }
  );
  const myOrdersQuery = useMyServiceOrdersQuery(
    { status: 'ALL', page: 1, limit: 20 },
    { enabled: isVerifiedStudent, retry: false, staleTime: 60_000 }
  );
  const conversationsQuery = useConversationsQuery(
    { page: 1, limit: 20 },
    { enabled: isVerifiedStudent, retry: false, staleTime: 60_000 }
  );

  const myBookings = myBookingsQuery.data?.data?.bookings ?? [];
  const incomingRequests = receivedRequestsQuery.data?.data?.bookings ?? [];
  const myOrders = myOrdersQuery.data?.data?.orders ?? [];
  const conversations = conversationsQuery.data?.data?.conversations ?? [];

  const activeBookingsCount = myBookings.filter(
    (b) => !INACTIVE_BOOKING_STATUSES.has(b.status)
  ).length;
  const incomingRequestsCount =
    receivedRequestsQuery.data?.meta?.total ?? incomingRequests.length;
  const activeOrdersCount = myOrders.filter(
    (o) => !INACTIVE_ORDER_STATUSES.has(o.status)
  ).length;
  const unreadMessagesCount = conversations.reduce(
    (sum, conv) => sum + (Number(conv.unreadCount) || 0),
    0
  );

  const liveMetrics = [
    {
      label: 'Active Bookings',
      value: myBookingsQuery.isLoading ? '...' : myBookingsQuery.isError ? '—' : activeBookingsCount,
      sublabel: myBookingsQuery.isError
        ? 'Unavailable right now'
        : `${myBookingsQuery.data?.meta?.total ?? myBookings.length} total trips`,
      to: '/dashboard/bookings',
      icon: CalendarCheck,
    },
    {
      label: 'Incoming Requests',
      value: receivedRequestsQuery.isLoading
        ? '...'
        : receivedRequestsQuery.isError
          ? '—'
          : incomingRequestsCount,
      sublabel: receivedRequestsQuery.isError ? 'Unavailable right now' : 'Awaiting approval',
      to: '/dashboard/booking-requests',
      icon: Inbox,
    },
    {
      label: 'Active Service Orders',
      value: myOrdersQuery.isLoading ? '...' : myOrdersQuery.isError ? '—' : activeOrdersCount,
      sublabel: myOrdersQuery.isError
        ? 'Unavailable right now'
        : `${myOrdersQuery.data?.meta?.total ?? myOrders.length} total orders`,
      to: '/dashboard/service-orders',
      icon: ShoppingBag,
    },
    {
      label: 'Unread Messages',
      value: conversationsQuery.isLoading
        ? '...'
        : conversationsQuery.isError
          ? '—'
          : unreadMessagesCount,
      sublabel: conversationsQuery.isError
        ? 'Unavailable right now'
        : `${conversations.length} conversation${conversations.length === 1 ? '' : 's'}`,
      to: '/dashboard/messages',
      icon: MessageSquare,
    },
  ];

  const recentBookings = myBookings.slice(0, 3);
  const recentOrders = myOrders.slice(0, 3);
  const activityLoading = myBookingsQuery.isLoading || myOrdersQuery.isLoading;
  const activityError = myBookingsQuery.isError && myOrdersQuery.isError;

  return (
    <div className="cx-enter min-w-0 space-y-6">
      {/* Welcome & Primary Hierarchy */}
      <GlassSurface
        width="100%"
        height="auto"
        borderRadius={12}
        refraction={false}
        backgroundOpacity={0.85}
        saturation={0}
        redOffset={0}
        greenOffset={0}
        blueOffset={0}
        className="border border-outline shadow-card [&_.glass-surface__content]:!block [&_.glass-surface__content]:!p-0"
      >
        <div className="flex flex-col justify-between gap-5 p-5 sm:p-6 xl:flex-row xl:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">Verified Student Account</Badge>
              {user?.studentId && (
                <span className="rounded-md border border-outline bg-background px-2 py-0.5 font-mono text-xs font-medium text-secondary-text">
                  {user.studentId}
                </span>
              )}
            </div>
            <h2 className="mt-2.5 font-headline text-xl font-bold leading-snug text-on-surface sm:text-2xl">
              Welcome to Your Student Workspace{user?.fullName ? `, ${user.fullName}` : ''}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-secondary-text">
              {user?.college?.name ? `${user.college.name} • ` : ''}
              {user?.department ? `${user.department} • ` : ''}
              {formatAcademicYear(user?.academicYear)}
            </p>
          </div>

          <div className="flex w-full shrink-0 flex-col gap-2.5 xl:w-auto xl:items-end">
            <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap">
              <Button as={Link} to="/dashboard/bookings" variant="primary" size="md">
                My Bookings
              </Button>
              <Button as={Link} to="/dashboard/service-orders" variant="primary" size="md">
                My Service Orders
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <Button as={Link} to="/dashboard/services" variant="outline" size="sm">
                My Services
              </Button>
              <Button as={Link} to="/services" variant="outline" size="sm">
                Browse Services
              </Button>
              <Button as={Link} to="/rentals" variant="outline" size="sm">
                Browse Rentals
              </Button>
              <Button as={Link} to="/profile" variant="ghost" size="sm">
                <User className="h-4 w-4" aria-hidden="true" />
                Profile
              </Button>
            </div>
          </div>
        </div>
      </GlassSurface>

      {/* Live Workspace Metrics */}
      <section aria-labelledby="student-live-metrics-heading" className="min-w-0">
        <h3
          id="student-live-metrics-heading"
          className="mb-3 text-xs font-bold uppercase tracking-wider text-secondary-text"
        >
          Live Workspace Snapshot
        </h3>
        <div className="grid min-w-0 grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {liveMetrics.map(({ label, value, sublabel, to, icon: Icon }) => (
            <Link
              key={label}
              to={to}
              className="group flex min-w-0 flex-col justify-between rounded-xl border border-outline bg-surface p-4 shadow-card transition-colors duration-state-change hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-secondary-text">{label}</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline bg-background text-on-surface transition-colors group-hover:bg-primary group-hover:text-on-primary">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 font-display text-2xl font-extrabold tabular-nums text-on-surface">
                {value}
              </p>
              <p className="mt-1 truncate text-xs text-secondary-text">{sublabel}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Quick Campus Actions — Flat Monochrome Outline Grid */}
      <section
        aria-labelledby="quick-campus-actions-heading"
        className="min-w-0 rounded-xl border border-outline bg-surface p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-col justify-between gap-3 border-b border-outline pb-4 lg:flex-row lg:items-center">
          <div>
            <h3
              id="quick-campus-actions-heading"
              className="font-title text-lg font-bold text-on-surface"
            >
              Quick Campus Actions
            </h3>
            <p className="mt-1 text-xs text-secondary-text">
              All timestamps display in Asia/Kolkata (IST) within your verified campus scope.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Button as={Link} to="/dashboard/listings/new" variant="outline" size="sm">
              List a Rental Item
            </Button>
            <Button as={Link} to="/dashboard/services/new" variant="outline" size="sm">
              Offer a Micro-Service
            </Button>
            <Button as={Link} to="/dashboard/messages" variant="outline" size="sm">
              Open Messages
            </Button>
            <Button as={Link} to="/dashboard/transactions" variant="ghost" size="sm">
              Transaction History
            </Button>
          </div>
        </div>

        <div className="mt-5 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {QUICK_ACTIONS.map(({ id, to, label, hint, icon: Icon }) => (
            <Link
              key={id}
              to={to}
              className="group flex min-h-[92px] min-w-0 flex-col items-start justify-between rounded-xl border border-outline bg-background p-3.5 transition-colors duration-state-change hover:border-primary/40 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-outline bg-surface text-on-surface transition-colors group-hover:bg-primary group-hover:text-on-primary">
                <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="mt-3 w-full min-w-0">
                <p className="truncate text-sm font-semibold text-on-surface">{label}</p>
                <p className="truncate text-[11px] text-secondary-text">{hint}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Recent Campus Activity (Powered by Real Booking & Service Order State) */}
      <section
        aria-labelledby="recent-activity-heading"
        className="min-w-0 rounded-xl border border-outline bg-surface p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline pb-4">
          <div>
            <h3
              id="recent-activity-heading"
              className="font-title text-lg font-bold text-on-surface"
            >
              Recent Activity
            </h3>
            <p className="mt-0.5 text-xs text-secondary-text">
              Latest rental bookings and micro-service orders on your campus account.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button as={Link} to="/dashboard/bookings" variant="ghost" size="sm">
              All Bookings
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button as={Link} to="/dashboard/service-orders" variant="ghost" size="sm">
              All Orders
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="mt-4">
          {activityLoading ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="h-20 animate-pulse rounded-xl border border-outline bg-background" />
              <div className="h-20 animate-pulse rounded-xl border border-outline bg-background" />
            </div>
          ) : activityError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline bg-background p-4 text-xs text-secondary-text">
              <span>Unable to load recent activity right now.</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  myBookingsQuery.refetch();
                  myOrdersQuery.refetch();
                }}
              >
                Retry
              </Button>
            </div>
          ) : recentBookings.length === 0 && recentOrders.length === 0 ? (
            <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-outline bg-background p-5 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-on-surface">No recent activity yet</p>
                <p className="mt-0.5 text-xs text-secondary-text">
                  Browse verified campus equipment or book a student micro-service to get started.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button as={Link} to="/rentals" variant="primary" size="sm">
                  Browse Rentals
                </Button>
                <Button as={Link} to="/services" variant="outline" size="sm">
                  Browse Services
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid min-w-0 gap-4 lg:grid-cols-2">
              <div className="min-w-0 space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                  Recent Rental Bookings
                </p>
                {recentBookings.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-outline bg-background p-4 text-xs text-secondary-text">
                    No rental bookings yet.
                  </p>
                ) : (
                  recentBookings.map((booking) => (
                    <Link
                      key={booking.id}
                      to={`/dashboard/bookings/${booking.id}`}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-outline bg-background p-3.5 transition-colors hover:border-primary/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-on-surface">
                          {booking.item?.title || booking.itemSnapshot?.title || 'Rental Booking'}
                        </p>
                        <p className="mt-0.5 truncate text-xs tabular-nums text-secondary-text">
                          {booking.bookingNumber}
                          {booking.startDate ? ` • ${booking.startDate} → ${booking.endDate}` : ''}
                        </p>
                      </div>
                      <Badge variant="neutral" className="shrink-0">
                        {String(booking.status || '').replace(/_/g, ' ')}
                      </Badge>
                    </Link>
                  ))
                )}
              </div>

              <div className="min-w-0 space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                  Recent Service Orders
                </p>
                {recentOrders.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-outline bg-background p-4 text-xs text-secondary-text">
                    No service orders yet.
                  </p>
                ) : (
                  recentOrders.map((order) => (
                    <Link
                      key={order.id}
                      to={`/dashboard/service-orders/${order.id}`}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-outline bg-background p-3.5 transition-colors hover:border-primary/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-on-surface">
                          {order.serviceTitleSnapshot || 'Service Order'}
                        </p>
                        <p className="mt-0.5 truncate text-xs tabular-nums text-secondary-text">
                          {order.orderNumber}
                          {order.createdAt ? ` • ${formatISTTimestamp(order.createdAt)}` : ''}
                        </p>
                      </div>
                      <Badge variant="neutral" className="shrink-0">
                        {String(order.status || '').replace(/_/g, ' ')}
                      </Badge>
                    </Link>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* CampusX Capabilities */}
      <section aria-labelledby="campus-capabilities-heading" className="min-w-0">
        <h3
          id="campus-capabilities-heading"
          className="mb-3 text-xs font-bold uppercase tracking-wider text-secondary-text"
        >
          Verified Campus Capabilities
        </h3>
        <div className="grid min-w-0 grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {ROLE_CAPABILITIES.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="min-w-0 rounded-xl border border-outline bg-surface p-4 shadow-card transition-colors duration-state-change hover:border-outline-variant sm:p-5"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-outline bg-background text-on-surface">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h4 className="mt-3 font-title text-sm font-bold text-on-surface">{title}</h4>
              <p className="mt-1 text-xs leading-relaxed text-secondary-text">{description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
