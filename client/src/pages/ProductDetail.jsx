import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Flag,
  Inbox,
  MapPin,
  Minus,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Star,
  User,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { ExpandableDescription } from '../components/ui/ExpandableDescription.jsx';
import { ProductImageGallery } from '../components/ui/ProductImageGallery.jsx';
import { CopyTextButton, ShareProductButton } from '../components/ui/QuickActionButtons.jsx';
import { SpecificationList } from '../components/ui/SpecificationList.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { StockBadge } from '../components/ui/StockBadge.jsx';
import { formatAcademicYear } from '../features/auth/authUtils.js';
import { generateIdempotencyKey } from '../features/bookings/bookingSchemas.js';
import { recordRecentlyViewed } from '../features/recentlyViewed/recentlyViewedStore.js';
import { ReportModal } from '../features/reports/components/ReportModal.jsx';
import { SaveProductButton } from '../features/savedItems/SaveProductButton.jsx';
import {
  useCreatePurchaseOrder,
  useProductDetails,
} from '../features/marketplace/marketplaceHooks.js';
import {
  formatCategoryLabel,
  formatConditionLabel,
} from '../features/marketplace/marketplaceSchemas.js';
import { RentalStatusBadge } from '../features/rentals/components/RentalStatusBadge.jsx';
import { useUpdateRentalStatusMutation } from '../features/rentals/rentalHooks.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatISTTimestamp, formatPaiseToINR } from '../utils/formatters.js';

export function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated, isInitializing } = useAuth();

  const isVerifiedStudent =
    isAuthenticated &&
    user?.role === 'STUDENT' &&
    user?.verificationStatus === 'VERIFIED' &&
    user?.accountStatus === 'ACTIVE';

  const productQuery = useProductDetails(id, { enabled: isVerifiedStudent });
  const createOrderMutation = useCreatePurchaseOrder();
  const statusMutation = useUpdateRentalStatusMutation();

  const [quantity, setQuantity] = useState(1);
  const [pickupNote, setPickupNote] = useState('');
  const [activeMode, setActiveMode] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [orderIdempotencyKey, setOrderIdempotencyKey] = useState(() => generateIdempotencyKey());

  useEffect(() => {
    setQuantity(1);
    setPickupNote('');
    setActiveMode(null);
    setReportOpen(false);
    setOrderIdempotencyKey(generateIdempotencyKey());
  }, [id]);

  const item = productQuery.data?.data?.item;
  const images = useMemo(() => item?.images || [], [item]);

  useEffect(() => {
    if (item?.id && user?.id) {
      recordRecentlyViewed(item, user.id, 'product');
    }
  }, [item, user?.id]);

  if (isInitializing) {
    return <Spinner fullHeight label="Checking student access..." />;
  }

  if (!isVerifiedStudent) {
    return (
      <PageContainer className="py-10 sm:py-16">
        <div className="mx-auto max-w-2xl rounded-xl border border-outline bg-surface p-6 text-center shadow-card sm:p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-container text-primary">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <Badge variant="neutral">College-Exclusive Marketplace</Badge>
          <h1 className="mt-3 font-display text-2xl font-bold text-on-surface sm:text-3xl">
            Verified Student Access Required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-secondary-text">
            Sign in with your verified student account to view product pricing, stock availability,
            and campus pickup details.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {!isAuthenticated ? (
              <>
                <Button as={Link} to="/login" variant="primary" size="md">
                  Sign In
                </Button>
                <Button as={Link} to="/register" variant="outline" size="md">
                  Register Student Account
                </Button>
              </>
            ) : user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN' ? (
              <Button as={Link} to="/admin/listings" variant="primary" size="md">
                Open Admin Listings
              </Button>
            ) : (
              <Button as={Link} to="/verification-pending" variant="primary" size="md">
                Check Verification Status
              </Button>
            )}
          </div>
        </div>
      </PageContainer>
    );
  }

  if (productQuery.isLoading) {
    return <Spinner fullHeight label="Loading product details..." />;
  }

  if (productQuery.isError || !item) {
    return (
      <PageContainer className="py-10">
        <ErrorState
          title="Product Not Available"
          message={productQuery.error?.message || 'This product could not be loaded.'}
          onRetry={() => productQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const isCollegeStore = item.sellerType === 'COLLEGE';
  const offersSale = item.listingType === 'SALE' || item.listingType === 'SALE_AND_RENT';
  const offersRent = item.listingType === 'RENT' || item.listingType === 'SALE_AND_RENT';
  const effectiveMode = activeMode || (offersSale ? 'BUY' : 'RENT');
  const availableQty = Number.isInteger(item.availableQuantity) ? item.availableQuantity : 0;
  const maxOrderQty = Math.max(1, Math.min(20, availableQty));
  const isSoldOut = offersSale && availableQty <= 0;

  const currentUserId = user?.id || user?._id || '';
  const listingOwnerId = item?.ownerId || item?.owner?.id || '';
  const isOwner = Boolean(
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
      productQuery.refetch();
      toast.success(
        nextStatus === 'PAUSED'
          ? 'Listing paused. New orders are temporarily disabled.'
          : 'Listing activated and visible in your college marketplace.'
      );
    } catch (error) {
      toast.error(error?.message || 'Unable to update listing status.');
    }
  }

  async function handleBuyNow() {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (!isVerifiedStudent) {
      toast.error('Complete student verification before placing a purchase order.');
      navigate('/verification-pending');
      return;
    }
    try {
      const res = await createOrderMutation.mutateAsync({
        payload: {
          listingId: item.id,
          quantity,
          fulfillmentMethod: isCollegeStore ? 'COLLEGE_STORE_COUNTER' : 'CAMPUS_PICKUP',
          pickupNote: pickupNote.trim(),
        },
        idempotencyKey: orderIdempotencyKey,
      });
      const orderId = res?.data?.order?.id;
      toast.success('Order created and inventory reserved. Complete simulated payment next.');
      if (orderId) {
        navigate(`/dashboard/purchase-orders/${orderId}/checkout`);
      }
    } catch (err) {
      toast.error(err?.message || 'Unable to reserve inventory for this purchase.');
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
      label: 'Stock Available',
      value: offersSale ? `${availableQty} unit${availableQty === 1 ? '' : 's'}` : null,
      tabular: true,
    },
    {
      label: 'Rental Duration',
      value: offersRent ? `${item.minRentalDays}–${item.maxRentalDays} days` : null,
      tabular: true,
    },
    { label: 'Pickup Point', value: item.pickupLocation },
    { label: 'Listed On (IST)', value: formatISTTimestamp(item.createdAt), tabular: true },
  ];

  const ownerDisplayName = isCollegeStore
    ? item.storeIdentity?.storeName || item.owner?.fullName || 'Official College Store'
    : item.owner?.fullName || 'Verified Student';

  const SellerCard = (
    <section className="rounded-2xl border border-outline bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
            {isCollegeStore ? (
              <Building2 className="h-5 w-5" aria-hidden="true" />
            ) : (
              <User className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-sm font-bold text-on-surface">
              {ownerDisplayName}
              {isCollegeStore && (
                <ShieldCheck className="h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
              )}
            </p>
            <p className="text-xs text-secondary-text">
              {isCollegeStore
                ? 'Authorized Campus Administration Counter'
                : [
                    item.owner?.department || 'Campus Member',
                    item.owner?.academicYear ? formatAcademicYear(item.owner.academicYear) : null,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
            </p>
          </div>
        </div>

        {!isCollegeStore && item.owner?.id && isAuthenticated && (
          <Button as={Link} to={`/profile/${item.owner.id}`} variant="outline" size="sm">
            <Star className="h-3.5 w-3.5" aria-hidden="true" />
            Seller Reputation
          </Button>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-1.5 border-t border-outline pt-3 text-xs text-secondary-text">
        <p className="inline-flex items-center gap-1.5 font-medium text-on-surface">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Pickup Point: {item.pickupLocation}
        </p>
        {item.pickupInstructions && (
          <p className="text-secondary-text">{item.pickupInstructions}</p>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-outline pt-3 text-[11px] font-medium text-secondary-text">
        <span className="rounded-lg bg-background px-2 py-1.5 text-center">Verified Campus</span>
        <span className="rounded-lg bg-background px-2 py-1.5 text-center">Test Mode Safe</span>
        <span className="rounded-lg bg-background px-2 py-1.5 text-center">On-Campus Pickup</span>
      </div>
    </section>
  );

  return (
    <div className="bg-background py-6 pb-28 sm:py-8 lg:py-10 lg:pb-10">
      <PageContainer className="cx-enter">
        {/* Compact Header & Non-Truncated Breadcrumbs */}
        <nav
          aria-label="Breadcrumb"
          className="mb-5 flex flex-wrap items-center justify-between gap-3"
        >
          <ol className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-secondary-text">
            <li className="shrink-0">
              <Link
                to={offersSale ? '/buy' : '/rent'}
                className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 font-medium text-secondary-text transition-colors hover:bg-surface hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Marketplace
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li className="min-w-0 break-words font-medium text-on-surface" aria-current="page">
              {item.title}
            </li>
          </ol>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isCollegeStore ? 'dark' : 'neutral'}>
              {isCollegeStore ? 'Official College Store' : 'Verified Student Seller'}
            </Badge>
            <Badge variant="outline">{formatCategoryLabel(item.category)}</Badge>
          </div>
        </nav>

        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
          {/* 1. Shared Uncropped Natural-Color Gallery with Full-Screen Lightbox */}
          <div className="min-w-0 lg:col-span-6 lg:col-start-1 lg:row-start-1">
            <ProductImageGallery images={images} title={item.title} resetKey={id} />
          </div>

          {/* 2. Info & Action Panel */}
          <div className="min-w-0 space-y-5 lg:col-span-6 lg:col-start-7 lg:row-span-3 lg:row-start-1">
            <section className="rounded-2xl border border-outline bg-surface p-5 shadow-card sm:p-6">
              <h1 className="font-headline text-2xl font-extrabold leading-tight tracking-tight text-on-surface sm:text-3xl">
                {item.title}
              </h1>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-secondary-text">
                <Badge variant="outline">{formatConditionLabel(item.condition)}</Badge>
                {item.brand && (
                  <span className="font-semibold text-on-surface">{item.brand}</span>
                )}
                {(isOwner || item.status !== 'ACTIVE') && item.status && (
                  <RentalStatusBadge status={item.status} />
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <SaveProductButton itemId={item.id} title={item.title} size="button" />
                <ShareProductButton title={item.title} path={`/products/${item.id}`} />
                <CopyTextButton
                  value={typeof window !== 'undefined' ? `${window.location.origin}/products/${item.id}` : `/products/${item.id}`}
                  label="Copy Link"
                  toastMessage="Product link copied."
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

              {!isOwner && item.listingType === 'SALE_AND_RENT' && (
                <div className="mt-4 inline-flex rounded-xl border border-outline bg-background p-1">
                  <button
                    type="button"
                    onClick={() => setActiveMode('BUY')}
                    className={[
                      'rounded-lg px-4 py-1.5 text-xs font-bold transition-colors',
                      effectiveMode === 'BUY'
                        ? 'bg-primary text-on-primary'
                        : 'text-secondary-text hover:text-on-surface',
                    ].join(' ')}
                  >
                    Buy Product
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMode('RENT')}
                    className={[
                      'rounded-lg px-4 py-1.5 text-xs font-bold transition-colors',
                      effectiveMode === 'RENT'
                        ? 'bg-primary text-on-primary'
                        : 'text-secondary-text hover:text-on-surface',
                    ].join(' ')}
                  >
                    Rent Product
                  </button>
                </div>
              )}

              {isOwner ? (
                <div className="mt-5 space-y-4 border-t border-outline pt-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
                    {offersSale && (
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                          Sale Price
                        </p>
                        <p className="text-2xl font-extrabold text-on-surface">
                          {formatPaiseToINR(item.salePricePaise, { compactWholeRupees: true })}
                        </p>
                      </div>
                    )}
                    {offersRent && (
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                          Rental Rate
                        </p>
                        <p className="text-xl font-extrabold text-on-surface">
                          {formatPaiseToINR(item.pricing?.perDayPaise, {
                            compactWholeRupees: true,
                          })}
                          /day
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 rounded-xl border border-primary/25 bg-background p-4">
                    <p className="text-xs font-medium text-on-surface">
                      This is your own listing. Buyer checkout and rental booking controls are
                      hidden.
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {item.status !== 'ARCHIVED' && (
                        <Button
                          as={Link}
                          to={`/dashboard/listings/${item.id}/edit`}
                          variant="primary"
                          size="sm"
                          className="w-full"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                          Edit My Listing
                        </Button>
                      )}
                      <Button
                        as={Link}
                        to={offersRent ? '/dashboard/booking-requests' : '/dashboard/marketplace'}
                        variant="outline"
                        size="sm"
                        className="w-full"
                      >
                        <Inbox className="h-4 w-4" aria-hidden="true" />
                        {offersRent ? 'Incoming Requests' : 'My Marketplace'}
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
                  </div>
                </div>
              ) : effectiveMode === 'BUY' && offersSale ? (
                <div className="mt-5 space-y-4 border-t border-outline pt-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                        Purchase Price
                      </p>
                      <p className="text-3xl font-extrabold text-on-surface">
                        {formatPaiseToINR(item.salePricePaise, { compactWholeRupees: true })}
                      </p>
                    </div>
                    <StockBadge availableQuantity={availableQty} />
                  </div>

                  {!isSoldOut ? (
                    <div className="space-y-3 rounded-xl border border-outline bg-background p-4">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-xs font-bold uppercase tracking-wider text-secondary-text">
                          Quantity
                        </span>
                        <div className="inline-flex items-center gap-2 rounded-lg border border-outline bg-surface p-1">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            disabled={quantity <= 1}
                            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface disabled:opacity-40"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-8 text-center text-sm font-bold tabular-nums text-on-surface">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            disabled={quantity >= maxOrderQty}
                            onClick={() => setQuantity((q) => Math.min(maxOrderQty, q + 1))}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="pickup-note"
                          className="mb-1 block text-xs font-semibold text-secondary-text"
                        >
                          Pickup Note (optional)
                        </label>
                        <input
                          id="pickup-note"
                          type="text"
                          maxLength={250}
                          value={pickupNote}
                          onChange={(e) => setPickupNote(e.target.value)}
                          placeholder="e.g., Will collect after 4 PM lab"
                          className="min-h-[38px] w-full rounded-lg border border-outline bg-surface px-3 text-xs text-on-surface focus:border-primary focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center justify-between border-t border-outline pt-3 text-sm font-bold tabular-nums">
                        <span>Total Payable (Test Mode)</span>
                        <span>
                          {formatPaiseToINR(item.salePricePaise * quantity, {
                            compactWholeRupees: true,
                          })}
                        </span>
                      </div>

                      <Button
                        type="button"
                        variant="primary"
                        className="w-full"
                        isLoading={createOrderMutation.isPending}
                        onClick={handleBuyNow}
                      >
                        <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                        Reserve Stock &amp; Proceed to Checkout
                      </Button>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-outline bg-background p-4 text-xs font-medium text-secondary-text">
                      This product is currently out of stock and cannot be reserved right now.
                    </div>
                  )}
                </div>
              ) : offersRent ? (
                <div className="mt-5 space-y-4 border-t border-outline pt-4 tabular-nums">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                      Rental Rate
                    </p>
                    <p className="text-3xl font-extrabold text-on-surface">
                      {formatPaiseToINR(item.pricing?.perDayPaise, { compactWholeRupees: true })}
                      /day
                    </p>
                    {item.pricing?.perWeekPaise && (
                      <p className="text-xs text-secondary-text">
                        Weekly rate:{' '}
                        {formatPaiseToINR(item.pricing.perWeekPaise, { compactWholeRupees: true })}
                        /week
                      </p>
                    )}
                    <p className="mt-1 text-xs font-medium text-secondary-text">
                      Virtual Security Deposit:{' '}
                      {formatPaiseToINR(item.depositPaise || 0, { compactWholeRupees: true })} •{' '}
                      {item.minRentalDays}–{item.maxRentalDays} days
                    </p>
                  </div>

                  <Button as={Link} to={`/rentals/${item.id}`} variant="primary" className="w-full">
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                    Select Dates &amp; Book Rental
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
            </section>

            {/* Desktop Seller Card */}
            <div className="hidden lg:block">{SellerCard}</div>
          </div>

          {/* 3. Expandable Description & Structured Specifications */}
          <section className="min-w-0 rounded-2xl border border-outline bg-surface p-5 shadow-card sm:p-6 lg:col-span-6 lg:col-start-1 lg:row-start-2">
            <h2 className="font-display text-lg font-bold text-on-surface">Product Description</h2>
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

          {/* 4. Mobile Seller Card */}
          <div className="lg:hidden">{SellerCard}</div>
        </div>
      </PageContainer>

      {/* Sticky Mobile Action Bar (non-overlapping due to pb-28 + safe area) */}
      {!isOwner &&
        (effectiveMode === 'BUY' && offersSale && !isSoldOut ? (
          <div
            className="fixed inset-x-0 bottom-0 z-30 border-t border-outline bg-surface/95 px-4 pt-3 shadow-modal backdrop-blur-md lg:hidden"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
              <div className="min-w-0 tabular-nums">
                <p className="text-[10px] font-bold uppercase tracking-wider text-secondary-text">
                  Total ({quantity})
                </p>
                <p className="text-lg font-extrabold text-on-surface">
                  {formatPaiseToINR(item.salePricePaise * quantity, { compactWholeRupees: true })}
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="md"
                isLoading={createOrderMutation.isPending}
                onClick={handleBuyNow}
              >
                <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                Buy Now
              </Button>
            </div>
          </div>
        ) : offersRent ? (
          <div
            className="fixed inset-x-0 bottom-0 z-30 border-t border-outline bg-surface/95 px-4 pt-3 shadow-modal backdrop-blur-md lg:hidden"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
              <div className="min-w-0 tabular-nums">
                <p className="text-[10px] font-bold uppercase tracking-wider text-secondary-text">
                  Rental Rate
                </p>
                <p className="text-lg font-extrabold text-on-surface">
                  {formatPaiseToINR(item.pricing?.perDayPaise, { compactWholeRupees: true })}/day
                </p>
              </div>
              <Button as={Link} to={`/rentals/${item.id}`} variant="primary" size="md">
                Book Rental
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null)}
    </div>
  );
}
