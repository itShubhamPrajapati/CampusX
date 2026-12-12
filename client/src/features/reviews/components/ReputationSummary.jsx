import { Award, CheckCircle2, Star } from 'lucide-react';
import { StarRating } from './StarRating.jsx';

export function ReputationSummary({ reputation }) {
  if (!reputation) return null;

  const {
    averageRating = 0,
    totalReviews = 0,
    completedRentalCount = 0,
    completedServiceOrderCount = 0,
    ratingBreakdown = {},
  } = reputation;

  return (
    <div className="cx-glass rounded-xl p-5 shadow-card">
      <div className="grid gap-6 md:grid-cols-[200px_1fr]">
        <div className="flex flex-col justify-center border-b border-outline pb-4 md:border-b-0 md:border-r md:pb-0 md:pr-6">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-4xl font-extrabold tabular-nums text-on-surface">
              {totalReviews > 0 ? averageRating.toFixed(1) : '—'}
            </span>
            <span className="text-xs font-medium text-secondary-text">/ 5.0</span>
          </div>
          <div className="mt-1.5">
            <StarRating value={averageRating} size="md" />
          </div>
          <p className="mt-2 text-xs text-secondary-text">
            Based on {totalReviews} verified review{totalReviews === 1 ? '' : 's'}
          </p>

          <div className="mt-4 space-y-1.5 border-t border-outline pt-3 text-xs tabular-nums text-on-surface">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{completedRentalCount} completed rentals</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Award className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{completedServiceOrderCount} completed services</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-center space-y-2">
          {[5, 4, 3, 2, 1].map((stars) => {
            const count = ratingBreakdown[stars] || 0;
            const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
            return (
              <div key={stars} className="flex items-center gap-3 text-xs">
                <span className="inline-flex w-10 items-center justify-end gap-1 font-semibold tabular-nums text-on-surface">
                  {stars}
                  <Star className="h-3 w-3 fill-primary text-primary" aria-hidden="true" />
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary-container">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 text-right tabular-nums text-secondary-text">{count}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
