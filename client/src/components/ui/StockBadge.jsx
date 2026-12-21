function getStockLabel(availableQuantity, lowThreshold = 5) {
  const qty = Number.isInteger(availableQuantity) ? availableQuantity : 0;
  if (qty <= 0) return { label: 'Out of Stock', tone: 'out' };
  if (qty <= lowThreshold) return { label: `Only ${qty} left`, tone: 'low' };
  return { label: 'In Stock', tone: 'in' };
}

export function StockBadge({ availableQuantity, lowThreshold = 5, className = '' }) {
  const { label, tone } = getStockLabel(availableQuantity, lowThreshold);
  const styleMap = {
    out: 'border-outline bg-surface-container text-secondary-text line-through',
    low: 'border-primary/40 bg-secondary-container text-on-surface',
    in: 'border-outline bg-surface-container-low text-on-surface',
  };

  return (
    <span
      className={[
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        styleMap[tone],
        className,
      ].join(' ')}
    >
      {label}
    </span>
  );
}
