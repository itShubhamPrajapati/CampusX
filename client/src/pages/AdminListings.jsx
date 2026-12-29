import { useState } from 'react';
import { Archive, ImageOff, Package, PauseCircle, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import {
  useAdminRentalsQuery,
  useModerateRentalApprovalMutation,
  useModerateRentalStatusMutation,
} from '../features/admin/adminHooks.js';
import { AdminCollegeSelect } from '../features/admin/components/AdminCollegeSelect.jsx';
import { CsvExportButton } from '../features/admin/components/CsvExportButton.jsx';
import { ModerationStatusBadge } from '../features/marketplace/components/PurchaseOrderStatusBadge.jsx';
import {
  formatListingTypeLabel,
  MARKETPLACE_CATEGORY_OPTIONS,
} from '../features/marketplace/marketplaceSchemas.js';
import { formatPaiseToINR, resolveMediaUrl } from '../utils/formatters.js';

export function AdminListings() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [listingType, setListingType] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [moderationStatus, setModerationStatus] = useState('ALL');
  const [sellerType, setSellerType] = useState('ALL');
  const [collegeId, setCollegeId] = useState('');
  const [page, setPage] = useState(1);
  const [moderatingItem, setModeratingItem] = useState(null);
  const [reason, setReason] = useState('');
  const [confirmArchiveItem, setConfirmArchiveItem] = useState(null);
  const [failedThumbIds, setFailedThumbIds] = useState({});

  const listQuery = useAdminRentalsQuery({
    search,
    category,
    listingType,
    status,
    moderationStatus,
    sellerType,
    ...(collegeId ? { collegeId } : {}),
    page,
    limit: 15,
  });
  const moderateMutation = useModerateRentalStatusMutation();
  const approvalMutation = useModerateRentalApprovalMutation();

  const listings = listQuery.data?.data?.listings ?? [];
  const pagination = listQuery.data?.data?.pagination ?? { page: 1, totalPages: 1 };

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

  async function handleApprovalDecision(item, nextModeration) {
    if ((nextModeration === 'REJECTED' || nextModeration === 'SUSPENDED') && reason.trim().length < 5) {
      toast.error('Please enter at least 5 characters explaining the rejection/suspension.');
      return;
    }
    try {
      await approvalMutation.mutateAsync({
        id: item.id,
        payload: {
          moderationStatus: nextModeration,
          reason: reason.trim() || 'Listing verified and approved by CampusX Admin.',
        },
      });
      toast.success(`Listing moderation updated to ${nextModeration}.`);
      setModeratingItem(null);
      setReason('');
    } catch (error) {
      toast.error(error?.message || 'Unable to update listing approval.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="cx-surface flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold text-on-surface">
            Marketplace Listing Moderation
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Review sale, rent, and hybrid listings from students and the Official College Store.
          </p>
        </div>

        <CsvExportButton
          dataset="rentals"
          label="Export Listings CSV"
          params={collegeId ? { collegeId } : {}}
        />
      </div>

      <div className="cx-surface flex flex-wrap items-center gap-3 p-4">
        <input
          type="search"
          aria-label="Search rental listings"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search listing title or pickup point..."
          className="min-h-[38px] w-full rounded-xl border border-neutral-300 px-3 py-1.5 text-sm text-neutral-900 sm:w-64"
        />

        <select
          aria-label="Rental category filter"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700"
        >
          <option value="ALL">All Categories</option>
          {MARKETPLACE_CATEGORY_OPTIONS.filter((c) => c.value !== 'ALL').map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Listing type filter"
          value={listingType}
          onChange={(e) => {
            setListingType(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700"
        >
          <option value="ALL">All Types</option>
          <option value="SALE">For Sale</option>
          <option value="RENT">For Rent</option>
          <option value="SALE_AND_RENT">Buy or Rent</option>
        </select>

        <select
          aria-label="Moderation status filter"
          value={moderationStatus}
          onChange={(e) => {
            setModerationStatus(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700"
        >
          <option value="ALL">All Approval States</option>
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="SUSPENDED">Suspended</option>
        </select>

        <select
          aria-label="Seller type filter"
          value={sellerType}
          onChange={(e) => {
            setSellerType(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700"
        >
          <option value="ALL">All Sellers</option>
          <option value="STUDENT">Peer Students</option>
          <option value="COLLEGE">Official Store</option>
        </select>

        <select
          aria-label="Listing status filter"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700"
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

        {(search ||
          category !== 'ALL' ||
          listingType !== 'ALL' ||
          moderationStatus !== 'ALL' ||
          sellerType !== 'ALL' ||
          status !== 'ALL' ||
          collegeId) && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setSearch('');
              setCategory('ALL');
              setListingType('ALL');
              setModerationStatus('ALL');
              setSellerType('ALL');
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
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-outline bg-background p-1">
                    {item.images?.[0]?.url && !failedThumbIds[item.id] ? (
                      <img
                        src={resolveMediaUrl(item.images[0].url)}
                        alt={item.images[0].alt || item.title}
                        loading="lazy"
                        className="h-full w-full object-contain object-center"
                        style={{ filter: 'none', mixBlendMode: 'normal' }}
                        onError={() =>
                          setFailedThumbIds((prev) => ({ ...prev, [item.id]: true }))
                        }
                      />
                    ) : item.images?.[0]?.url ? (
                      <ImageOff className="h-4 w-4 text-secondary-text" aria-hidden="true" />
                    ) : (
                      <Package className="h-5 w-5 text-secondary-text" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-on-surface">{item.title}</p>
                      <ModerationStatusBadge status={item.moderationStatus || 'APPROVED'} />
                      <Badge variant={item.status === 'ACTIVE' ? 'success' : 'neutral'}>
                        {item.status}
                      </Badge>
                      <Badge variant={item.sellerType === 'COLLEGE' ? 'dark' : 'outline'}>
                        {item.sellerType === 'COLLEGE' ? 'Official Store' : 'Peer Student'}
                      </Badge>
                      <Badge variant="neutral">
                        {formatListingTypeLabel(item.listingType || 'RENT')}
                      </Badge>
                      <Badge variant="neutral">{item.category}</Badge>
                    </div>
                    <p className="mt-1 text-xs tabular-nums text-secondary-text">
                      Owner:{' '}
                      {item.sellerType === 'COLLEGE'
                        ? item.storeIdentity?.storeName || 'Official College Store'
                        : item.owner?.fullName || 'Student'}
                      {item.college?.name ? ` • ${item.college.name}` : ''}
                      {Number.isInteger(item.salePricePaise)
                        ? ` • Sale: ${formatPaiseToINR(item.salePricePaise, { compactWholeRupees: true })}`
                        : ''}
                      {Number.isInteger(item.pricing?.perDayPaise)
                        ? ` • Rent: ${formatPaiseToINR(item.pricing.perDayPaise, { compactWholeRupees: true })}/day`
                        : ''}
                      {item.pickupLocation ? ` • Pickup: ${item.pickupLocation}` : ''}
                    </p>
                  </div>
                </div>

                {item.status !== 'ARCHIVED' && (
                  <div className="flex flex-wrap gap-2">
                    {item.moderationStatus === 'PENDING_APPROVAL' && (
                      <Button
                        size="sm"
                        variant="primary"
                        isLoading={approvalMutation.isPending}
                        onClick={() => handleApprovalDecision(item, 'APPROVED')}
                      >
                        Approve Listing
                      </Button>
                    )}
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
                  </div>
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
                    {item.moderationStatus !== 'APPROVED' && (
                      <Button
                        size="sm"
                        variant="primary"
                        isLoading={approvalMutation.isPending}
                        onClick={() => handleApprovalDecision(item, 'APPROVED')}
                      >
                        Approve &amp; Activate
                      </Button>
                    )}
                    {item.moderationStatus === 'PENDING_APPROVAL' && (
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={approvalMutation.isPending}
                        onClick={() => handleApprovalDecision(item, 'REJECTED')}
                      >
                        Reject Listing
                      </Button>
                    )}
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

      <Modal
        isOpen={Boolean(confirmArchiveItem)}
        onClose={() => setConfirmArchiveItem(null)}
        title="Confirm Permanent Archive"
        maxWidthClass="max-w-md"
      >
        {confirmArchiveItem && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-secondary-text">
              Archiving <strong className="text-on-surface">{confirmArchiveItem.title}</strong> is
              permanent and cannot be undone. Existing booking history remains preserved; active
              booking holds will block archiving.
            </p>
            <div className="rounded-xl border border-outline bg-background p-3 text-xs text-on-surface">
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
        )}
      </Modal>
    </div>
  );
}
