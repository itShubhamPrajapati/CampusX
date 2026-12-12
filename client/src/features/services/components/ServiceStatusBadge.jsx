const STATUS_BADGE_MAP = {
  DRAFT: {
    label: 'Draft',
    classes: 'border-outline-variant bg-secondary-container text-on-surface',
  },
  ACTIVE: {
    label: 'Active',
    classes: 'border-primary bg-primary text-on-primary',
  },
  PAUSED: {
    label: 'Paused',
    classes: 'border-outline-variant bg-surface text-on-surface',
  },
  ARCHIVED: {
    label: 'Archived',
    classes: 'border-outline bg-background text-secondary-text',
  },
};

export function ServiceStatusBadge({ status, className = '' }) {
  const meta = STATUS_BADGE_MAP[status] || STATUS_BADGE_MAP.DRAFT;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.classes} ${className}`}
    >
      {meta.label}
    </span>
  );
}
