export function buildPurchaseTimeline(order) {
  const status = order?.orderStatus || 'PENDING_PAYMENT';
  const paid =
    order?.paymentStatus === 'PAID' ||
    order?.paymentStatus === 'PARTIALLY_REFUNDED' ||
    order?.paymentStatus === 'REFUNDED';
  if (['CANCELLED', 'REFUNDED', 'REFUND_PENDING'].includes(status)) {
    return {
      terminalMessage: `Order status is ${status.replace(/_/g, ' ')}. Check payment and cancellation notes below.`,
      nextStepText:
        status === 'REFUND_PENDING'
          ? 'Monitor your payment status until the Test Mode refund settles.'
          : 'No further pickup action is required.',
      steps: [],
    };
  }
  const stageOrder = ['PENDING_PAYMENT', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED'];
  const currentIdx = Math.max(0, stageOrder.indexOf(status));
  const labels = [
    { key: 'placed', label: 'Order Placed', detail: order?.orderNumber || '' },
    { key: 'paid', label: 'Payment Confirmed', detail: paid ? 'Recorded (Test Mode)' : 'Awaiting checkout' },
    { key: 'preparing', label: 'Order Preparing', detail: 'Seller preparing item' },
    { key: 'ready', label: 'Ready for Pickup', detail: order?.pickupDetails?.location || 'Campus point' },
    { key: 'completed', label: 'Completed', detail: 'Pickup confirmed' },
  ];
  const nextMap = {
    PENDING_PAYMENT: 'Complete Test Mode checkout before the inventory reservation expires.',
    CONFIRMED: 'Seller will prepare your item for campus pickup.',
    PREPARING: 'Watch notifications for pickup readiness at the campus point.',
    READY_FOR_PICKUP: 'Meet at the pickup location to collect the item and confirm completion.',
    COMPLETED: 'Order complete. You can download your summary PDF or leave a review.',
    DISPUTED: 'Order is under moderation review. Check Disputes for updates.',
  };
  return {
    steps: labels.map((item, idx) => ({
      ...item,
      state:
        status === 'COMPLETED'
          ? 'done'
          : idx < currentIdx
            ? 'done'
            : idx === currentIdx
              ? 'current'
              : 'upcoming',
    })),
    nextStepText: nextMap[status] || 'Monitor order status updates here.',
  };
}

export function buildRentalTimeline(booking, depositStatus) {
  const status = booking?.status || 'REQUESTED';
  if (['REJECTED', 'CANCELLED', 'EXPIRED'].includes(status)) {
    return {
      terminalMessage: `Booking ended with status ${status.replace(/_/g, ' ')}.`,
      nextStepText: 'Explore similar rentals in the CampusX catalog.',
      secondaryBadge: depositStatus ? `Deposit: ${depositStatus}` : null,
      steps: [],
    };
  }
  const activeStageMap = {
    REQUESTED: 0,
    ACCEPTED: 1,
    PAYMENT_PENDING: 2,
    CONFIRMED: 3,
    ACTIVE: 4,
    RETURN_REQUESTED: 5,
    DISPUTED: 5,
    COMPLETED: 6,
  };
  const currentIdx = activeStageMap[status] ?? 0;
  const defs = [
    { key: 'req', label: 'Request Submitted' },
    { key: 'acc', label: 'Owner Accepted' },
    { key: 'pay', label: 'Payment Confirmed' },
    { key: 'ready', label: 'Ready for Pickup' },
    { key: 'active', label: 'Picked Up' },
    { key: 'due', label: 'Return Due', detail: booking?.endDate || '' },
    { key: 'done', label: 'Return Completed' },
  ];
  const nextMap = {
    REQUESTED: 'Wait for the owner or Official College Store to accept your request.',
    ACCEPTED: 'Complete Test Mode checkout to confirm your dates.',
    PAYMENT_PENDING: 'Finish checkout before the hold timer expires.',
    CONFIRMED: 'Open the QR Handover screen at pickup to complete verification.',
    ACTIVE: `Return the item before ${booking?.endDate || 'the return date'} using the return QR / code.`,
    RETURN_REQUESTED: 'Complete return verification with the owner on the Handover screen.',
    DISPUTED: 'Dispute is open. Check Dispute Details for resolution updates.',
    COMPLETED: 'Rental complete. Download your booking PDF or leave a review.',
  };
  return {
    secondaryBadge: depositStatus
      ? `Deposit: ${depositStatus.replace(/_/g, ' ')}`
      : 'Deposit: Pending',
    steps: defs.map((item, idx) => ({
      ...item,
      state:
        status === 'COMPLETED'
          ? 'done'
          : idx < currentIdx
            ? 'done'
            : idx === currentIdx
              ? 'current'
              : 'upcoming',
    })),
    nextStepText: nextMap[status] || 'Check booking details for next actions.',
  };
}

export function buildServiceOrderTimeline(order) {
  const status = order?.status || 'REQUESTED';
  if (['REJECTED', 'CANCELLED', 'EXPIRED'].includes(status)) {
    return {
      terminalMessage: `Service order ended with status ${status.replace(/_/g, ' ')}.`,
      nextStepText: 'Browse CampusX Skills for other available providers.',
      steps: [],
    };
  }
  const stageMap = {
    REQUESTED: 0,
    ACCEPTED: 1,
    PAYMENT_PENDING: 2,
    IN_PROGRESS: 3,
    SUBMITTED: 4,
    REVISION_REQUESTED: 5,
    COMPLETED: 6,
  };
  const currentIdx = stageMap[status] ?? 0;
  const defs = [
    { key: 'req', label: 'Request Submitted' },
    { key: 'acc', label: 'Provider Accepted' },
    { key: 'pay', label: 'Payment Status' },
    { key: 'wip', label: 'Work in Progress' },
    { key: 'del', label: 'Deliverable Submitted' },
    {
      key: 'rev',
      label: 'Revisions',
      detail: `${order?.revisionCount ?? 0}/${order?.revisionsAllowedSnapshot ?? 0} used`,
    },
    { key: 'done', label: 'Completed' },
  ];
  const nextMap = {
    REQUESTED: 'Wait for the student provider to review and accept your request.',
    ACCEPTED: 'Complete Test Mode checkout to move work into progress.',
    PAYMENT_PENDING: 'Finish checkout to notify the provider to start.',
    IN_PROGRESS: 'Provider is working on your request. Use chat for scope clarifications.',
    SUBMITTED: 'Review private deliverables and either approve completion or request a revision.',
    REVISION_REQUESTED: 'Provider will submit an updated deliverable revision.',
    COMPLETED: 'Order completed. Download your summary PDF or leave a review.',
  };
  return {
    steps: defs.map((item, idx) => ({
      ...item,
      state:
        status === 'COMPLETED'
          ? 'done'
          : idx < currentIdx
            ? 'done'
            : idx === currentIdx
              ? 'current'
              : 'upcoming',
    })),
    nextStepText: nextMap[status] || 'Follow updates in this service order view.',
  };
}
