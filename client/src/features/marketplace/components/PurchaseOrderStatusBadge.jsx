const ORDER_STATUS_META = {
  PENDING_PAYMENT: {
    label: 'Awaiting Payment',
    className: 'border-outline bg-surface-container-low text-on-surface',
  },
  CONFIRMED: {
    label: 'Confirmed',
    className: 'border-primary bg-primary text-on-primary',
  },
  PREPARING: {
    label: 'Preparing',
    className: 'border-primary/60 bg-surface-container text-on-surface',
  },
  READY_FOR_PICKUP: {
    label: 'Ready for Pickup',
    className: 'border-primary bg-primary text-on-primary',
  },
  COMPLETED: {
    label: 'Completed',
    className: 'border-primary bg-primary text-on-primary',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'border-outline bg-background text-secondary-text line-through',
  },
  REFUND_PENDING: {
    label: 'Refund Pending',
    className: 'border-outline bg-surface-container text-on-surface',
  },
  REFUNDED: {
    label: 'Refunded',
    className: 'border-outline bg-background text-secondary-text',
  },
  DISPUTED: {
    label: 'Disputed',
    className: 'border-primary bg-surface-container text-on-surface',
  },
};

const MODERATION_STATUS_META = {
  DRAFT: { label: 'Draft', className: 'border-outline bg-background text-secondary-text' },
  PENDING_APPROVAL: {
    label: 'Pending Approval',
    className: 'border-outline bg-surface-container-low text-on-surface',
  },
  APPROVED: { label: 'Approved', className: 'border-primary bg-primary text-on-primary' },
  REJECTED: { label: 'Rejected', className: 'border-outline bg-background text-secondary-text' },
  SUSPENDED: { label: 'Suspended', className: 'border-outline bg-background text-secondary-text' },
};

export function PurchaseOrderStatusBadge({ status }) {
  const meta = ORDER_STATUS_META[status] || {
    label: status || 'Unknown',
    className: 'border-outline bg-surface text-on-surface',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

export function ModerationStatusBadge({ status }) {
  const meta = MODERATION_STATUS_META[status] || {
    label: status || 'Unknown',
    className: 'border-outline bg-surface text-on-surface',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}
