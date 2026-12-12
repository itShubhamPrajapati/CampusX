const STATUS_BADGE_MAP = {
  REQUESTED: {
    label: 'Requested',
    classes: 'border-outline-variant bg-secondary-container text-on-surface',
  },
  ACCEPTED: {
    label: 'Accepted',
    classes: 'border-outline-variant bg-surface text-on-surface',
  },
  PAYMENT_PENDING: {
    label: 'Payment Pending',
    classes: 'border-outline-variant bg-secondary-container text-on-surface',
  },
  CONFIRMED: {
    label: 'Confirmed',
    classes: 'border-primary bg-primary text-on-primary',
  },
  ACTIVE: {
    label: 'Active Rental',
    classes: 'border-primary bg-secondary text-on-secondary',
  },
  RETURN_REQUESTED: {
    label: 'Return Pending',
    classes: 'border-outline-variant bg-secondary-container text-on-surface',
  },
  DISPUTED: {
    label: 'Disputed',
    classes: 'border-primary bg-primary text-on-primary',
  },
  COMPLETED: {
    label: 'Completed',
    classes: 'border-primary bg-primary text-on-primary',
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'border-outline-variant bg-secondary-container text-on-surface',
  },
  CANCELLED: {
    label: 'Cancelled',
    classes: 'border-outline bg-background text-secondary-text',
  },
  EXPIRED: {
    label: 'Expired',
    classes: 'border-outline bg-background text-secondary-text',
  },
};

export function BookingStatusBadge({ status, className = '' }) {
  const meta = STATUS_BADGE_MAP[status] || STATUS_BADGE_MAP.REQUESTED;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.classes} ${className}`}
    >
      {meta.label}
    </span>
  );
}
