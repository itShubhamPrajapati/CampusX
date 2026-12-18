import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { Booking, sanitizeBooking } from '../../models/Booking.js';
import { DepositHold, sanitizeDepositHold } from '../../models/DepositHold.js';
import { Dispute } from '../../models/Dispute.js';
import {
  OPEN_PAYMENT_STATUSES,
  PAID_PAYMENT_STATUSES,
  Payment,
  sanitizePayment,
} from '../../models/Payment.js';
import { RazorpayWebhookEvent } from '../../models/RazorpayWebhookEvent.js';
import { PurchaseOrder, sanitizePurchaseOrder } from '../../models/PurchaseOrder.js';
import { Refund, sanitizeRefund } from '../../models/Refund.js';
import { ServiceOrder, sanitizeServiceOrder } from '../../models/ServiceOrder.js';
import { ApiError } from '../../utils/ApiError.js';
import { runInTransaction } from '../../utils/transaction.js';
import { recordAuditLog } from '../admin/adminAudit.service.js';
import { createNotification, emitNotificationEvent } from '../notifications/notification.service.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';
import { emitBookingDomainEvents } from '../../realtime/domainEvents.js';
import { assertAdminCollegeScopeMatch } from '../admin/adminScope.js';
import { assertConsentNotWithdrawn } from '../privacy/consent.service.js';
import { DPDP_PURPOSE_KEYS } from '../privacy/privacy.config.js';
import {
  confirmBookingPaymentInTx,
  confirmPurchasePaymentInTx,
  confirmServiceOrderPaymentInTx,
  failBookingPaymentInTx,
  failPurchasePaymentInTx,
  failServiceOrderPaymentInTx,
} from './paymentStateTransitions.js';
import { getPaymentProvider } from './providers/paymentProviderFactory.js';

const RAZORPAY_TEST_BANNER =
  'RAZORPAY TEST MODE – This is a simulated payment. No real money will be charged.';

export function mapRazorpayMethod(method) {
  switch (String(method || '').toLowerCase()) {
    case 'upi':
      return 'UPI';
    case 'card':
      return 'CARD';
    case 'netbanking':
      return 'NETBANKING';
    case 'wallet':
      return 'WALLET';
    case 'emi':
      return 'EMI';
    case 'paylater':
      return 'PAYLATER';
    default:
      return 'RAZORPAY_CHECKOUT';
  }
}

function getRazorpayPublicKey(provider) {
  if (typeof provider.getPublicKeyId === 'function') {
    return provider.getPublicKeyId();
  }
  return (process.env.RAZORPAY_KEY_ID || env.RAZORPAY_KEY_ID || '').trim();
}

function buildOrderReceipt(targetType, entityId) {
  const prefix =
    targetType === 'BOOKING' ? 'cx_bk' : targetType === 'PURCHASE' ? 'cx_po' : 'cx_so';
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${prefix}_${String(entityId).slice(-10)}_${suffix}`.slice(0, 40);
}

function computeRazorpayFingerprint({ targetType, entityId, actorId, amountPaise }) {
  return crypto
    .createHash('sha256')
    .update(['RAZORPAY', 'TEST', targetType, String(entityId), String(actorId), String(amountPaise)].join('|'))
    .digest('hex');
}

function buildSafeCheckoutConfig({ provider, payment, description }) {
  return {
    provider: 'RAZORPAY',
    mode: 'test',
    isSimulated: true,
    bannerText: RAZORPAY_TEST_BANNER,
    keyId: getRazorpayPublicKey(provider),
    orderId: payment.providerOrderId,
    amountPaise: payment.totalPayablePaise,
    currency: payment.currency,
    receipt: payment.orderReceipt,
    transactionReference: payment.transactionReference,
    name: 'CampusX',
    description,
    notes: {
      targetType: payment.targetType,
      paymentId: payment._id.toString(),
      ...(payment.bookingId ? { bookingId: payment.bookingId.toString() } : {}),
      ...(payment.serviceOrderId ? { serviceOrderId: payment.serviceOrderId.toString() } : {}),
      ...(payment.purchaseOrderId ? { purchaseOrderId: payment.purchaseOrderId.toString() } : {}),
    },
  };
}

function formatCheckoutEntityContext({ payment, booking, serviceOrder, purchaseOrder }) {
  if (payment.targetType === 'BOOKING') {
    return `CampusX Rental Booking Deposit & Fee (${booking?.bookingNumber || payment.bookingId})`;
  }
  if (payment.targetType === 'PURCHASE') {
    return `CampusX Marketplace Purchase (${purchaseOrder?.orderNumber || payment.purchaseOrderId})`;
  }
  return `CampusX Micro-Service Order (${serviceOrder?.orderNumber || payment.serviceOrderId})`;
}

function resolveGatewayTargetState(payment, targetDoc) {
  if (payment.targetType === 'PURCHASE') {
    return {
      status: targetDoc.orderStatus,
      expiresAt: targetDoc.reservationExpiresAt,
      isPayableState: targetDoc.orderStatus === 'PENDING_PAYMENT',
      isExpiryValid: !targetDoc.reservationExpiresAt || targetDoc.reservationExpiresAt > new Date(),
      actorIdFallback: targetDoc.buyerId,
    };
  }
  return {
    status: targetDoc.status,
    expiresAt: targetDoc.holdExpiresAt,
    isPayableState: ['ACCEPTED', 'PAYMENT_PENDING'].includes(targetDoc.status),
    isExpiryValid: Boolean(targetDoc.holdExpiresAt && targetDoc.holdExpiresAt > new Date()),
    actorIdFallback: payment.targetType === 'BOOKING' ? targetDoc.renterId : targetDoc.buyerId,
  };
}

async function applyGatewayPaymentState({
  paymentId,
  gatewayPayment,
  checkoutSignatureVerified = false,
  actorUser = null,
  reasonPrefix = 'Razorpay Test Mode',
}) {
  const now = new Date();
  const txResult = await runInTransaction(async (session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) {
      throw new ApiError(404, 'Payment record not found.', 'PAYMENT_NOT_FOUND');
    }

    if (gatewayPayment?.amount !== undefined && gatewayPayment.amount !== payment.totalPayablePaise) {
      throw new ApiError(
        409,
        'Razorpay payment amount does not match the authoritative CampusX order total.',
        'PAYMENT_AMOUNT_MISMATCH'
      );
    }

    if (
      gatewayPayment?.currency &&
      String(gatewayPayment.currency).toUpperCase() !== payment.currency
    ) {
      throw new ApiError(
        409,
        'Razorpay payment currency does not match INR.',
        'PAYMENT_CURRENCY_MISMATCH'
      );
    }

    const mappedMethod = mapRazorpayMethod(gatewayPayment?.method);
    const gwStatus = String(gatewayPayment?.status || '').toLowerCase();
    const gwPaymentId = gatewayPayment?.id || payment.providerPaymentId;

    const targetDoc =
      payment.targetType === 'BOOKING'
        ? await Booking.findById(payment.bookingId).session(session)
        : payment.targetType === 'PURCHASE'
          ? await PurchaseOrder.findById(payment.purchaseOrderId).session(session)
          : await ServiceOrder.findById(payment.serviceOrderId).session(session);

    if (!targetDoc) {
      throw new ApiError(
        404,
        payment.targetType === 'BOOKING'
          ? 'Associated booking not found.'
          : payment.targetType === 'PURCHASE'
            ? 'Associated purchase order not found.'
            : 'Associated service order not found.',
        payment.targetType === 'BOOKING'
          ? 'BOOKING_NOT_FOUND'
          : payment.targetType === 'PURCHASE'
            ? 'PURCHASE_ORDER_NOT_FOUND'
            : 'SERVICE_ORDER_NOT_FOUND'
      );
    }

    // Already settled (idempotent safe guard against retries / out-of-order events)
    if (PAID_PAYMENT_STATUSES.includes(payment.status)) {
      if (checkoutSignatureVerified && !payment.checkoutSignatureVerified) {
        payment.checkoutSignatureVerified = true;
        await payment.save({ session });
      }
      const existingHold =
        payment.targetType === 'BOOKING'
          ? await DepositHold.findOne({ bookingId: targetDoc._id }).session(session)
          : null;
      return {
        payment,
        booking: payment.targetType === 'BOOKING' ? targetDoc : null,
        serviceOrder: payment.targetType === 'SERVICE_ORDER' ? targetDoc : null,
        purchaseOrder: payment.targetType === 'PURCHASE' ? targetDoc : null,
        depositHold: existingHold,
        idempotent: true,
        captured: true,
      };
    }

    if (gwStatus === 'captured') {
      const targetState = resolveGatewayTargetState(payment, targetDoc);
      // Hold expiry safety guard: do not confirm an expired booking/order
      if (!targetState.isPayableState || !targetState.isExpiryValid) {
        const recordedLateCapture = await Payment.findOneAndUpdate(
          { _id: payment._id, status: { $in: OPEN_PAYMENT_STATUSES } },
          {
            $set: {
              status: 'SUCCEEDED',
              providerPaymentId: gwPaymentId,
              providerStatus: 'captured',
              paymentMethod: mappedMethod,
              checkoutSignatureVerified:
                Boolean(checkoutSignatureVerified) || Boolean(payment.checkoutSignatureVerified),
              capturedAt: payment.capturedAt || now,
              completedAt: now,
              failureDescription:
                'Captured at gateway after CampusX hold expiry; admin review or refund required.',
            },
          },
          { returnDocument: 'after', session }
        );
        return {
          lateCaptureExpired: true,
          payment: recordedLateCapture || payment,
          booking: payment.targetType === 'BOOKING' ? targetDoc : null,
          serviceOrder: payment.targetType === 'SERVICE_ORDER' ? targetDoc : null,
          purchaseOrder: payment.targetType === 'PURCHASE' ? targetDoc : null,
        };
      }

      const actorId = actorUser?.id || targetState.actorIdFallback;

      if (payment.targetType === 'BOOKING') {
        const res = await confirmBookingPaymentInTx({
          session,
          payment,
          booking: targetDoc,
          actorId,
          actorRole: actorUser?.role || 'STUDENT',
          providerPaymentId: gwPaymentId,
          providerStatus: 'captured',
          paymentMethod: mappedMethod,
          receiptNumber: payment.orderReceipt || gwPaymentId,
          checkoutSignatureVerified,
          reasonText: `${reasonPrefix} payment captured (${gwPaymentId})`,
          now,
        });
        return { ...res, captured: true };
      }

      if (payment.targetType === 'PURCHASE') {
        const res = await confirmPurchasePaymentInTx({
          session,
          payment,
          purchaseOrder: targetDoc,
          actorId,
          providerPaymentId: gwPaymentId,
          providerStatus: 'captured',
          paymentMethod: mappedMethod,
          receiptNumber: payment.orderReceipt || gwPaymentId,
          checkoutSignatureVerified,
          reasonText: `${reasonPrefix} purchase payment captured (${gwPaymentId})`,
          now,
        });
        return { ...res, captured: true };
      }

      const res = await confirmServiceOrderPaymentInTx({
        session,
        payment,
        serviceOrder: targetDoc,
        actorId,
        providerPaymentId: gwPaymentId,
        providerStatus: 'captured',
        paymentMethod: mappedMethod,
        receiptNumber: payment.orderReceipt || gwPaymentId,
        checkoutSignatureVerified,
        reasonText: `${reasonPrefix} service payment captured (${gwPaymentId})`,
        now,
      });
      return { ...res, captured: true };
    }

    if (gwStatus === 'authorized') {
      // CRITICAL: Authorized payments are NOT captured — never confirm booking/order yet
      const authUpdated = OPEN_PAYMENT_STATUSES.includes(payment.status)
        ? await Payment.findOneAndUpdate(
            { _id: payment._id, status: { $in: OPEN_PAYMENT_STATUSES } },
            {
              $set: {
                status: 'AUTHORIZED',
                providerPaymentId: gwPaymentId,
                providerStatus: 'authorized',
                paymentMethod: mappedMethod,
                checkoutSignatureVerified:
                  Boolean(checkoutSignatureVerified) || Boolean(payment.checkoutSignatureVerified),
                authorizedAt: payment.authorizedAt || now,
              },
            },
            { new: true, session }
          )
        : payment;

      return {
        payment: authUpdated || payment,
        booking: payment.targetType === 'BOOKING' ? targetDoc : null,
        serviceOrder: payment.targetType === 'SERVICE_ORDER' ? targetDoc : null,
        purchaseOrder: payment.targetType === 'PURCHASE' ? targetDoc : null,
        depositHold: null,
        authorizedOnly: true,
        captured: false,
        idempotent: payment.status === 'AUTHORIZED' && payment.providerPaymentId === gwPaymentId,
      };
    }

    if (gwStatus === 'failed') {
      // Guard out-of-order / mismatched attempt failure
      if (payment.status === 'AUTHORIZED') {
        return {
          payment,
          booking: payment.targetType === 'BOOKING' ? targetDoc : null,
          serviceOrder: payment.targetType === 'SERVICE_ORDER' ? targetDoc : null,
          purchaseOrder: payment.targetType === 'PURCHASE' ? targetDoc : null,
          depositHold: null,
          ignoredFailure: true,
          captured: false,
        };
      }

      if (
        payment.providerPaymentId &&
        gwPaymentId &&
        payment.providerPaymentId !== gwPaymentId &&
        payment.status !== 'PENDING'
      ) {
        return {
          payment,
          booking: payment.targetType === 'BOOKING' ? targetDoc : null,
          serviceOrder: payment.targetType === 'SERVICE_ORDER' ? targetDoc : null,
          purchaseOrder: payment.targetType === 'PURCHASE' ? targetDoc : null,
          depositHold: null,
          ignoredFailure: true,
          captured: false,
        };
      }

      const failCode = gatewayPayment?.error_code || '';
      const failDesc =
        gatewayPayment?.error_description ||
        gatewayPayment?.error_reason ||
        'Razorpay test payment failed.';
      const actorId = actorUser?.id || null;

      if (payment.targetType === 'BOOKING') {
        const res = await failBookingPaymentInTx({
          session,
          payment,
          booking: targetDoc,
          actorId,
          providerPaymentId: gwPaymentId,
          providerStatus: 'failed',
          failureCode: failCode,
          failureDescription: failDesc,
          failureReason: failDesc,
          reasonText: `${reasonPrefix} payment failed (${failDesc}); hold remains open for retry`,
          now,
        });
        return { ...res, failed: true, captured: false };
      }

      if (payment.targetType === 'PURCHASE') {
        const res = await failPurchasePaymentInTx({
          session,
          payment,
          purchaseOrder: targetDoc,
          actorId,
          providerPaymentId: gwPaymentId,
          providerStatus: 'failed',
          failureCode: failCode,
          failureDescription: failDesc,
          failureReason: failDesc,
          reasonText: `${reasonPrefix} purchase payment failed (${failDesc}); reservation remains open for retry`,
          now,
        });
        return { ...res, failed: true, captured: false };
      }

      const res = await failServiceOrderPaymentInTx({
        session,
        payment,
        serviceOrder: targetDoc,
        actorId,
        providerPaymentId: gwPaymentId,
        providerStatus: 'failed',
        failureCode: failCode,
        failureDescription: failDesc,
        failureReason: failDesc,
        reasonText: `${reasonPrefix} service payment failed (${failDesc}); hold remains open for retry`,
        now,
      });
      return { ...res, failed: true, captured: false };
    }

    // Gateway order/payment still in created/pending state
    return {
      payment,
      booking: payment.targetType === 'BOOKING' ? targetDoc : null,
      serviceOrder: payment.targetType === 'SERVICE_ORDER' ? targetDoc : null,
      purchaseOrder: payment.targetType === 'PURCHASE' ? targetDoc : null,
      depositHold: null,
      captured: false,
      pending: true,
    };
  });

  if (txResult.lateCaptureExpired) {
    throw new ApiError(
      409,
      'Your booking or order hold expired before capture confirmation. Please contact campus admin regarding your captured test payment.',
      'BOOKING_HOLD_EXPIRED'
    );
  }

  for (const notif of txResult.notifications || []) {
    emitNotificationEvent(notif);
  }

  if (txResult.captured && txResult.booking) {
    emitBookingDomainEvents({
      booking: txResult.booking,
      action: 'BOOKING_CONFIRMED',
      depositHold: txResult.depositHold,
      payment: txResult.payment,
    });
  }

  return txResult;
}

export async function initiateRazorpayBookingCheckout({
  renterUser,
  bookingId,
  idempotencyKey = null,
}) {
  await assertConsentNotWithdrawn(
    renterUser.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transaction consent is currently withdrawn. Re-enable it in Privacy Center before initiating checkout.'
  );

  const cleanIdempotencyKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 128)
      : null;

  const now = new Date();
  const provider = getPaymentProvider('RAZORPAY');

  const draftResult = await runInTransaction(async (session) => {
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

    if (!Number.isSafeInteger(totalPayablePaise) || totalPayablePaise <= 0) {
      throw new ApiError(400, 'Booking payable amount must be positive.', 'INVALID_PAYABLE_AMOUNT');
    }

    const requestFingerprint = computeRazorpayFingerprint({
      targetType: 'BOOKING',
      entityId: booking._id,
      actorId: renterUser.id,
      amountPaise: totalPayablePaise,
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
        return {
          payment: existingByKey,
          booking,
          idempotent: true,
          needsGatewayOrder: !existingByKey.providerOrderId && OPEN_PAYMENT_STATUSES.includes(existingByKey.status),
        };
      }
    }

    const existingPaid = await Payment.findOne({
      bookingId: booking._id,
      status: { $in: PAID_PAYMENT_STATUSES },
    }).session(session);

    if (existingPaid) {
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
              reason: 'Accepted booking hold expired prior to Razorpay checkout initiation',
              changedAt: now,
            },
          },
        },
        { session }
      );
      await Payment.updateMany(
        { bookingId: booking._id, status: { $in: ['CREATED', 'INITIATED', 'PENDING'] } },
        { $set: { status: 'EXPIRED', expiredAt: now } },
        { session }
      );
      return { expired: true };
    }

    // Reuse an existing active open Razorpay order instead of creating duplicate unpaid gateway orders
    const existingOpenRazorpay = await Payment.findOne({
      bookingId: booking._id,
      provider: 'RAZORPAY',
      status: { $in: ['CREATED', 'PENDING', 'AUTHORIZED'] },
      expiresAt: { $gt: now },
      totalPayablePaise,
    })
      .sort({ createdAt: -1 })
      .session(session);

    if (existingOpenRazorpay) {
      return {
        payment: existingOpenRazorpay,
        booking,
        idempotent: false,
        reusedOpenOrder: Boolean(existingOpenRazorpay.providerOrderId),
        needsGatewayOrder: !existingOpenRazorpay.providerOrderId,
      };
    }

    await Payment.updateMany(
      { bookingId: booking._id, status: { $in: ['CREATED', 'INITIATED', 'PENDING'] } },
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
              reason: 'Renter initiated Razorpay Test Mode checkout',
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

    const orderReceipt = buildOrderReceipt('BOOKING', updatedBooking._id);
    const [payment] = await Payment.create(
      [
        {
          targetType: 'BOOKING',
          bookingId: updatedBooking._id,
          renterId: updatedBooking.renterId,
          ownerId: updatedBooking.ownerId,
          itemId: updatedBooking.itemId,
          collegeId: updatedBooking.collegeId,
          provider: 'RAZORPAY',
          providerEnvironment: 'TEST',
          orderReceipt,
          providerOrderId: null,
          providerPaymentId: null,
          providerStatus: 'creating',
          idempotencyKey: cleanIdempotencyKey,
          requestFingerprint,
          currency: 'INR',
          rentalAmountPaise,
          serviceAmountPaise: 0,
          depositAmountPaise,
          totalPayablePaise,
          status: 'CREATED',
          paymentMethod: 'RAZORPAY_CHECKOUT',
          isDemoSimulation: true,
          initiatedAt: now,
          expiresAt: updatedBooking.holdExpiresAt,
        },
      ],
      { session }
    );

    return {
      payment,
      booking: updatedBooking,
      idempotent: false,
      needsGatewayOrder: true,
    };
  });

  if (draftResult?.expired) {
    throw new ApiError(
      409,
      'This booking hold has expired and can no longer be paid.',
      'BOOKING_HOLD_EXPIRED'
    );
  }

  let finalPayment = draftResult.payment;
  let finalBooking = draftResult.booking;

  // Outside transaction: either reconcile existing gateway order OR create Razorpay order
  if (!draftResult.needsGatewayOrder && finalPayment.providerOrderId) {
    try {
      const gwOrder = await provider.fetchOrder(finalPayment.providerOrderId);
      if (gwOrder?.status === 'paid' && typeof provider.fetchOrderPayments === 'function') {
        const orderPayments = await provider.fetchOrderPayments(finalPayment.providerOrderId);
        const items = orderPayments?.items || orderPayments || [];
        const captured = items.find((item) => item.status === 'captured');
        if (captured) {
          const reconciled = await applyGatewayPaymentState({
            paymentId: finalPayment._id,
            gatewayPayment: captured,
            actorUser: renterUser,
            reasonPrefix: 'Razorpay Test Mode reconciled',
          });
          finalPayment = reconciled.payment;
          finalBooking = reconciled.booking || finalBooking;
        }
      }
    } catch {
      // Return existing DB order safely if gateway fetch hits a transient error
    }
  }

  if (draftResult.needsGatewayOrder) {
    try {
      const gwOrder = await provider.createOrder({
        amountPaise: finalPayment.totalPayablePaise,
        currency: finalPayment.currency,
        receipt: finalPayment.orderReceipt,
        notes: {
          targetType: 'BOOKING',
          bookingId: finalBooking._id.toString(),
          paymentId: finalPayment._id.toString(),
          collegeId: finalPayment.collegeId.toString(),
        },
      });

      finalPayment = await Payment.findByIdAndUpdate(
        finalPayment._id,
        {
          $set: {
            providerOrderId: gwOrder.id,
            providerStatus: gwOrder.status || 'created',
            status: 'PENDING',
          },
        },
        { new: true }
      );
    } catch (error) {
      await Payment.findByIdAndUpdate(finalPayment._id, {
        $set: {
          providerStatus: 'gateway_error',
          failureDescription: error.message || 'Gateway order creation error',
        },
      });
      throw error instanceof ApiError
        ? error
        : new ApiError(
            502,
            'Razorpay order creation failed or timed out. Please retry shortly.',
            'RAZORPAY_GATEWAY_ERROR'
          );
    }
  }

  return {
    payment: sanitizePayment(finalPayment),
    booking: sanitizeBooking(finalBooking),
    checkout: buildSafeCheckoutConfig({
      provider,
      payment: finalPayment,
      description: formatCheckoutEntityContext({ payment: finalPayment, booking: finalBooking }),
    }),
    idempotent: Boolean(draftResult.idempotent),
  };
}

export async function initiateRazorpayServiceOrderCheckout({
  buyerUser,
  serviceOrderId,
  idempotencyKey = null,
}) {
  await assertConsentNotWithdrawn(
    buyerUser.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transaction consent is currently withdrawn. Re-enable it in Privacy Center before initiating checkout.'
  );

  const cleanIdempotencyKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 128)
      : null;

  const now = new Date();
  const provider = getPaymentProvider('RAZORPAY');

  const draftResult = await runInTransaction(async (session) => {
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

    if (!Number.isSafeInteger(totalPayablePaise) || totalPayablePaise <= 0) {
      throw new ApiError(400, 'Service order total must be positive.', 'INVALID_PAYABLE_AMOUNT');
    }

    const requestFingerprint = computeRazorpayFingerprint({
      targetType: 'SERVICE_ORDER',
      entityId: order._id,
      actorId: buyerUser.id,
      amountPaise: totalPayablePaise,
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
        return {
          payment: existingByKey,
          serviceOrder: order,
          idempotent: true,
          needsGatewayOrder: !existingByKey.providerOrderId && OPEN_PAYMENT_STATUSES.includes(existingByKey.status),
        };
      }
    }

    const existingPaid = await Payment.findOne({
      serviceOrderId: order._id,
      status: { $in: PAID_PAYMENT_STATUSES },
    }).session(session);

    if (existingPaid) {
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
              reason: 'Accepted service order hold expired prior to Razorpay checkout',
              changedAt: now,
            },
          },
        },
        { session }
      );
      await Payment.updateMany(
        { serviceOrderId: order._id, status: { $in: ['CREATED', 'INITIATED', 'PENDING'] } },
        { $set: { status: 'EXPIRED', expiredAt: now } },
        { session }
      );
      return { expired: true };
    }

    const existingOpenRazorpay = await Payment.findOne({
      serviceOrderId: order._id,
      provider: 'RAZORPAY',
      status: { $in: ['CREATED', 'PENDING', 'AUTHORIZED'] },
      expiresAt: { $gt: now },
      totalPayablePaise,
    })
      .sort({ createdAt: -1 })
      .session(session);

    if (existingOpenRazorpay) {
      return {
        payment: existingOpenRazorpay,
        serviceOrder: order,
        idempotent: false,
        reusedOpenOrder: Boolean(existingOpenRazorpay.providerOrderId),
        needsGatewayOrder: !existingOpenRazorpay.providerOrderId,
      };
    }

    await Payment.updateMany(
      { serviceOrderId: order._id, status: { $in: ['CREATED', 'INITIATED', 'PENDING'] } },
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
              reason: 'Buyer initiated Razorpay Test Mode service checkout',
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

    const orderReceipt = buildOrderReceipt('SERVICE_ORDER', updatedOrder._id);
    const [payment] = await Payment.create(
      [
        {
          targetType: 'SERVICE_ORDER',
          serviceOrderId: updatedOrder._id,
          buyerId: updatedOrder.buyerId,
          providerId: updatedOrder.providerId,
          serviceId: updatedOrder.serviceId,
          collegeId: updatedOrder.collegeId,
          provider: 'RAZORPAY',
          providerEnvironment: 'TEST',
          orderReceipt,
          providerOrderId: null,
          providerPaymentId: null,
          providerStatus: 'creating',
          idempotencyKey: cleanIdempotencyKey,
          requestFingerprint,
          currency: 'INR',
          rentalAmountPaise: 0,
          serviceAmountPaise,
          depositAmountPaise: 0,
          totalPayablePaise,
          status: 'CREATED',
          paymentMethod: 'RAZORPAY_CHECKOUT',
          isDemoSimulation: true,
          initiatedAt: now,
          expiresAt: updatedOrder.holdExpiresAt,
        },
      ],
      { session }
    );

    return {
      payment,
      serviceOrder: updatedOrder,
      idempotent: false,
      needsGatewayOrder: true,
    };
  });

  if (draftResult?.expired) {
    throw new ApiError(
      409,
      'This service order payment hold has expired and can no longer be paid.',
      'SERVICE_ORDER_HOLD_EXPIRED'
    );
  }

  let finalPayment = draftResult.payment;
  let finalOrder = draftResult.serviceOrder;

  if (!draftResult.needsGatewayOrder && finalPayment.providerOrderId) {
    try {
      const gwOrder = await provider.fetchOrder(finalPayment.providerOrderId);
      if (gwOrder?.status === 'paid' && typeof provider.fetchOrderPayments === 'function') {
        const orderPayments = await provider.fetchOrderPayments(finalPayment.providerOrderId);
        const items = orderPayments?.items || orderPayments || [];
        const captured = items.find((item) => item.status === 'captured');
        if (captured) {
          const reconciled = await applyGatewayPaymentState({
            paymentId: finalPayment._id,
            gatewayPayment: captured,
            actorUser: buyerUser,
            reasonPrefix: 'Razorpay Test Mode reconciled',
          });
          finalPayment = reconciled.payment;
          finalOrder = reconciled.serviceOrder || finalOrder;
        }
      }
    } catch {
      // Return DB order safely if gateway fetch hits transient error
    }
  }

  if (draftResult.needsGatewayOrder) {
    try {
      const gwOrder = await provider.createOrder({
        amountPaise: finalPayment.totalPayablePaise,
        currency: finalPayment.currency,
        receipt: finalPayment.orderReceipt,
        notes: {
          targetType: 'SERVICE_ORDER',
          serviceOrderId: finalOrder._id.toString(),
          paymentId: finalPayment._id.toString(),
          collegeId: finalPayment.collegeId.toString(),
        },
      });

      finalPayment = await Payment.findByIdAndUpdate(
        finalPayment._id,
        {
          $set: {
            providerOrderId: gwOrder.id,
            providerStatus: gwOrder.status || 'created',
            status: 'PENDING',
          },
        },
        { new: true }
      );
    } catch (error) {
      await Payment.findByIdAndUpdate(finalPayment._id, {
        $set: {
          providerStatus: 'gateway_error',
          failureDescription: error.message || 'Gateway order creation error',
        },
      });
      throw error instanceof ApiError
        ? error
        : new ApiError(
            502,
            'Razorpay order creation failed or timed out. Please retry shortly.',
            'RAZORPAY_GATEWAY_ERROR'
          );
    }
  }

  return {
    payment: sanitizePayment(finalPayment),
    serviceOrder: sanitizeServiceOrder(finalOrder),
    checkout: buildSafeCheckoutConfig({
      provider,
      payment: finalPayment,
      description: formatCheckoutEntityContext({ payment: finalPayment, serviceOrder: finalOrder }),
    }),
    idempotent: Boolean(draftResult.idempotent),
  };
}

export async function initiateRazorpayPurchaseOrderCheckout({
  buyerUser,
  purchaseOrderId,
  idempotencyKey = null,
}) {
  await assertConsentNotWithdrawn(
    buyerUser.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transaction consent is currently withdrawn. Re-enable it in Privacy Center before initiating checkout.'
  );

  const cleanIdempotencyKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 128)
      : null;

  const now = new Date();
  const provider = getPaymentProvider('RAZORPAY');

  const draftResult = await runInTransaction(async (session) => {
    const order = await PurchaseOrder.findById(purchaseOrderId).session(session);
    if (!order) {
      throw new ApiError(404, 'Purchase order not found.', 'PURCHASE_ORDER_NOT_FOUND');
    }

    if (order.buyerId.toString() !== buyerUser.id) {
      throw new ApiError(
        403,
        'Only the buyer who placed this purchase order can initiate checkout.',
        'NOT_PURCHASE_BUYER'
      );
    }

    const purchaseAmountPaise = order.subtotalPaise ?? order.totalPaise ?? 0;
    const totalPayablePaise = order.totalPaise ?? 0;
    if (!Number.isSafeInteger(totalPayablePaise) || totalPayablePaise <= 0) {
      throw new ApiError(400, 'Purchase order payable amount must be positive.', 'INVALID_PAYABLE_AMOUNT');
    }

    const requestFingerprint = computeRazorpayFingerprint({
      targetType: 'PURCHASE',
      entityId: order._id,
      actorId: buyerUser.id,
      amountPaise: totalPayablePaise,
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
        return {
          payment: existingByKey,
          purchaseOrder: order,
          idempotent: true,
          needsGatewayOrder:
            !existingByKey.providerOrderId && OPEN_PAYMENT_STATUSES.includes(existingByKey.status),
        };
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
      await Payment.updateMany(
        {
          targetType: 'PURCHASE',
          purchaseOrderId: order._id,
          status: { $in: OPEN_PAYMENT_STATUSES },
        },
        { $set: { status: 'EXPIRED', expiredAt: now } },
        { session }
      );
      return { expired: true };
    }

    const existingOpen = await Payment.findOne({
      purchaseOrderId: order._id,
      provider: 'RAZORPAY',
      status: { $in: ['CREATED', 'PENDING', 'AUTHORIZED'] },
    }).session(session);

    if (existingOpen) {
      return {
        payment: existingOpen,
        purchaseOrder: order,
        idempotent: true,
        needsGatewayOrder: !existingOpen.providerOrderId,
      };
    }

    const orderReceipt = buildOrderReceipt('PURCHASE', order._id);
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
          provider: 'RAZORPAY',
          providerEnvironment: 'TEST',
          orderReceipt,
          providerOrderId: null,
          providerPaymentId: null,
          providerStatus: 'creating',
          idempotencyKey: cleanIdempotencyKey,
          requestFingerprint,
          currency: 'INR',
          rentalAmountPaise: 0,
          serviceAmountPaise: 0,
          purchaseAmountPaise,
          depositAmountPaise: 0,
          totalPayablePaise,
          status: 'CREATED',
          paymentMethod: 'RAZORPAY_CHECKOUT',
          isDemoSimulation: true,
          initiatedAt: now,
          expiresAt: order.reservationExpiresAt || null,
        },
      ],
      { session }
    );

    return {
      payment,
      purchaseOrder: order,
      idempotent: false,
      needsGatewayOrder: true,
    };
  });

  if (draftResult?.expired) {
    throw new ApiError(
      409,
      'Your stock reservation window expired before payment checkout. Please place a new order.',
      'PURCHASE_RESERVATION_EXPIRED'
    );
  }

  let finalPayment = draftResult.payment;
  let finalOrder = draftResult.purchaseOrder;

  if (!draftResult.needsGatewayOrder && finalPayment.providerOrderId) {
    try {
      const gwOrder = await provider.fetchOrder(finalPayment.providerOrderId);
      if (gwOrder?.status === 'paid' && typeof provider.fetchOrderPayments === 'function') {
        const orderPayments = await provider.fetchOrderPayments(finalPayment.providerOrderId);
        const items = orderPayments?.items || orderPayments || [];
        const captured = items.find((item) => item.status === 'captured');
        if (captured) {
          const reconciled = await applyGatewayPaymentState({
            paymentId: finalPayment._id,
            gatewayPayment: captured,
            actorUser: buyerUser,
            reasonPrefix: 'Razorpay Test Mode reconciled',
          });
          finalPayment = reconciled.payment;
          finalOrder = reconciled.purchaseOrder || finalOrder;
        }
      }
    } catch {
      // Return DB order safely if gateway fetch hits transient error
    }
  }

  if (draftResult.needsGatewayOrder) {
    try {
      const gwOrder = await provider.createOrder({
        amountPaise: finalPayment.totalPayablePaise,
        currency: finalPayment.currency,
        receipt: finalPayment.orderReceipt,
        notes: {
          targetType: 'PURCHASE',
          purchaseOrderId: finalOrder._id.toString(),
          paymentId: finalPayment._id.toString(),
          collegeId: finalPayment.collegeId.toString(),
        },
      });

      finalPayment = await Payment.findByIdAndUpdate(
        finalPayment._id,
        {
          $set: {
            providerOrderId: gwOrder.id,
            providerStatus: gwOrder.status || 'created',
            status: 'PENDING',
          },
        },
        { returnDocument: 'after' }
      );
    } catch (error) {
      await Payment.findByIdAndUpdate(finalPayment._id, {
        $set: {
          providerStatus: 'gateway_error',
          failureDescription: error.message || 'Gateway order creation error',
        },
      });
      throw error instanceof ApiError
        ? error
        : new ApiError(
            502,
            'Razorpay order creation failed or timed out. Please retry shortly.',
            'RAZORPAY_GATEWAY_ERROR'
          );
    }
  }

  return {
    payment: sanitizePayment(finalPayment),
    purchaseOrder: sanitizePurchaseOrder(finalOrder),
    checkout: buildSafeCheckoutConfig({
      provider,
      payment: finalPayment,
      description: formatCheckoutEntityContext({ payment: finalPayment, purchaseOrder: finalOrder }),
    }),
    idempotent: Boolean(draftResult.idempotent),
  };
}

export async function verifyRazorpayCheckout({
  actorUser,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) {
  const payment = await Payment.findOne({ providerOrderId: razorpayOrderId });
  if (!payment) {
    throw new ApiError(404, 'No payment record found for this Razorpay order.', 'PAYMENT_NOT_FOUND');
  }

  if (payment.provider !== 'RAZORPAY') {
    throw new ApiError(
      400,
      'Razorpay verification is only applicable to Razorpay payments.',
      'INVALID_PAYMENT_PROVIDER'
    );
  }

  const payerId =
    payment.targetType === 'BOOKING' ? payment.renterId?.toString() : payment.buyerId?.toString();
  if (!payerId || payerId !== actorUser.id) {
    throw new ApiError(
      403,
      'Only the initiating student can verify this Razorpay checkout payment.',
      'PAYMENT_VERIFICATION_FORBIDDEN'
    );
  }

  const provider = getPaymentProvider('RAZORPAY');
  const signatureValid = provider.verifyCheckoutSignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  });

  if (!signatureValid) {
    throw new ApiError(
      400,
      'Invalid Razorpay checkout signature. Payment cannot be verified.',
      'INVALID_PAYMENT_SIGNATURE'
    );
  }

  const gatewayPayment = await provider.fetchPayment(razorpayPaymentId);
  if (!gatewayPayment || gatewayPayment.id !== razorpayPaymentId) {
    throw new ApiError(
      502,
      'Razorpay payment verification failed while querying payment status.',
      'RAZORPAY_PAYMENT_LOOKUP_FAILED'
    );
  }

  if (gatewayPayment.order_id && gatewayPayment.order_id !== razorpayOrderId) {
    throw new ApiError(
      409,
      'Razorpay payment order_id does not match the CampusX order.',
      'RAZORPAY_ORDER_MISMATCH'
    );
  }

  const result = await applyGatewayPaymentState({
    paymentId: payment._id,
    gatewayPayment,
    checkoutSignatureVerified: true,
    actorUser,
    reasonPrefix: 'Razorpay Test Mode',
  });

  return {
    verified: !result.failed,
    captured: Boolean(result.captured),
    authorizedOnly: Boolean(result.authorizedOnly),
    failed: Boolean(result.failed),
    idempotent: Boolean(result.idempotent),
    payment: sanitizePayment(result.payment),
    booking: result.booking ? sanitizeBooking(result.booking) : null,
    serviceOrder: result.serviceOrder ? sanitizeServiceOrder(result.serviceOrder) : null,
    purchaseOrder: result.purchaseOrder ? sanitizePurchaseOrder(result.purchaseOrder) : null,
    depositHold: result.depositHold ? sanitizeDepositHold(result.depositHold) : null,
  };
}

async function applyRefundWebhookEvent({ refundEntity }) {
  if (!refundEntity?.id) {
    return;
  }

  const now = new Date();
  const refundStatus = String(refundEntity.status || '').toLowerCase();

  await runInTransaction(async (session) => {
    const refundDoc = await Refund.findOne({ providerRefundId: refundEntity.id }).session(session);
    if (!refundDoc) {
      return;
    }

    const payment = await Payment.findById(refundDoc.paymentId).session(session);
    if (!payment) {
      return;
    }

    if (refundStatus === 'processed') {
      refundDoc.status = 'PROCESSED';
      refundDoc.processedAt = refundDoc.processedAt || now;
      refundDoc.failureReason = '';
      await refundDoc.save({ session });
    } else if (refundStatus === 'failed') {
      refundDoc.status = 'FAILED';
      refundDoc.failureReason = 'Razorpay test refund failed at gateway.';
      await refundDoc.save({ session });
    }

    const [processedAgg, pendingAgg] = await Promise.all([
      Refund.aggregate([
        { $match: { paymentId: payment._id, status: 'PROCESSED' } },
        { $group: { _id: null, total: { $sum: '$amountPaise' } } },
      ]).session(session),
      Refund.aggregate([
        { $match: { paymentId: payment._id, status: 'PENDING' } },
        { $group: { _id: null, total: { $sum: '$amountPaise' } } },
      ]).session(session),
    ]);

    const refundedTotal = processedAgg[0]?.total || 0;
    const pendingTotal = pendingAgg[0]?.total || 0;

    payment.refundedAmountPaise = refundedTotal;
    if (refundedTotal >= payment.totalPayablePaise) {
      payment.refundStatus = 'FULL';
      payment.status = 'REFUNDED';
    } else if (pendingTotal > 0) {
      payment.refundStatus = 'PENDING';
      payment.status = refundedTotal > 0 ? 'PARTIALLY_REFUNDED' : 'REFUND_PENDING';
    } else if (refundedTotal > 0) {
      payment.refundStatus = 'PARTIAL';
      payment.status = 'PARTIALLY_REFUNDED';
    } else {
      payment.refundStatus = 'NONE';
      payment.status = 'SUCCEEDED';
    }

    await payment.save({ session });

    if (payment.targetType === 'PURCHASE' && payment.purchaseOrderId) {
      const po = await PurchaseOrder.findById(payment.purchaseOrderId).session(session);
      if (po) {
        if (refundedTotal >= payment.totalPayablePaise) {
          po.orderStatus = 'REFUNDED';
          po.paymentStatus = 'REFUNDED';
          po.refundStatus = 'FULL';
          po.refundedAmountPaise = refundedTotal;
        } else if (pendingTotal > 0) {
          po.orderStatus = 'REFUND_PENDING';
          po.paymentStatus = 'REFUND_PENDING';
          po.refundStatus = 'PENDING';
          po.refundedAmountPaise = refundedTotal;
        } else if (refundedTotal > 0) {
          po.refundStatus = 'PARTIAL';
          po.refundedAmountPaise = refundedTotal;
        }
        await po.save({ session });
      }
    }
  });
}

export async function processRazorpayWebhook({ rawBody, signature, eventIdHeader }) {
  const provider = getPaymentProvider('RAZORPAY');
  const signatureValid = provider.verifyWebhookSignature({ rawBody, signature });

  if (!signatureValid) {
    throw new ApiError(
      401,
      'Invalid Razorpay webhook signature.',
      'INVALID_WEBHOOK_SIGNATURE'
    );
  }

  let payload;
  try {
    const rawStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody || '');
    payload = JSON.parse(rawStr);
  } catch {
    throw new ApiError(400, 'Malformed Razorpay webhook JSON payload.', 'INVALID_WEBHOOK_PAYLOAD');
  }

  const eventType = String(payload?.event || '').trim();
  const paymentEntity = payload?.payload?.payment?.entity || null;
  const orderEntity = payload?.payload?.order?.entity || null;
  const refundEntity = payload?.payload?.refund?.entity || null;

  const providerEventId =
    (typeof eventIdHeader === 'string' && eventIdHeader.trim()) ||
    (typeof payload?.event_id === 'string' && payload.event_id.trim()) ||
    crypto
      .createHash('sha256')
      .update(Buffer.isBuffer(rawBody) ? rawBody : String(rawBody || ''))
      .digest('hex');

  const providerOrderId = paymentEntity?.order_id || orderEntity?.id || null;
  const providerPaymentId = paymentEntity?.id || refundEntity?.payment_id || null;
  const providerRefundId = refundEntity?.id || null;

  let webhookDoc;
  try {
    webhookDoc = await RazorpayWebhookEvent.create({
      provider: 'RAZORPAY',
      providerEnvironment: 'TEST',
      providerEventId,
      eventType: eventType || 'unknown',
      providerOrderId,
      providerPaymentId,
      providerRefundId,
      signatureVerified: true,
      processingStatus: 'RECEIVED',
      receivedAt: new Date(),
    });
  } catch (error) {
    if (error?.code === 11000) {
      const existing = await RazorpayWebhookEvent.findOne({ providerEventId });
      if (existing && existing.processingStatus !== 'FAILED') {
        return {
          received: true,
          duplicate: true,
          providerEventId,
          eventType: existing.eventType,
        };
      }
      webhookDoc = existing;
    } else {
      throw error;
    }
  }

  try {
    if (eventType === 'payment.authorized' && paymentEntity) {
      const payment = providerOrderId
        ? await Payment.findOne({ providerOrderId, provider: 'RAZORPAY' })
        : providerPaymentId
          ? await Payment.findOne({ providerPaymentId, provider: 'RAZORPAY' })
          : null;
      if (payment) {
        await applyGatewayPaymentState({
          paymentId: payment._id,
          gatewayPayment: { ...paymentEntity, status: 'authorized' },
          reasonPrefix: 'Razorpay webhook',
        });
      }
    } else if ((eventType === 'payment.captured' || eventType === 'order.paid') && (paymentEntity || orderEntity)) {
      const payment = providerOrderId
        ? await Payment.findOne({ providerOrderId, provider: 'RAZORPAY' })
        : providerPaymentId
          ? await Payment.findOne({ providerPaymentId, provider: 'RAZORPAY' })
          : null;

      if (payment) {
        const normalizedEntity = paymentEntity
          ? { ...paymentEntity, status: 'captured' }
          : {
              id: payment.providerPaymentId || `order_paid_${orderEntity.id}`,
              order_id: orderEntity.id,
              amount: orderEntity.amount_paid ?? orderEntity.amount,
              currency: orderEntity.currency,
              status: 'captured',
              method: payment.paymentMethod,
            };

        await applyGatewayPaymentState({
          paymentId: payment._id,
          gatewayPayment: normalizedEntity,
          reasonPrefix: 'Razorpay webhook',
        });
      }
    } else if (eventType === 'payment.failed' && paymentEntity) {
      const payment = providerOrderId
        ? await Payment.findOne({ providerOrderId, provider: 'RAZORPAY' })
        : providerPaymentId
          ? await Payment.findOne({ providerPaymentId, provider: 'RAZORPAY' })
          : null;
      if (payment) {
        await applyGatewayPaymentState({
          paymentId: payment._id,
          gatewayPayment: { ...paymentEntity, status: 'failed' },
          reasonPrefix: 'Razorpay webhook',
        });
      }
    } else if (
      (eventType === 'refund.processed' || eventType === 'refund.failed') &&
      refundEntity
    ) {
      await applyRefundWebhookEvent({ refundEntity });
    } else {
      if (webhookDoc) {
        webhookDoc.processingStatus = 'IGNORED_UNHANDLED';
        webhookDoc.processedAt = new Date();
        await webhookDoc.save();
      }
      return {
        received: true,
        duplicate: false,
        handled: false,
        providerEventId,
        eventType,
      };
    }

    if (webhookDoc) {
      webhookDoc.processingStatus = 'PROCESSED';
      webhookDoc.processedAt = new Date();
      webhookDoc.lastError = '';
      await webhookDoc.save();
    }

    return {
      received: true,
      duplicate: false,
      handled: true,
      providerEventId,
      eventType,
    };
  } catch (error) {
    if (webhookDoc) {
      webhookDoc.processingStatus = 'FAILED';
      webhookDoc.lastError = (error?.message || 'Webhook processing error').slice(0, 500);
      await webhookDoc.save();
    }
    throw error;
  }
}

export async function reconcileAndGetPaymentStatus({ user, paymentId }) {
  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw new ApiError(404, 'Payment record not found.', 'PAYMENT_NOT_FOUND');
  }

  const participantIds = [
    payment.renterId?.toString(),
    payment.ownerId?.toString(),
    payment.buyerId?.toString(),
    payment.providerId?.toString(),
    payment.ownerId?.toString(),
  ].filter(Boolean);

  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
  const isParticipant = participantIds.includes(user.id);

  if (!isParticipant && !isAdmin) {
    throw new ApiError(403, 'You are not authorized to inspect this payment status.', 'PAYMENT_ACCESS_DENIED');
  }

  if (user.role === 'ADMIN' && !isParticipant) {
    assertAdminCollegeScopeMatch(
      user,
      payment.collegeId,
      'Admins can only reconcile payments within their own college.'
    );
  }

  let reconciled = false;
  let finalPayment = payment;
  let bookingDoc = payment.bookingId ? await Booking.findById(payment.bookingId) : null;
  let orderDoc = payment.serviceOrderId ? await ServiceOrder.findById(payment.serviceOrderId) : null;
  let purchaseOrderDoc = payment.purchaseOrderId
    ? await PurchaseOrder.findById(payment.purchaseOrderId)
    : null;

  if (
    payment.provider === 'RAZORPAY' &&
    OPEN_PAYMENT_STATUSES.includes(payment.status) &&
    payment.providerOrderId
  ) {
    try {
      const provider = getPaymentProvider('RAZORPAY');
      if (payment.providerPaymentId) {
        const gwPayment = await provider.fetchPayment(payment.providerPaymentId);
        if (gwPayment) {
          const applied = await applyGatewayPaymentState({
            paymentId: payment._id,
            gatewayPayment: gwPayment,
            reasonPrefix: 'Razorpay status reconciliation',
          });
          finalPayment = applied.payment;
          bookingDoc = applied.booking || bookingDoc;
          orderDoc = applied.serviceOrder || orderDoc;
          purchaseOrderDoc = applied.purchaseOrder || purchaseOrderDoc;
          reconciled = true;
        }
      } else if (typeof provider.fetchOrderPayments === 'function') {
        const gwOrder = await provider.fetchOrder(payment.providerOrderId);
        const orderPayments = await provider.fetchOrderPayments(payment.providerOrderId);
        const items = orderPayments?.items || orderPayments || [];
        const preferred =
          items.find((p) => p.status === 'captured') ||
          items.find((p) => p.status === 'authorized') ||
          items.find((p) => p.status === 'failed');

        if (preferred) {
          const applied = await applyGatewayPaymentState({
            paymentId: payment._id,
            gatewayPayment: preferred,
            reasonPrefix: 'Razorpay status reconciliation',
          });
          finalPayment = applied.payment;
          bookingDoc = applied.booking || bookingDoc;
          orderDoc = applied.serviceOrder || orderDoc;
          purchaseOrderDoc = applied.purchaseOrder || purchaseOrderDoc;
          reconciled = true;
        } else if (gwOrder?.status) {
          finalPayment.providerStatus = gwOrder.status;
          await finalPayment.save();
          reconciled = true;
        }
      }
    } catch {
      reconciled = false;
    }
  }

  return {
    payment: sanitizePayment(finalPayment),
    booking: bookingDoc ? sanitizeBooking(bookingDoc) : null,
    serviceOrder: orderDoc ? sanitizeServiceOrder(orderDoc) : null,
    purchaseOrder: purchaseOrderDoc ? sanitizePurchaseOrder(purchaseOrderDoc) : null,
    reconciled,
  };
}

export async function initiateRazorpayRefund({
  adminUser,
  paymentId,
  amountPaise,
  reasonCategory,
  reasonNote,
  idempotencyKey = null,
}) {
  if (!['ADMIN', 'SUPER_ADMIN'].includes(adminUser.role)) {
    throw new ApiError(403, 'Only administrators can issue gateway refunds.', 'ADMIN_REQUIRED');
  }

  const cleanIdempotencyKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 128)
      : null;

  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    throw new ApiError(400, 'Refund amount must be a positive integer in paise.', 'INVALID_REFUND_AMOUNT');
  }

  const provider = getPaymentProvider('RAZORPAY');

  const prepared = await runInTransaction(async (session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) {
      throw new ApiError(404, 'Payment record not found.', 'PAYMENT_NOT_FOUND');
    }

    if (adminUser.role === 'ADMIN') {
      assertAdminCollegeScopeMatch(
        adminUser,
        payment.collegeId,
        'Admins can only issue refunds for payments within their own college.'
      );
    }

    if (payment.provider !== 'RAZORPAY') {
      throw new ApiError(
        400,
        'Gateway refunds only apply to Razorpay Test Mode payments. Mock transactions settle via the virtual ledger.',
        'MOCK_GATEWAY_REFUND_NOT_SUPPORTED'
      );
    }

    if (!PAID_PAYMENT_STATUSES.includes(payment.status) || !payment.providerPaymentId) {
      throw new ApiError(
        409,
        `Cannot refund payment while status is ${payment.status}. Only captured Razorpay payments can be refunded.`,
        'PAYMENT_NOT_CAPTURED'
      );
    }

    if (cleanIdempotencyKey) {
      const existingByKey = await Refund.findOne({
        paymentId: payment._id,
        idempotencyKey: cleanIdempotencyKey,
      }).session(session);
      if (existingByKey) {
        if (existingByKey.amountPaise !== amountPaise || existingByKey.reasonCategory !== reasonCategory) {
          throw new ApiError(
            409,
            'Idempotency-Key was already used for a different refund payload.',
            'IDEMPOTENCY_KEY_CONFLICT'
          );
        }
        return { existingRefund: existingByKey, payment, idempotent: true };
      }
    }

    const existingRefunds = await Refund.find({
      paymentId: payment._id,
      status: { $in: ['PENDING', 'PROCESSED'] },
    }).session(session);
    const reservedPaise = existingRefunds.reduce((sum, r) => sum + (r.amountPaise || 0), 0);
    const refundableBalance = payment.totalPayablePaise - reservedPaise;

    if (amountPaise > refundableBalance) {
      throw new ApiError(
        400,
        `Requested refund (${amountPaise} paise) exceeds remaining refundable balance (${refundableBalance} paise).`,
        'REFUND_EXCEEDS_BALANCE'
      );
    }

    let disputeId = null;
    if (payment.targetType === 'BOOKING') {
      const booking = await Booking.findById(payment.bookingId).session(session);
      if (!booking) {
        throw new ApiError(404, 'Associated booking not found.', 'BOOKING_NOT_FOUND');
      }

      if (reasonCategory === 'DISPUTE_SETTLEMENT') {
        const dispute = await Dispute.findOne({ bookingId: booking._id }).session(session);
        if (!dispute || dispute.status !== 'RESOLVED') {
          throw new ApiError(
            409,
            'A resolved dispute record is required before issuing a dispute settlement refund.',
            'DISPUTE_NOT_RESOLVED'
          );
        }

        const hold = await DepositHold.findById(dispute.depositHoldId).session(session);
        if (!hold || hold.heldAmountPaise === 0 || dispute.refundAmountPaise <= 0) {
          throw new ApiError(
            409,
            'Cannot issue a gateway dispute refund when no deposit was collected or approved for refund.',
            'NO_REFUNDABLE_DEPOSIT'
          );
        }

        const disputeRefundedSoFar = existingRefunds
          .filter((r) => r.reasonCategory === 'DISPUTE_SETTLEMENT')
          .reduce((sum, r) => sum + r.amountPaise, 0);
        if (disputeRefundedSoFar + amountPaise > dispute.refundAmountPaise) {
          throw new ApiError(
            400,
            `Dispute refund total cannot exceed the resolved dispute refund amount (${dispute.refundAmountPaise} paise).`,
            'DISPUTE_REFUND_LIMIT_EXCEEDED'
          );
        }
        disputeId = dispute._id;
      } else if (reasonCategory === 'BOOKING_CANCELLATION') {
        if (booking.status !== 'CANCELLED') {
          throw new ApiError(
            409,
            `Booking cancellation refund requires status CANCELLED (current: ${booking.status}).`,
            'BOOKING_NOT_CANCELLED'
          );
        }
      } else if (reasonCategory === 'ADMIN_ADJUSTMENT') {
        if (!['CONFIRMED', 'COMPLETED', 'CANCELLED'].includes(booking.status)) {
          throw new ApiError(
            409,
            `Admin refund adjustment is not permitted while booking status is ${booking.status}.`,
            'INVALID_BOOKING_STATE_FOR_REFUND'
          );
        }
      } else {
        throw new ApiError(400, 'Invalid refund reason category for booking payment.', 'INVALID_REFUND_REASON');
      }
    } else if (payment.targetType === 'SERVICE_ORDER') {
      const order = await ServiceOrder.findById(payment.serviceOrderId).session(session);
      if (!order) {
        throw new ApiError(404, 'Associated service order not found.', 'SERVICE_ORDER_NOT_FOUND');
      }

      if (reasonCategory === 'SERVICE_ORDER_CANCELLATION') {
        if (order.status !== 'CANCELLED') {
          throw new ApiError(
            409,
            `Service order cancellation refund requires status CANCELLED (current: ${order.status}).`,
            'SERVICE_ORDER_NOT_CANCELLED'
          );
        }
      } else if (reasonCategory === 'ADMIN_ADJUSTMENT') {
        if (!['IN_PROGRESS', 'SUBMITTED', 'REVISION_REQUESTED', 'COMPLETED', 'CANCELLED'].includes(order.status)) {
          throw new ApiError(
            409,
            `Admin refund adjustment is not permitted while service order status is ${order.status}.`,
            'INVALID_SERVICE_ORDER_STATE_FOR_REFUND'
          );
        }
      } else {
        throw new ApiError(
          400,
          'Invalid refund reason category for service order payment.',
          'INVALID_REFUND_REASON'
        );
      }
    } else if (payment.targetType === 'PURCHASE') {
      const purchaseOrder = await PurchaseOrder.findById(payment.purchaseOrderId).session(session);
      if (!purchaseOrder) {
        throw new ApiError(404, 'Associated purchase order not found.', 'PURCHASE_ORDER_NOT_FOUND');
      }

      if (reasonCategory === 'PURCHASE_CANCELLATION') {
        if (!['CANCELLED', 'REFUND_PENDING', 'REFUNDED'].includes(purchaseOrder.orderStatus)) {
          throw new ApiError(
            409,
            `Purchase cancellation refund requires status CANCELLED or REFUND_PENDING (current: ${purchaseOrder.orderStatus}).`,
            'PURCHASE_ORDER_NOT_CANCELLED'
          );
        }
      } else if (reasonCategory === 'ADMIN_ADJUSTMENT') {
        if (
          !['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED', 'CANCELLED'].includes(
            purchaseOrder.orderStatus
          )
        ) {
          throw new ApiError(
            409,
            `Admin refund adjustment is not permitted while purchase order status is ${purchaseOrder.orderStatus}.`,
            'INVALID_PURCHASE_ORDER_STATE_FOR_REFUND'
          );
        }
      } else {
        throw new ApiError(
          400,
          'Invalid refund reason category for purchase payment.',
          'INVALID_REFUND_REASON'
        );
      }
    }

    const [refund] = await Refund.create(
      [
        {
          paymentId: payment._id,
          targetType: payment.targetType,
          bookingId: payment.bookingId,
          serviceOrderId: payment.serviceOrderId,
          purchaseOrderId: payment.purchaseOrderId,
          disputeId,
          collegeId: payment.collegeId,
          provider: 'RAZORPAY',
          providerEnvironment: 'TEST',
          providerPaymentId: payment.providerPaymentId,
          amountPaise,
          currency: payment.currency,
          status: 'PENDING',
          reasonCategory,
          reasonNote,
          idempotencyKey: cleanIdempotencyKey,
          initiatedBy: adminUser.id,
        },
      ],
      { session }
    );

    payment.refundStatus = 'PENDING';
    if (payment.refundedAmountPaise === 0) {
      payment.status = 'REFUND_PENDING';
    }
    await payment.save({ session });

    return { refund, payment, idempotent: false };
  });

  if (prepared.idempotent) {
    return {
      refund: sanitizeRefund(prepared.existingRefund),
      payment: sanitizePayment(prepared.payment),
      idempotent: true,
    };
  }

  let gatewayRefund;
  try {
    gatewayRefund = await provider.createRefund({
      paymentId: prepared.payment.providerPaymentId,
      amountPaise,
      notes: {
        targetType: prepared.payment.targetType,
        paymentId: prepared.payment._id.toString(),
        refundId: prepared.refund._id.toString(),
        reasonCategory,
      },
    });
  } catch (error) {
    await runInTransaction(async (session) => {
      await Refund.findByIdAndUpdate(
        prepared.refund._id,
        {
          $set: {
            status: 'FAILED',
            failureReason: (error?.message || 'Razorpay refund rejected').slice(0, 300),
          },
        },
        { session }
      );
      const pmt = await Payment.findById(prepared.payment._id).session(session);
      if (pmt) {
        if (pmt.refundedAmountPaise > 0) {
          pmt.refundStatus = pmt.refundedAmountPaise >= pmt.totalPayablePaise ? 'FULL' : 'PARTIAL';
          pmt.status = pmt.refundedAmountPaise >= pmt.totalPayablePaise ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
        } else {
          pmt.refundStatus = 'NONE';
          pmt.status = 'SUCCEEDED';
        }
        await pmt.save({ session });
      }
    });
    throw error;
  }

  const gwIsProcessed = String(gatewayRefund?.status || 'processed').toLowerCase() === 'processed';

  const finalized = await runInTransaction(async (session) => {
    const refund = await Refund.findByIdAndUpdate(
      prepared.refund._id,
      {
        $set: {
          providerRefundId: gatewayRefund.id,
          status: gwIsProcessed ? 'PROCESSED' : 'PENDING',
          processedAt: gwIsProcessed ? new Date() : null,
          failureReason: '',
        },
      },
      { new: true, session }
    );

    const payment = await Payment.findById(prepared.payment._id).session(session);
    const processedAgg = await Refund.aggregate([
      { $match: { paymentId: payment._id, status: 'PROCESSED' } },
      { $group: { _id: null, total: { $sum: '$amountPaise' } } },
    ]).session(session);

    const refundedTotal = processedAgg[0]?.total || 0;
    payment.refundedAmountPaise = refundedTotal;
    if (refundedTotal >= payment.totalPayablePaise) {
      payment.refundStatus = 'FULL';
      payment.status = 'REFUNDED';
    } else if (refundedTotal > 0) {
      payment.refundStatus = 'PARTIAL';
      payment.status = 'PARTIALLY_REFUNDED';
    } else {
      payment.refundStatus = 'PENDING';
      payment.status = 'REFUND_PENDING';
    }
    await payment.save({ session });

    const recipientId =
      payment.targetType === 'BOOKING' ? payment.renterId : payment.buyerId;
    const notifEntityType =
      payment.targetType === 'PURCHASE' ? 'PURCHASE_ORDER' : payment.targetType;
    const targetRefId = payment.bookingId || payment.serviceOrderId || payment.purchaseOrderId;
    const notifResult = await createNotification({
      recipientId,
      collegeId: payment.collegeId,
      actorId: adminUser.id,
      type: NOTIFICATION_TYPE.PAYMENT_REFUND_UPDATED,
      title: gwIsProcessed ? 'Test refund processed' : 'Test refund initiated',
      message: `A Razorpay Test Mode refund (${refund.providerRefundId}) was ${
        gwIsProcessed ? 'processed' : 'initiated'
      } for your payment.`,
      entityType: notifEntityType,
      entityId: targetRefId,
      idempotencyKey: `razorpay_refund:${refund._id.toString()}:${refund.status}`,
      session,
    });

    await recordAuditLog({
      actorUser: adminUser,
      action: 'RAZORPAY_TEST_REFUND_ISSUED',
      targetType: notifEntityType,
      targetId: targetRefId,
      collegeId: payment.collegeId,
      reason: reasonNote,
      metadata: {
        paymentId: payment._id.toString(),
        refundId: refund._id.toString(),
        providerRefundId: refund.providerRefundId,
        amountPaise,
        reasonCategory,
        refundStatus: refund.status,
      },
      session,
    });

    return {
      refund,
      payment,
      notifications: notifResult.created ? [notifResult.notification] : [],
    };
  });

  for (const notif of finalized.notifications || []) {
    emitNotificationEvent(notif);
  }

  if (finalized.payment?.targetType === 'BOOKING' && finalized.payment?.bookingId) {
    emitBookingDomainEvents({
      booking: {
        _id: finalized.payment.bookingId,
        ownerId: finalized.payment.ownerId,
        renterId: finalized.payment.renterId,
        collegeId: finalized.payment.collegeId,
        status: finalized.payment.status,
      },
      action: 'REFUND_UPDATED',
      payment: finalized.payment,
    });
  }

  return {
    refund: sanitizeRefund(finalized.refund),
    payment: sanitizePayment(finalized.payment),
    idempotent: false,
  };
}

export async function listPaymentRefunds({ user, paymentId }) {
  const payment = await Payment.findById(paymentId).select(
    'renterId ownerId buyerId providerId collegeId'
  );
  if (!payment) {
    throw new ApiError(404, 'Payment record not found.', 'PAYMENT_NOT_FOUND');
  }

  const participantIds = [
    payment.renterId?.toString(),
    payment.ownerId?.toString(),
    payment.buyerId?.toString(),
    payment.providerId?.toString(),
  ].filter(Boolean);

  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
  const isParticipant = participantIds.includes(user.id);

  if (!isParticipant && !isAdmin) {
    throw new ApiError(403, 'You are not authorized to view refunds for this payment.', 'PAYMENT_ACCESS_DENIED');
  }

  if (user.role === 'ADMIN' && !isParticipant) {
    assertAdminCollegeScopeMatch(
      user,
      payment.collegeId,
      'Admins can only view refunds within their own college.'
    );
  }

  const refunds = await Refund.find({ paymentId }).sort({ createdAt: -1 });
  return { refunds: refunds.map(sanitizeRefund) };
}
