import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { DisputeStatusBadge } from '../features/disputes/components/DisputeStatusBadge.jsx';
import { useAdminDisputesQuery } from '../features/disputes/disputeHooks.js';
import { RentalPagination } from '../features/rentals/components/RentalPagination.jsx';
import { formatISTTimestamp, formatPaiseToINR } from '../utils/formatters.js';

export function AdminDisputes() {
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);

  const disputesQuery = useAdminDisputesQuery({ status, page, limit: 12 });
  const disputes = disputesQuery.data?.data || [];
  const meta = disputesQuery.data?.meta;

  return (
    <div className="cx-enter space-y-6">
      <div className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-on-surface">
            Campus Dispute Moderation Queue
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Review private evidence from both students and settle frozen security deposit holds
            atomically.
          </p>
        </div>

        <select
          aria-label="Filter campus disputes by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] w-full rounded-lg border border-outline bg-surface px-3.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:w-auto"
        >
          <option value="ALL">All Disputes</option>
          <option value="OPEN">Open</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </div>

      {disputesQuery.isLoading ? (
        <Spinner fullHeight label="Loading campus disputes..." />
      ) : disputesQuery.isError ? (
        <ErrorState
          title="Could Not Load Disputes"
          message={disputesQuery.error?.message}
          onRetry={() => disputesQuery.refetch()}
        />
      ) : disputes.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title="No disputes in queue"
          description="Campus rental disputes awaiting or having completed moderation appear here."
        />
      ) : (
        <div className="space-y-3">
          {disputes.map((dispute) => (
            <div
              key={dispute.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-outline bg-surface p-5 transition-colors hover:border-primary/35 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DisputeStatusBadge status={dispute.status} />
                  <span className="text-xs font-semibold text-secondary-text">
                    {dispute.reasonCategory.replace(/_/g, ' ')}
                  </span>
                  <span className="text-xs tabular-nums text-secondary-text">
                    • Held:{' '}
                    {formatPaiseToINR(dispute.depositHoldId?.heldAmountPaise ?? 0, {
                      compactWholeRupees: true,
                    })}
                  </span>
                </div>
                <h2 className="font-display text-base font-bold text-on-surface">
                  {dispute.title}
                </h2>
                <p className="text-xs tabular-nums text-secondary-text">
                  Owner: {dispute.ownerId?.fullName} • Renter: {dispute.renterId?.fullName} •{' '}
                  {formatISTTimestamp(dispute.createdAt)}
                </p>
              </div>

              <Button as={Link} to={`/admin/disputes/${dispute.id}`} variant="primary" size="sm">
                Review & Resolve →
              </Button>
            </div>
          ))}
        </div>
      )}

      {meta && <RentalPagination meta={meta} onPageChange={setPage} />}
    </div>
  );
}
