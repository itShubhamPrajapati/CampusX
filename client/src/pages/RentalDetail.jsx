import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  Flag,
  Inbox,
  MapPin,
  PauseCircle,
  Pencil,
  PlayCircle,
  ShieldCheck,
  Tag,
  User,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { ExpandableDescription } from '../components/ui/ExpandableDescription.jsx';
import { CopyTextButton, ShareProductButton } from '../components/ui/QuickActionButtons.jsx';
import { SpecificationList } from '../components/ui/SpecificationList.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { formatAcademicYear } from '../features/auth/authUtils.js';
import { BookingCalendar } from '../features/bookings/components/BookingCalendar.jsx';
import { recordRecentlyViewed } from '../features/recentlyViewed/recentlyViewedStore.js';
import { RentalGrid } from '../features/rentals/components/RentalGrid.jsx';
import { RentalImageGallery } from '../features/rentals/components/RentalImageGallery.jsx';
import { RentalPrice } from '../features/rentals/components/RentalPrice.jsx';
import { RentalStatusBadge } from '../features/rentals/components/RentalStatusBadge.jsx';
import { ReportModal } from '../features/reports/components/ReportModal.jsx';
import { SaveProductButton } from '../features/savedItems/SaveProductButton.jsx';
import {
  useRentalDetailsQuery,
  useUpdateRentalStatusMutation,
} from '../features/rentals/rentalHooks.js';
import { formatCategoryLabel, formatConditionLabel } from '../features/rentals/rentalSchemas.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatISTTimestamp } from '../utils/formatters.js';

export function RentalDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const detailQuery = useRentalDetailsQuery(id);
  const statusMutation = useUpdateRentalStatusMutation();
  const [reportOpen, setReportOpen] = useState(false);

  const loadedItem = detailQuery.data?.data?.item;
  useEffect(() => {
    if (loadedItem?.id && user?.id) {
      recordRecentlyViewed(loadedItem, user.id, 'rental');
    }
  }, [loadedItem, user?.id]);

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
  const isCollegeStore = item?.sellerType === 'COLLEGE';
  const currentUserId = user?.id || user?._id || '';
  const listingOwnerId = item?.ownerId || item?.owner?.id || '';
  const isOwner = Boolean(
    item &&
      !isCollegeStore &&
      currentUserId &&
      listingOwnerId &&
      String(listingOwnerId) === String(currentUserId)
  );
  const canToggleStatus = isOwner && (item.status === 'ACTIVE' || item.status === 'PAUSED');

  async function handleToggleStatus() {
    if (!canToggleStatus) return;
    const nextStatus = item.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      await statusMutation.mutateAsync({ id: item.id, status: nextStatus });
      toast.success(
        nextStatus === 'PAUSED'
          ? 'Listing paused. New bookings are temporarily disabled.'
          : 'Listing activated and visible in your college marketplace.'
      );
    } catch (error) {
      toast.error(error?.message || 'Unable to update listing status.');
    }
  }

  const specificationRows = [
    { label: 'Category', value: formatCategoryLabel(item.category) },
    { label: 'Subcategory', value: item.subcategory },
    { label: 'Condition', value: formatConditionLabel(item.condition) },
    { label: 'Brand', value: item.brand },
    {
      label: 'Listing Type',
      value:
        item.listingType === 'SALE_AND_RENT'
          ? 'Buy or Rent'
          : item.listingType === 'SALE'
            ? 'For Sale'
            : 'For Rent',
    },
    {
      label: 'Allowed Duration',
      value:
        item.listingType === 'SALE'
          ? null
          : `${item.minRentalDays} to ${item.maxRentalDays} ${item.maxRentalDays === 1 ? 'day' : 'days'}`,
      tabular: true,
    },
    { label: 'Pickup Point', value: item.pickupLocation },
    { label: 'Listed On (IST)', value: formatISTTimestamp(item.createdAt), tabular: true },
  ];

  const ownerDisplayName = isCollegeStore
    ? item.storeIdentity?.storeName || item.owner?.fullName || 'Official College Store'
    : item.owner?.fullName || 'Verified Student';

  return (
    <PageContainer className="cx-enter py-6 sm:py-8 lg:py-10">
      {/* Compact Header & Non-Truncated Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <ol className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-secondary-text">
          <li className="shrink-0">
            <Link
              to="/rentals"
              className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 font-medium text-secondary-text transition-colors hover:bg-surface hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Rentals
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="min-w-0 break-words font-medium text-on-surface" aria-current="page">
            {item.title}
          </li>
        </ol>

        {isOwner && item.status !== 'ARCHIVED' && (
          <Button as={Link} to={`/dashboard/listings/${item.id}/edit`} variant="outline" size="sm">
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit My Listing
          </Button>
        )}
      </nav>

      {/* Mobile order: Gallery -> Summary & Booking/Owner -> Description & Specs -> Verified Seller */}
      {/* Desktop: Left (Gallery + Description & Specs) | Right (Summary + Booking/Owner + Verified Seller) */}
      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* 1. Image Gallery */}
        <div className="min-w-0 lg:col-span-7 lg:col-start-1 lg:row-start-1">
          <RentalImageGallery images={item.images} title={item.title} resetKey={item.id} />
        </div>

        {/* 2. Summary Card + Booking / Owner Controls */}
        <div className="min-w-0 space-y-5 lg:col-span-5 lg:col-start-8 lg:row-span-3 lg:row-start-1">
          <section className="rounded-2xl border border-outline bg-surface p-5 shadow-card sm:p-6">
            <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-on-surface sm:text-[1.75rem]">
              {item.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {isCollegeStore && <Badge variant="dark">Official Store</Badge>}
              <Badge variant="neutral">
                <Tag className="h-3 w-3" aria-hidden="true" />
                {formatCategoryLabel(item.category)}
              </Badge>
              <Badge variant="outline">{formatConditionLabel(item.condition)}</Badge>
              {(isOwner || item.status !== 'ACTIVE') && <RentalStatusBadge status={item.status} />}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <SaveProductButton itemId={item.id} title={item.title} size="button" />
              <ShareProductButton title={item.title} path={`/rentals/${item.id}`} />
              <CopyTextButton
                value={typeof window !== 'undefined' ? `${window.location.origin}/rentals/${item.id}` : `/rentals/${item.id}`}
                label="Copy Link"
                toastMessage="Rental link copied."
              />
              {!isOwner && !isCollegeStore && item.owner?.id && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setReportOpen(true)}
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  Report Listing
                </Button>
              )}
            </div>
            {!isOwner && !isCollegeStore && item.owner?.id && (
              <ReportModal
                isOpen={reportOpen}
                onClose={() => setReportOpen(false)}
                targetType="USER"
                targetId={item.owner.id}
                targetLabel={`Listing: ${item.title}`}
              />
            )}

            <div className="mt-4 rounded-xl border border-outline bg-background p-4 tabular-nums">
              <RentalPrice
                perDayPaise={item.pricing?.perDayPaise}
                perWeekPaise={item.pricing?.perWeekPaise}
                depositPaise={item.depositPaise}
              />
            </div>

            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-start gap-3 rounded-xl border border-outline bg-background p-3">
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary-text">
                    Allowed Rental Duration
                  </p>
                  <p className="font-semibold tabular-nums text-on-surface">
                    {item.minRentalDays} to {item.maxRentalDays}{' '}
                    {item.maxRentalDays === 1 ? 'day' : 'days'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-outline bg-background p-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary-text">
                    Campus Pickup Point
                  </p>
                  <p className="font-semibold text-on-surface">{item.pickupLocation}</p>
                  {item.pickupInstructions && (
                    <p className="mt-0.5 text-xs leading-relaxed text-secondary-text">
                      {item.pickupInstructions}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {isOwner ? (
            <section
              aria-label="Listing owner management"
              className="space-y-4 rounded-2xl border border-primary/25 bg-surface p-5 shadow-card sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline pb-3">
                <div>
                  <h2 className="font-display text-base font-bold text-on-surface">
                    You own this rental listing
                  </h2>
                  <p className="mt-0.5 text-xs text-secondary-text">
                    Booking controls are hidden for your own listing. Manage availability and
                    student requests below.
                  </p>
                </div>
                <RentalStatusBadge status={item.status} />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {item.status !== 'ARCHIVED' && (
                  <Button
                    as={Link}
                    to={`/dashboard/listings/${item.id}/edit`}
                    variant="primary"
                    size="sm"
                    className="w-full"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    Edit Listing
                  </Button>
                )}

                <Button
                  as={Link}
                  to="/dashboard/booking-requests"
                  variant="outline"
                  size="sm"
                  className="w-full"
                >
                  <Inbox className="h-4 w-4" aria-hidden="true" />
                  Incoming Requests
                </Button>

                {canToggleStatus && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    isLoading={statusMutation.isPending}
                    onClick={handleToggleStatus}
                    className="w-full sm:col-span-2"
                  >
                    {item.status === 'ACTIVE' ? (
                      <>
                        <PauseCircle className="h-4 w-4" aria-hidden="true" />
                        Pause Listing
                      </>
                    ) : (
                      <>
                        <PlayCircle className="h-4 w-4" aria-hidden="true" />
                        Activate Listing
                      </>
                    )}
                  </Button>
                )}
              </div>
            </section>
          ) : item.listingType === 'SALE' ? (
            <section className="rounded-2xl border border-outline bg-surface p-5 shadow-card sm:p-6">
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
            </section>
          ) : (
            <BookingCalendar item={item} />
          )}

          {/* Desktop Seller Card placement */}
          <section className="hidden rounded-2xl border border-outline bg-surface p-5 shadow-card lg:block">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-secondary-text">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              {isCollegeStore ? 'Official College Store' : 'Verified Campus Owner'}
            </div>

            <div className="mt-3 flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
                {isCollegeStore ? (
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <User className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold text-on-surface">{ownerDisplayName}</p>
                <p className="text-xs text-secondary-text">
                  {isCollegeStore
                    ? 'Authorized Institution Store Counter'
                    : [
                        item.owner?.department || 'Campus Member',
                        formatAcademicYear(item.owner?.academicYear),
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                </p>
                {item.college?.name && (
                  <p className="mt-0.5 text-xs font-medium text-on-surface-variant">
                    {item.college.name}
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* 3. Description & Structured Specifications */}
        <section className="min-w-0 rounded-2xl border border-outline bg-surface p-5 shadow-card sm:p-6 lg:col-span-7 lg:col-start-1 lg:row-start-2">
          <h2 className="font-display text-lg font-bold text-on-surface">Item Description</h2>
          <div className="mt-3">
            <ExpandableDescription text={item.description} />
          </div>

          <h3 className="mt-6 border-t border-outline pt-5 font-display text-base font-bold text-on-surface">
            Specifications
          </h3>
          <div className="mt-3">
            <SpecificationList rows={specificationRows} />
          </div>
        </section>

        {/* 4. Mobile Verified Seller Card (placed after Description & Specifications) */}
        <section className="rounded-2xl border border-outline bg-surface p-5 shadow-card lg:hidden">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-secondary-text">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            {isCollegeStore ? 'Official College Store' : 'Verified Campus Owner'}
          </div>

          <div className="mt-3 flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
              {isCollegeStore ? (
                <Building2 className="h-5 w-5" aria-hidden="true" />
              ) : (
                <User className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold text-on-surface">{ownerDisplayName}</p>
              <p className="text-xs text-secondary-text">
                {isCollegeStore
                  ? 'Authorized Institution Store Counter'
                  : [
                      item.owner?.department || 'Campus Member',
                      formatAcademicYear(item.owner?.academicYear),
                    ]
                      .filter(Boolean)
                      .join(' • ')}
              </p>
              {item.college?.name && (
                <p className="mt-0.5 text-xs font-medium text-on-surface-variant">
                  {item.college.name}
                </p>
              )}
            </div>
          </div>
        </section>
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
