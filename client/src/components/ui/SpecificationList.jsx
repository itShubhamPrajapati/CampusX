export function SpecificationList({ rows = [] }) {
  const visibleRows = (rows || []).filter(
    (row) => row && row.label && row.value !== null && row.value !== undefined && String(row.value).trim() !== ''
  );

  if (visibleRows.length === 0) return null;

  return (
    <dl className="divide-y divide-outline rounded-xl border border-outline bg-background">
      {visibleRows.map((row) => (
        <div
          key={row.label}
          className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3.5 py-2.5 text-xs sm:text-sm"
        >
          <dt className="font-medium text-secondary-text">{row.label}</dt>
          <dd
            className={[
              'text-right font-semibold text-on-surface',
              row.tabular ? 'tabular-nums' : '',
            ].join(' ')}
          >
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
