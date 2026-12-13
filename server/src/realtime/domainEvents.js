import crypto from 'node:crypto';
import { emitToUser } from './socketEmitter.js';

function toIdString(val) {
  if (!val) return '';
  if (typeof val === 'object' && val._id) return val._id.toString();
  if (typeof val === 'object' && val.id) return String(val.id);
  return String(val);
}

function collectBookingRecipients(booking, extraRecipientIds = []) {
  const set = new Set();
  const ownerId = toIdString(booking?.ownerId);
  const renterId = toIdString(booking?.renterId);
  if (ownerId) set.add(ownerId);
  if (renterId) set.add(renterId);
  for (const id of extraRecipientIds) {
    const str = toIdString(id);
    if (str) set.add(str);
  }
  return Array.from(set);
}

/**
 * Emits sanitized booking/handover/deposit/dispute updates strictly to authorized participants.
 * Never includes plaintext QR tokens, manual codes, hashes, or private student PII.
 */
export function emitBookingDomainEvents({
  booking,
  action,
  handover = null,
  depositHold = null,
  dispute = null,
  payment = null,
  extraRecipientIds = [],
}) {
  if (!booking) return;

  const bookingId = toIdString(booking._id || booking.id);
  const itemId = toIdString(booking.itemId);
  const collegeId = toIdString(booking.collegeId);
  const recipients = collectBookingRecipients(booking, extraRecipientIds);
  if (!bookingId || recipients.length === 0) return;

  const occurredAt = new Date().toISOString();

  const bookingPayload = {
    eventId: crypto.randomUUID(),
    bookingId,
    itemId: itemId || null,
    collegeId: collegeId || null,
    status: booking.status,
    action,
    occurredAt,
  };

  for (const recipientId of recipients) {
    emitToUser(recipientId, 'booking:updated', bookingPayload);
  }

  if (handover) {
    const handoverPayload = {
      eventId: crypto.randomUUID(),
      bookingId,
      collegeId: collegeId || null,
      bookingStatus: booking.status,
      action,
      type: handover.type || null,
      tokenStatus: handover.status || null,
      method: handover.method || null,
      expiresAt: handover.expiresAt || null,
      manualCodeExpiresAt: handover.manualCodeExpiresAt || null,
      occurredAt,
    };
    for (const recipientId of recipients) {
      emitToUser(recipientId, 'handover:updated', handoverPayload);
    }
  }

  if (depositHold) {
    const depositHoldId = toIdString(depositHold._id || depositHold.id);
    const depositPayload = {
      eventId: crypto.randomUUID(),
      bookingId,
      depositHoldId: depositHoldId || null,
      collegeId: collegeId || null,
      status: depositHold.status,
      action,
      occurredAt,
    };
    for (const recipientId of recipients) {
      emitToUser(recipientId, 'deposit:updated', depositPayload);
    }
  }

  if (dispute) {
    const disputeId = toIdString(dispute._id || dispute.id);
    const disputePayload = {
      eventId: crypto.randomUUID(),
      disputeId: disputeId || null,
      bookingId,
      collegeId: collegeId || null,
      status: dispute.status,
      resolution: dispute.resolution || null,
      action,
      occurredAt,
    };
    for (const recipientId of recipients) {
      emitToUser(recipientId, 'dispute:updated', disputePayload);
    }
  }

  if (payment) {
    const paymentId = toIdString(payment._id || payment.id);
    const paymentPayload = {
      eventId: crypto.randomUUID(),
      paymentId: paymentId || null,
      bookingId,
      status: payment.status,
      action,
      occurredAt,
    };
    for (const recipientId of recipients) {
      emitToUser(recipientId, 'payment:updated', paymentPayload);
    }
  }
}
