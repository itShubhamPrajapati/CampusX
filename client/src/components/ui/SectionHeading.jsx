import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export function SectionHeading({
  eyebrow = '',
  title,
  description = '',
  actionLabel = '',
  actionTo = '',
  action = null,
  className = '',
}) {
  return (
    <div className={`flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between ${className}`}>
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-secondary-text">
            {eyebrow}
          </p>
        )}
        <h2 className="mt-1 font-headline text-xl font-bold tracking-tight text-on-surface sm:text-2xl">
          {title}
        </h2>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-secondary-text">{description}</p>
        )}
      </div>

      {action ||
        (actionLabel && actionTo ? (
          <Link
            to={actionTo}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-on-surface transition-colors hover:text-primary/70 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {actionLabel}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null)}
    </div>
  );
}
