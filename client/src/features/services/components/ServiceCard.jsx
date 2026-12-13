import { ArrowRight, Briefcase, Clock, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button.jsx';
import { resolveMediaUrl } from '../../../utils/formatters.js';
import { SERVICE_CATEGORY_MAP } from '../serviceCategories.js';
import { ServicePrice } from './ServicePrice.jsx';

export function ServiceCard({ service }) {
  const categoryMeta = SERVICE_CATEGORY_MAP[service.category] || {
    shortLabel: service.category,
  };
  const thumb = resolveMediaUrl(service.thumbnailUrl);

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-outline bg-surface/90 backdrop-blur-md transition-all duration-200 hover:border-primary/40 hover:shadow-card">
      <Link
        to={`/services/${service.id}`}
        className="relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden border-b border-outline bg-background p-3"
      >
        {thumb ? (
          <img
            src={thumb}
            alt={service.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain grayscale transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-outline-variant">
            <Briefcase className="h-8 w-8" aria-hidden="true" />
          </div>
        )}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between p-4">
        <div className="min-w-0 space-y-2">
          <div className="flex min-w-0 items-center justify-between gap-2 text-xs text-secondary-text">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-container text-[10px] font-bold text-primary">
                {service.provider?.profileImage ? (
                  <img
                    src={resolveMediaUrl(service.provider.profileImage)}
                    alt={service.provider.fullName}
                    className="h-full w-full object-cover grayscale"
                  />
                ) : (
                  (service.provider?.fullName || 'S').slice(0, 1).toUpperCase()
                )}
              </span>
              <span className="truncate font-medium text-on-surface">
                {service.provider?.fullName || 'Verified Student'}
              </span>
            </div>
            <span className="shrink-0 rounded-full border border-outline bg-background px-2.5 py-0.5 text-[11px] font-semibold text-on-primary-container">
              {categoryMeta.shortLabel}
            </span>
          </div>

          <h3 className="line-clamp-2 font-display text-base font-bold text-on-surface">
            <Link to={`/services/${service.id}`} className="transition-colors hover:text-primary">
              {service.title}
            </Link>
          </h3>

          <p className="line-clamp-2 text-xs leading-relaxed text-secondary-text">
            {service.description}
          </p>
        </div>

        <div className="mt-4 space-y-3 border-t border-outline pt-3">
          <div className="flex items-center justify-between text-xs tabular-nums text-secondary-text">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-secondary-text" aria-hidden="true" />
              {service.deliveryDays} {service.deliveryDays === 1 ? 'day' : 'days'}
            </span>
            <span className="inline-flex items-center gap-1">
              <RotateCcw className="h-3.5 w-3.5 text-secondary-text" aria-hidden="true" />
              {service.revisionsAllowed}{' '}
              {service.revisionsAllowed === 1 ? 'revision' : 'revisions'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-secondary-text">
                Fixed Price
              </p>
              <ServicePrice paise={service.pricing?.fixedPricePaise} className="text-lg tabular-nums" />
            </div>

            <Button as={Link} to={`/services/${service.id}`} variant="primary" size="sm">
              View Service
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}
