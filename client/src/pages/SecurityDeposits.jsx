import { useState } from 'react';
import { Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { DepositLedgerTimeline } from '../features/deposits/components/DepositLedgerTimeline.jsx';
import { DepositStatusBadge } from '../features/deposits/components/DepositStatusBadge.jsx';
import {
  useDepositLedgerQuery,
  useMyDepositsQuery,
} from '../features/deposits/depositHooks.js';
import { RentalPagination } from '../features/rentals/components/RentalPagination.jsx';
import { formatPaiseToINR } from '../utils/formatters.js';

export function SecurityDeposits() {
  const [role, setRole] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedBookingId, setSelectedBookingId] = useState(null);

  const depositsQuery = useMyDepositsQuery({ role, page, limit: 10 });
  const ledgerQuery = useDepositLedgerQuery(selectedBookingId, {
    enabled: Boolean(selectedBookingId),
  });

  const deposits = depositsQuery.data?.data || [];
  const meta = depositsQuery.data?.meta;

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-on-surface">
            Security Deposits &amp; Ledger
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Track virtual refundable security deposits held, released on return, or settled in
            disputes.
          </p>
        </div>

        <select
          aria-label="Filter deposits by role"
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] w-full rounded-lg border border-outline bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:w-auto"
        >
          <option value="all">All Deposits</option>
          <option value="renter">My Paid Deposits (Renter)</option>
          <option value="owner">Deposits Protecting My Items (Owner)</option>
        </select>
      </div>

      {depositsQuery.isLoading ? (
        <Spinner fullHeight label="Loading security deposits..." />
      ) : depositsQuery.isError ? (
        <ErrorState
          title="Could Not Load Deposits"
          message={depositsQuery.error?.message}
          onRetry={() => depositsQuery.refetch()}
        />
      ) : deposits.length === 0 ? (
        <EmptyState
          icon={Shield}
          title="No security deposit records yet"
          description="Confirmed rentals automatically record a virtual deposit hold in this ledger."
        />
      ) : (
        <div className="space-y-4">
          {deposits.map((dep) => {
            const bookingId = dep.bookingId?.id || dep.bookingId;
            const isExpanded = selectedBookingId === bookingId;

            return (
              <div
                key={dep.id}
                className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <DepositStatusBadge status={dep.status} />
                      <span className="text-xs text-neutral-500">
                        {dep.bookingId?.startDate} → {dep.bookingId?.endDate}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-neutral-900">
                      Held: {formatPaiseToINR(dep.heldAmountPaise, { compactWholeRupees: true })} •
                      Refunded:{' '}
                      {formatPaiseToINR(dep.refundedAmountPaise, { compactWholeRupees: true })} •
                      Forfeited:{' '}
                      {formatPaiseToINR(dep.forfeitedAmountPaise, { compactWholeRupees: true })}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedBookingId(isExpanded ? null : bookingId)}
                    >
                      {isExpanded ? 'Hide Ledger' : 'Inspect Ledger'}
                    </Button>
                    <Button as={Link} to={`/dashboard/bookings/${bookingId}`} variant="ghost" size="sm">
                      Booking →
                    </Button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-neutral-100 pt-4">
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-500">
                      Append-Only Deposit Ledger Entries
                    </h4>
                    {ledgerQuery.isLoading ? (
                      <Spinner label="Loading ledger entries..." />
                    ) : (
                      <DepositLedgerTimeline entries={ledgerQuery.data?.data?.entries || []} />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {meta && <RentalPagination meta={meta} onPageChange={setPage} />}
    </div>
  );
}
