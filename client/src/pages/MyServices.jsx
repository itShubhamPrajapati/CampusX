import { useState } from 'react';
import {
  Archive,
  Briefcase,
  Eye,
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
import { ServicePagination } from '../features/services/components/ServicePagination.jsx';
import { ServicePrice } from '../features/services/components/ServicePrice.jsx';
import { ServiceStatusBadge } from '../features/services/components/ServiceStatusBadge.jsx';
import { SERVICE_CATEGORY_MAP } from '../features/services/serviceCategories.js';
import {
  useArchiveServiceMutation,
  useMyServicesQuery,
  usePublishServiceMutation,
  useUpdateServiceStatusMutation,
} from '../features/services/serviceHooks.js';
import { formatISTTimestamp, resolveMediaUrl } from '../utils/formatters.js';

const STATUS_TABS = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'ARCHIVED', label: 'Archived' },
];

export function MyServices() {
  const [statusTab, setStatusTab] = useState('ALL');
  const [page, setPage] = useState(1);

  const query = useMyServicesQuery({ status: statusTab, page, limit: 10 });
  const publishMutation = usePublishServiceMutation();
  const statusMutation = useUpdateServiceStatusMutation();
  const archiveMutation = useArchiveServiceMutation();

  const services = query.data?.data?.services || [];
  const meta = query.data?.meta;

  async function handlePublish(id) {
    try {
      await publishMutation.mutateAsync(id);
      toast.success('Service published to campus marketplace!');
    } catch (error) {
      toast.error(error?.message || 'Unable to publish service.');
    }
  }

  async function handleStatusChange(id, status) {
    try {
      await statusMutation.mutateAsync({ id, status });
      toast.success(`Service marked ${status}.`);
    } catch (error) {
      toast.error(error?.message || 'Unable to update service status.');
    }
  }

  async function handleArchive(id) {
    try {
      await archiveMutation.mutateAsync(id);
      toast.success('Service archived. Historical orders remain preserved.');
    } catch (error) {
      toast.error(error?.message || 'Unable to archive service.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-bold text-neutral-900">My Services Dashboard</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Create, publish, pause, or archive your student micro-services.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button as={Link} to="/profile/services" variant="outline" size="sm">
            Provider Profile
          </Button>
          <Button as={Link} to="/dashboard/services/new" variant="primary" size="sm">
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            New Service
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setStatusTab(tab.value);
              setPage(1);
            }}
            className={[
              'rounded-xl px-4 py-2 text-xs font-semibold transition-colors',
              statusTab === tab.value
                ? 'bg-brand-700 text-white'
                : 'border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {query.isLoading ? (
        <Spinner fullHeight label="Loading your services..." />
      ) : query.isError ? (
        <ErrorState
          title="Could Not Load Services"
          message={query.error?.message}
          onRetry={() => query.refetch()}
        />
      ) : services.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title={`No ${statusTab === 'ALL' ? '' : statusTab.toLowerCase() + ' '}services`}
          description="Turn your campus skills into structured micro-service listings for fellow students."
          action={
            <Button as={Link} to="/dashboard/services/new" variant="primary" size="sm">
              Create Service Listing
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {services.map((service) => {
            const catLabel = SERVICE_CATEGORY_MAP[service.category]?.shortLabel || service.category;
            return (
              <div
                key={service.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-card lg:flex-row lg:items-center"
              >
                <div className="flex items-start gap-4">
                  <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100">
                    {service.thumbnailUrl ? (
                      <img
                        src={resolveMediaUrl(service.thumbnailUrl)}
                        alt={service.title}
                        className="h-full w-full object-cover grayscale"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-neutral-400">
                        <Briefcase className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ServiceStatusBadge status={service.status} />
                      <span className="rounded bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-600">
                        {catLabel}
                      </span>
                      {typeof service.incomingOrderCount === 'number' &&
                        service.incomingOrderCount > 0 && (
                          <span className="rounded-full bg-neutral-50 px-2.5 py-0.5 text-[11px] font-bold text-neutral-700">
                            {service.incomingOrderCount} Active Order
                            {service.incomingOrderCount === 1 ? '' : 's'}
                          </span>
                        )}
                    </div>

                    <h3 className="font-display text-base font-bold text-neutral-900">
                      {service.title}
                    </h3>

                    <p className="text-xs text-neutral-600">
                      <ServicePrice paise={service.pricing?.fixedPricePaise} /> •{' '}
                      {service.deliveryDays} day(s) delivery • {service.revisionsAllowed} revision(s)
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      Created: {formatISTTimestamp(service.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {service.status !== 'DRAFT' && (
                    <Button as={Link} to={`/services/${service.id}`} variant="outline" size="sm">
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      View
                    </Button>
                  )}

                  {service.status !== 'ARCHIVED' && (
                    <Button
                      as={Link}
                      to={`/dashboard/services/${service.id}/edit`}
                      variant="outline"
                      size="sm"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                  )}

                  {service.status === 'DRAFT' && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={publishMutation.isPending}
                      onClick={() => handlePublish(service.id)}
                    >
                      <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                      Publish
                    </Button>
                  )}

                  {service.status === 'ACTIVE' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      isLoading={statusMutation.isPending}
                      onClick={() => handleStatusChange(service.id, 'PAUSED')}
                    >
                      <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Pause
                    </Button>
                  )}

                  {service.status === 'PAUSED' && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={statusMutation.isPending}
                      onClick={() => handleStatusChange(service.id, 'ACTIVE')}
                    >
                      <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Resume
                    </Button>
                  )}

                  {service.status !== 'ARCHIVED' && (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      isLoading={archiveMutation.isPending}
                      onClick={() => handleArchive(service.id)}
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      Archive
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {meta && <ServicePagination meta={meta} onPageChange={setPage} />}
    </div>
  );
}
