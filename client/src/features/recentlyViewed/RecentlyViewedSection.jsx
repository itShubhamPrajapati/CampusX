import { useEffect, useSyncExternalStore } from 'react';
import { Clock, EyeOff, Package, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { formatPaiseToINR, resolveMediaUrl } from '../../utils/formatters.js';
import {
  clearRecentlyViewed,
  ensureRecentlyViewedUser,
  getRecentlyViewedSnapshot,
  setRecentlyViewedEnabled,
  subscribeRecentlyViewed,
} from './recentlyViewedStore.js';

export function RecentlyViewedSection() {
  const { user } = useAuth();
  const snapshot = useSyncExternalStore(
    subscribeRecentlyViewed,
    getRecentlyViewedSnapshot,
    getRecentlyViewedSnapshot
  );

  useEffect(() => {
    ensureRecentlyViewedUser(user?.id || null);
  }, [user?.id]);

  if (!snapshot.enabled) {
    return (
      <section className="cx-surface flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-secondary-text">
        <span className="inline-flex items-center gap-2">
          <EyeOff className="h-4 w-4" aria-hidden="true" />
          Recently viewed history is paused for this session (in-memory only).
        </span>
        <button
          type="button"
          onClick={() => setRecentlyViewedEnabled(true)}
          className="font-semibold text-on-surface underline-offset-2 hover:underline"
        >
          Resume history
        </button>
      </section>
    );
  }

  if (snapshot.items.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="recently-viewed-heading"
      className="cx-surface space-y-3 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 id="recently-viewed-heading" className="font-display text-sm font-bold text-on-surface">
            Recently Viewed
          </h2>
          <span className="text-[11px] text-secondary-text">(Session memory only)</span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => setRecentlyViewedEnabled(false)}
            className="font-medium text-secondary-text transition-colors hover:text-on-surface"
          >
            Disable
          </button>
          <button
            type="button"
            onClick={clearRecentlyViewed}
            className="inline-flex items-center gap-1 font-semibold text-on-surface transition-colors hover:text-primary"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {snapshot.items.map((item) => (
          <Link
            key={item.id}
            to={item.href}
            className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-outline bg-background p-2 transition-colors hover:border-primary/40"
          >
            <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg bg-surface p-1.5">
              {item.thumbnailUrl ? (
                <img
                  src={resolveMediaUrl(item.thumbnailUrl)}
                  alt={item.title}
                  className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                  style={{ filter: 'none' }}
                  loading="lazy"
                />
              ) : (
                <Package className="h-5 w-5 text-outline-variant" aria-hidden="true" />
              )}
            </div>
            <p className="mt-2 line-clamp-1 text-xs font-semibold text-on-surface">{item.title}</p>
            <p className="mt-0.5 text-[11px] font-bold tabular-nums text-secondary-text">
              {Number.isInteger(item.salePricePaise)
                ? formatPaiseToINR(item.salePricePaise, { compactWholeRupees: true })
                : Number.isInteger(item.perDayPaise)
                  ? `${formatPaiseToINR(item.perDayPaise, { compactWholeRupees: true })}/day`
                  : item.sellerType === 'COLLEGE'
                    ? 'Official Store'
                    : 'View'}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
