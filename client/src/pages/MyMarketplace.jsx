import { useState } from 'react';
import {
  Archive,
  ArrowRight,
  Edit3,
  ImageOff,
  Package,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  Send,
  ShoppingBag,
  Tag,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { DownloadButton } from '../components/ui/DownloadButton.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { documentApi } from '../features/documents/documentApi.js';
import { marketplaceApi } from '../features/marketplace/marketplaceApi.js';
import {
  ModerationStatusBadge,
  PurchaseOrderStatusBadge,
} from '../features/marketplace/components/PurchaseOrderStatusBadge.jsx';
import {
  useMyMarketplaceListings,
  useMyMarketplaceSummary,
  useMyPurchaseOrders,
} from '../features/marketplace/marketplaceHooks.js';
import { formatListingTypeLabel } from '../features/marketplace/marketplaceSchemas.js';
import { formatPaiseToINR, resolveMediaUrl } from '../utils/formatters.js';

const LISTING_EMPTY_COPY = {
  all: {
    title: 'You have not created any listings yet',
    description: 'List used textbooks, electronics, or equipment for sale or rent from the Sell studio.',
  },
  active: {
    title: 'No active listings live right now',
    description: 'Approved and published listings appear here for peers in your college.',
  },
  pending: {
    title: 'No drafts or pending approvals',
    description: 'New listings awaiting admin review or requiring updates will show up here.',
  },
  sold: {
    title: 'No sold products yet',
    description: 'Completed sales and sold-out sale items will be tracked here.',
  },
  paused: {
    title: 'No paused listings',
    description: 'Listings you temporarily pause are kept here so you can reactivate them anytime.',
  },
  rentals: {
    title: 'No rental listings yet',
    description: 'List equipment for rent or hybrid buy/rent to earn inside your college.',
  },
};

export function MyMarketplace() {
  const [group, setGroup] = useState('listings');
  const [listingFilter, setListingFilter] = useState('all');
  const [pendingActionId, setPendingActionId] = useState(null);
  const [failedThumbIds, setFailedThumbIds] = useState({});
  const [salesFrom, setSalesFrom] = useState('');
  const [salesTo, setSalesTo] = useState('');

  const summaryQuery = useMyMarketplaceSummary();
  const listingsQuery = useMyMarketplaceListings({ limit: 50 });
  const buyerOrdersQuery = useMyPurchaseOrders({ role: 'buyer', limit: 30 });
  const sellerOrdersQuery = useMyPurchaseOrders({ role: 'seller', limit: 30 });

  const summary = summaryQuery.data?.data?.summary;
  const listings = listingsQuery.data?.data?.items || [];
  const buyerOrders = buyerOrdersQuery.data?.data?.orders || [];
  const sellerOrders = sellerOrdersQuery.data?.data?.orders || [];

  const activeListings = listings.filter(
    (item) => item.status === 'ACTIVE' && (item.moderationStatus || 'APPROVED') === 'APPROVED'
  );
  const pendingApprovalListings = listings.filter((item) =>
    ['DRAFT', 'PENDING_APPROVAL', 'REJECTED', 'SUSPENDED'].includes(item.moderationStatus)
  );
  const pausedListings = listings.filter((item) => item.status === 'PAUSED');
  const soldListings = listings.filter(
    (item) => (item.soldQuantity || 0) > 0 || (item.availableQuantity === 0 && item.listingType === 'SALE')
  );
  const rentalListings = listings.filter((item) =>
    ['RENT', 'SALE_AND_RENT'].includes(item.listingType)
  );

  async function handleListingAction(id, action) {
    if (pendingActionId === id) return;
    setPendingActionId(id);
    try {
      if (action === 'SUBMIT') {
        await marketplaceApi.submitListing(id);
        toast.success('Submitted for admin approval.');
      } else if (action === 'PAUSE') {
        await marketplaceApi.updateListingStatus(id, 'PAUSED');
        toast.success('Listing paused.');
      } else if (action === 'ACTIVATE') {
        await marketplaceApi.updateListingStatus(id, 'ACTIVE');
        toast.success('Listing activated.');
      } else if (action === 'ARCHIVE') {
        await marketplaceApi.archiveListing(id);
        toast.success('Listing archived.');
      }
      listingsQuery.refetch();
      summaryQuery.refetch();
    } catch (err) {
      toast.error(err?.message || 'Action could not be completed.');
    } finally {
      setPendingActionId(null);
    }
  }

  const listingFilterMap = {
    all: listings,
    active: activeListings,
    pending: pendingApprovalListings,
    sold: soldListings,
    paused: pausedListings,
    rentals: rentalListings,
  };
  const visibleListings = group === 'listings' ? listingFilterMap[listingFilter] || listings : null;
  const emptyListingCopy = LISTING_EMPTY_COPY[listingFilter] || LISTING_EMPTY_COPY.all;

  return (
    <div className="cx-enter space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-secondary-text">
            Hybrid Commerce Hub
          </p>
          <h1 className="font-headline text-2xl font-extrabold text-on-surface sm:text-3xl">
            My Marketplace &amp; Orders
          </h1>
        </div>
        <Button as={Link} to="/sell" variant="primary" size="sm">
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          New Sale / Rent Listing
        </Button>
      </div>

      {/* Summary Strip */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="cx-surface p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
              My Products
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-on-surface">
              {summary.listingsCount}
            </p>
          </div>
          <div className="cx-surface p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
              Pending Approval
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-on-surface">
              {summary.pendingApprovalCount}
            </p>
          </div>
          <div className="cx-surface p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
              My Orders
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-on-surface">
              {summary.purchasesAsBuyerCount}
            </p>
          </div>
          <div className="cx-surface p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
              Sales History
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-on-surface">
              {summary.salesAsSellerCount}
            </p>
          </div>
        </div>
      )}

      {/* 3 Clear Top-Level Groups */}
      <div
        role="tablist"
        aria-label="Marketplace sections"
        className="grid grid-cols-3 gap-2 rounded-2xl border border-outline bg-surface p-1.5 shadow-card"
      >
        {[
          { key: 'listings', label: 'My Listings', count: listings.length },
          { key: 'orders', label: 'My Orders', count: buyerOrders.length },
          { key: 'sales', label: 'Sales History', count: sellerOrders.length },
        ].map((item) => (
          <button
            key={item.key}
            role="tab"
            type="button"
            aria-selected={group === item.key}
            onClick={() => setGroup(item.key)}
            className={[
              'min-h-[42px] rounded-xl px-2 py-2 text-xs font-bold transition-colors sm:px-4 sm:text-sm',
              group === item.key
                ? 'bg-primary text-on-primary shadow-card'
                : 'text-secondary-text hover:bg-background hover:text-on-surface',
            ].join(' ')}
          >
            {item.label} <span className="tabular-nums">({item.count})</span>
          </button>
        ))}
      </div>

      {/* Sub-filters inside My Listings */}
      {group === 'listings' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            aria-label="Filter my listings"
            className="flex flex-wrap gap-2"
          >
            {[
              { key: 'all', label: 'All', count: listings.length },
              { key: 'active', label: 'Active', count: activeListings.length },
              { key: 'pending', label: 'Pending Approval', count: pendingApprovalListings.length },
              { key: 'sold', label: 'Sold', count: soldListings.length },
              { key: 'paused', label: 'Paused', count: pausedListings.length },
              { key: 'rentals', label: 'Rentals', count: rentalListings.length },
            ].map((filterOpt) => (
              <button
                key={filterOpt.key}
                type="button"
                aria-pressed={listingFilter === filterOpt.key}
                onClick={() => setListingFilter(filterOpt.key)}
                className={[
                  'min-h-[34px] rounded-full px-3 text-xs font-semibold transition-colors',
                  listingFilter === filterOpt.key
                    ? 'border border-primary bg-secondary-container text-on-surface'
                    : 'border border-outline bg-surface text-secondary-text hover:border-primary/40 hover:text-on-surface',
                ].join(' ')}
              >
                {filterOpt.label} ({filterOpt.count})
              </button>
            ))}
          </div>
          <DownloadButton
            label="Download My Listings PDF"
            variant="outline"
            size="sm"
            onDownload={() => documentApi.downloadSellerListingsPdf()}
          />
        </div>
      )}

      {/* Listing Tabs */}
      {visibleListings && (
        <section>
          {listingsQuery.isLoading ? (
            <Spinner label="Loading your listings..." />
          ) : listingsQuery.isError ? (
            <ErrorState
              title="Could Not Load Listings"
              message={listingsQuery.error?.message}
              onRetry={() => listingsQuery.refetch()}
            />
          ) : visibleListings.length === 0 ? (
            <EmptyState
              icon={Tag}
              title={emptyListingCopy.title}
              description={emptyListingCopy.description}
              actionLabel={listingFilter === 'all' ? 'Create Listing' : 'Show All Listings'}
              onAction={listingFilter === 'all' ? '/sell' : () => setListingFilter('all')}
            />
          ) : (
            <div className="space-y-3">
              {visibleListings.map((item) => (
                <article
                  key={item.id}
                  className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-outline bg-background p-1">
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
                    <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-outline bg-background px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-surface">
                        {formatListingTypeLabel(item.listingType)}
                      </span>
                      <ModerationStatusBadge status={item.moderationStatus || 'APPROVED'} />
                      <span className="text-xs font-semibold text-secondary-text">
                        Status: {item.status}
                      </span>
                    </div>
                    <h2 className="truncate font-display text-base font-bold text-on-surface">
                      {item.title}
                    </h2>
                    <div className="flex flex-wrap gap-3 text-xs tabular-nums text-secondary-text">
                      {Number.isInteger(item.salePricePaise) && (
                        <span>
                          Sale: {formatPaiseToINR(item.salePricePaise, { compactWholeRupees: true })}
                        </span>
                      )}
                      {Number.isInteger(item.pricing?.perDayPaise) && (
                        <span>
                          Rent:{' '}
                          {formatPaiseToINR(item.pricing.perDayPaise, { compactWholeRupees: true })}
                          /day
                        </span>
                      )}
                      <span>Avail Qty: {item.availableQuantity}</span>
                      {(item.soldQuantity || 0) > 0 && <span>Sold: {item.soldQuantity}</span>}
                    </div>
                    {item.moderationReason && (
                      <p className="text-xs font-medium text-on-surface">
                        Moderator Reason: {item.moderationReason}
                      </p>
                    )}
                  </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {item.moderationStatus === 'DRAFT' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={pendingActionId === item.id}
                        isLoading={pendingActionId === item.id}
                        onClick={() => handleListingAction(item.id, 'SUBMIT')}
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        Submit Approval
                      </Button>
                    )}
                    {item.moderationStatus === 'APPROVED' && item.status === 'ACTIVE' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={pendingActionId === item.id}
                        isLoading={pendingActionId === item.id}
                        onClick={() => handleListingAction(item.id, 'PAUSE')}
                      >
                        <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause
                      </Button>
                    )}
                    {item.moderationStatus === 'APPROVED' && item.status === 'PAUSED' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={pendingActionId === item.id}
                        isLoading={pendingActionId === item.id}
                        onClick={() => handleListingAction(item.id, 'ACTIVATE')}
                      >
                        <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Activate
                      </Button>
                    )}
                    {item.status !== 'ARCHIVED' && (
                      <>
                        <Button
                          as={Link}
                          to={`/dashboard/listings/${item.id}/edit`}
                          variant="outline"
                          size="sm"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={pendingActionId === item.id}
                          onClick={() => handleListingAction(item.id, 'ARCHIVE')}
                        >
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                          Archive
                        </Button>
                      </>
                    )}
                    <Button as={Link} to={`/products/${item.id}`} variant="ghost" size="sm">
                      View
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {group === 'orders' && (
        <section>
          {buyerOrdersQuery.isLoading ? (
            <Spinner label="Loading purchase orders..." />
          ) : buyerOrdersQuery.isError ? (
            <ErrorState
              title="Could Not Load Your Orders"
              message={buyerOrdersQuery.error?.message || 'Unable to fetch purchase orders.'}
              onRetry={() => buyerOrdersQuery.refetch()}
            />
          ) : buyerOrders.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="No purchases yet"
              description="Buy used gear from students or new items from the Official College Store."
              actionLabel="Browse Products"
              onAction="/buy"
            />
          ) : (
            <div className="space-y-3">
              {buyerOrders.map((order) => (
                <article
                  key={order.id}
                  className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-primary">
                        {order.orderNumber}
                      </span>
                      <PurchaseOrderStatusBadge status={order.orderStatus} />
                      <span className="text-xs text-secondary-text">
                        {order.sellerType === 'COLLEGE'
                          ? order.storeNameSnapshot || 'Official College Store'
                          : 'Peer Student'}
                      </span>
                    </div>
                    <h2 className="font-display text-base font-bold text-on-surface">
                      {order.items?.[0]?.title} × {order.items?.[0]?.quantity || 1}
                    </h2>
                    <p className="text-xs font-semibold tabular-nums text-secondary-text">
                      Total: {formatPaiseToINR(order.totalPaise, { compactWholeRupees: true })} •
                      Payment: {order.paymentStatus}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {order.orderStatus === 'PENDING_PAYMENT' && (
                      <Button
                        as={Link}
                        to={`/dashboard/purchase-orders/${order.id}/checkout`}
                        variant="primary"
                        size="sm"
                      >
                        Pay Now
                      </Button>
                    )}
                    <Button
                      as={Link}
                      to={`/dashboard/purchase-orders/${order.id}`}
                      variant="outline"
                      size="sm"
                    >
                      Track Order
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {group === 'sales' && (
        <section className="space-y-4">
          <div className="cx-surface flex flex-wrap items-end justify-between gap-4 p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label htmlFor="sales-from" className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                  From (IST)
                </label>
                <input
                  id="sales-from"
                  type="date"
                  value={salesFrom}
                  onChange={(e) => setSalesFrom(e.target.value)}
                  className="block min-h-[36px] rounded-lg border border-outline bg-background px-2.5 text-xs tabular-nums text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sales-to" className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                  To (IST)
                </label>
                <input
                  id="sales-to"
                  type="date"
                  value={salesTo}
                  onChange={(e) => setSalesTo(e.target.value)}
                  className="block min-h-[36px] rounded-lg border border-outline bg-background px-2.5 text-xs tabular-nums text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
              {(salesFrom || salesTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setSalesFrom('');
                    setSalesTo('');
                  }}
                  className="min-h-[36px] px-2 text-xs font-semibold text-secondary-text hover:text-on-surface"
                >
                  Clear Dates
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <DownloadButton
                label="Download Sales Summary PDF"
                variant="primary"
                size="sm"
                onDownload={() =>
                  documentApi.downloadSellerSalesPdf({ from: salesFrom, to: salesTo })
                }
              />
              <DownloadButton
                label="Download Sales CSV"
                variant="outline"
                size="sm"
                onDownload={() =>
                  documentApi.downloadSellerSalesCsv({ from: salesFrom, to: salesTo })
                }
              />
            </div>
          </div>

          <p className="rounded-xl border border-outline bg-background px-3.5 py-2 text-[11px] text-secondary-text">
            Summaries distinguish gross sales from recorded refunds in Test Mode. They do{' '}
            <strong className="text-on-surface">not</strong> represent settled bank payouts or tax
            invoices.
          </p>

          {sellerOrdersQuery.isLoading ? (
            <Spinner label="Loading sales orders..." />
          ) : sellerOrdersQuery.isError ? (
            <ErrorState
              title="Could Not Load Sales History"
              message={sellerOrdersQuery.error?.message || 'Unable to fetch incoming sales orders.'}
              onRetry={() => sellerOrdersQuery.refetch()}
            />
          ) : sellerOrders.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No incoming sales orders yet"
              description="Orders placed on your approved sale listings will appear here."
            />
          ) : (
            <div className="space-y-3">
              {sellerOrders.map((order) => (
                <article
                  key={order.id}
                  className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-primary">
                        {order.orderNumber}
                      </span>
                      <PurchaseOrderStatusBadge status={order.orderStatus} />
                    </div>
                    <h2 className="font-display text-base font-bold text-on-surface">
                      {order.items?.[0]?.title} × {order.items?.[0]?.quantity || 1}
                    </h2>
                    <p className="text-xs text-secondary-text">
                      Buyer: {order.buyer?.fullName || 'Verified Student'} • Total:{' '}
                      {formatPaiseToINR(order.totalPaise, { compactWholeRupees: true })}
                    </p>
                  </div>

                  <Button
                    as={Link}
                    to={`/dashboard/purchase-orders/${order.id}`}
                    variant="primary"
                    size="sm"
                  >
                    Manage Order
                  </Button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
