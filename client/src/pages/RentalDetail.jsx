import {
  ArrowLeft,
  CalendarClock,
  Info,
  MapPin,
  Pencil,
  ShieldCheck,
  Tag,
  User,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { formatAcademicYear } from '../features/auth/authUtils.js';
import { RentalGrid } from '../features/rentals/components/RentalGrid.jsx';
import { RentalImageGallery } from '../features/rentals/components/RentalImageGallery.jsx';
import { RentalPrice } from '../features/rentals/components/RentalPrice.jsx';
import { RentalStatusBadge } from '../features/rentals/components/RentalStatusBadge.jsx';
import { useRentalDetailsQuery } from '../features/rentals/rentalHooks.js';
import { formatCategoryLabel, formatConditionLabel } from '../features/rentals/rentalSchemas.js';
import { BookingCalendar } from '../features/bookings/components/BookingCalendar.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { formatISTTimestamp } from '../utils/formatters.js';

export function RentalDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const detailQuery = useRentalDetailsQuery(id);

  if (detailQuery.isLoading) {
    return <Spinner fullHeight label="Loading rental item details..." />;
  }

  if (detailQuery.isError) {
    const err = detailQuery.error;
    const errorTitle =
      err?.status === 403
        ? 'College Access Restricted'
        : err?.status === 404
          ? 'Listing Unavailable'
          : err?.status === 400
            ? 'Invalid Listing ID'
            : 'Unable to Load Rental Item';

    return (
      <PageContainer className="py-12">
        <div className="mx-auto max-w-xl space-y-4">
          <ErrorState
            title={errorTitle}
            message={err?.message || 'Could not retrieve this rental item.'}
            onRetry={() => detailQuery.refetch()}
          />
          <div className="text-center">
            <Button as={Link} to="/rentals" variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Rental Marketplace
            </Button>
          </div>
        </div>
      </PageContainer>
    );
  }

  const item = detailQuery.data?.data?.item;
  const relatedItems = detailQuery.data?.data?.relatedItems || [];
  const isOwner = item && user && String(item.ownerId) === String(user.id);

  return (
    <PageContainer className="cx-enter py-8 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-secondary-text">
          <Button as={Link} to="/rentals" variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Rentals
          </Button>
          <span aria-hidden="true">/</span>
          <span className="truncate font-medium text-on-surface max-w-[200px] sm:max-w-xs">
            {item.title}
          </span>
        </div>

        {isOwner && item.status !== 'ARCHIVED' && (
          <Button as={Link} to={`/dashboard/listings/${item.id}/edit`} variant="outline" size="sm">
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit My Listing
          </Button>
        )}
      </div>

      <div className="grid min-w-0 gap-8 lg:grid-cols-12">
        {/* Left Column: Gallery, Description & Specifications */}
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <RentalImageGallery images={item.images} title={item.title} />

          <div className="rounded-xl border border-outline bg-surface p-6 shadow-card">
            <h2 className="font-display text-lg font-bold text-on-surface">Item Description</h2>
            <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-on-surface/85">
              {item.description}
            </p>

            <h3 className="mt-6 border-t border-outline pt-5 font-display text-base font-bold text-on-surface">
              Specifications
            </h3>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg border border-outline bg-background p-3">
                <dt className="text-xs text-secondary-text">Category</dt>
                <dd className="mt-0.5 font-semibold text-on-surface">
                  {formatCategoryLabel(item.category)}
                </dd>
              </div>
              <div className="rounded-lg border border-outline bg-background p-3">
                <dt className="text-xs text-secondary-text">Condition</dt>
                <dd className="mt-0.5 font-semibold text-on-surface">
                  {formatConditionLabel(item.condition)}
                </dd>
              </div>
              <div className="rounded-lg border border-outline bg-background p-3">
                <dt className="text-xs text-secondary-text">Brand</dt>
                <dd className="mt-0.5 font-semibold text-on-surface">
                  {item.brand || 'Not specified'}
                </dd>
              </div>
              <div className="rounded-lg border border-outline bg-background p-3">
                <dt className="text-xs text-secondary-text">Listed On (IST)</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-on-surface">
                  {formatISTTimestamp(item.createdAt)}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Right Column: Pricing, Duration, Pickup & Owner Summary */}
        <div className="min-w-0 space-y-5 lg:col-span-5">
          <div className="rounded-xl border border-outline bg-surface p-6 shadow-card">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="indigo">
                <Tag className="h-3 w-3" aria-hidden="true" />
                {formatCategoryLabel(item.category)}
              </Badge>
              <Badge variant="neutral">{formatConditionLabel(item.condition)}</Badge>
              {(isOwner || item.status !== 'ACTIVE') && <RentalStatusBadge status={item.status} />}
            </div>

            <h1 className="mt-3 font-display text-2xl font-bold text-on-surface">{item.title}</h1>

            <div className="mt-4 rounded-xl border border-primary/15 bg-primary-container/60 p-4 tabular-nums">
              <RentalPrice
                perDayPaise={item.pricing?.perDayPaise}
                perWeekPaise={item.pricing?.perWeekPaise}
                depositPaise={item.depositPaise}
              />
            </div>

            <div className="mt-5 space-y-3 text-sm">
              <div className="flex items-start gap-3 rounded-lg border border-outline bg-background p-3">
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold text-secondary-text">Allowed Rental Duration</p>
                  <p className="font-semibold tabular-nums text-on-surface">
                    {item.minRentalDays} to {item.maxRentalDays}{' '}
                    {item.maxRentalDays === 1 ? 'day' : 'days'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-lg border border-outline bg-background p-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold text-secondary-text">Campus Pickup Point</p>
                  <p className="font-semibold text-on-surface">{item.pickupLocation}</p>
                  {item.pickupInstructions && (
                    <p className="mt-1 text-xs text-secondary-text">{item.pickupInstructions}</p>
                  )}
                </div>
              </div>
            </div>

            {isOwner ? (
              <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-primary/20 bg-primary-container/70 p-4 text-xs text-on-primary-container">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p>
                    You own this rental listing. Manage incoming student reservations from your{' '}
                    <Link
                      to="/dashboard/booking-requests"
                      className="font-semibold underline hover:text-primary"
                    >
                      Incoming Requests
                    </Link>{' '}
                    dashboard.
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {item.listingType === 'SALE' ? (
            <div className="rounded-xl border border-outline bg-surface p-6 shadow-card">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Purchase-Only Product
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-secondary-text">
                This item is available for purchase rather than date-range rental. Open its hybrid
                marketplace product page to reserve stock and check out.
              </p>
              <Button as={Link} to={`/products/${item.id}`} variant="primary" className="mt-4 w-full">
                View Product &amp; Buy
              </Button>
            </div>
          ) : (
            !isOwner && <BookingCalendar item={item} />
          )}

          {/* Public Owner Summary */}
          <div className="rounded-xl border border-outline bg-surface p-6">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-secondary-text">
              <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
              Verified Campus Owner
            </div>

            <div className="mt-3 flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-container text-primary">
                <User className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-semibold text-on-surface">
                  {item.owner?.fullName || 'Verified Student'}
                </p>
                <p className="text-xs text-secondary-text">
                  {item.owner?.department || 'Campus Member'} •{' '}
                  {formatAcademicYear(item.owner?.academicYear)}
                </p>
                {item.college?.name && (
                  <p className="text-xs font-medium text-primary">{item.college.name}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Related Active Items from Same College */}
      {relatedItems.length > 0 && (
        <section className="mt-12 border-t border-outline pt-10">
          <h2 className="font-display text-xl font-bold text-on-surface">
            More Active Items in Your College
          </h2>
          <div className="mt-5">
            <RentalGrid items={relatedItems} />
          </div>
        </section>
      )}
    </PageContainer>
  );
}
