const DEPOSIT_BADGE_MAP = {
  NOT_REQUIRED: {
    label: 'No Deposit Required',
    classes: 'border-outline bg-background text-secondary-text',
  },
  HELD: {
    label: 'Held in Ledger',
    classes: 'border-outline-variant bg-surface text-on-surface',
  },
  WITHHELD_PENDING_REVIEW: {
    label: 'Withheld (Dispute Review)',
    classes: 'border-primary bg-secondary-container text-on-surface',
  },
  PARTIALLY_REFUNDED: {
    label: 'Partially Refunded',
    classes: 'border-outline-variant bg-secondary-container text-on-surface',
  },
  REFUNDED: {
    label: 'Refunded to Renter',
    classes: 'border-primary bg-primary text-on-primary',
  },
  FORFEITED: {
    label: 'Forfeited to Owner',
    classes: 'border-primary bg-secondary text-on-secondary',
  },
};

export function DepositStatusBadge({ status, className = '' }) {
  const meta = DEPOSIT_BADGE_MAP[status] || DEPOSIT_BADGE_MAP.HELD;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.classes} ${className}`}
    >
      {meta.label}
    </span>
  );
}
