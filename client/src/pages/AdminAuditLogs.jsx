import { useState } from 'react';
import { ScrollText } from 'lucide-react';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { useAdminAuditLogsQuery } from '../features/admin/adminHooks.js';
import { AdminCollegeSelect } from '../features/admin/components/AdminCollegeSelect.jsx';
import { formatISTTimestamp } from '../utils/formatters.js';

export function AdminAuditLogs() {
  const [targetType, setTargetType] = useState('ALL');
  const [action, setAction] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState(null);

  const logsQuery = useAdminAuditLogsQuery({
    targetType,
    ...(action ? { action: action.trim() } : {}),
    ...(fromDate ? { fromDate } : {}),
    ...(toDate ? { toDate } : {}),
    ...(collegeId ? { collegeId } : {}),
    page,
    limit: 20,
  });

  const logs = logsQuery.data?.data?.auditLogs ?? [];
  const pagination = logsQuery.data?.data?.pagination ?? { page: 1, totalPages: 1 };

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface p-5 sm:p-6">
        <h1 className="font-display text-2xl font-extrabold text-on-surface">
          Administrative Audit Logs
        </h1>
        <p className="mt-1 text-sm text-secondary-text">
          Immutable append-only history of administrative verifications, moderations, exports,
          and platform setting updates.
        </p>
      </div>

      <div className="cx-surface flex flex-wrap items-center gap-3 p-4">
        <select
          aria-label="Target type filter"
          value={targetType}
          onChange={(e) => {
            setTargetType(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700"
        >
          <option value="ALL">All Target Types</option>
          <option value="USER">User Account</option>
          <option value="RENTAL_ITEM">Rental Listing</option>
          <option value="SERVICE">Service Listing</option>
          <option value="DISPUTE">Dispute</option>
          <option value="REPORT">Report</option>
          <option value="REVIEW">Review</option>
          <option value="PLATFORM_SETTING">Platform Setting</option>
          <option value="EXPORT">CSV Export</option>
        </select>

        <input
          type="text"
          aria-label="Action filter"
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          placeholder="Filter action (e.g. DISPUTE or PAUSED)"
          className="min-h-[38px] w-full rounded-xl border border-neutral-300 px-3 py-1.5 text-xs text-neutral-900 sm:w-64"
        />

        <input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] rounded-xl border border-neutral-300 px-2.5 py-1.5 text-xs text-neutral-900"
        />

        <input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] rounded-xl border border-neutral-300 px-2.5 py-1.5 text-xs text-neutral-900"
        />

        <AdminCollegeSelect
          value={collegeId}
          onChange={(val) => {
            setCollegeId(val);
            setPage(1);
          }}
        />

        {(targetType !== 'ALL' || action || fromDate || toDate || collegeId) && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setTargetType('ALL');
              setAction('');
              setFromDate('');
              setToDate('');
              setCollegeId('');
              setPage(1);
            }}
          >
            Reset Filters
          </Button>
        )}
      </div>

      {logsQuery.isLoading ? (
        <Spinner fullHeight label="Loading append-only audit logs..." />
      ) : logsQuery.isError ? (
        <ErrorState
          title="Could Not Load Audit Logs"
          message={logsQuery.error?.message}
          onRetry={() => logsQuery.refetch()}
        />
      ) : logs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-10 text-center">
          <ScrollText className="mx-auto h-9 w-9 text-neutral-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-neutral-700">No audit entries recorded</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {logs.map((entry) => {
            const expanded = expandedId === entry.id;
            return (
              <div
                key={entry.id}
                className="rounded-2xl border border-neutral-200 bg-white p-4 text-xs shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="indigo">{entry.action}</Badge>
                    <Badge variant="neutral">{entry.targetType}</Badge>
                    <span className="font-semibold text-neutral-800">
                      By: {entry.actor?.fullName || entry.actorRole}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-secondary-text">{formatISTTimestamp(entry.createdAt)}</span>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setExpandedId(expanded ? null : entry.id)}
                      className="rounded-md px-2 py-1 text-xs font-semibold text-primary hover:bg-surface-container-low hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {expanded ? 'Hide Detail' : 'Detail'}
                    </button>
                  </div>
                </div>

                {entry.reason && <p className="mt-1.5 text-neutral-700">{entry.reason}</p>}

                {expanded && (
                  <pre className="mt-3 overflow-x-auto rounded-xl bg-neutral-50 p-3 text-[11px] text-neutral-700">
                    {JSON.stringify(
                      {
                        targetId: entry.targetId,
                        collegeId: entry.collegeId,
                        metadata: entry.metadata,
                      },
                      null,
                      2
                    )}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span className="text-xs text-neutral-600">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
