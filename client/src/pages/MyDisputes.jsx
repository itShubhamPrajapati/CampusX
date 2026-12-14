import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { DisputeStatusBadge } from '../features/disputes/components/DisputeStatusBadge.jsx';
import { useMyDisputesQuery } from '../features/disputes/disputeHooks.js';
import { RentalPagination } from '../features/rentals/components/RentalPagination.jsx';
import { formatISTTimestamp } from '../utils/formatters.js';

export function MyDisputes() {
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);

  const disputesQuery = useMyDisputesQuery({ status, page, limit: 10 });
  const disputes = disputesQuery.data?.data || [];
  const meta = disputesQuery.data?.meta;

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-on-surface">Rental Disputes</h1>
          <p className="mt-1 text-sm text-secondary-text">
            Review active or resolved disputes, respond with private evidence, and track admin
            deposit rulings.
          </p>
        </div>

        <select
          aria-label="Filter disputes by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] w-full rounded-lg border border-outline bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:w-auto"
        >
          <option value="ALL">All Disputes</option>
          <option value="OPEN">Open</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </div>

      {disputesQuery.isLoading ? (
        <Spinner fullHeight label="Loading disputes..." />
      ) : disputesQuery.isError ? (
        <ErrorState
          title="Could Not Load Disputes"
          message={disputesQuery.error?.message}
          onRetry={() => disputesQuery.refetch()}
        />
      ) : disputes.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title="No disputes found"
          description="If a rental issue occurs during pickup, active use, or return, you can open a dispute from the booking page."
        />
      ) : (
        <div className="space-y-3">
          {disputes.map((dispute) => (
            <div
              key={dispute.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-card sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DisputeStatusBadge status={dispute.status} />
                  <span className="text-xs font-semibold text-neutral-600">
                    {dispute.reasonCategory.replace(/_/g, ' ')}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold text-neutral-900">
                  {dispute.title}
                </h3>
                <p className="text-xs text-neutral-500">
                  Item: {dispute.itemId?.title || 'Rental Item'} • Opened:{' '}
                  {formatISTTimestamp(dispute.createdAt)}
                </p>
              </div>

              <Button as={Link} to={`/dashboard/disputes/${dispute.id}`} variant="outline" size="sm">
                View Dispute Thread →
              </Button>
            </div>
          ))}
        </div>
      )}

      {meta && <RentalPagination meta={meta} onPageChange={setPage} />}
    </div>
  );
}
