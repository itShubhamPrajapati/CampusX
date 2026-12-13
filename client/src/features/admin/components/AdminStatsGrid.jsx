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

function DeltaBadge({ comparison }) {
  if (!comparison) return null;
  if (comparison.percentChange === null || comparison.percentChange === undefined) {
    return (
      <span className="text-[11px] font-medium tabular-nums text-secondary-text">
        Period: {comparison.current} (prev: {comparison.previous})
      </span>
    );
  }
  const positive = comparison.percentChange >= 0;
  return (
    <span
      className={[
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums',
        positive
          ? 'border-outline bg-background text-on-surface'
          : 'border-outline bg-secondary-container text-on-secondary-container',
      ].join(' ')}
    >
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

  const cards = [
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
      label: 'Pending Verifications',
      value: snapshot.pendingVerifications ?? 0,
      icon: Clock,
    },
    {
      label: 'Active Rental Listings',
      value: snapshot.activeRentals ?? 0,
      icon: Package,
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
    {
      label: 'Open Disputes',
      value: snapshot.openDisputes ?? 0,
      icon: ShieldAlert,
      comparison: comparisons.newDisputes,
    },
    {
      label: 'Open Safety Reports',
      value: snapshot.openReports ?? 0,
      icon: Flag,
    },
    {
      label: 'Verified Reviews',
      value: snapshot.totalReviews ?? 0,
      icon: Star,
      comparison: comparisons.newReviews,
    },
  ];

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
      {cards.map(({ label, value, icon: Icon, comparison }) => (
        <div
          key={label}
          className="min-w-0 rounded-xl border border-outline bg-surface p-4 shadow-card transition-colors hover:border-primary/35"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-secondary-text">{label}</span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline bg-background text-primary">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-on-surface">
            {value}
          </p>
          {comparison && (
            <div className="mt-2">
              <DeltaBadge comparison={comparison} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
