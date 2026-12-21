export function SkeletonBox({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`cx-shimmer rounded-lg ${className}`}
    />
  );
}

export function SkeletonCard({ rows, lines }) {
  const count = rows ?? lines ?? 3;
  return (
    <div
      aria-label="Loading content"
      className="flex flex-col gap-3 rounded-2xl border border-outline bg-surface p-5 shadow-card"
    >
      <SkeletonBox className="h-32 w-full" />
      <SkeletonBox className="h-4 w-3/4" />
      {Array.from({ length: Math.max(1, count - 1) }).map((_, i) => (
        <SkeletonBox key={i} className="h-3.5 w-1/2" />
      ))}
    </div>
  );
}

export function SkeletonGrid({ count = 3, columnsClass = 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3' }) {
  return (
    <div className={columnsClass} role="status" aria-live="polite">
      {Array.from({ length: count }).map((_, idx) => (
        <SkeletonCard key={idx} />
      ))}
    </div>
  );
}
