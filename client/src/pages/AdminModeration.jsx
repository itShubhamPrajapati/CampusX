import { useState } from 'react';
import { CheckCircle2, Eye, Flag, ShieldAlert, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import {
  useAdminReportDetailQuery,
  useAdminReportsQuery,
  useAdminSetReviewVisibilityMutation,
  useAdminUpdateReportStatusMutation,
} from '../features/reports/reportHooks.js';
import { formatISTTimestamp } from '../utils/formatters.js';

const STATUS_BADGE = {
  OPEN: 'warning',
  UNDER_REVIEW: 'info',
  RESOLVED: 'success',
  DISMISSED: 'neutral',
};

export function AdminModeration() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [hideTargetReview, setHideTargetReview] = useState(false);

  const listQuery = useAdminReportsQuery({
    status: statusFilter,
    targetType: typeFilter,
    page,
    limit: 15,
  });
  const detailQuery = useAdminReportDetailQuery(selectedId);
  const updateStatusMutation = useAdminUpdateReportStatusMutation();
  const reviewVisibilityMutation = useAdminSetReviewVisibilityMutation();

  const reports = listQuery.data?.data?.reports ?? [];
  const pagination = listQuery.data?.data?.pagination ?? { page: 1, totalPages: 1 };
  const activeDetail = detailQuery.data?.data || null;
  const activeReport = activeDetail?.report || null;
  const targetContext = activeDetail?.targetContext || null;

  async function handleStatusUpdate(nextStatus) {
    if (!activeReport) return;
    if (
      (nextStatus === 'RESOLVED' || nextStatus === 'DISMISSED') &&
      resolutionNote.trim().length < 5
    ) {
      toast.error('Enter a moderation resolution note (min 5 characters).');
      return;
    }

    try {
      await updateStatusMutation.mutateAsync({
        id: activeReport.id,
        payload: {
          status: nextStatus,
          resolutionNote: resolutionNote.trim(),
          hideTargetReview:
            nextStatus === 'RESOLVED' && activeReport.targetType === 'REVIEW' && hideTargetReview,
        },
      });
      toast.success(`Report marked ${nextStatus}.`);
      setResolutionNote('');
      setHideTargetReview(false);
    } catch (error) {
      toast.error(error?.message || 'Unable to update report status.');
    }
  }

  async function handleToggleReviewVisibility(review) {
    try {
      await reviewVisibilityMutation.mutateAsync({
        reviewId: review.id,
        payload: {
          isHidden: !review.isHidden,
          reason: resolutionNote.trim() || 'Visibility updated by campus moderator',
        },
      });
      toast.success(review.isHidden ? 'Review restored to public view.' : 'Review hidden.');
    } catch (error) {
      toast.error(error?.message || 'Unable to toggle review visibility.');
    }
  }

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="rounded-xl border border-outline bg-surface p-5 shadow-card sm:p-6">
        <h1 className="font-display text-xl font-extrabold text-on-surface sm:text-2xl">
          Trust & Safety Moderation
        </h1>
        <p className="mt-1 text-sm text-secondary-text">
          College-scoped moderation queue for reported students, chat messages, and reviews.
        </p>
      </div>

      {/* Filters */}
      <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-outline bg-surface p-4 shadow-card">
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <label htmlFor="mod-status" className="shrink-0 text-xs font-semibold text-secondary-text">
            Status:
          </label>
          <select
            id="mod-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] w-full min-w-0 rounded-lg border border-outline bg-surface px-2.5 py-2 text-xs font-medium text-on-surface sm:w-auto"
          >
            <option value="ALL">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="RESOLVED">Resolved</option>
            <option value="DISMISSED">Dismissed</option>
          </select>
        </div>

        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <label htmlFor="mod-type" className="shrink-0 text-xs font-semibold text-secondary-text">
            Target:
          </label>
          <select
            id="mod-type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] w-full min-w-0 rounded-lg border border-outline bg-surface px-2.5 py-2 text-xs font-medium text-on-surface sm:w-auto"
          >
            <option value="ALL">All Targets</option>
            <option value="USER">User</option>
            <option value="MESSAGE">Chat Message</option>
            <option value="REVIEW">Review</option>
          </select>
        </div>

        {(statusFilter !== 'ALL' || typeFilter !== 'ALL') && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setStatusFilter('ALL');
              setTypeFilter('ALL');
              setPage(1);
            }}
          >
            Reset Filters
          </Button>
        )}
      </div>

      {listQuery.isLoading ? (
        <Spinner fullHeight label="Loading moderation reports..." />
      ) : listQuery.isError ? (
        <ErrorState
          title="Could Not Load Reports"
          message={listQuery.error?.message}
          onRetry={() => listQuery.refetch()}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
          {/* Queue */}
          <div className="space-y-3">
            {reports.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-10 text-center">
                <Flag className="mx-auto h-9 w-9 text-neutral-300" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-neutral-800">
                  No reports match this filter
                </p>
              </div>
            ) : (
              reports.map((report) => {
                const selected = report.id === selectedId;
                return (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(report.id);
                      setResolutionNote('');
                      setHideTargetReview(false);
                    }}
                    className={[
                      'w-full rounded-2xl border p-4 text-left transition-colors',
                      selected
                        ? 'border-brand-600 bg-brand-50/40'
                        : 'border-neutral-200 bg-white hover:bg-neutral-50',
                    ].join(' ')}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="neutral">{report.targetType}</Badge>
                        <Badge variant={STATUS_BADGE[report.status] || 'neutral'}>
                          {report.status}
                        </Badge>
                        <span className="text-xs font-semibold text-neutral-700">{report.reason}</span>
                      </div>
                      <span className="text-[11px] text-neutral-400">
                        {formatISTTimestamp(report.createdAt)}
                      </span>
                    </div>

                    <p className="mt-2 line-clamp-2 text-sm text-neutral-800">{report.description}</p>
                    <p className="mt-1.5 text-xs text-neutral-500">
                      Reporter: {report.reporter?.fullName || 'Student'} • Target User:{' '}
                      {report.reportedUser?.fullName || 'N/A'}
                    </p>
                  </button>
                );
              })
            )}

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <Button
                  type="button"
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
                  type="button"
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

          {/* Detail Inspector */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            {!selectedId ? (
              <div className="py-12 text-center text-sm text-neutral-500">
                <ShieldAlert className="mx-auto h-8 w-8 text-neutral-300" aria-hidden="true" />
                <p className="mt-2 font-semibold text-neutral-700">Select a report to inspect</p>
                <p className="mt-1 text-xs">
                  Review target snapshots, message context, and update moderation status cleanly.
                </p>
              </div>
            ) : detailQuery.isLoading ? (
              <Spinner label="Loading report context..." />
            ) : !activeReport ? (
              <p className="text-sm text-neutral-500">Report not available.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Badge variant={STATUS_BADGE[activeReport.status] || 'neutral'}>
                    {activeReport.status}
                  </Badge>
                  <span className="text-xs font-semibold text-neutral-500">
                    {activeReport.targetType}
                  </span>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase text-neutral-400">Report Reason</p>
                  <p className="text-sm font-bold text-neutral-900">{activeReport.reason}</p>
                  <p className="mt-1 text-sm text-neutral-700">{activeReport.description}</p>
                </div>

                {/* Live Target Context */}
                {targetContext?.type === 'MESSAGE' && (
                  <div className="rounded-xl bg-neutral-50 p-3.5 text-xs">
                    <p className="font-bold text-neutral-700">Conversation Excerpt</p>
                    <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
                      {(targetContext.conversationExcerpt || []).map((m) => (
                        <div
                          key={m.id}
                          className={[
                            'rounded-lg p-2',
                            m.id === activeReport.targetId
                              ? 'border border-neutral-300 bg-neutral-50'
                              : 'bg-white',
                          ].join(' ')}
                        >
                          <span className="font-semibold text-neutral-800">
                            {m.sender?.fullName || 'Peer'}:{' '}
                          </span>
                          <span className="text-neutral-700">{m.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {targetContext?.type === 'REVIEW' && targetContext.review && (
                  <div className="rounded-xl bg-neutral-50 p-3.5 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-neutral-700">
                        Review ({targetContext.review.rating}/5)
                      </span>
                      <Badge variant={targetContext.review.isHidden ? 'danger' : 'success'}>
                        {targetContext.review.isHidden ? 'Hidden' : 'Visible'}
                      </Badge>
                    </div>
                    <p className="text-neutral-700">
                      {targetContext.review.comment || 'No comment text'}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      isLoading={reviewVisibilityMutation.isPending}
                      onClick={() => handleToggleReviewVisibility(targetContext.review)}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      {targetContext.review.isHidden ? 'Restore Review' : 'Hide Review Now'}
                    </Button>
                  </div>
                )}

                {/* Moderation Actions */}
                {['OPEN', 'UNDER_REVIEW'].includes(activeReport.status) && (
                  <div className="space-y-3 border-t border-neutral-100 pt-4">
                    <label
                      htmlFor="mod-note-input"
                      className="block text-xs font-semibold text-neutral-700"
                    >
                      Moderator Resolution Note
                    </label>
                    <textarea
                      id="mod-note-input"
                      rows={3}
                      value={resolutionNote}
                      onChange={(e) => setResolutionNote(e.target.value)}
                      placeholder="Document moderation decision..."
                      className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs text-neutral-900"
                    />

                    {activeReport.targetType === 'REVIEW' && (
                      <label className="flex items-center gap-2 text-xs text-neutral-700">
                        <input
                          type="checkbox"
                          checked={hideTargetReview}
                          onChange={(e) => setHideTargetReview(e.target.checked)}
                          className="rounded border-neutral-300 text-brand-700"
                        />
                        Hide target review from public reputation upon resolution
                      </label>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {activeReport.status === 'OPEN' && (
                        <Button
                          size="sm"
                          variant="outline"
                          isLoading={updateStatusMutation.isPending}
                          onClick={() => handleStatusUpdate('UNDER_REVIEW')}
                        >
                          Mark Under Review
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="primary"
                        isLoading={updateStatusMutation.isPending}
                        onClick={() => handleStatusUpdate('RESOLVED')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Resolve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={updateStatusMutation.isPending}
                        onClick={() => handleStatusUpdate('DISMISSED')}
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Dismiss
                      </Button>
                    </div>
                  </div>
                )}

                {/* Audit Trail */}
                {Array.isArray(activeReport.auditLog) && activeReport.auditLog.length > 0 && (
                  <div className="border-t border-neutral-100 pt-3">
                    <p className="text-xs font-bold uppercase text-neutral-400">Audit Trail</p>
                    <ul className="mt-2 space-y-1.5 text-xs text-neutral-600">
                      {activeReport.auditLog.map((entry) => (
                        <li key={entry.id || entry.createdAt} className="rounded-lg bg-neutral-50 p-2">
                          <span className="font-semibold text-neutral-800">{entry.action}</span>
                          {entry.note && <p className="text-neutral-600">{entry.note}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
