import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { Booking, sanitizeBooking } from '../../models/Booking.js';
import { DepositHold, sanitizeDepositHold } from '../../models/DepositHold.js';
import { Payment, PAID_PAYMENT_STATUSES, sanitizePayment } from '../../models/Payment.js';
import { PurchaseOrder, sanitizePurchaseOrder } from '../../models/PurchaseOrder.js';
import { RentalItem } from '../../models/RentalItem.js';
import { ServiceOrder, sanitizeServiceOrder } from '../../models/ServiceOrder.js';
import { ApiError } from '../../utils/ApiError.js';
import { runInTransaction } from '../../utils/transaction.js';
import { emitNotificationEvent } from '../notifications/notification.service.js';
import { emitBookingDomainEvents } from '../../realtime/domainEvents.js';
import {
  confirmBookingPaymentInTx,
  confirmPurchasePaymentInTx,
  confirmServiceOrderPaymentInTx,
  failBookingPaymentInTx,
  failPurchasePaymentInTx,
  failServiceOrderPaymentInTx,
} from './paymentStateTransitions.js';
import {
  getPaymentProvider,
  resolveActivePaymentProviderName,
} from './providers/payment.provider.js';
import {
  initiateRazorpayBookingCheckout,
  initiateRazorpayPurchaseOrderCheckout,
  initiateRazorpayServiceOrderCheckout,
} from './razorpay.service.js';

const SAFE_BOOKING_POPULATE = 'status startDate endDate priceSnapshot itemId';
const SAFE_SERVICE_ORDER_POPULATE =
  'orderNumber status serviceTitleSnapshot serviceCategorySnapshot priceSnapshot deliveryDaysSnapshot expectedDeliveryAt serviceId';
const SAFE_PURCHASE_ORDER_POPULATE =
  'orderNumber orderStatus paymentStatus sellerType storeNameSnapshot subtotalPaise totalPaise items buyerId sellerId';
const SAFE_ITEM_POPULATE = 'title category pickupLocation images';
const SAFE_SERVICE_POPULATE = 'title category thumbnail galleryImages';
import { assertAdminCollegeScopeMatch } from '../admin/adminScope.js';
import { assertConsentNotWithdrawn } from '../privacy/consent.service.js';
import { DPDP_PURPOSE_KEYS } from '../privacy/privacy.config.js';

const SAFE_USER_POPULATE = 'fullName department academicYear';

function computeServiceOrderCheckoutFingerprint({
  serviceOrderId,
  buyerId,
  serviceAmountPaise,
  totalPayablePaise,
  paymentMethod,
}) {
  return crypto
    .createHash('sha256')
    .update(
      [
        'SERVICE_ORDER',
        String(serviceOrderId),
        String(buyerId),
        String(serviceAmountPaise),
        String(totalPayablePaise),
        String(paymentMethod),
      ].join('|')
    )
    .digest('hex');
}

function computeCheckoutFingerprint({
  bookingId,
  renterId,
  rentalAmountPaise,
  depositAmountPaise,
  totalPayablePaise,
  paymentMethod,
}) {
  return crypto
    .createHash('sha256')
    .update(
      [
        String(bookingId),
        String(renterId),
        String(rentalAmountPaise),
        String(depositAmountPaise),
        String(totalPayablePaise),
        String(paymentMethod),
      ].join('|')
    )
    .digest('hex');
}

export async function initiateBookingCheckout({
  renterUser,
  bookingId,
  paymentMethod = 'MOCK_UPI',
  idempotencyKey = null,
}) {
  await assertConsentNotWithdrawn(
    renterUser.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transaction consent is currently withdrawn. Re-enable it in Privacy Center before initiating payment.'
  );

  const activeProviderName = resolveActivePaymentProviderName();
  if (activeProviderName === 'RAZORPAY') {
    return initiateRazorpayBookingCheckout({ renterUser, bookingId, idempotencyKey });
  }

  const effectiveMethod = paymentMethod || 'MOCK_UPI';
  const cleanIdempotencyKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 128)
      : null;

  const now = new Date();
  const provider = getPaymentProvider('MOCK');

  const txResult = await runInTransaction(async (session) => {
    const booking = await Booking.findById(bookingId).session(session);
    if (!booking) {
      throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    }

    if (booking.renterId.toString() !== renterUser.id) {
      throw new ApiError(
        403,
        'Only the renter who requested this booking can initiate checkout.',
        'NOT_BOOKING_RENTER'
      );
    }

    const rentalAmountPaise = booking.priceSnapshot?.rentalTotalPaise ?? 0;
    const depositAmountPaise = booking.priceSnapshot?.depositPaise ?? 0;
    const totalPayablePaise = booking.priceSnapshot?.estimatedTotalPaise ?? 0;

    const requestFingerprint = computeCheckoutFingerprint({
      bookingId: booking._id,
      renterId: renterUser.id,
      rentalAmountPaise,
      depositAmountPaise,
      totalPayablePaise,
      paymentMethod: effectiveMethod,
    });

    if (cleanIdempotencyKey) {
      const existingByKey = await Payment.findOne({
        renterId: renterUser.id,
        idempotencyKey: cleanIdempotencyKey,
      }).session(session);

      if (existingByKey) {
        if (existingByKey.requestFingerprint !== requestFingerprint) {
          throw new ApiError(
            409,
            'Idempotency-Key was already used for a different checkout request.',
            'IDEMPOTENCY_KEY_CONFLICT'
          );
        }
        return { payment: existingByKey, booking, idempotent: true };
      }
    }

    const existingSucceeded = await Payment.findOne({
      bookingId: booking._id,
      status: { $in: PAID_PAYMENT_STATUSES },
    }).session(session);

    if (existingSucceeded) {
      throw new ApiError(
        409,
        'Payment has already succeeded for this booking.',
        'PAYMENT_ALREADY_SUCCEEDED'
      );
    }

    if (!['ACCEPTED', 'PAYMENT_PENDING'].includes(booking.status)) {
      throw new ApiError(
        409,
        `Checkout cannot be initiated while booking status is ${booking.status}.`,
        'BOOKING_NOT_PAYABLE'
      );
    }

    if (!booking.holdExpiresAt || booking.holdExpiresAt <= now) {
      await Booking.updateOne(
        { _id: booking._id, status: booking.status },
        {
          $set: { status: 'EXPIRED' },
          $push: {
            statusHistory: {
              fromStatus: booking.status,
              toStatus: 'EXPIRED',
              actorId: renterUser.id,
              reason: 'Accepted booking hold expired prior to checkout initiation',
              changedAt: now,
            },
          },
        },
        { session }
      );
      await Payment.updateMany(
        { bookingId: booking._id, status: 'INITIATED' },
        { $set: { status: 'EXPIRED', expiredAt: now } },
        { session }
      );
      return { expired: true };
    }

  const providerInit = provider.initiateCheckout({ booking, paymentMethod: effectiveMethod });

    // Cancel any stale prior INITIATED payment attempts for this booking
    await Payment.updateMany(
      { bookingId: booking._id, status: 'INITIATED' },
      { $set: { status: 'CANCELLED', cancelledAt: now } },
      { session }
    );

    let updatedBooking = booking;
    if (booking.status === 'ACCEPTED') {
      updatedBooking = await Booking.findOneAndUpdate(
        {
          _id: booking._id,
          renterId: renterUser.id,
          status: 'ACCEPTED',
          holdExpiresAt: { $gt: now },
        },
        {
          $set: { status: 'PAYMENT_PENDING' },
          $push: {
            statusHistory: {
              fromStatus: 'ACCEPTED',
              toStatus: 'PAYMENT_PENDING',
              actorId: renterUser.id,
              reason: 'Renter initiated CampusX demo checkout',
              changedAt: now,
            },
          },
        },
        { new: true, session }
      );

      if (!updatedBooking) {
        throw new ApiError(
          409,
          'Booking state changed concurrently during checkout initiation.',
          'BOOKING_CONCURRENT_MODIFICATION'
        );
      }
    }

      const [payment] = await Payment.create(
      [
        {
          targetType: 'BOOKING',
          bookingId: updatedBooking._id,
          renterId: updatedBooking.renterId,
          ownerId: updatedBooking.ownerId,
          itemId: updatedBooking.itemId,
          collegeId: updatedBooking.collegeId,
          provider: providerInit.provider,
          providerEnvironment: 'MOCK',
          providerPaymentId: providerInit.providerPaymentId,
          orderReceipt: providerInit.orderReceipt || '',
          idempotencyKey: cleanIdempotencyKey,
          requestFingerprint,
          currency: 'INR',
          rentalAmountPaise,
          serviceAmountPaise: 0,
          depositAmountPaise,
          totalPayablePaise,
          status: 'INITIATED',
          paymentMethod: effectiveMethod,
          isDemoSimulation: true,
          initiatedAt: now,
          expiresAt: updatedBooking.holdExpiresAt,
        },
      ],
      { session }
    );

    return { payment, booking: updatedBooking, idempotent: false };
  });

  if (txResult?.expired) {
    throw new ApiError(
      409,
      'This booking hold has expired and can no longer be paid.',
      'BOOKING_HOLD_EXPIRED'
    );
  }

  return {
    payment: sanitizePayment(txResult.payment),
    booking: sanitizeBooking(txResult.booking),
    checkout: {
      provider: 'MOCK',
      mode: 'mock',
      isSimulated: true,
    },
    idempotent: Boolean(txResult.idempotent),
  };
}

export async function initiateServiceOrderCheckout({
  buyerUser,
  serviceOrderId,
  paymentMethod = 'MOCK_UPI',
  idempotencyKey = null,
}) {
  await assertConsentNotWithdrawn(
    buyerUser.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transaction consent is currently withdrawn. Re-enable it in Privacy Center before initiating payment.'
  );

  const activeProviderName = resolveActivePaymentProviderName();
  if (activeProviderName === 'RAZORPAY') {
    return initiateRazorpayServiceOrderCheckout({ buyerUser, serviceOrderId, idempotencyKey });
  }

  const effectiveMethod = paymentMethod || 'MOCK_UPI';
  const cleanIdempotencyKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 128)
      : null;

  const now = new Date();
  const provider = getPaymentProvider('MOCK');

  const txResult = await runInTransaction(async (session) => {
    const order = await ServiceOrder.findById(serviceOrderId).session(session);
    if (!order) {
      throw new ApiError(404, 'Service order not found.', 'SERVICE_ORDER_NOT_FOUND');
    }

    if (order.buyerId.toString() !== buyerUser.id) {
      throw new ApiError(
        403,
        'Only the buyer who placed this service order can initiate checkout.',
        'NOT_ORDER_BUYER'
      );
    }

    const serviceAmountPaise = order.priceSnapshot?.servicePricePaise ?? 0;
    const totalPayablePaise = order.priceSnapshot?.totalPaise ?? 0;

    const requestFingerprint = computeServiceOrderCheckoutFingerprint({
      serviceOrderId: order._id,
      buyerId: buyerUser.id,
      serviceAmountPaise,
      totalPayablePaise,
      paymentMethod: effectiveMethod,
    });

    if (cleanIdempotencyKey) {
      const existingByKey = await Payment.findOne({
        buyerId: buyerUser.id,
        idempotencyKey: cleanIdempotencyKey,
      }).session(session);

      if (existingByKey) {
        if (existingByKey.requestFingerprint !== requestFingerprint) {
          throw new ApiError(
            409,
            'Idempotency-Key was already used for a different checkout request.',
            'IDEMPOTENCY_KEY_CONFLICT'
          );
        }
        return { payment: existingByKey, serviceOrder: order, idempotent: true };
      }
    }

    const existingSucceeded = await Payment.findOne({
      serviceOrderId: order._id,
      status: { $in: PAID_PAYMENT_STATUSES },
    }).session(session);

    if (existingSucceeded) {
      throw new ApiError(
        409,
        'Payment has already succeeded for this service order.',
        'PAYMENT_ALREADY_SUCCEEDED'
      );
    }

    if (!['ACCEPTED', 'PAYMENT_PENDING'].includes(order.status)) {
      throw new ApiError(
        409,
        `Checkout cannot be initiated while service order status is ${order.status}.`,
        'SERVICE_ORDER_NOT_PAYABLE'
      );
    }

    if (!order.holdExpiresAt || order.holdExpiresAt <= now) {
      await ServiceOrder.updateOne(
        { _id: order._id, status: order.status },
        {
          $set: { status: 'EXPIRED' },
          $push: {
            statusHistory: {
              fromStatus: order.status,
              toStatus: 'EXPIRED',
              actorId: buyerUser.id,
              reason: 'Accepted service order hold expired prior to checkout',
              changedAt: now,
            },
          },
        },
        { session }
      );
      await Payment.updateMany(
        { serviceOrderId: order._id, status: 'INITIATED' },
        { $set: { status: 'EXPIRED', expiredAt: now } },
        { session }
      );
      return { expired: true };
    }

    const providerInit = provider.initiateCheckout({
      serviceOrder: order,
      paymentMethod: effectiveMethod,
    });

    await Payment.updateMany(
      { serviceOrderId: order._id, status: 'INITIATED' },
      { $set: { status: 'CANCELLED', cancelledAt: now } },
      { session }
    );

    let updatedOrder = order;
    if (order.status === 'ACCEPTED') {
      updatedOrder = await ServiceOrder.findOneAndUpdate(
        {
          _id: order._id,
          buyerId: buyerUser.id,
          status: 'ACCEPTED',
          holdExpiresAt: { $gt: now },
        },
        {
          $set: {
            status: 'PAYMENT_PENDING',
            paymentStartedAt: order.paymentStartedAt || now,
          },
          $push: {
            statusHistory: {
              fromStatus: 'ACCEPTED',
              toStatus: 'PAYMENT_PENDING',
              actorId: buyerUser.id,
              reason: 'Buyer initiated CampusX demo service checkout',
              changedAt: now,
            },
          },
        },
        { new: true, session }
      );

      if (!updatedOrder) {
        throw new ApiError(
          409,
          'Service order state changed concurrently during checkout initiation.',
          'SERVICE_ORDER_CONFLICT'
        );
      }
    }

    const [payment] = await Payment.create(
      [
        {
          targetType: 'SERVICE_ORDER',
          serviceOrderId: updatedOrder._id,
          buyerId: updatedOrder.buyerId,
          providerId: updatedOrder.providerId,
          serviceId: updatedOrder.serviceId,
          collegeId: updatedOrder.collegeId,
          provider: providerInit.provider,
          providerEnvironment: 'MOCK',
          providerPaymentId: providerInit.providerPaymentId,
          orderReceipt: providerInit.orderReceipt || '',
          idempotencyKey: cleanIdempotencyKey,
          requestFingerprint,
          currency: 'INR',
          rentalAmountPaise: 0,
          serviceAmountPaise,
          depositAmountPaise: 0,
          totalPayablePaise,
          status: 'INITIATED',
          paymentMethod: effectiveMethod,
          isDemoSimulation: true,
          initiatedAt: now,
          expiresAt: updatedOrder.holdExpiresAt,
        },
      ],
      { session }
    );

    return { payment, serviceOrder: updatedOrder, idempotent: false };
  });

  if (txResult?.expired) {
    throw new ApiError(
      409,
      'This service order payment hold has expired and can no longer be paid.',
      'SERVICE_ORDER_HOLD_EXPIRED'
    );
  }

  return {
    payment: sanitizePayment(txResult.payment),
    serviceOrder: sanitizeServiceOrder(txResult.serviceOrder),
    checkout: {
      provider: 'MOCK',
      mode: 'mock',
      isSimulated: true,
    },
    idempotent: Boolean(txResult.idempotent),
  };
}

function computePurchaseCheckoutFingerprint({
  purchaseOrderId,
  buyerId,
  purchaseAmountPaise,
  totalPayablePaise,
  paymentMethod,
}) {
  return crypto
    .createHash('sha256')
    .update(
      [
        'PURCHASE',
        String(purchaseOrderId),
        String(buyerId),
        String(purchaseAmountPaise),
        String(totalPayablePaise),
        String(paymentMethod),
      ].join('|')
    )
    .digest('hex');
}

export async function initiatePurchaseOrderCheckout({
  buyerUser,
  purchaseOrderId,
  paymentMethod = 'MOCK_UPI',
  idempotencyKey = null,
}) {
  await assertConsentNotWithdrawn(
    buyerUser.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transaction consent is currently withdrawn. Re-enable it in Privacy Center before initiating payment.'
  );

  const activeProviderName = resolveActivePaymentProviderName();
  if (activeProviderName === 'RAZORPAY') {
    return initiateRazorpayPurchaseOrderCheckout({ buyerUser, purchaseOrderId, idempotencyKey });
  }

  const effectiveMethod = paymentMethod || 'MOCK_UPI';
  const cleanIdempotencyKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 128)
      : null;

  const now = new Date();
  const provider = getPaymentProvider('MOCK');

  const txResult = await runInTransaction(async (session) => {
    const order = await PurchaseOrder.findById(purchaseOrderId).session(session);
    if (!order) {
      throw new ApiError(404, 'Purchase order not found.', 'PURCHASE_ORDER_NOT_FOUND');
    }

    if (order.buyerId.toString() !== buyerUser.id) {
      throw new ApiError(
        403,
        'Only the buyer who placed this purchase order can initiate payment.',
        'NOT_PURCHASE_BUYER'
      );
    }

    const purchaseAmountPaise = order.subtotalPaise ?? order.totalPaise ?? 0;
    const totalPayablePaise = order.totalPaise ?? 0;
    if (!Number.isSafeInteger(totalPayablePaise) || totalPayablePaise <= 0) {
      throw new ApiError(400, 'Purchase payable amount must be positive.', 'INVALID_PAYABLE_AMOUNT');
    }

    const requestFingerprint = computePurchaseCheckoutFingerprint({
      purchaseOrderId: order._id,
      buyerId: buyerUser.id,
      purchaseAmountPaise,
      totalPayablePaise,
      paymentMethod: effectiveMethod,
    });

    if (cleanIdempotencyKey) {
      const existingByKey = await Payment.findOne({
        buyerId: buyerUser.id,
        idempotencyKey: cleanIdempotencyKey,
      }).session(session);

      if (existingByKey) {
        if (existingByKey.requestFingerprint !== requestFingerprint) {
          throw new ApiError(
            409,
            'Idempotency-Key was already used for a different payment request.',
            'IDEMPOTENCY_KEY_CONFLICT'
          );
        }
        return { payment: existingByKey, purchaseOrder: order, idempotent: true };
      }
    }

    const existingPaid = await Payment.findOne({
      purchaseOrderId: order._id,
      status: { $in: PAID_PAYMENT_STATUSES },
    }).session(session);
    if (existingPaid) {
      throw new ApiError(
        409,
        'Payment has already succeeded for this purchase order.',
        'PAYMENT_ALREADY_SUCCEEDED'
      );
    }

    if (order.orderStatus !== 'PENDING_PAYMENT') {
      throw new ApiError(
        409,
        `Purchase checkout cannot be initiated while order status is ${order.orderStatus}.`,
        'PURCHASE_ORDER_NOT_PAYABLE'
      );
    }

    if (order.reservationExpiresAt && order.reservationExpiresAt <= now) {
      if (!order.inventoryReleased) {
        for (const item of order.items || []) {
          await RentalItem.updateOne(
            { _id: item.listingId, reservedQuantity: { $gte: item.quantity } },
            { $inc: { availableQuantity: item.quantity, reservedQuantity: -item.quantity } },
            { session }
          );
        }
      }
      await PurchaseOrder.updateOne(
        { _id: order._id, orderStatus: 'PENDING_PAYMENT' },
        {
          $set: {
            orderStatus: 'CANCELLED',
            paymentStatus: 'EXPIRED',
            cancellationStatus: 'CANCELLED',
            cancellationReason: 'Purchase reservation expired before mock checkout initiation',
            inventoryReleased: true,
            expiredAt: now,
            reservationExpiresAt: null,
          },
          $push: {
            statusHistory: {
              fromStatus: 'PENDING_PAYMENT',
              toStatus: 'CANCELLED',
              actorId: buyerUser.id,
              reason: 'Stock reservation expired cleanly before checkout',
              changedAt: now,
            },
          },
        },
        { session }
      );
      return { expired: true };
    }

    const existingInitiated = await Payment.findOne({
      purchaseOrderId: order._id,
      status: 'INITIATED',
      paymentMethod: effectiveMethod,
    }).session(session);

    if (existingInitiated) {
      return { payment: existingInitiated, purchaseOrder: order, idempotent: true };
    }

    const providerInit = provider.initiateCheckout({
      booking: order,
      amountPaise: totalPayablePaise,
      paymentMethod: effectiveMethod,
    });

    const [payment] = await Payment.create(
      [
        {
          targetType: 'PURCHASE',
          purchaseOrderId: order._id,
          buyerId: order.buyerId,
          ownerId: order.sellerId,
          itemId: order.items?.[0]?.listingId || null,
          sellerType: order.sellerType || 'STUDENT',
          collegeId: order.collegeId,
          provider: providerInit.provider,
          providerEnvironment: 'MOCK',
          providerPaymentId: providerInit.providerPaymentId,
          orderReceipt: providerInit.orderReceipt || '',
          idempotencyKey: cleanIdempotencyKey,
          requestFingerprint,
          currency: 'INR',
          rentalAmountPaise: 0,
          serviceAmountPaise: 0,
          purchaseAmountPaise,
          depositAmountPaise: 0,
          totalPayablePaise,
          status: 'INITIATED',
          paymentMethod: effectiveMethod,
          isDemoSimulation: true,
          initiatedAt: now,
          expiresAt: order.reservationExpiresAt || null,
        },
      ],
      { session }
    );

    return { payment, purchaseOrder: order, idempotent: false };
  });

  if (txResult?.expired) {
    throw new ApiError(
      409,
      'Your stock reservation window expired before payment checkout. Please place a new order.',
      'PURCHASE_RESERVATION_EXPIRED'
    );
  }

  return {
    payment: sanitizePayment(txResult.payment),
    purchaseOrder: sanitizePurchaseOrder(txResult.purchaseOrder),
    checkout: {
      provider: 'MOCK',
      mode: 'mock',
      isSimulated: true,
    },
    idempotent: Boolean(txResult.idempotent),
  };
}

async function handlePurchasePaymentCompletionInTx({
  session,
  payment,
  actorUser,
  outcome,
  failureReason,
  provider,
  now,
}) {
  if (!payment.buyerId || payment.buyerId.toString() !== actorUser.id) {
    throw new ApiError(
      403,
      'Only the buyer who initiated this purchase payment can complete it.',
      'NOT_PURCHASE_BUYER'
    );
  }

  const order = await PurchaseOrder.findById(payment.purchaseOrderId).session(session);
  if (!order) {
    throw new ApiError(404, 'Associated purchase order not found.', 'PURCHASE_ORDER_NOT_FOUND');
  }

  if (payment.status === 'SUCCEEDED') {
    if (outcome === 'SUCCEEDED') {
      return {
        targetType: 'PURCHASE',
        payment,
        purchaseOrder: order,
        idempotent: true,
      };
    }
    throw new ApiError(
      409,
      'Payment has already succeeded and cannot be marked as failed.',
      'PAYMENT_ALREADY_SUCCEEDED'
    );
  }

  if (payment.status !== 'INITIATED') {
    throw new ApiError(
      409,
      `Payment cannot be completed from status ${payment.status}.`,
      'PAYMENT_NOT_INITIATED'
    );
  }

  if (order.orderStatus !== 'PENDING_PAYMENT') {
    throw new ApiError(
      409,
      `Purchase order cannot be paid from status ${order.orderStatus}.`,
      'PURCHASE_ORDER_NOT_PAYABLE'
    );
  }

  if (order.reservationExpiresAt && order.reservationExpiresAt <= now) {
    await Payment.updateOne(
      { _id: payment._id, status: 'INITIATED' },
      { $set: { status: 'EXPIRED', expiredAt: now } },
      { session }
    );
    if (!order.inventoryReleased) {
      for (const item of order.items || []) {
        await RentalItem.updateOne(
          { _id: item.listingId, reservedQuantity: { $gte: item.quantity } },
          { $inc: { availableQuantity: item.quantity, reservedQuantity: -item.quantity } },
          { session }
        );
      }
    }
    await PurchaseOrder.updateOne(
      { _id: order._id, orderStatus: 'PENDING_PAYMENT' },
      {
        $set: {
          orderStatus: 'CANCELLED',
          paymentStatus: 'EXPIRED',
          cancellationStatus: 'CANCELLED',
          cancellationReason: 'Stock reservation expired before mock payment completion',
          inventoryReleased: true,
          expiredAt: now,
          reservationExpiresAt: null,
        },
        $push: {
          statusHistory: {
            fromStatus: 'PENDING_PAYMENT',
            toStatus: 'CANCELLED',
            actorId: actorUser.id,
            reason: 'Stock reservation expired before mock payment completion',
            changedAt: now,
          },
        },
      },
      { session }
    );
    return { expired: true, targetType: 'PURCHASE' };
  }

  if (
    payment.purchaseAmountPaise !== (order.subtotalPaise ?? order.totalPaise) ||
    payment.totalPayablePaise !== order.totalPaise
  ) {
    throw new ApiError(
      409,
      'Payment amount does not match the immutable purchase order total.',
      'PAYMENT_AMOUNT_MISMATCH'
    );
  }

  const providerOutcome = provider.completeOutcome({ payment, outcome, failureReason });

  if (providerOutcome.status === 'SUCCEEDED') {
    return confirmPurchasePaymentInTx({
      session,
      payment,
      purchaseOrder: order,
      actorId: actorUser.id,
      providerPaymentId: providerOutcome.providerPaymentId,
      receiptNumber: providerOutcome.receiptNumber,
      reasonText: `CampusX demo purchase payment confirmed (${providerOutcome.receiptNumber})`,
      now,
    });
  }

  return failPurchasePaymentInTx({
    session,
    payment,
    purchaseOrder: order,
    actorId: actorUser.id,
    failureReason: providerOutcome.failureReason,
    reasonText: `Mock purchase payment failed (${providerOutcome.failureReason}); reservation remains open for retry`,
    now,
  });
}

async function handleServiceOrderPaymentCompletionInTx({
  session,
  payment,
  actorUser,
  outcome,
  failureReason,
  provider,
  now,
}) {
  if (!payment.buyerId || payment.buyerId.toString() !== actorUser.id) {
    throw new ApiError(
      403,
      'Only the buyer who initiated this service order payment can complete it.',
      'NOT_PAYMENT_BUYER'
    );
  }

  const order = await ServiceOrder.findById(payment.serviceOrderId).session(session);
  if (!order) {
    throw new ApiError(404, 'Associated service order not found.', 'SERVICE_ORDER_NOT_FOUND');
  }

  if (payment.status === 'SUCCEEDED') {
    if (outcome === 'SUCCEEDED') {
      return {
        targetType: 'SERVICE_ORDER',
        payment,
        serviceOrder: order,
        idempotent: true,
      };
    }
    throw new ApiError(
      409,
      'Payment has already succeeded and cannot be marked as failed.',
      'PAYMENT_ALREADY_SUCCEEDED'
    );
  }

  if (payment.status !== 'INITIATED') {
    throw new ApiError(
      409,
      `Payment cannot be completed from status ${payment.status}.`,
      'PAYMENT_NOT_INITIATED'
    );
  }

  if (!['ACCEPTED', 'PAYMENT_PENDING'].includes(order.status)) {
    throw new ApiError(
      409,
      `Service order cannot be paid from status ${order.status}.`,
      'SERVICE_ORDER_NOT_PAYABLE'
    );
  }

  if (!order.holdExpiresAt || order.holdExpiresAt <= now) {
    await Payment.updateOne(
      { _id: payment._id, status: 'INITIATED' },
      { $set: { status: 'EXPIRED', expiredAt: now } },
      { session }
    );
    await ServiceOrder.updateOne(
      { _id: order._id, status: order.status },
      {
        $set: { status: 'EXPIRED' },
        $push: {
          statusHistory: {
            fromStatus: order.status,
            toStatus: 'EXPIRED',
            actorId: actorUser.id,
            reason: 'Service order hold expired before mock payment completion',
            changedAt: now,
          },
        },
      },
      { session }
    );
    return { expired: true, targetType: 'SERVICE_ORDER' };
  }

  if (
    payment.serviceAmountPaise !== order.priceSnapshot.servicePricePaise ||
    payment.totalPayablePaise !== order.priceSnapshot.totalPaise
  ) {
    throw new ApiError(
      409,
      'Payment amount does not match the immutable service order price snapshot.',
      'PAYMENT_AMOUNT_MISMATCH'
    );
  }

  const providerOutcome = provider.completeOutcome({ payment, outcome, failureReason });

  if (providerOutcome.status === 'SUCCEEDED') {
    return confirmServiceOrderPaymentInTx({
      session,
      payment,
      serviceOrder: order,
      actorId: actorUser.id,
      providerPaymentId: providerOutcome.providerPaymentId,
      receiptNumber: providerOutcome.receiptNumber,
      reasonText: `CampusX demo service payment confirmed (${providerOutcome.receiptNumber})`,
      now,
    });
  }

  return failServiceOrderPaymentInTx({
    session,
    payment,
    serviceOrder: order,
    actorId: actorUser.id,
    failureReason: providerOutcome.failureReason,
    reasonText: `Mock service payment failed (${providerOutcome.failureReason}); hold remains open for retry`,
    now,
  });
}

export async function mockCompletePayment({
  renterUser,
  paymentId,
  outcome,
  failureReason = '',
}) {
  const activeNodeEnv = process.env.NODE_ENV || env.NODE_ENV;
  const activeAppEnv =
    process.env.APP_ENV ||
    (activeNodeEnv === 'production' ? 'production' : env.APP_ENV || 'development');
  const activeMockFlag =
    process.env.MOCK_PAYMENTS_ENABLED !== undefined
      ? process.env.MOCK_PAYMENTS_ENABLED === 'true'
      : env.MOCK_PAYMENTS_ENABLED === true;
  const allowInStaging =
    process.env.ALLOW_MOCK_PAYMENTS_IN_STAGING !== undefined
      ? process.env.ALLOW_MOCK_PAYMENTS_IN_STAGING === 'true'
      : env.ALLOW_MOCK_PAYMENTS_IN_STAGING === true;

  const isDevOrTest =
    (activeAppEnv === 'development' && activeNodeEnv !== 'production') || activeNodeEnv === 'test';
  const isAllowedStagingMock = activeAppEnv === 'staging' && allowInStaging;

  if (
    activeAppEnv === 'production' ||
    (activeNodeEnv === 'production' && !isAllowedStagingMock) ||
    (!isDevOrTest && !isAllowedStagingMock) ||
    !activeMockFlag ||
    env.MOCK_PAYMENTS_ENABLED !== true
  ) {
    throw new ApiError(
      403,
      'Mock payment completion endpoint is only active in development, test, or explicitly opted-in staging environments.',
      'MOCK_PAYMENTS_DISABLED'
    );
  }

  const now = new Date();
  const provider = getPaymentProvider('MOCK');

  const txResult = await runInTransaction(async (session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) {
      throw new ApiError(404, 'Payment record not found.', 'PAYMENT_NOT_FOUND');
    }

    if (payment.provider !== 'MOCK') {
      throw new ApiError(
        403,
        'Mock completion endpoint can only operate on MOCK provider payments.',
        'INVALID_PAYMENT_PROVIDER'
      );
    }

    if (payment.targetType === 'SERVICE_ORDER') {
      return handleServiceOrderPaymentCompletionInTx({
        session,
        payment,
        actorUser: renterUser,
        outcome,
        failureReason,
        provider,
        now,
      });
    }

    if (payment.targetType === 'PURCHASE') {
      return handlePurchasePaymentCompletionInTx({
        session,
        payment,
        actorUser: renterUser,
        outcome,
        failureReason,
        provider,
        now,
      });
    }

    if (!payment.renterId || payment.renterId.toString() !== renterUser.id) {
      throw new ApiError(
        403,
        'Only the renter who initiated this payment can complete it.',
        'NOT_PAYMENT_RENTER'
      );
    }

    const booking = await Booking.findById(payment.bookingId).session(session);
    if (!booking) {
      throw new ApiError(404, 'Associated booking not found.', 'BOOKING_NOT_FOUND');
    }

    // Safe idempotent replay when payment already succeeded
    if (payment.status === 'SUCCEEDED') {
      if (outcome === 'SUCCEEDED') {
        const existingHold = await DepositHold.findOne({ bookingId: booking._id }).session(session);
        return {
          payment,
          booking,
          depositHold: existingHold,
          idempotent: true,
        };
      }
      throw new ApiError(
        409,
        'Payment has already succeeded and cannot be marked as failed.',
        'PAYMENT_ALREADY_SUCCEEDED'
      );
    }

    if (payment.status !== 'INITIATED') {
      throw new ApiError(
        409,
        `Payment cannot be completed from status ${payment.status}.`,
        'PAYMENT_NOT_INITIATED'
      );
    }

    if (!['ACCEPTED', 'PAYMENT_PENDING'].includes(booking.status)) {
      throw new ApiError(
        409,
        `Booking cannot be confirmed from status ${booking.status}.`,
        'BOOKING_NOT_PAYABLE'
      );
    }

    if (!booking.holdExpiresAt || booking.holdExpiresAt <= now) {
      await Payment.updateOne(
        { _id: payment._id, status: 'INITIATED' },
        { $set: { status: 'EXPIRED', expiredAt: now } },
        { session }
      );
      await Booking.updateOne(
        { _id: booking._id, status: booking.status },
        {
          $set: { status: 'EXPIRED' },
          $push: {
            statusHistory: {
              fromStatus: booking.status,
              toStatus: 'EXPIRED',
              actorId: renterUser.id,
              reason: 'Booking hold expired before mock payment completion',
              changedAt: now,
            },
          },
        },
        { session }
      );
      return { expired: true };
    }

    // Re-verify server-computed totals match booking snapshot
    const bookingRentalPaise = booking.priceSnapshot?.rentalTotalPaise ?? 0;
    const bookingDepositPaise = booking.priceSnapshot?.depositPaise ?? 0;
    const bookingTotalPaise = booking.priceSnapshot?.estimatedTotalPaise ?? 0;
    if (
      payment.rentalAmountPaise !== bookingRentalPaise ||
      payment.depositAmountPaise !== bookingDepositPaise ||
      payment.totalPayablePaise !== bookingTotalPaise
    ) {
      throw new ApiError(
        409,
        'Payment amounts do not match the booking pricing snapshot.',
        'PAYMENT_AMOUNT_MISMATCH'
      );
    }

    const providerOutcome = provider.completeOutcome({ payment, outcome, failureReason });

    if (providerOutcome.status === 'SUCCEEDED') {
      return confirmBookingPaymentInTx({
        session,
        payment,
        booking,
        actorId: renterUser.id,
        actorRole: renterUser.role || 'STUDENT',
        providerPaymentId: providerOutcome.providerPaymentId,
        receiptNumber: providerOutcome.receiptNumber,
        reasonText: `CampusX demo payment confirmed (${providerOutcome.receiptNumber})`,
        now,
      });
    }

    return failBookingPaymentInTx({
      session,
      payment,
      booking,
      actorId: renterUser.id,
      failureReason: providerOutcome.failureReason,
      reasonText: `Mock payment failed (${providerOutcome.failureReason}); hold remains open for retry`,
      now,
    });
  });

  if (txResult?.expired) {
    const expiredMessage =
      txResult.targetType === 'SERVICE_ORDER'
        ? 'Your service order payment hold has expired. Please submit a new order request.'
        : txResult.targetType === 'PURCHASE'
          ? 'Your stock reservation hold has expired. Please place a new purchase order.'
          : 'Your booking payment hold has expired. Please place a new booking request.';
    throw new ApiError(409, expiredMessage, 'BOOKING_HOLD_EXPIRED');
  }

  for (const notif of txResult.notifications || []) {
    emitNotificationEvent(notif);
  }

  if (txResult.booking && txResult.payment?.status === 'SUCCEEDED') {
    emitBookingDomainEvents({
      booking: txResult.booking,
      action: 'BOOKING_CONFIRMED',
      depositHold: txResult.depositHold,
      payment: txResult.payment,
    });
  }

  return {
    payment: sanitizePayment(txResult.payment),
    booking: txResult.booking ? sanitizeBooking(txResult.booking) : null,
    serviceOrder: txResult.serviceOrder ? sanitizeServiceOrder(txResult.serviceOrder) : null,
    purchaseOrder: txResult.purchaseOrder ? sanitizePurchaseOrder(txResult.purchaseOrder) : null,
    depositHold: txResult.depositHold ? sanitizeDepositHold(txResult.depositHold) : null,
    idempotent: Boolean(txResult.idempotent),
  };
}

export async function listMyPayments(user, query) {
  const filter = {};
  if (query.targetType && query.targetType !== 'ALL') {
    filter.targetType = query.targetType;
  }

  if (query.role === 'renter') {
    filter.renterId = user.id;
  } else if (query.role === 'owner') {
    filter.ownerId = user.id;
  } else if (query.role === 'buyer') {
    filter.buyerId = user.id;
  } else if (query.role === 'provider') {
    filter.providerId = user.id;
  } else {
    filter.$or = [
      { renterId: user.id },
      { ownerId: user.id },
      { buyerId: user.id },
      { providerId: user.id },
    ];
  }

  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  if (query.bookingId) {
    filter.bookingId = query.bookingId;
  }

  if (query.serviceOrderId) {
    filter.serviceOrderId = query.serviceOrderId;
  }

  if (query.purchaseOrderId) {
    filter.purchaseOrderId = query.purchaseOrderId;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    Payment.find(filter)
      .populate('bookingId', SAFE_BOOKING_POPULATE)
      .populate('serviceOrderId', SAFE_SERVICE_ORDER_POPULATE)
      .populate('purchaseOrderId', SAFE_PURCHASE_ORDER_POPULATE)
      .populate('itemId', SAFE_ITEM_POPULATE)
      .populate('serviceId', SAFE_SERVICE_POPULATE)
      .populate('renterId', SAFE_USER_POPULATE)
      .populate('ownerId', SAFE_USER_POPULATE)
      .populate('buyerId', SAFE_USER_POPULATE)
      .populate('providerId', SAFE_USER_POPULATE)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    Payment.countDocuments(filter),
  ]);

  return {
    payments: docs.map(sanitizePayment),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getPaymentById(user, paymentId) {
  const payment = await Payment.findById(paymentId)
    .populate('bookingId', SAFE_BOOKING_POPULATE)
    .populate('serviceOrderId', SAFE_SERVICE_ORDER_POPULATE)
    .populate('purchaseOrderId', SAFE_PURCHASE_ORDER_POPULATE)
    .populate('itemId', SAFE_ITEM_POPULATE)
    .populate('serviceId', SAFE_SERVICE_POPULATE)
    .populate('renterId', SAFE_USER_POPULATE)
    .populate('ownerId', SAFE_USER_POPULATE)
    .populate('buyerId', SAFE_USER_POPULATE)
    .populate('providerId', SAFE_USER_POPULATE);

  if (!payment) {
    throw new ApiError(404, 'Payment record not found.', 'PAYMENT_NOT_FOUND');
  }

  const getRefId = (val) => (!val ? null : val._id ? val._id.toString() : val.toString());
  const participantIds = [
    getRefId(payment.renterId),
    getRefId(payment.ownerId),
    getRefId(payment.buyerId),
    getRefId(payment.providerId),
  ].filter(Boolean);

  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
  const isParticipant = participantIds.includes(user.id);

  if (!isParticipant && !isAdmin) {
    throw new ApiError(
      403,
      'You are not authorized to view this payment record.',
      'PAYMENT_ACCESS_DENIED'
    );
  }

  if (user.role === 'ADMIN' && !isParticipant) {
    assertAdminCollegeScopeMatch(
      user,
      payment.collegeId,
      'Admins can only inspect payment records within their own campus.'
    );
  }

  return sanitizePayment(payment);
}
