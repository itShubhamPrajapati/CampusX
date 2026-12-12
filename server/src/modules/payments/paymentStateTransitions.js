import { Booking } from '../../models/Booking.js';
import { OPEN_PAYMENT_STATUSES, Payment } from '../../models/Payment.js';
import { ServiceOrder } from '../../models/ServiceOrder.js';
import { ApiError } from '../../utils/ApiError.js';
import { localDateToUtcMidnight, utcDateToLocalDateString } from '../../utils/dateHelpers.js';
import { createDepositHoldWithLedger } from '../deposits/deposit.service.js';
import { createNotification } from '../notifications/notification.service.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';

export function computeExpectedServiceDeliveryAt(now, deliveryDays, timeZone) {
  const todayLocal = utcDateToLocalDateString(now, timeZone);
  const [y, m, d] = todayLocal.split('-').map(Number);
  const endPlusOne = new Date(Date.UTC(y, m - 1, d + deliveryDays + 1)).toISOString().slice(0, 10);
  return new Date(localDateToUtcMidnight(endPlusOne, timeZone).getTime() - 1);
}

/**
 * Atomically transitions an open booking payment -> SUCCEEDED,
 * confirms Booking -> CONFIRMED, cancels competing open payment attempts,
 * creates DepositHold + DepositLedgerEntry, and queues notifications.
 */
export async function confirmBookingPaymentInTx({
  session,
  payment,
  booking,
  actorId = null,
  actorRole = 'STUDENT',
  providerPaymentId,
  providerStatus = '',
  paymentMethod = payment.paymentMethod,
  receiptNumber = '',
  checkoutSignatureVerified = false,
  reasonText,
  now = new Date(),
}) {
  const updatedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $in: OPEN_PAYMENT_STATUSES } },
    {
      $set: {
        status: 'SUCCEEDED',
        providerPaymentId: providerPaymentId || payment.providerPaymentId,
        providerStatus: providerStatus || payment.providerStatus || 'captured',
        paymentMethod: paymentMethod || payment.paymentMethod,
        checkoutSignatureVerified:
          Boolean(checkoutSignatureVerified) || Boolean(payment.checkoutSignatureVerified),
        receiptNumber: receiptNumber || payment.receiptNumber || payment.orderReceipt || '',
        capturedAt: payment.capturedAt || now,
        completedAt: now,
        failureCode: '',
        failureDescription: '',
        failureReason: '',
      },
    },
    { new: true, session }
  );

  if (!updatedPayment) {
    throw new ApiError(
      409,
      'Payment changed concurrently during confirmation.',
      'PAYMENT_CONCURRENT_MODIFICATION'
    );
  }

  const confirmedBooking = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      status: { $in: ['ACCEPTED', 'PAYMENT_PENDING'] },
      holdExpiresAt: { $gt: now },
    },
    {
      $set: {
        status: 'CONFIRMED',
        confirmedAt: now,
        holdExpiresAt: null,
      },
      $push: {
        statusHistory: {
          fromStatus: booking.status,
          toStatus: 'CONFIRMED',
          actorId,
          reason: reasonText,
          changedAt: now,
        },
      },
    },
    { new: true, session }
  );

  if (!confirmedBooking) {
    throw new ApiError(
      409,
      'Booking could not be confirmed due to concurrent state or expiry change.',
      'BOOKING_CONFIRMATION_CONFLICT'
    );
  }

  await Payment.updateMany(
    {
      bookingId: booking._id,
      _id: { $ne: payment._id },
      status: { $in: OPEN_PAYMENT_STATUSES },
    },
    { $set: { status: 'CANCELLED', cancelledAt: now } },
    { session }
  );

  const depositHold = await createDepositHoldWithLedger({
    booking: confirmedBooking,
    payment: updatedPayment,
    actorUser: { id: actorId || confirmedBooking.renterId, role: actorRole },
    session,
    now,
  });

  const isRazorpay = updatedPayment.provider === 'RAZORPAY';
  const modeLabel = isRazorpay ? 'Razorpay Test Mode' : 'Simulated';

  const [renterPaidNotif, ownerPaidNotif] = await Promise.all([
    createNotification({
      recipientId: confirmedBooking.renterId,
      collegeId: confirmedBooking.collegeId,
      actorId: confirmedBooking.renterId,
      type: NOTIFICATION_TYPE.RENTAL_PAYMENT_CONFIRMED,
      title: 'Rental payment confirmed',
      message: `${modeLabel} payment and virtual security deposit hold confirmed. Coordinate pickup with the owner.`,
      entityType: 'BOOKING',
      entityId: confirmedBooking._id,
      idempotencyKey: `rental_payment_confirmed:${confirmedBooking._id.toString()}:${confirmedBooking.renterId.toString()}`,
      session,
    }),
    createNotification({
      recipientId: confirmedBooking.ownerId,
      collegeId: confirmedBooking.collegeId,
      actorId: confirmedBooking.renterId,
      type: NOTIFICATION_TYPE.RENTAL_PAYMENT_CONFIRMED,
      title: 'Rental payment confirmed',
      message: `The renter completed ${modeLabel.toLowerCase()} payment for your rental booking. Generate a pickup QR code when ready.`,
      entityType: 'BOOKING',
      entityId: confirmedBooking._id,
      idempotencyKey: `rental_payment_confirmed:${confirmedBooking._id.toString()}:${confirmedBooking.ownerId.toString()}`,
      session,
    }),
  ]);

  return {
    targetType: 'BOOKING',
    payment: updatedPayment,
    booking: confirmedBooking,
    depositHold,
    idempotent: false,
    notifications: [
      ...(renterPaidNotif.created ? [renterPaidNotif.notification] : []),
      ...(ownerPaidNotif.created ? [ownerPaidNotif.notification] : []),
    ],
  };
}

/**
 * Atomically transitions an open service-order payment -> SUCCEEDED,
 * moves ServiceOrder -> IN_PROGRESS, cancels competing open payment attempts,
 * and queues provider notification.
 */
export async function confirmServiceOrderPaymentInTx({
  session,
  payment,
  serviceOrder,
  actorId = null,
  providerPaymentId,
  providerStatus = '',
  paymentMethod = payment.paymentMethod,
  receiptNumber = '',
  checkoutSignatureVerified = false,
  reasonText,
  now = new Date(),
}) {
  const updatedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $in: OPEN_PAYMENT_STATUSES } },
    {
      $set: {
        status: 'SUCCEEDED',
        providerPaymentId: providerPaymentId || payment.providerPaymentId,
        providerStatus: providerStatus || payment.providerStatus || 'captured',
        paymentMethod: paymentMethod || payment.paymentMethod,
        checkoutSignatureVerified:
          Boolean(checkoutSignatureVerified) || Boolean(payment.checkoutSignatureVerified),
        receiptNumber: receiptNumber || payment.receiptNumber || payment.orderReceipt || '',
        capturedAt: payment.capturedAt || now,
        completedAt: now,
        failureCode: '',
        failureDescription: '',
        failureReason: '',
      },
    },
    { new: true, session }
  );

  if (!updatedPayment) {
    throw new ApiError(
      409,
      'Payment changed concurrently during confirmation.',
      'PAYMENT_CONCURRENT_MODIFICATION'
    );
  }

  const expectedDeliveryAt = computeExpectedServiceDeliveryAt(
    now,
    serviceOrder.deliveryDaysSnapshot,
    serviceOrder.timeZone
  );

  const updatedOrder = await ServiceOrder.findOneAndUpdate(
    {
      _id: serviceOrder._id,
      status: { $in: ['ACCEPTED', 'PAYMENT_PENDING'] },
      holdExpiresAt: { $gt: now },
    },
    {
      $set: {
        status: 'IN_PROGRESS',
        paidAt: now,
        startedAt: now,
        expectedDeliveryAt,
        holdExpiresAt: null,
      },
      $push: {
        statusHistory: {
          fromStatus: serviceOrder.status,
          toStatus: 'IN_PROGRESS',
          actorId,
          reason: reasonText,
          changedAt: now,
        },
      },
    },
    { new: true, session }
  );

  if (!updatedOrder) {
    throw new ApiError(
      409,
      'Service order could not transition to IN_PROGRESS due to concurrent update or expiry.',
      'SERVICE_ORDER_CONFIRMATION_CONFLICT'
    );
  }

  await Payment.updateMany(
    {
      serviceOrderId: serviceOrder._id,
      _id: { $ne: payment._id },
      status: { $in: OPEN_PAYMENT_STATUSES },
    },
    { $set: { status: 'CANCELLED', cancelledAt: now } },
    { session }
  );

  const isRazorpay = updatedPayment.provider === 'RAZORPAY';
  const modeLabel = isRazorpay ? 'Razorpay Test Mode' : 'Simulated';

  const servicePaidNotif = await createNotification({
    recipientId: updatedOrder.providerId,
    collegeId: updatedOrder.collegeId,
    actorId: updatedOrder.buyerId,
    type: NOTIFICATION_TYPE.SERVICE_PAYMENT_CONFIRMED,
    title: 'Service order payment confirmed',
    message: `${modeLabel} payment confirmed for "${updatedOrder.serviceTitleSnapshot}" (${updatedOrder.orderNumber}). Work is now IN_PROGRESS.`,
    entityType: 'SERVICE_ORDER',
    entityId: updatedOrder._id,
    idempotencyKey: `service_payment_confirmed:${updatedOrder._id.toString()}`,
    session,
  });

  return {
    targetType: 'SERVICE_ORDER',
    payment: updatedPayment,
    serviceOrder: updatedOrder,
    idempotent: false,
    notifications: servicePaidNotif.created ? [servicePaidNotif.notification] : [],
  };
}

export async function failBookingPaymentInTx({
  session,
  payment,
  booking,
  actorId = null,
  providerPaymentId = null,
  providerStatus = 'failed',
  failureCode = '',
  failureDescription = '',
  failureReason = '',
  reasonText = '',
  now = new Date(),
}) {
  const failedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $in: OPEN_PAYMENT_STATUSES } },
    {
      $set: {
        status: 'FAILED',
        ...(providerPaymentId ? { providerPaymentId } : {}),
        providerStatus,
        failureCode,
        failureDescription,
        failureReason: failureReason || failureDescription || 'Payment failed.',
        failedAt: now,
      },
    },
    { new: true, session }
  );

  const revertedBooking = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      status: 'PAYMENT_PENDING',
      holdExpiresAt: { $gt: now },
    },
    {
      $set: { status: 'ACCEPTED' },
      $push: {
        statusHistory: {
          fromStatus: 'PAYMENT_PENDING',
          toStatus: 'ACCEPTED',
          actorId,
          reason:
            reasonText ||
            `Payment failed (${failureReason || failureDescription}); hold remains open for retry`,
          changedAt: now,
        },
      },
    },
    { new: true, session }
  );

  return {
    targetType: 'BOOKING',
    payment: failedPayment || payment,
    booking: revertedBooking || booking,
    depositHold: null,
    idempotent: false,
  };
}

export async function failServiceOrderPaymentInTx({
  session,
  payment,
  serviceOrder,
  actorId = null,
  providerPaymentId = null,
  providerStatus = 'failed',
  failureCode = '',
  failureDescription = '',
  failureReason = '',
  reasonText = '',
  now = new Date(),
}) {
  const failedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $in: OPEN_PAYMENT_STATUSES } },
    {
      $set: {
        status: 'FAILED',
        ...(providerPaymentId ? { providerPaymentId } : {}),
        providerStatus,
        failureCode,
        failureDescription,
        failureReason: failureReason || failureDescription || 'Service payment failed.',
        failedAt: now,
      },
    },
    { new: true, session }
  );

  const revertedOrder = await ServiceOrder.findOneAndUpdate(
    {
      _id: serviceOrder._id,
      status: 'PAYMENT_PENDING',
      holdExpiresAt: { $gt: now },
    },
    {
      $set: { status: 'ACCEPTED' },
      $push: {
        statusHistory: {
          fromStatus: 'PAYMENT_PENDING',
          toStatus: 'ACCEPTED',
          actorId,
          reason:
            reasonText ||
            `Service payment failed (${failureReason || failureDescription}); hold remains open for retry`,
          changedAt: now,
        },
      },
    },
    { new: true, session }
  );

  return {
    targetType: 'SERVICE_ORDER',
    payment: failedPayment || payment,
    serviceOrder: revertedOrder || serviceOrder,
    idempotent: false,
  };
}
