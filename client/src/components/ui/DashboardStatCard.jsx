import { Link } from 'react-router-dom';
import { SkeletonBox } from './Skeleton.jsx';

export function DashboardStatCard({
  label,
  value,
  icon: Icon,
  to = '',
  helper = '',
  className = '',
}) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-secondary-text leading-snug">
          {label}
        </span>
        {Icon && (
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline bg-background text-on-surface transition-colors duration-state-change group-hover:border-primary group-hover:bg-primary group-hover:text-on-primary">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="mt-3">
        {value === null ? (
          <SkeletonBox className="h-7 w-12" />
        ) : (
          <p className="font-display text-2xl font-extrabold tabular-nums tracking-tight text-on-surface">
            {value}
          </p>
        )}
        {helper && <p className="mt-1 text-[11px] text-secondary-text">{helper}</p>}
      </div>
    </>
  );

  const classes = [
    'cx-surface group flex min-w-0 flex-col justify-between p-4 transition-all duration-state-change ease-button-feedback',
    to
      ? 'hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
      : '',
    className,
  ].join(' ');

  if (to) {
    return (
      <Link to={to} className={classes}>
        {inner}
      </Link>
    );
  }

  return <div className={classes}>{inner}</div>;
}
