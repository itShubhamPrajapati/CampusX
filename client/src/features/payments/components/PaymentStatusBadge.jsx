const PAYMENT_BADGE_MAP = {
  CREATED: {
    label: 'Order Created',
    classes: 'border-outline bg-background text-on-surface',
  },
  INITIATED: {
    label: 'Initiated (Demo)',
    classes: 'border-outline-variant bg-background text-on-surface',
  },
  PENDING: {
    label: 'Pending Checkout',
    classes: 'border-outline-variant bg-secondary-container text-on-surface',
  },
  AUTHORIZED: {
    label: 'Authorized (Awaiting Capture)',
    classes: 'border-primary/40 bg-secondary-container text-on-surface',
  },
  SUCCEEDED: {
    label: 'Captured / Succeeded',
    classes: 'border-primary bg-primary text-on-primary',
  },
  FAILED: {
    label: 'Failed',
    classes: 'border-primary bg-secondary text-on-secondary',
  },
  CANCELLED: {
    label: 'Cancelled',
    classes: 'border-outline bg-background text-secondary-text',
  },
  EXPIRED: {
    label: 'Expired',
    classes: 'border-outline bg-background text-secondary-text',
  },
  REFUND_PENDING: {
    label: 'Refund Pending',
    classes: 'border-outline-variant bg-secondary-container text-on-surface',
  },
  PARTIALLY_REFUNDED: {
    label: 'Partially Refunded',
    classes: 'border-outline-variant bg-surface text-on-surface',
  },
  REFUNDED: {
    label: 'Refunded',
    classes: 'border-outline bg-background text-on-surface',
  },
};

export function PaymentStatusBadge({ status, className = '' }) {
  const meta = PAYMENT_BADGE_MAP[status] || PAYMENT_BADGE_MAP.INITIATED;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.classes} ${className}`}
    >
      {meta.label}
    </span>
  );
}
