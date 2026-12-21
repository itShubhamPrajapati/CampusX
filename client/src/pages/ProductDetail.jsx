import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  MapPin,
  Minus,
  Package,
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
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { StockBadge } from '../components/ui/StockBadge.jsx';
import {
  useCreatePurchaseOrder,
  useProductDetails,
} from '../features/marketplace/marketplaceHooks.js';
import {
  formatCategoryLabel,
  formatConditionLabel,
} from '../features/marketplace/marketplaceSchemas.js';
import { generateIdempotencyKey } from '../features/bookings/bookingSchemas.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatPaiseToINR, resolveMediaUrl } from '../utils/formatters.js';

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

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [pickupNote, setPickupNote] = useState('');
  const [activeMode, setActiveMode] = useState(null);
  const [orderIdempotencyKey, setOrderIdempotencyKey] = useState(() => generateIdempotencyKey());

  useEffect(() => {
    setSelectedImageIndex(0);
    setQuantity(1);
    setPickupNote('');
    setActiveMode(null);
    setOrderIdempotencyKey(generateIdempotencyKey());
  }, [id]);

  const item = productQuery.data?.data?.item;

  const images = useMemo(() => item?.images || [], [item]);
  const activeImage = images[selectedImageIndex] || images[0];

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

  const isOwner =
    user &&
    item.sellerType === 'STUDENT' &&
    String(item.ownerId || item.owner?.id) === String(user.id);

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

  return (
    <div className="bg-background py-8 pb-24 sm:py-10 lg:pb-10">
      <PageContainer>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Button as={Link} to={offersSale ? '/buy' : '/rent'} variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Marketplace
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isCollegeStore ? 'dark' : 'neutral'}>
              {isCollegeStore ? 'Official College Store' : 'Verified Student Seller'}
            </Badge>
            <Badge variant="neutral">{formatCategoryLabel(item.category)}</Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Gallery */}
          <div className="space-y-3 lg:col-span-6">
            <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl border border-outline bg-surface p-6 shadow-card">
              {activeImage ? (
                <img
                  src={resolveMediaUrl(activeImage.url)}
                  alt={activeImage.alt || item.title}
                  className="h-full w-full object-contain"
                />
              ) : (
                <EmptyState
                  icon={Package}
                  title="No image"
                  description="No gallery photo uploaded."
                />
              )}
            </div>

            {images.length > 1 && (
              <div className="grid grid-cols-5 gap-2.5">
                {images.map((img, idx) => (
                  <button
                    key={img.id || img.url || idx}
                    type="button"
                    onClick={() => setSelectedImageIndex(idx)}
                    className={[
                      'aspect-square overflow-hidden rounded-xl border bg-surface p-1.5 transition-all',
                      idx === selectedImageIndex
                        ? 'border-primary ring-2 ring-primary/30'
                        : 'border-outline opacity-75 hover:opacity-100',
                    ].join(' ')}
                  >
                    <img
                      src={resolveMediaUrl(img.url)}
                      alt={`${item.title} preview ${idx + 1}`}
                      className="h-full w-full object-contain"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info & Action Panel */}
          <div className="space-y-6 lg:col-span-6">
            <div className="rounded-2xl border border-outline bg-surface p-6 shadow-card">
              <div className="flex flex-wrap items-center gap-2 text-xs text-secondary-text">
                <span className="font-semibold text-on-surface">
                  Condition: {formatConditionLabel(item.condition)}
                </span>
                {item.brand && (
                  <>
                    <span aria-hidden="true">•</span>
                    <span>Brand: {item.brand}</span>
                  </>
                )}
              </div>

              <h1 className="mt-2 font-headline text-2xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
                {item.title}
              </h1>

              {item.listingType === 'SALE_AND_RENT' && (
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

              {effectiveMode === 'BUY' && offersSale ? (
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

                  {!isSoldOut && !isOwner && (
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
                  )}

                  {isOwner && (
                    <div className="rounded-xl border border-outline bg-background p-3.5 text-xs font-medium text-secondary-text">
                      This is your own listing. Manage inventory or pricing from My Marketplace.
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
                      {formatPaiseToINR(item.pricing?.perDayPaise, { compactWholeRupees: true })}/day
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

              <div className="mt-6 space-y-3 border-t border-outline pt-4 text-sm text-secondary-text">
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-on-surface">
                  Product Description
                </h2>
                <p className="whitespace-pre-line leading-relaxed text-on-surface/90">
                  {item.description}
                </p>
              </div>
            </div>

            {/* Seller & Pickup Card */}
            <div className="rounded-2xl border border-outline bg-surface p-5 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-on-primary">
                    {isCollegeStore ? (
                      <Building2 className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <User className="h-5 w-5" aria-hidden="true" />
                    )}
                  </span>
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-bold text-on-surface">
                      {item.owner?.fullName ||
                        (isCollegeStore ? 'Official College Store' : 'Verified Student')}
                      {isCollegeStore && (
                        <ShieldCheck className="h-4 w-4 text-on-surface" aria-hidden="true" />
                      )}
                    </p>
                    <p className="text-xs text-secondary-text">
                      {isCollegeStore
                        ? 'Authorized Campus Administration Counter'
                        : `${item.owner?.department || 'Campus Member'} ${
                            item.owner?.academicYear ? `• ${item.owner.academicYear}` : ''
                          }`}
                    </p>
                  </div>
                </div>

                {!isCollegeStore && item.owner?.id && isAuthenticated && (
                  <Button
                    as={Link}
                    to={`/profile/${item.owner.id}`}
                    variant="outline"
                    size="sm"
                  >
                    <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    Seller Reputation
                  </Button>
                )}
              </div>

              <div className="mt-4 flex flex-col gap-1.5 border-t border-outline pt-3 text-xs text-secondary-text">
                <p className="inline-flex items-center gap-1.5 font-medium text-on-surface">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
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
            </div>
          </div>
        </div>
      </PageContainer>

      {/* Sticky Mobile Action Bar (non-overlapping due to pb-24) */}
      {!isOwner && (effectiveMode === 'BUY' && offersSale && !isSoldOut ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-outline bg-surface/95 px-4 py-3 shadow-modal backdrop-blur-md lg:hidden">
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
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-outline bg-surface/95 px-4 py-3 shadow-modal backdrop-blur-md lg:hidden">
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
