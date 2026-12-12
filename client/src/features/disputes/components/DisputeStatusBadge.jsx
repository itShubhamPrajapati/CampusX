const DISPUTE_BADGE_MAP = {
  OPEN: {
    label: 'Open',
    classes: 'border-primary bg-primary text-on-primary',
  },
  UNDER_REVIEW: {
    label: 'Under Admin Review',
    classes: 'border-outline-variant bg-secondary-container text-on-surface',
  },
  RESOLVED: {
    label: 'Resolved',
    classes: 'border-outline-variant bg-surface text-on-surface',
  },
  CLOSED: {
    label: 'Closed',
    classes: 'border-outline bg-background text-secondary-text',
  },
};

export function DisputeStatusBadge({ status, className = '' }) {
  const meta = DISPUTE_BADGE_MAP[status] || DISPUTE_BADGE_MAP.OPEN;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.classes} ${className}`}
    >
      {meta.label}
    </span>
  );
}
