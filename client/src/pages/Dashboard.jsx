import {
  ArrowRight,
  Bell,
  Briefcase,
  CalendarCheck,
  Inbox,
  MessageSquare,
  Package,
  PlusCircle,
  ShoppingBag,
  Store,
  Tag,
  User,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { DashboardStatCard } from '../components/ui/DashboardStatCard.jsx';
import { SkeletonBox } from '../components/ui/Skeleton.jsx';
import { formatAcademicYear } from '../features/auth/authUtils.js';
import { formatReadableDate } from '../features/bookings/bookingDateUtils.js';
import {
  useMyBookingsQuery,
  useReceivedBookingsQuery,
} from '../features/bookings/bookingHooks.js';
import { BookingStatusBadge } from '../features/bookings/components/BookingStatusBadge.jsx';
import { PurchaseOrderStatusBadge } from '../features/marketplace/components/PurchaseOrderStatusBadge.jsx';
import {
  useMyMarketplaceSummary,
  useMyPurchaseOrders,
} from '../features/marketplace/marketplaceHooks.js';
import { useUnreadNotificationsCountQuery } from '../features/notifications/notificationHooks.js';
import { useMyRentalsQuery } from '../features/rentals/rentalHooks.js';
import { ServiceOrderStatusBadge } from '../features/serviceOrders/components/ServiceOrderStatusBadge.jsx';
import { useMyServiceOrdersQuery } from '../features/serviceOrders/serviceOrderHooks.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatPaiseToINR } from '../utils/formatters.js';

const QUICK_ACTIONS = [
  { to: '/sell', icon: Tag, label: 'Sell Second-Hand Item', meta: 'Used gear' },
  { to: '/dashboard/listings/new', icon: PlusCircle, label: 'List for Rent', meta: 'Rental listing' },
  { to: '/buy', icon: ShoppingBag, label: 'Browse Products', meta: 'Peer deals' },
  { to: '/college-store', icon: Store, label: 'College Store', meta: 'New stock' },
  { to: '/dashboard/services/new', icon: Briefcase, label: 'Post a Service', meta: 'CampusX Skills' },
  { to: '/dashboard/messages', icon: MessageSquare, label: 'Messages', meta: 'Order chats' },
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
  const marketplaceSummaryQuery = useMyMarketplaceSummary({
    enabled: Boolean(isVerifiedStudent),
  });
  const purchaseOrdersQuery = useMyPurchaseOrders(
    { role: 'buyer', limit: 3 },
    { enabled: Boolean(isVerifiedStudent) }
  );
  const unreadNotifQuery = useUnreadNotificationsCountQuery({
    enabled: Boolean(isVerifiedStudent),
  });

  const recentBookings = myBookingsQuery.data?.data?.bookings ?? [];
  const recentOrders = myOrdersQuery.data?.data?.orders ?? [];
  const recentPurchases = purchaseOrdersQuery.data?.data?.orders ?? [];

  const summary = marketplaceSummaryQuery.data?.data?.summary ?? marketplaceSummaryQuery.data?.data?.counts;
  const purchaseOrdersCount = marketplaceSummaryQuery.isLoading
    ? null
    : marketplaceSummaryQuery.isError
      ? '—'
      : (summary?.purchasesAsBuyerCount ?? summary?.buyerOrdersCount ?? recentPurchases.length);

  const unreadNotifs = unreadNotifQuery.isLoading
    ? null
    : unreadNotifQuery.isError
      ? '—'
      : (unreadNotifQuery.data?.data?.unreadCount ?? 0);

  const incomingCount = extractCount(incomingBookingsQuery, 'bookings');
  const pendingApprovalCount = summary?.pendingApprovalCount ?? summary?.pendingApproval ?? 0;

  const primaryKpiCards = [
    {
      label: 'My Bookings',
      value: extractCount(myBookingsQuery, 'bookings'),
      to: '/dashboard/bookings',
      icon: CalendarCheck,
    },
    {
      label: 'Purchase Orders',
      value: purchaseOrdersCount,
      to: '/dashboard/marketplace',
      icon: ShoppingBag,
    },
    {
      label: 'My Listings',
      value: extractCount(myListingsQuery, 'items'),
      to: '/dashboard/listings',
      icon: Package,
    },
    {
      label: 'Incoming',
      value: incomingCount,
      to: '/dashboard/booking-requests',
      icon: Inbox,
      helper: 'Rental requests',
    },
  ];

  const secondaryKpiCards = [
    {
      label: 'Service Orders',
      value: extractCount(myOrdersQuery, 'orders'),
      to: '/dashboard/service-orders',
      icon: Briefcase,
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
      {/* Compact Welcome Header */}
      <section className="cx-surface min-w-0 p-5 sm:p-6">
        <div className="flex min-w-0 flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="dark">Verified Student</Badge>
              {user?.studentId && (
                <span className="rounded-md border border-outline bg-background px-2 py-0.5 font-mono text-[11px] font-semibold text-secondary-text">
                  {user.studentId}
                </span>
              )}
              {pendingApprovalCount > 0 && (
                <Link
                  to="/dashboard/marketplace"
                  className="rounded-full border border-outline-variant bg-secondary-container px-2.5 py-0.5 text-[11px] font-semibold text-on-surface hover:border-primary"
                >
                  {pendingApprovalCount} Pending Approval
                </Link>
              )}
            </div>
            <h1 className="mt-2.5 font-headline text-2xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
              Welcome to Your Student Workspace{user?.fullName ? `, ${user.fullName}` : ''}
            </h1>
            <p className="mt-1 text-sm text-secondary-text">
              {user?.college?.name ? `${user.college.name} • ` : ''}
              {user?.department ? `${user.department} • ` : ''}
              {formatAcademicYear(user?.academicYear)}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <Button as={Link} to="/sell" variant="primary" size="sm">
              <Tag className="h-4 w-4" aria-hidden="true" />
              Sell an Item
            </Button>
            <Button as={Link} to="/dashboard/marketplace" variant="outline" size="sm">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              My Marketplace
            </Button>
            <Button as={Link} to="/profile" variant="ghost" size="sm" aria-label="Open student profile">
              <User className="h-4 w-4" aria-hidden="true" />
              Profile
            </Button>
          </div>
        </div>
      </section>

      {/* Live Workspace Metrics — 4 Primary + 2 Compact Secondary */}
      <section aria-label="Workspace metrics" className="min-w-0 space-y-3">
        <div className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
          {primaryKpiCards.map((card) => (
            <DashboardStatCard key={card.label} {...card} />
          ))}
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-3 sm:max-w-lg">
          {secondaryKpiCards.map(({ label, value, to, icon: SecIcon }) => (
            <Link
              key={label}
              to={to}
              className="cx-surface flex items-center justify-between gap-2.5 px-4 py-3 transition-colors hover:border-primary/40"
            >
              <span className="inline-flex min-w-0 items-center gap-2 text-xs font-semibold text-secondary-text">
                <SecIcon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </span>
              <span className="font-display text-lg font-extrabold tabular-nums text-on-surface">
                {value === null ? '…' : value}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Quick Campus Actions — Crisp Single-Row Grid (zero orphan wraps) */}
      <section className="cx-surface min-w-0 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline pb-3.5">
          <div>
            <h2 className="font-title text-base font-bold text-on-surface">Quick Campus Actions</h2>
            <p className="mt-0.5 text-xs text-secondary-text">
              Direct shortcuts inside your verified campus • Times shown in IST
            </p>
          </div>
          <Link
            to="/dashboard/transactions"
            className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface hover:underline"
          >
            Transactions
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {QUICK_ACTIONS.map(({ to, icon: ActionIcon, label, meta }) => (
            <Link
              key={label}
              to={to}
              className="group flex min-w-0 flex-col justify-between rounded-xl border border-outline bg-background p-3.5 transition-all duration-state-change hover:-translate-y-0.5 hover:border-primary hover:bg-surface hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-outline bg-surface text-on-surface transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-on-primary">
                <ActionIcon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="mt-3 min-w-0">
                <p className="truncate text-xs font-bold text-on-surface">{label}</p>
                <p className="truncate text-[11px] text-secondary-text">{meta}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Recent Activity Feeds */}
      <section className="grid min-w-0 gap-5 lg:grid-cols-3">
        {/* Recent Purchase Orders */}
        <div className="cx-surface min-w-0 p-5">
          <div className="flex items-center justify-between gap-2 border-b border-outline pb-3">
            <h2 className="font-title text-sm font-bold text-on-surface">
              Recent Purchase Orders
            </h2>
            <Link
              to="/dashboard/marketplace"
              className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface hover:underline"
            >
              View all
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-3.5 space-y-2.5">
            {purchaseOrdersQuery.isLoading ? (
              <>
                <SkeletonBox className="h-14 w-full" />
                <SkeletonBox className="h-14 w-full" />
              </>
            ) : recentPurchases.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline bg-background p-4 text-center">
                <p className="text-xs text-secondary-text">No purchase orders yet.</p>
                <Button as={Link} to="/buy" variant="outline" size="sm" className="mt-2.5">
                  Browse Products
                </Button>
              </div>
            ) : (
              recentPurchases.map((po) => (
                <Link
                  key={po.id}
                  to={`/dashboard/purchase-orders/${po.id}`}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-outline bg-background p-3 transition-colors hover:border-primary/40 hover:bg-surface"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-on-surface">
                      {po.items?.[0]?.title || po.orderNumber}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-secondary-text">
                      {po.orderNumber}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <PurchaseOrderStatusBadge status={po.orderStatus} />
                    <span className="text-xs font-bold tabular-nums text-on-surface">
                      {formatPaiseToINR(po.totalPaise ?? 0, { compactWholeRupees: true })}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Recent Rental Bookings */}
        <div className="cx-surface min-w-0 p-5">
          <div className="flex items-center justify-between gap-2 border-b border-outline pb-3">
            <h2 className="font-title text-sm font-bold text-on-surface">
              Recent Rental Bookings
            </h2>
            <Link
              to="/dashboard/bookings"
              className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface hover:underline"
            >
              View all
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-3.5 space-y-2.5">
            {myBookingsQuery.isLoading ? (
              <>
                <SkeletonBox className="h-14 w-full" />
                <SkeletonBox className="h-14 w-full" />
              </>
            ) : recentBookings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline bg-background p-4 text-center">
                <p className="text-xs text-secondary-text">No rental bookings yet.</p>
                <Button as={Link} to="/rentals" variant="outline" size="sm" className="mt-2.5">
                  Browse Rental Items
                </Button>
              </div>
            ) : (
              recentBookings.map((booking) => (
                <Link
                  key={booking.id}
                  to={`/dashboard/bookings/${booking.id}`}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-outline bg-background p-3 transition-colors hover:border-primary/40 hover:bg-surface"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-on-surface">
                      {booking.itemSnapshot?.title || booking.rentalItemId?.title || booking.bookingNumber}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] tabular-nums text-secondary-text">
                      {formatReadableDate(booking.startDate)} → {formatReadableDate(booking.endDate)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <BookingStatusBadge status={booking.status} />
                    <span className="text-xs font-bold tabular-nums text-on-surface">
                      {formatPaiseToINR(
                        booking.priceSnapshot?.estimatedTotalPaise ??
                          booking.pricing?.totalPayablePaise ??
                          0,
                        { compactWholeRupees: true }
                      )}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Recent Service Orders */}
        <div className="cx-surface min-w-0 p-5">
          <div className="flex items-center justify-between gap-2 border-b border-outline pb-3">
            <h2 className="font-title text-sm font-bold text-on-surface">
              Recent Service Orders
            </h2>
            <Link
              to="/dashboard/service-orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface hover:underline"
            >
              View all
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-3.5 space-y-2.5">
            {myOrdersQuery.isLoading ? (
              <>
                <SkeletonBox className="h-14 w-full" />
                <SkeletonBox className="h-14 w-full" />
              </>
            ) : recentOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline bg-background p-4 text-center">
                <p className="text-xs text-secondary-text">No service orders yet.</p>
                <Button as={Link} to="/services" variant="outline" size="sm" className="mt-2.5">
                  Explore Services
                </Button>
              </div>
            ) : (
              recentOrders.map((order) => (
                <Link
                  key={order.id}
                  to={`/dashboard/service-orders/${order.id}`}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-outline bg-background p-3 transition-colors hover:border-primary/40 hover:bg-surface"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-on-surface">
                      {order.serviceTitleSnapshot || order.orderNumber}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-secondary-text">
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
