import {
  Briefcase,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Flag,
  Package,
  ShieldAlert,
  ShoppingBag,
  Star,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';

function DeltaBadge({ comparison }) {
  if (!comparison) return null;
  if (comparison.percentChange === null || comparison.percentChange === undefined) {
    return (
      <span className="text-[11px] font-medium text-secondary-text">
        Period: {comparison.current} (prev: {comparison.previous})
      </span>
    );
  }
  const positive = comparison.percentChange >= 0;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-outline bg-background px-2 py-0.5 text-[11px] font-semibold tabular-nums text-on-surface">
      {positive ? (
        <TrendingUp className="h-3 w-3" aria-hidden="true" />
      ) : (
        <TrendingDown className="h-3 w-3" aria-hidden="true" />
      )}
      {positive ? '+' : ''}
      {comparison.percentChange}% vs prev
    </span>
  );
}

export function AdminStatsGrid({ snapshot, comparisons = {} }) {
  if (!snapshot) return null;

  const hasPurchaseCounts =
    Number.isInteger(snapshot.totalPurchaseOrders) &&
    Number.isInteger(snapshot.completedPurchaseOrders);
  const outstandingPurchaseOrders = hasPurchaseCounts
    ? Math.max(0, snapshot.totalPurchaseOrders - snapshot.completedPurchaseOrders)
    : null;

  const priorityCards = [
    {
      label: 'Pending Verifications',
      value: snapshot.pendingVerifications ?? 0,
      helper: 'Student IDs awaiting review',
      to: '/admin',
      icon: Clock,
    },
    {
      label: 'Open Disputes',
      value: snapshot.openDisputes ?? 0,
      helper: 'Active transaction escalations',
      to: '/admin/disputes',
      icon: ShieldAlert,
      comparison: comparisons.newDisputes,
    },
    {
      label: 'Open Safety Reports',
      value: snapshot.openReports ?? 0,
      helper: 'Moderation flags to triage',
      to: '/admin/moderation',
      icon: Flag,
    },
    {
      label: 'Active Rental Listings',
      value: snapshot.activeRentals ?? 0,
      helper:
        outstandingPurchaseOrders !== null
          ? `${outstandingPurchaseOrders} open purchase order${outstandingPurchaseOrders === 1 ? '' : 's'}`
          : 'Live catalog items',
      to: '/admin/listings',
      icon: Package,
    },
  ];

  const secondaryCards = [
    {
      label: 'Registered Students',
      value: snapshot.registeredStudents ?? 0,
      icon: Users,
      comparison: comparisons.newStudentRegistrations,
    },
    {
      label: 'Verified Students',
      value: snapshot.verifiedStudents ?? 0,
      icon: UserCheck,
      comparison: comparisons.newlyVerifiedStudents,
    },
    {
      label: 'Active Service Listings',
      value: snapshot.activeServices ?? 0,
      icon: Briefcase,
    },
    {
      label: 'Total Rental Bookings',
      value: snapshot.totalBookings ?? 0,
      icon: CalendarCheck,
      comparison: comparisons.newBookingRequests,
    },
    {
      label: 'Completed Rentals',
      value: snapshot.completedBookings ?? 0,
      icon: CheckCircle2,
      comparison: comparisons.completedBookings,
    },
    {
      label: 'Total Service Orders',
      value: snapshot.totalServiceOrders ?? 0,
      icon: ShoppingBag,
      comparison: comparisons.newServiceOrders,
    },
    {
      label: 'Completed Service Orders',
      value: snapshot.completedServiceOrders ?? 0,
      icon: CheckCircle2,
      comparison: comparisons.completedServiceOrders,
    },
    ...(Number.isInteger(snapshot.totalPurchaseOrders)
      ? [
          {
            label: 'Total Purchase Orders',
            value: snapshot.totalPurchaseOrders,
            icon: ShoppingBag,
          },
        ]
      : []),
    {
      label: 'Verified Reviews',
      value: snapshot.totalReviews ?? 0,
      icon: Star,
      comparison: comparisons.newReviews,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Priority Action KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {priorityCards.map(({ label, value, helper, to, icon: Icon, comparison }) => (
          <Link
            key={label}
            to={to}
            className="cx-surface group block p-4 transition-all duration-state-change hover:-translate-y-0.5 hover:border-primary hover:shadow-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-bold text-on-surface">{label}</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline bg-background text-primary transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-on-primary">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-on-surface">
              {value}
            </p>
            <p className="mt-1 text-[11px] text-secondary-text">{helper}</p>
            {comparison && (
              <div className="mt-2">
                <DeltaBadge comparison={comparison} />
              </div>
            )}
          </Link>
        ))}
      </div>

      {/* Grouped Secondary Metrics */}
      <details className="cx-surface group p-4" open>
        <summary className="flex cursor-pointer items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-secondary-text">
          <span>Platform Growth &amp; Activity Summary</span>
          <span className="text-[11px] font-medium normal-case tracking-normal text-secondary-text">
            {secondaryCards.length} metrics
          </span>
        </summary>
        <div className="mt-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {secondaryCards.map(({ label, value, icon: Icon, comparison }) => (
            <div
              key={label}
              className="rounded-xl border border-outline bg-background p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-secondary-text">{label}</span>
                <Icon className="h-3.5 w-3.5 shrink-0 text-secondary-text" aria-hidden="true" />
              </div>
              <p className="mt-1.5 font-display text-xl font-extrabold tabular-nums text-on-surface">
                {value}
              </p>
              {comparison && (
                <div className="mt-1.5">
                  <DeltaBadge comparison={comparison} />
                </div>
              )}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
