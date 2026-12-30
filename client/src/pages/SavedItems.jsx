import { useState } from 'react';
import { ArrowRight, Building2, Heart, Package, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import {
  useSavedItemsQuery,
  useToggleSavedItemMutation,
} from '../features/savedItems/savedItemsHooks.js';
import { formatPaiseToINR, resolveMediaUrl } from '../utils/formatters.js';

const AVAILABILITY_LABEL = {
  AVAILABLE: { label: 'Available', variant: 'neutral' },
  PAUSED: { label: 'Paused', variant: 'neutral' },
  OUT_OF_STOCK: { label: 'Out of Stock', variant: 'neutral' },
  REMOVED: { label: 'Unavailable / Removed', variant: 'dark' },
};

export function SavedItems() {
  const [page, setPage] = useState(1);
  const query = useSavedItemsQuery({ page, limit: 12 });
  const toggleMutation = useToggleSavedItemMutation();

  const items = query.data?.data?.items || [];
  const pagination = query.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  async function handleRemove(itemId) {
    try {
      await toggleMutation.mutateAsync({ itemId, isSaved: true });
      toast.success('Removed from saved items.');
    } catch (err) {
      toast.error(err?.message || 'Unable to remove saved item.');
    }
  }

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Heart className="h-5 w-5 text-primary" aria-hidden="true" />
            <h1 className="font-display text-2xl font-extrabold text-on-surface">
              Saved Products
            </h1>
          </div>
          <p className="mt-1 text-sm text-secondary-text">
            Your private wishlist of student and Official College Store items. Availability updates
            live from your college catalog.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button as={Link} to="/buy" variant="outline" size="sm">
            Browse Buy
          </Button>
          <Button as={Link} to="/rent" variant="primary" size="sm">
            Browse Rentals
          </Button>
        </div>
      </div>

      {query.isLoading ? (
        <Spinner fullHeight label="Loading saved items..." />
      ) : query.isError ? (
        <ErrorState
          title="Could Not Load Saved Items"
          message={query.error?.message}
          onRetry={() => query.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="No saved items yet"
          description="Tap the heart icon on any Buy, Rental, or Official College Store listing to keep it here for quick access."
          action={
            <Button as={Link} to="/buy" variant="primary" size="sm">
              Explore Marketplace
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((entry) => {
            const product = entry.item;
            const statusInfo =
              AVAILABILITY_LABEL[entry.availabilityStatus] || AVAILABILITY_LABEL.AVAILABLE;
            const isAvailable = entry.availabilityStatus === 'AVAILABLE' && Boolean(product);
            const targetHref =
              product?.listingType === 'RENT'
                ? `/rentals/${entry.itemId}`
                : `/products/${entry.itemId}`;

            return (
              <article
                key={entry.savedId}
                className="cx-surface flex h-full min-w-0 flex-col overflow-hidden"
              >
                <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-b border-outline bg-background p-3">
                  {product?.images?.[0]?.url ? (
                    <img
                      src={resolveMediaUrl(product.images[0].url)}
                      alt={product.images[0].alt || product.title}
                      className="h-full w-full object-contain"
                      style={{ filter: 'none' }}
                      loading="lazy"
                    />
                  ) : (
                    <Package className="h-8 w-8 text-outline-variant" aria-hidden="true" />
                  )}
                  <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                    <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-1.5">
                    <h2 className="line-clamp-2 font-display text-sm font-bold text-on-surface">
                      {product?.title || 'Listing no longer available'}
                    </h2>
                    {product && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-secondary-text">
                        {product.sellerType === 'COLLEGE' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-on-surface">
                            <Building2 className="h-3 w-3" aria-hidden="true" />
                            Official Store
                          </span>
                        )}
                        <span className="tabular-nums font-bold text-on-surface">
                          {Number.isInteger(product.salePricePaise)
                            ? formatPaiseToINR(product.salePricePaise, { compactWholeRupees: true })
                            : Number.isInteger(product.pricing?.perDayPaise)
                              ? `${formatPaiseToINR(product.pricing.perDayPaise, { compactWholeRupees: true })}/day`
                              : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 border-t border-outline pt-3">
                    {isAvailable ? (
                      <Button as={Link} to={targetHref} variant="primary" size="sm" className="flex-1">
                        View
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" disabled className="flex-1">
                        {statusInfo.label}
                      </Button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemove(entry.itemId)}
                      disabled={toggleMutation.isPending}
                      aria-label={`Remove ${product?.title || 'listing'} from saved items`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-outline bg-surface text-secondary-text transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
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
          <span className="text-xs font-semibold tabular-nums text-secondary-text">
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
    </div>
  );
}
