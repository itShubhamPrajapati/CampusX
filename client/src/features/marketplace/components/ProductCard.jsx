import { useState } from 'react';
import { ArrowRight, Building2, ImageOff, MapPin, Package, ShieldCheck, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge.jsx';
import { StockBadge } from '../../../components/ui/StockBadge.jsx';
import { SaveProductButton } from '../../savedItems/SaveProductButton.jsx';
import { formatPaiseToINR, resolveMediaUrl } from '../../../utils/formatters.js';
import {
  formatCategoryLabel,
  formatConditionLabel,
  formatListingTypeLabel,
} from '../marketplaceSchemas.js';

export function ProductCard({ item, preferenceMode = 'all' }) {
  const primaryImage = item.images?.[0];
  const [imgFailed, setImgFailed] = useState(false);
  const isCollegeStore = item.sellerType === 'COLLEGE';
  const offersSale = item.listingType === 'SALE' || item.listingType === 'SALE_AND_RENT';
  const offersRent = item.listingType === 'RENT' || item.listingType === 'SALE_AND_RENT';
  const availableQty = Number.isInteger(item.availableQuantity) ? item.availableQuantity : 1;
  const isSoldOut = offersSale && availableQty <= 0;

  return (
    <article className="cx-card-interactive group flex h-full min-w-0 flex-col overflow-hidden">
      <Link
        to={`/products/${item.id}`}
        className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-b border-outline bg-background p-3 sm:p-4"
      >
        {primaryImage && !imgFailed ? (
          <img
            src={resolveMediaUrl(primaryImage.url)}
            alt={primaryImage.alt || item.title}
            className="h-full w-full object-contain object-center opacity-100 transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
            style={{ filter: 'none', mixBlendMode: 'normal' }}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-outline-variant">
            {primaryImage && imgFailed ? (
              <ImageOff className="h-8 w-8 text-secondary-text" aria-hidden="true" />
            ) : (
              <Package className="h-10 w-10" aria-hidden="true" />
            )}
          </div>
        )}

        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          <span
            className={[
              'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md',
              isCollegeStore
                ? 'bg-primary text-on-primary shadow-sm'
                : 'border border-outline bg-surface/90 text-on-surface',
            ].join(' ')}
          >
            {isCollegeStore ? (
              <>
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Official Store
              </>
            ) : (
              'Student Seller'
            )}
          </span>
        </div>

        <span className="absolute right-2.5 top-2.5 z-10">
          <SaveProductButton itemId={item.id} title={item.title} />
        </span>

        <span className="absolute bottom-2.5 right-2.5 rounded-full border border-outline bg-surface/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-surface backdrop-blur-md">
          {formatListingTypeLabel(item.listingType)}
        </span>
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between p-4 sm:p-5">
        <div className="min-w-0">
          <h3 className="line-clamp-2 font-display text-base font-bold leading-snug text-on-surface">
            <Link
              to={`/products/${item.id}`}
              className="transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {item.title}
            </Link>
          </h3>

          <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs text-secondary-text">
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              {item.brand && (
                <>
                  <span className="max-w-[130px] truncate font-medium text-on-surface">
                    {item.brand}
                  </span>
                  <span aria-hidden="true">•</span>
                </>
              )}
              <span className="font-semibold text-on-surface">
                {formatConditionLabel(item.condition)}
              </span>
            </div>
            <Badge variant="neutral" className="shrink-0">
              {formatCategoryLabel(item.category)}
            </Badge>
          </div>

          <div className="mt-3 space-y-1 tabular-nums">
            {offersSale && Number.isInteger(item.salePricePaise) && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-lg font-extrabold tracking-tight text-on-surface">
                  {formatPaiseToINR(item.salePricePaise, { compactWholeRupees: true })}
                </span>
                <StockBadge availableQuantity={availableQty} />
              </div>
            )}

            {offersRent && Number.isInteger(item.pricing?.perDayPaise) && (
              <div
                className={
                  preferenceMode === 'rent' || !offersSale
                    ? 'text-lg font-extrabold tracking-tight text-on-surface'
                    : 'text-xs font-semibold text-secondary-text'
                }
              >
                Rent: {formatPaiseToINR(item.pricing.perDayPaise, { compactWholeRupees: true })}/day
                {Number.isInteger(item.depositPaise) && item.depositPaise > 0
                  ? ` • ${formatPaiseToINR(item.depositPaise, { compactWholeRupees: true })} dep.`
                  : ''}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 space-y-3 border-t border-outline pt-3">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-secondary-text">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              {isCollegeStore ? (
                <Building2 className="h-3.5 w-3.5 shrink-0 text-on-surface" aria-hidden="true" />
              ) : (
                <User className="h-3.5 w-3.5 shrink-0 text-secondary-text" aria-hidden="true" />
              )}
              <span className="truncate">
                {item.owner?.fullName || (isCollegeStore ? 'Official College Store' : 'Verified Student')}
              </span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-secondary-text" aria-hidden="true" />
              <span className="truncate">{item.pickupLocation}</span>
            </span>
          </div>

          <Link
            to={`/products/${item.id}`}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-primary-container px-3 py-2 text-xs font-semibold text-on-primary-container transition-colors hover:bg-primary hover:text-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {isSoldOut && !offersRent ? 'View Product' : 'View & Order'}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
