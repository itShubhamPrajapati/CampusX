import { useEffect, useState } from 'react';
import { Archive, Package, PauseCircle, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import {
  useAdminRentalsQuery,
  useModerateRentalStatusMutation,
} from '../features/admin/adminHooks.js';
import { AdminCollegeSelect } from '../features/admin/components/AdminCollegeSelect.jsx';
import { CsvExportButton } from '../features/admin/components/CsvExportButton.jsx';
import { RENTAL_CATEGORY_OPTIONS } from '../features/rentals/rentalSchemas.js';
import { formatPaiseToINR } from '../utils/formatters.js';

export function AdminListings() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [collegeId, setCollegeId] = useState('');
  const [page, setPage] = useState(1);
  const [moderatingItem, setModeratingItem] = useState(null);
  const [reason, setReason] = useState('');
  const [confirmArchiveItem, setConfirmArchiveItem] = useState(null);

  const listQuery = useAdminRentalsQuery({
    search,
    category,
    status,
    ...(collegeId ? { collegeId } : {}),
    page,
    limit: 15,
  });
  const moderateMutation = useModerateRentalStatusMutation();

  const listings = listQuery.data?.data?.listings ?? [];
  const pagination = listQuery.data?.data?.pagination ?? { page: 1, totalPages: 1 };

  useEffect(() => {
    if (!confirmArchiveItem) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setConfirmArchiveItem(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmArchiveItem]);

  async function handleModerate(targetStatus, itemOverride = null) {
    const target = itemOverride || moderatingItem;
    if (!target) return;
    if (reason.trim().length < 10) {
      toast.error('Please enter at least 10 characters explaining this moderation action.');
      return;
    }

    try {
      await moderateMutation.mutateAsync({
        id: target.id,
        payload: { status: targetStatus, reason: reason.trim() },
      });
      toast.success(`Listing marked ${targetStatus}.`);
      setModeratingItem(null);
      setConfirmArchiveItem(null);
      setReason('');
    } catch (error) {
      toast.error(error?.message || 'Unable to moderate rental listing.');
    }
  }

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-outline bg-surface p-5 shadow-card sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-extrabold text-on-surface sm:text-2xl">
            Rental Catalog Moderation
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Pause, restore, or permanently archive non-compliant listings while protecting active bookings.
          </p>
        </div>

        <CsvExportButton
          dataset="rentals"
          label="Export Rentals CSV"
          params={collegeId ? { collegeId } : {}}
        />
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2.5 rounded-xl border border-outline bg-surface p-4 shadow-card">
        <input
          type="search"
          aria-label="Search rental listings"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search listing title or pickup point..."
          className="min-h-[40px] w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:w-64"
        />

        <select
          aria-label="Rental category filter"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] w-full max-w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-xs font-semibold text-on-surface sm:w-auto"
        >
          <option value="ALL">All Categories</option>
          {RENTAL_CATEGORY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Listing status filter"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] w-full max-w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-xs font-semibold text-on-surface sm:w-auto"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PAUSED">Paused</option>
          <option value="DRAFT">Draft</option>
          <option value="ARCHIVED">Archived</option>
        </select>

        <AdminCollegeSelect
          value={collegeId}
          onChange={(val) => {
            setCollegeId(val);
            setPage(1);
          }}
        />

        {(search || category !== 'ALL' || status !== 'ALL' || collegeId) && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setSearch('');
              setCategory('ALL');
              setStatus('ALL');
              setCollegeId('');
              setPage(1);
            }}
          >
            Reset Filters
          </Button>
        )}
      </div>

      {listQuery.isLoading ? (
        <Spinner fullHeight label="Loading rental catalog..." />
      ) : listQuery.isError ? (
        <ErrorState
          title="Could Not Load Rental Listings"
          message={listQuery.error?.message}
          onRetry={() => listQuery.refetch()}
        />
      ) : listings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-10 text-center">
          <Package className="mx-auto h-9 w-9 text-neutral-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-neutral-700">No matching listings</p>
        </div>
      ) : (
        <div className="space-y-3">
          {listings.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-neutral-900">{item.title}</p>
                    <Badge variant={item.status === 'ACTIVE' ? 'success' : 'neutral'}>
                      {item.status}
                    </Badge>
                    <Badge variant="info">{item.category}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    Owner: {item.owner?.fullName || 'Student'}
                    {item.college?.name ? ` • ${item.college.name}` : ''} •{' '}
                    {formatPaiseToINR(item.pricing?.perDayPaise)}/day • Deposit:{' '}
                    {formatPaiseToINR(item.depositPaise)}
                    {item.pickupLocation ? ` • Pickup: ${item.pickupLocation}` : ''}
                  </p>
                </div>

                {item.status !== 'ARCHIVED' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setModeratingItem(moderatingItem?.id === item.id ? null : item);
                      setReason('');
                    }}
                  >
                    Moderate Status
                  </Button>
                )}
              </div>

              {moderatingItem?.id === item.id && (
                <div className="mt-4 space-y-3 rounded-xl border border-neutral-200 bg-neutral-50/50 p-4">
                  <textarea
                    rows={2}
                    aria-label="Listing moderation reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Moderation reason (min 10 chars)..."
                    className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900"
                  />
                  <div className="flex flex-wrap gap-2">
                    {item.status === 'PAUSED' && (
                      <Button
                        size="sm"
                        variant="primary"
                        isLoading={moderateMutation.isPending}
                        onClick={() => handleModerate('ACTIVE')}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Restore Active
                      </Button>
                    )}
                    {item.status !== 'PAUSED' && (
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={moderateMutation.isPending}
                        onClick={() => handleModerate('PAUSED')}
                      >
                        <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause Listing
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="danger"
                      isLoading={moderateMutation.isPending}
                      onClick={() => {
                        if (reason.trim().length < 10) {
                          toast.error('Please enter at least 10 characters explaining this moderation action.');
                          return;
                        }
                        setConfirmArchiveItem(item);
                      }}
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      Archive Listing
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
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

      {confirmArchiveItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-archive-rental-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/50 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl">
            <h2
              id="confirm-archive-rental-title"
              className="font-display text-lg font-bold text-neutral-900"
            >
              Confirm Permanent Archive
            </h2>
            <p className="text-xs text-neutral-600">
              Archiving <strong>{confirmArchiveItem.title}</strong> is permanent and cannot be
              undone. Existing booking history remains preserved; active booking holds will block
              archiving.
            </p>
            <div className="rounded-xl bg-neutral-50 p-3 text-xs text-neutral-700">
              Audit Reason: <span className="font-medium">{reason.trim()}</span>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmArchiveItem(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger"
                isLoading={moderateMutation.isPending}
                onClick={() => handleModerate('ARCHIVED', confirmArchiveItem)}
              >
                Confirm Archive
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
