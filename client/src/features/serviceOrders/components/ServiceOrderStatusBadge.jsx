const ORDER_STATUS_MAP = {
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
  IN_PROGRESS: {
    label: 'In Progress',
    classes: 'border-primary bg-secondary text-on-secondary',
  },
  SUBMITTED: {
    label: 'Delivered (Review)',
    classes: 'border-outline-variant bg-secondary-container text-on-surface',
  },
  REVISION_REQUESTED: {
    label: 'Revision Requested',
    classes: 'border-primary/40 bg-secondary-container text-on-surface',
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

export function ServiceOrderStatusBadge({ status, className = '' }) {
  const meta = ORDER_STATUS_MAP[status] || ORDER_STATUS_MAP.REQUESTED;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.classes} ${className}`}
    >
      {meta.label}
    </span>
  );
}
