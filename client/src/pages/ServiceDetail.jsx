import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Info,
  RotateCcw,
  ShoppingBag,
  Tag,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { generateIdempotencyKey } from '../features/bookings/bookingSchemas.js';
import { ServiceRequirementsForm } from '../features/serviceOrders/components/ServiceRequirementsForm.jsx';
import { useCreateServiceOrderMutation } from '../features/serviceOrders/serviceOrderHooks.js';
import { PortfolioGallery } from '../features/services/components/PortfolioGallery.jsx';
import { ProviderProfileCard } from '../features/services/components/ProviderProfileCard.jsx';
import { ServiceCard } from '../features/services/components/ServiceCard.jsx';
import { ServiceGallery } from '../features/services/components/ServiceGallery.jsx';
import { ServicePrice } from '../features/services/components/ServicePrice.jsx';
import { ServiceStatusBadge } from '../features/services/components/ServiceStatusBadge.jsx';
import { SERVICE_CATEGORY_MAP } from '../features/services/serviceCategories.js';
import { useServiceDetailsQuery } from '../features/services/serviceHooks.js';
import { useAuth } from '../hooks/useAuth.js';

export function ServiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const detailQuery = useServiceDetailsQuery(id);
  const createOrderMutation = useCreateServiceOrderMutation();

  const [showOrderForm, setShowOrderForm] = useState(false);
  const [idempotencyKey] = useState(() => generateIdempotencyKey());

  if (detailQuery.isLoading) {
    return (
      <PageContainer className="py-12">
        <Spinner fullHeight label="Loading service details..." />
      </PageContainer>
    );
  }

  if (detailQuery.isError) {
    return (
      <PageContainer className="py-12">
        <div className="mx-auto max-w-xl space-y-4">
          <ErrorState
            title="Could Not Load Service"
            message={detailQuery.error?.message}
            onRetry={() => detailQuery.refetch()}
          />
          <div className="text-center">
            <Button as={Link} to="/services" variant="outline" size="sm">
              Back to Service Marketplace
            </Button>
          </div>
        </div>
      </PageContainer>
    );
  }

  const service = detailQuery.data?.data?.service;
  const otherServices = detailQuery.data?.data?.otherServices || [];
  const providerProfile = service?.providerProfile;
  const isOwner = user && service && String(service.providerId) === String(user.id);
  const categoryMeta = SERVICE_CATEGORY_MAP[service.category] || { label: service.category };

  async function handleOrderSubmit({ description, referenceFiles }) {
    try {
      const res = await createOrderMutation.mutateAsync({
        serviceId: service.id,
        description,
        referenceFiles,
        idempotencyKey,
      });
      toast.success('Service order request submitted!');
      const orderId = res?.data?.order?.id;
      if (orderId) {
        navigate(`/dashboard/service-orders/${orderId}`);
      }
    } catch (error) {
      toast.error(error?.message || 'Unable to submit service order.');
    }
  }

  return (
    <PageContainer className="cx-enter py-8 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-secondary-text">
          <Button as={Link} to="/services" variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Services
          </Button>
          <span aria-hidden="true">/</span>
          <span className="max-w-[200px] truncate font-medium text-on-surface sm:max-w-xs">
            {service.title}
          </span>
        </div>
        {isOwner && (
          <div className="flex items-center gap-2">
            <ServiceStatusBadge status={service.status} />
            <Button as={Link} to={`/dashboard/services/${service.id}/edit`} variant="outline" size="sm">
              Edit Listing
            </Button>
          </div>
        )}
      </div>

      <div className="grid min-w-0 gap-8 lg:grid-cols-[1.45fr_1fr]">
        {/* LEFT SECTION */}
        <div className="min-w-0 space-y-6">
          <div>
            <span className="inline-block rounded-full bg-primary-container px-3 py-1 text-xs font-semibold text-on-primary-container">
              {categoryMeta.label}
            </span>
            <h1 className="mt-2 font-display text-2xl font-extrabold text-on-surface sm:text-3xl">
              {service.title}
            </h1>
          </div>

          <ServiceGallery
            thumbnailUrl={service.thumbnailUrl}
            galleryImages={service.galleryImages}
            title={service.title}
          />

          <section className="space-y-3 rounded-xl border border-outline bg-surface p-6">
            <h2 className="font-display text-lg font-bold text-on-surface">About This Service</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-on-surface/85">
              {service.description}
            </p>

            {service.tags?.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {service.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full border border-outline bg-background px-3 py-1 text-xs font-medium text-secondary-text"
                  >
                    <Tag className="h-3 w-3 text-secondary-text" aria-hidden="true" />
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-outline bg-surface p-6">
            <h2 className="font-display text-lg font-bold text-on-surface">How CampusX Orders Work</h2>
            <ol className="space-y-2 text-xs text-secondary-text sm:text-sm">
              <li>1. Submit your requirements and optional reference files (`REQUESTED`).</li>
              <li>2. Provider reviews requirements and accepts (`ACCEPTED`).</li>
              <li>3. Complete simulated demo checkout (`IN_PROGRESS` — no real money charged).</li>
              <li>
                4. Provider uploads deliverables privately (`SUBMITTED`); request up to{' '}
                {service.revisionsAllowed} revision(s) or approve completion (`COMPLETED`).
              </li>
            </ol>
          </section>
        </div>

        {/* RIGHT SECTION */}
        <div className="space-y-5">
          <div className="space-y-4 rounded-xl border border-outline bg-surface p-6">
            <div className="flex items-baseline justify-between border-b border-outline pb-4">
              <span className="text-xs font-semibold uppercase tracking-wide text-secondary-text">
                Fixed Service Price
              </span>
              <ServicePrice paise={service.pricing?.fixedPricePaise} className="text-2xl tabular-nums" />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-outline bg-background p-3">
                <p className="flex items-center gap-1.5 text-secondary-text">
                  <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Delivery Window
                </p>
                <p className="mt-1 text-sm font-bold tabular-nums text-on-surface">
                  {service.deliveryDays} {service.deliveryDays === 1 ? 'day' : 'days'}
                </p>
              </div>
              <div className="rounded-lg border border-outline bg-background p-3">
                <p className="flex items-center gap-1.5 text-secondary-text">
                  <RotateCcw className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Included Revisions
                </p>
                <p className="mt-1 text-sm font-bold tabular-nums text-on-surface">
                  {service.revisionsAllowed}{' '}
                  {service.revisionsAllowed === 1 ? 'revision' : 'revisions'}
                </p>
              </div>
            </div>

            {isOwner ? (
              <div className="flex items-center gap-2 rounded-lg border border-outline bg-background p-3 text-xs text-secondary-text">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                This is your own service listing. Manage orders in Incoming Service Requests.
              </div>
            ) : service.status !== 'ACTIVE' ? (
              <div className="rounded-lg border border-warning/30 bg-warning-container p-3 text-xs text-on-warning-container">
                This listing is not active right now.
              </div>
            ) : !showOrderForm ? (
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() => setShowOrderForm(true)}
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                Order Now
              </Button>
            ) : (
              <ServiceRequirementsForm
                service={service}
                isSubmitting={createOrderMutation.isPending}
                onSubmitOrder={handleOrderSubmit}
                onCancel={() => setShowOrderForm(false)}
              />
            )}

            <p className="flex items-center gap-1.5 text-[11px] text-secondary-text">
              <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              Verified students from your campus only • Simulated demo payment after acceptance
            </p>
          </div>

          <ProviderProfileCard provider={service.provider} providerProfile={providerProfile} />
        </div>
      </div>

      {/* BELOW: Provider Bio, Portfolio & Other Services */}
      <div className="mt-10 space-y-8 border-t border-outline pt-8">
        {providerProfile && (
          <section className="space-y-4">
            <h2 className="font-display text-xl font-bold text-on-surface">
              About {service.provider?.fullName} & Portfolio
            </h2>
            {providerProfile.bio && (
              <p className="max-w-3xl text-sm leading-relaxed text-on-surface/85">
                {providerProfile.bio}
              </p>
            )}
            <PortfolioGallery portfolio={providerProfile.portfolio} />
          </section>
        )}

        {otherServices.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-xl font-bold text-on-surface">
              More Services by {service.provider?.fullName}
            </h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {otherServices.map((item) => (
                <ServiceCard key={item.id} service={item} />
              ))}
            </div>
          </section>
        )}
      </div>
    </PageContainer>
  );
}
