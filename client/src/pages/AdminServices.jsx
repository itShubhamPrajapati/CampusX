import { useEffect, useState } from 'react';
import { Archive, Briefcase, PauseCircle, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import {
  useAdminServicesQuery,
  useModerateServiceStatusMutation,
} from '../features/admin/adminHooks.js';
import { AdminCollegeSelect } from '../features/admin/components/AdminCollegeSelect.jsx';
import { CsvExportButton } from '../features/admin/components/CsvExportButton.jsx';
import { SERVICE_CATEGORY_CONFIG } from '../features/services/serviceCategories.js';
import { formatPaiseToINR } from '../utils/formatters.js';

export function AdminServices() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [collegeId, setCollegeId] = useState('');
  const [page, setPage] = useState(1);
  const [moderatingService, setModeratingService] = useState(null);
  const [reason, setReason] = useState('');
  const [confirmArchiveService, setConfirmArchiveService] = useState(null);

  const listQuery = useAdminServicesQuery({
    search,
    category,
    status,
    ...(collegeId ? { collegeId } : {}),
    page,
    limit: 15,
  });
  const moderateMutation = useModerateServiceStatusMutation();

  const services = listQuery.data?.data?.services ?? [];
  const pagination = listQuery.data?.data?.pagination ?? { page: 1, totalPages: 1 };

  useEffect(() => {
    if (!confirmArchiveService) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setConfirmArchiveService(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmArchiveService]);

  async function handleModerate(targetStatus, serviceOverride = null) {
    const target = serviceOverride || moderatingService;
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
      toast.success(`Service listing marked ${targetStatus}.`);
      setModeratingService(null);
      setConfirmArchiveService(null);
      setReason('');
    } catch (error) {
      toast.error(error?.message || 'Unable to moderate service listing.');
    }
  }

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-outline bg-surface p-5 shadow-card sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-extrabold text-on-surface sm:text-2xl">
            Service Catalog Moderation
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Enforce academic integrity and marketplace rules while preserving historical service
            orders.
          </p>
        </div>

        <CsvExportButton
          dataset="services"
          label="Export Services CSV"
          params={collegeId ? { collegeId } : {}}
        />
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2.5 rounded-xl border border-outline bg-surface p-4 shadow-card">
        <input
          type="search"
          aria-label="Search service listings"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search service title or tag..."
          className="min-h-[40px] w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:w-64"
        />

        <select
          aria-label="Service category filter"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] w-full max-w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-xs font-semibold text-on-surface sm:w-auto"
        >
          <option value="ALL">All Categories</option>
          {SERVICE_CATEGORY_CONFIG.map((cat) => (
            <option key={cat.key} value={cat.key}>
              {cat.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Service status filter"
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
        <Spinner fullHeight label="Loading service catalog..." />
      ) : listQuery.isError ? (
        <ErrorState
          title="Could Not Load Services"
          message={listQuery.error?.message}
          onRetry={() => listQuery.refetch()}
        />
      ) : services.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-10 text-center">
          <Briefcase className="mx-auto h-9 w-9 text-neutral-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-neutral-700">No matching services</p>
        </div>
      ) : (
        <div className="space-y-3">
          {services.map((srv) => (
            <div
              key={srv.id}
              className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-neutral-900">{srv.title}</p>
                    <Badge variant={srv.status === 'ACTIVE' ? 'success' : 'neutral'}>
                      {srv.status}
                    </Badge>
                    <Badge variant="info">{srv.category}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    Provider: {srv.provider?.fullName || 'Student'}
                    {srv.college?.name ? ` • ${srv.college.name}` : ''} •{' '}
                    {formatPaiseToINR(srv.pricing?.fixedPricePaise)} • {srv.deliveryDays} days
                  </p>
                </div>

                {srv.status !== 'ARCHIVED' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setModeratingService(moderatingService?.id === srv.id ? null : srv);
                      setReason('');
                    }}
                  >
                    Moderate Status
                  </Button>
                )}
              </div>

              {moderatingService?.id === srv.id && (
                <div className="mt-4 space-y-3 rounded-xl border border-neutral-200 bg-neutral-50/50 p-4">
                  <textarea
                    rows={2}
                    aria-label="Service moderation reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Moderation reason (min 10 chars)..."
                    className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900"
                  />
                  <div className="flex flex-wrap gap-2">
                    {srv.status === 'PAUSED' && (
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
                    {srv.status !== 'PAUSED' && (
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={moderateMutation.isPending}
                        onClick={() => handleModerate('PAUSED')}
                      >
                        <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause Service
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
                        setConfirmArchiveService(srv);
                      }}
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      Archive Service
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

      {confirmArchiveService && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-archive-service-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/50 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl">
            <h2
              id="confirm-archive-service-title"
              className="font-display text-lg font-bold text-neutral-900"
            >
              Confirm Permanent Archive
            </h2>
            <p className="text-xs text-neutral-600">
              Archiving <strong>{confirmArchiveService.title}</strong> is permanent and cannot be
              undone. Open or in-progress service orders prevent archiving.
            </p>
            <div className="rounded-xl bg-neutral-50 p-3 text-xs text-neutral-700">
              Audit Reason: <span className="font-medium">{reason.trim()}</span>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmArchiveService(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger"
                isLoading={moderateMutation.isPending}
                onClick={() => handleModerate('ARCHIVED', confirmArchiveService)}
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
