import { ArrowRight, MapPin, Package, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge.jsx';
import { resolveMediaUrl } from '../../../utils/formatters.js';
import { formatCategoryLabel, formatConditionLabel } from '../rentalSchemas.js';
import { RentalPrice } from './RentalPrice.jsx';

export function RentalCard({ item }) {
  const primaryImage = item.images?.[0];

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-outline bg-surface/80 backdrop-blur-md transition-all duration-200 hover:border-primary/40 hover:shadow-card">
      <Link to={`/rentals/${item.id}`} className="relative block aspect-[4/3] overflow-hidden bg-background">
        {primaryImage ? (
          <img
            src={resolveMediaUrl(primaryImage.url)}
            alt={primaryImage.alt || item.title}
            className="h-full w-full object-cover grayscale transition-transform duration-300 group-hover:scale-[1.03]"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-outline-variant">
            <Package className="h-10 w-10" aria-hidden="true" />
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <Badge variant="indigo" className="border-outline bg-surface/95 backdrop-blur-sm">
            {formatCategoryLabel(item.category)}
          </Badge>
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-secondary-text">
            <span className="font-semibold text-on-surface">
              {formatConditionLabel(item.condition)}
            </span>
            {item.brand && <span className="truncate">{item.brand}</span>}
          </div>

          <h3 className="mt-1.5 line-clamp-2 font-display text-base font-bold text-on-surface">
            <Link to={`/rentals/${item.id}`} className="transition-colors hover:text-primary">
              {item.title}
            </Link>
          </h3>

          <div className="mt-3 tabular-nums">
            <RentalPrice
              perDayPaise={item.pricing?.perDayPaise}
              perWeekPaise={item.pricing?.perWeekPaise}
              depositPaise={item.depositPaise}
              compact
            />
          </div>
        </div>

        <div className="mt-4 space-y-2.5 border-t border-outline pt-3">
          <div className="flex items-center justify-between text-xs text-secondary-text">
            <span className="inline-flex items-center gap-1.5 truncate">
              <User className="h-3.5 w-3.5 shrink-0 text-secondary-text" aria-hidden="true" />
              <span className="truncate">{item.owner?.fullName || 'Verified Student'}</span>
            </span>
            <span className="inline-flex items-center gap-1 truncate text-secondary-text">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-secondary-text" aria-hidden="true" />
              <span className="max-w-[110px] truncate">{item.pickupLocation}</span>
            </span>
          </div>

          <Link
            to={`/rentals/${item.id}`}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary-container px-3 py-2 text-xs font-semibold text-on-primary-container transition-colors hover:bg-primary hover:text-on-primary"
          >
            View Details
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
