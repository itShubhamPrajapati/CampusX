import {
  ArrowRight,
  Bell,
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
import { SkeletonBox } from '../components/ui/Skeleton.jsx';
import { formatAcademicYear } from '../features/auth/authUtils.js';
import {
  useMyBookingsQuery,
  useReceivedBookingsQuery,
} from '../features/bookings/bookingHooks.js';
import { BookingStatusBadge } from '../features/bookings/components/BookingStatusBadge.jsx';
import { useConversationsQuery } from '../features/chat/chatHooks.js';
import { useUnreadNotificationsCountQuery } from '../features/notifications/notificationHooks.js';
import { useMyRentalsQuery } from '../features/rentals/rentalHooks.js';
import { ServiceOrderStatusBadge } from '../features/serviceOrders/components/ServiceOrderStatusBadge.jsx';
import { useMyServiceOrdersQuery } from '../features/serviceOrders/serviceOrderHooks.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatPaiseToINR } from '../utils/formatters.js';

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
  { to: '/dashboard/listings/new', icon: PlusCircle, label: 'Add Item', hint: 'New rental listing' },
  { to: '/dashboard/services/new', icon: Briefcase, label: 'Post Skill', hint: 'New micro-service' },
  { to: '/dashboard/bookings', icon: CalendarCheck, label: 'Bookings', hint: 'Manage reservations' },
  { to: '/dashboard/deposits', icon: Shield, label: 'Deposits', hint: 'Virtual ledger holds' },
  { to: '/dashboard/messages', icon: MessageSquare, label: 'Messages', hint: 'Verified peer chat' },
  { to: '/dashboard/reviews', icon: Star, label: 'Reviews', hint: 'Ratings & reputation' },
];

function extractCount(query, listKey) {
  if (query.isLoading) return null;
  if (query.isError) return '—';
  const metaTotal = query.data?.meta?.total ?? query.data?.data?.pagination?.total;
  if (typeof metaTotal === 'number') return metaTotal;
  const list = query.data?.data?.[listKey] ?? query.data?.data;
  if (Array.isArray(list)) return list.length;
  return '—';
}

export function Dashboard() {
  const { user } = useAuth();
  const isVerifiedStudent =
    user?.role === 'STUDENT' &&
    user?.accountStatus === 'ACTIVE' &&
    user?.isEmailVerified &&
    user?.verificationStatus === 'VERIFIED';

  const myBookingsQuery = useMyBookingsQuery(
    { page: 1, limit: 3 },
    { enabled: Boolean(isVerifiedStudent) }
  );
  const incomingBookingsQuery = useReceivedBookingsQuery(
    { status: 'REQUESTED', page: 1, limit: 3 },
    { enabled: Boolean(isVerifiedStudent) }
  );
  const myOrdersQuery = useMyServiceOrdersQuery(
    { page: 1, limit: 3 },
    { enabled: Boolean(isVerifiedStudent) }
  );
  const myListingsQuery = useMyRentalsQuery(
    { page: 1, limit: 3 },
    { enabled: Boolean(isVerifiedStudent) }
  );
  const unreadNotifQuery = useUnreadNotificationsCountQuery({
    enabled: Boolean(isVerifiedStudent),
  });
  const conversationsQuery = useConversationsQuery(
    { page: 1, limit: 5 },
    { enabled: Boolean(isVerifiedStudent) }
  );

  const recentBookings = myBookingsQuery.data?.data?.bookings ?? [];
  const recentOrders = myOrdersQuery.data?.data?.orders ?? [];
  const unreadNotifs = unreadNotifQuery.isLoading
    ? null
    : unreadNotifQuery.isError
      ? '—'
      : (unreadNotifQuery.data?.data?.unreadCount ?? 0);
  const conversationsCount = extractCount(conversationsQuery, 'conversations');

  const kpiCards = [
    {
      label: 'My Bookings',
      value: extractCount(myBookingsQuery, 'bookings'),
      to: '/dashboard/bookings',
      icon: CalendarCheck,
    },
    {
      label: 'Incoming Requests',
      value: extractCount(incomingBookingsQuery, 'bookings'),
      to: '/dashboard/booking-requests',
      icon: Inbox,
    },
    {
      label: 'Service Orders',
      value: extractCount(myOrdersQuery, 'orders'),
      to: '/dashboard/service-orders',
      icon: ShoppingBag,
    },
    {
      label: 'My Listings',
      value: extractCount(myListingsQuery, 'items'),
      to: '/dashboard/listings',
      icon: Package,
    },
    {
      label: 'Conversations',
      value: conversationsCount,
      to: '/dashboard/messages',
      icon: MessageSquare,
    },
    {
      label: 'Unread Alerts',
      value: unreadNotifs,
      to: '/dashboard/notifications',
      icon: Bell,
    },
  ];

  return (
    <div className="cx-enter min-w-0 space-y-6">
      {/* Welcome Banner */}
      <section className="cx-surface min-w-0 p-5 sm:p-6">
        <div className="flex min-w-0 flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">Verified Student Account</Badge>
              {user?.studentId && (
                <span className="rounded-md border border-outline bg-background px-2 py-0.5 font-mono text-xs font-medium text-secondary-text">
                  {user.studentId}
                </span>
              )}
            </div>
            <h1 className="mt-2.5 font-headline text-2xl font-bold tracking-tight text-on-surface sm:text-3xl">
              Welcome to Your Student Workspace{user?.fullName ? `, ${user.fullName}` : ''}
            </h1>
            <p className="mt-1 text-sm text-secondary-text">
              {user?.college?.name ? `${user.college.name} • ` : ''}
              {user?.department ? `${user.department} • ` : ''}
              {formatAcademicYear(user?.academicYear)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button as={Link} to="/dashboard/bookings" variant="primary" size="sm">
              My Bookings
            </Button>
            <Button as={Link} to="/dashboard/service-orders" variant="primary" size="sm">
              My Service Orders
            </Button>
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
      </section>

      {/* Live Workspace Metrics */}
      <section aria-label="Workspace metrics" className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map(({ label, value, to, icon: MetricIcon }) => (
          <Link
            key={label}
            to={to}
            className="cx-surface group flex min-w-0 flex-col justify-between p-4 transition-colors duration-state-change hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-secondary-text">
                {label}
              </span>
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline bg-primary-container text-primary transition-colors group-hover:bg-primary group-hover:text-on-primary">
                <MetricIcon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3">
              {value === null ? (
                <SkeletonBox className="h-7 w-12" />
              ) : (
                <p className="font-display text-2xl font-extrabold tabular-nums text-on-surface">
                  {value}
                </p>
              )}
            </div>
          </Link>
        ))}
      </section>

      {/* Workspace Capabilities */}
      <section className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ROLE_CAPABILITIES.map(({ icon: Icon, title, description }) => (
          <div
            key={title}
            className="cx-surface min-w-0 p-5 transition-colors duration-state-change hover:border-outline-variant"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-outline bg-primary-container text-on-primary-container">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-title text-sm font-bold text-on-surface">{title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-secondary-text">{description}</p>
          </div>
        ))}
      </section>

      {/* Quick Campus Actions (Clean Monochrome Outline Icons) */}
      <section className="cx-surface min-w-0 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline pb-4">
          <div className="min-w-0">
            <h2 className="font-title text-lg font-bold text-on-surface">Quick Campus Actions</h2>
            <p className="mt-1 text-xs text-secondary-text">
              All timestamps display in Asia/Kolkata (IST) within your verified campus scope.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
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

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {QUICK_ACTIONS.map(({ to, icon: ActionIcon, label, hint }) => (
            <Link
              key={label}
              to={to}
              className="group flex min-h-[88px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-outline bg-background p-3.5 text-center transition-colors duration-state-change hover:border-primary/40 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-outline bg-surface text-primary transition-colors group-hover:bg-primary group-hover:text-on-primary">
                <ActionIcon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-xs font-bold text-on-surface">{label}</span>
              <span className="text-[11px] text-secondary-text">{hint}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Recent Workspace Activity */}
      <section className="grid min-w-0 gap-6 lg:grid-cols-2">
        <div className="cx-surface min-w-0 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 border-b border-outline pb-3">
            <h2 className="font-title text-base font-bold text-on-surface">
              Recent Rental Bookings
            </h2>
            <Link
              to="/dashboard/bookings"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {myBookingsQuery.isLoading ? (
              <div className="space-y-2.5">
                <SkeletonBox className="h-14 w-full" />
                <SkeletonBox className="h-14 w-full" />
              </div>
            ) : recentBookings.length === 0 ? (
              <div className="rounded-lg border border-dashed border-outline bg-background p-5 text-center">
                <p className="text-xs text-secondary-text">No rental bookings recorded yet.</p>
                <Button as={Link} to="/rentals" variant="outline" size="sm" className="mt-3">
                  Browse Rental Items
                </Button>
              </div>
            ) : (
              recentBookings.map((booking) => (
                <Link
                  key={booking.id}
                  to={`/dashboard/bookings/${booking.id}`}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-outline bg-background p-3 transition-colors hover:border-outline-variant hover:bg-surface"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-on-surface">
                      {booking.itemSnapshot?.title || booking.rentalItemId?.title || booking.bookingNumber}
                    </p>
                    <p className="mt-0.5 truncate text-xs tabular-nums text-secondary-text">
                      {booking.startDate} → {booking.endDate}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <BookingStatusBadge status={booking.status} />
                    <span className="text-xs font-bold tabular-nums text-on-surface">
                      {formatPaiseToINR(booking.priceSnapshot?.estimatedTotalPaise ?? booking.pricing?.totalPayablePaise ?? 0, {
                        compactWholeRupees: true,
                      })}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="cx-surface min-w-0 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 border-b border-outline pb-3">
            <h2 className="font-title text-base font-bold text-on-surface">
              Recent Service Orders
            </h2>
            <Link
              to="/dashboard/service-orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {myOrdersQuery.isLoading ? (
              <div className="space-y-2.5">
                <SkeletonBox className="h-14 w-full" />
                <SkeletonBox className="h-14 w-full" />
              </div>
            ) : recentOrders.length === 0 ? (
              <div className="rounded-lg border border-dashed border-outline bg-background p-5 text-center">
                <p className="text-xs text-secondary-text">No service orders recorded yet.</p>
                <Button as={Link} to="/services" variant="outline" size="sm" className="mt-3">
                  Explore Micro-Services
                </Button>
              </div>
            ) : (
              recentOrders.map((order) => (
                <Link
                  key={order.id}
                  to={`/dashboard/service-orders/${order.id}`}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-outline bg-background p-3 transition-colors hover:border-outline-variant hover:bg-surface"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-on-surface">
                      {order.serviceTitleSnapshot || order.orderNumber}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-mono text-secondary-text">
                      {order.orderNumber}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <ServiceOrderStatusBadge status={order.status} />
                    <span className="text-xs font-bold tabular-nums text-on-surface">
                      {formatPaiseToINR(order.priceSnapshot?.totalPaise ?? 0, {
                        compactWholeRupees: true,
                      })}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
