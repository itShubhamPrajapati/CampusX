import { useState } from 'react';
import {
  Archive,
  Eye,
  Package,
  PauseCircle,
  Pencil,
  PlayCircle,
  PlusCircle,
  Rocket,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { RentalPagination } from '../features/rentals/components/RentalPagination.jsx';
import { RentalStatusBadge } from '../features/rentals/components/RentalStatusBadge.jsx';
import {
  useArchiveRentalMutation,
  useMyRentalsQuery,
  usePublishRentalMutation,
  useUpdateRentalStatusMutation,
} from '../features/rentals/rentalHooks.js';
import {
  formatCategoryLabel,
  RENTAL_STATUS_OPTIONS,
} from '../features/rentals/rentalSchemas.js';
import { formatISTTimestamp, formatPaiseToINR, resolveMediaUrl } from '../utils/formatters.js';

export function MyListings() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [confirmArchiveId, setConfirmArchiveId] = useState(null);

  const myListingsQuery = useMyRentalsQuery({ status: statusFilter, page, limit: 12 });
  const publishMutation = usePublishRentalMutation();
  const statusMutation = useUpdateRentalStatusMutation();
  const archiveMutation = useArchiveRentalMutation();

  async function handlePublish(item) {
    try {
      await publishMutation.mutateAsync(item.id);
      toast.success(`"${item.title}" is now ACTIVE in your college marketplace.`);
    } catch (error) {
      toast.error(error.message || 'Unable to publish listing.');
    }
  }

  async function handleToggleStatus(item, nextStatus) {
    try {
      await statusMutation.mutateAsync({ id: item.id, status: nextStatus });
      toast.success(
        nextStatus === 'PAUSED' ? `"${item.title}" paused.` : `"${item.title}" resumed.`
      );
    } catch (error) {
      toast.error(error.message || 'Unable to update listing status.');
    }
  }

  async function handleConfirmArchive(item) {
    try {
      await archiveMutation.mutateAsync(item.id);
      setConfirmArchiveId(null);
      toast.success(`"${item.title}" archived.`);
    } catch (error) {
      toast.error(error.message || 'Unable to archive listing.');
    }
  }

  const items = myListingsQuery.data?.data?.items || [];
  const meta = myListingsQuery.data?.meta;

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-on-surface">My Rental Listings</h1>
          <p className="mt-1 text-sm text-secondary-text">
            Manage drafts, publish verified items, pause availability, or archive old listings.
          </p>
        </div>
        <Button as={Link} to="/dashboard/listings/new" variant="primary" size="sm">
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          Add Rental Item
        </Button>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {RENTAL_STATUS_OPTIONS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setStatusFilter(tab.value);
              setPage(1);
              setConfirmArchiveId(null);
            }}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              statusFilter === tab.value
                ? 'bg-brand-700 text-white shadow-sm'
                : 'border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {myListingsQuery.isLoading ? (
        <Spinner fullHeight label="Loading your rental listings..." />
      ) : myListingsQuery.isError ? (
        <ErrorState
          title="Unable to Load Your Listings"
          message={myListingsQuery.error?.message}
          onRetry={() => myListingsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Package}
          title={
            statusFilter === 'ALL'
              ? 'You have not created any rental listings yet'
              : `No ${statusFilter.toLowerCase()} listings`
          }
          description="Create a draft listing, upload clear product photos, and publish it to verified peers in your college."
          action={
            <Button as={Link} to="/dashboard/listings/new" variant="primary" size="sm">
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Create First Listing
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const thumb = item.images?.[0];
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-card sm:p-5"
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="flex items-start gap-4">
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100">
                      {thumb ? (
                        <img
                          src={resolveMediaUrl(thumb.url)}
                          alt={thumb.alt || item.title}
                          className="h-full w-full object-contain object-center p-1"
                          style={{ filter: 'none', mixBlendMode: 'normal' }}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-neutral-400">
                          <Package className="h-6 w-6" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-bold text-neutral-900">
                          {item.title}
                        </h3>
                        <RentalStatusBadge status={item.status} />
                      </div>
                      <p className="text-xs text-neutral-600">
                        {formatCategoryLabel(item.category)} •{' '}
                        <span className="font-semibold text-neutral-900">
                          {formatPaiseToINR(item.pricing?.perDayPaise, { compactWholeRupees: true })}
                          /day
                        </span>{' '}
                        • Deposit:{' '}
                        <span className="font-semibold text-neutral-900">
                          {formatPaiseToINR(item.depositPaise, { compactWholeRupees: true })}
                        </span>
                      </p>
                      <p className="text-xs text-neutral-500">
                        Created: {formatISTTimestamp(item.createdAt)} • {item.images?.length || 0}/5
                        photos
                      </p>
                    </div>
                  </div>

                  {/* Status-Specific Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    {item.status !== 'DRAFT' && (
                      <Button as={Link} to={`/rentals/${item.id}`} variant="outline" size="sm">
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        {item.status === 'ARCHIVED' ? 'View Archived' : 'View'}
                      </Button>
                    )}

                    {item.status !== 'ARCHIVED' && (
                      <Button
                        as={Link}
                        to={`/dashboard/listings/${item.id}/edit`}
                        variant="outline"
                        size="sm"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        Edit
                      </Button>
                    )}

                    {item.status === 'DRAFT' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        isLoading={publishMutation.isPending && publishMutation.variables === item.id}
                        onClick={() => handlePublish(item)}
                      >
                        <Rocket className="h-4 w-4" aria-hidden="true" />
                        Publish
                      </Button>
                    )}

                    {item.status === 'ACTIVE' && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        isLoading={statusMutation.isPending && statusMutation.variables?.id === item.id}
                        onClick={() => handleToggleStatus(item, 'PAUSED')}
                      >
                        <PauseCircle className="h-4 w-4" aria-hidden="true" />
                        Pause
                      </Button>
                    )}

                    {item.status === 'PAUSED' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        isLoading={statusMutation.isPending && statusMutation.variables?.id === item.id}
                        onClick={() => handleToggleStatus(item, 'ACTIVE')}
                      >
                        <PlayCircle className="h-4 w-4" aria-hidden="true" />
                        Resume
                      </Button>
                    )}

                    {item.status !== 'ARCHIVED' && (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => setConfirmArchiveId(item.id)}
                      >
                        <Archive className="h-4 w-4" aria-hidden="true" />
                        Archive
                      </Button>
                    )}
                  </div>
                </div>

                {confirmArchiveId === item.id && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs">
                    <p className="font-medium text-neutral-800">
                      Confirm archive? Archived listings are hidden permanently from the marketplace
                      and cannot be resumed.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        isLoading={archiveMutation.isPending && archiveMutation.variables === item.id}
                        onClick={() => handleConfirmArchive(item)}
                      >
                        Confirm Archive
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmArchiveId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <RentalPagination meta={meta} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
