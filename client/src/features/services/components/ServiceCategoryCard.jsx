export function ServiceCategoryCard({ category, isSelected = false, onSelect }) {
  const Icon = category.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(category.key)}
      className={[
        'group flex flex-col items-start rounded-2xl border p-4 text-left transition-all',
        isSelected
          ? 'border-brand-600 bg-brand-50/70 shadow-sm'
          : 'border-neutral-200 bg-white hover:border-brand-300 hover:bg-neutral-50',
      ].join(' ')}
    >
      <div
        className={[
          'flex h-9 w-9 items-center justify-center rounded-xl transition-colors',
          isSelected
            ? 'bg-brand-700 text-white'
            : 'bg-brand-50 text-brand-700 group-hover:bg-brand-100',
        ].join(' ')}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <p className="mt-2.5 text-xs font-bold text-neutral-900">{category.shortLabel}</p>
      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-neutral-500">
        {category.description}
      </p>
    </button>
  );
}
