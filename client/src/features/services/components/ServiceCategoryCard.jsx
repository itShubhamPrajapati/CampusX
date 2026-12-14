export function ServiceCategoryCard({ category, isSelected = false, onSelect }) {
  const Icon = category.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(category.key)}
      aria-pressed={isSelected}
      className={[
        'group flex min-h-[104px] min-w-0 flex-col items-start rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        isSelected
          ? 'border-primary bg-primary-container shadow-card'
          : 'border-outline bg-surface hover:border-outline-variant hover:bg-background',
      ].join(' ')}
    >
      <div
        className={[
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-outline transition-colors',
          isSelected
            ? 'border-primary bg-primary text-on-primary'
            : 'bg-primary-container text-primary group-hover:bg-primary group-hover:text-on-primary',
        ].join(' ')}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <p className="mt-2.5 text-xs font-bold text-on-surface">{category.shortLabel}</p>
      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-secondary-text">
        {category.description}
      </p>
    </button>
  );
}
