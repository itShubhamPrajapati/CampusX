export function ServiceCategoryCard({ category, isSelected = false, onSelect }) {
  const Icon = category.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(category.key)}
      aria-pressed={isSelected}
      className={[
        'group flex min-h-[82px] min-w-0 items-center gap-3 rounded-xl border p-3.5 text-left transition-all duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        isSelected
          ? 'border-primary bg-primary text-on-primary shadow-card'
          : 'border-outline bg-surface hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-card',
      ].join(' ')}
    >
      <div
        className={[
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors',
          isSelected
            ? 'border-white/25 bg-white/10 text-white'
            : 'border-outline bg-background text-primary group-hover:border-primary group-hover:bg-primary group-hover:text-on-primary',
        ].join(' ')}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className={`text-xs font-bold leading-snug ${isSelected ? 'text-white' : 'text-on-surface'}`}>
          {category.shortLabel}
        </p>
        <p
          className={`mt-0.5 text-[11px] leading-snug ${
            isSelected ? 'text-white/75' : 'text-secondary-text'
          }`}
        >
          {category.description}
        </p>
      </div>
    </button>
  );
}
