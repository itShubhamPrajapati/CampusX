import crypto from 'node:crypto';
import { College } from '../../models/College.js';
import { OPEN_PAYMENT_STATUSES, PAID_PAYMENT_STATUSES, Payment } from '../../models/Payment.js';
import { PurchaseOrder, sanitizePurchaseOrder } from '../../models/PurchaseOrder.js';
import { Refund, sanitizeRefund } from '../../models/Refund.js';
import { RentalItem } from '../../models/RentalItem.js';
import { ApiError } from '../../utils/ApiError.js';
import { runInTransaction } from '../../utils/transaction.js';
import { recordAuditLog } from '../admin/adminAudit.service.js';
import { assertAdminCollegeScopeMatch } from '../admin/adminScope.js';
import { getEffectivePlatformSettings } from '../admin/platformSettings.service.js';
import { verifyReplicaSetTransactionSupport } from '../bookings/booking.service.js';
import { createAndEmitNotification } from '../notifications/notification.service.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';
import { getPaymentProvider } from '../payments/providers/payment.provider.js';
import { assertConsentNotWithdrawn } from '../privacy/consent.service.js';
import { DPDP_PURPOSE_KEYS } from '../privacy/privacy.config.js';

const SAFE_USER_SELECT = 'fullName department academicYear profileImage';
const PURCHASE_RESERVATION_TTL_MS = 30 * 60 * 1000;

function generatePurchaseOrderNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CXP-${datePart}-${randomPart}`;
}

export function computePurchaseFingerprint({ listingId, quantity, fulfillmentMethod }) {
  return crypto
    .createHash('sha256')
    .update(`PURCHASE|${String(listingId)}|${quantity}|${fulfillmentMethod}`)
    .digest('hex');
}

function buildPaginationMeta({ page, limit, total }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}

async function populateOrder(doc) {
  await doc.populate('buyerId', SAFE_USER_SELECT);
  await doc.populate('sellerId', SAFE_USER_SELECT);
  await doc.populate('collegeId', 'name storeName');
  return sanitizePurchaseOrder(doc);
}

export async function createPurchaseOrder(buyerUser, payload, idempotencyKey) {
  await assertConsentNotWithdrawn(
    buyerUser.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transactions consent is withdrawn. Re-grant consent in Privacy Center to place orders.'
  );

  const normalizedKey = String(idempotencyKey || '').trim();
  if (normalizedKey.length < 8 || normalizedKey.length > 128) {
    throw new ApiError(
      400,
      'A valid Idempotency-Key header (8-128 characters) is required.',
      'IDEMPOTENCY_KEY_REQUIRED'
    );
  }

  const quantity = Number(payload.quantity || 1);
  const preloadedListing = await RentalItem.findById(payload.listingId).select(
    '_id ownerId collegeId sellerType listingType status moderationStatus salePricePaise availableQuantity pickupLocation pickupInstructions'
  );

  if (!preloadedListing) {
    throw new ApiError(404, 'Product listing not found.', 'LISTING_NOT_FOUND');
  }

  const userCollegeId = buyerUser?.collegeId ? String(buyerUser.collegeId) : '';
  const itemCollegeId = preloadedListing.collegeId ? String(preloadedListing.collegeId) : '';
  if (!userCollegeId || itemCollegeId !== userCollegeId) {
    throw new ApiError(
      403,
      'You can only purchase products listed inside your verified college.',
      'COLLEGE_ACCESS_DENIED'
    );
  }

  if (
    preloadedListing.sellerType === 'STUDENT' &&
    String(preloadedListing.ownerId) === String(buyerUser.id)
  ) {
    throw new ApiError(400, 'You cannot purchase your own listing.', 'SELF_PURCHASE_NOT_ALLOWED');
  }

  const settings = await getEffectivePlatformSettings();
  if (!settings.marketplaceSalesEnabled) {
    throw new ApiError(
      503,
      'Marketplace purchases are temporarily paused for maintenance.',
      'MARKETPLACE_SALES_DISABLED'
    );
  }
  if (preloadedListing.sellerType === 'COLLEGE' && !settings.collegeStoreEnabled) {
    throw new ApiError(
      503,
      'Official College Store purchases are temporarily paused for maintenance.',
      'COLLEGE_STORE_DISABLED'
    );
  }

  const fulfillmentMethod =
    payload.fulfillmentMethod ||
    (preloadedListing.sellerType === 'COLLEGE' ? 'COLLEGE_STORE_COUNTER' : 'CAMPUS_PICKUP');

  const requestFingerprint = computePurchaseFingerprint({
    listingId: payload.listingId,
    quantity,
    fulfillmentMethod,
  });

  const existingByKey = await PurchaseOrder.findOne({
    buyerId: buyerUser.id,
    idempotencyKey: normalizedKey,
  })
    .populate('buyerId', SAFE_USER_SELECT)
    .populate('sellerId', SAFE_USER_SELECT)
    .populate('collegeId', 'name storeName');

  if (existingByKey) {
    if (existingByKey.requestFingerprint === requestFingerprint) {
      return { order: sanitizePurchaseOrder(existingByKey), idempotentReplay: true };
    }
    throw new ApiError(
      409,
      'Idempotency-Key has already been used for a different purchase request.',
      'IDEMPOTENCY_CONFLICT'
    );
  }

  await verifyReplicaSetTransactionSupport();

  const collegeDoc = await College.findOne({ _id: preloadedListing.collegeId, status: 'ACTIVE' })
    .select('name storeName status')
    .lean();
  if (!collegeDoc) {
    throw new ApiError(403, 'College is currently inactive.', 'INACTIVE_COLLEGE');
  }

  const txResult = await runInTransaction(async (session) => {
    const now = new Date();

    const txReplay = await PurchaseOrder.findOne({
      buyerId: buyerUser.id,
      idempotencyKey: normalizedKey,
    }).session(session);
    if (txReplay) {
      if (txReplay.requestFingerprint === requestFingerprint) {
        return { order: txReplay, replay: true };
      }
      throw new ApiError(
        409,
        'Idempotency-Key has already been used for a different purchase request.',
        'IDEMPOTENCY_CONFLICT'
      );
    }

    const currentListing = await RentalItem.findById(payload.listingId).session(session);
    if (
      !currentListing ||
      currentListing.status !== 'ACTIVE' ||
      currentListing.moderationStatus !== 'APPROVED'
    ) {
      throw new ApiError(
        400,
        'This product is not active or approved for purchase.',
        'LISTING_NOT_PURCHASABLE'
      );
    }

    if (!['SALE', 'SALE_AND_RENT'].includes(currentListing.listingType) || !currentListing.salePricePaise) {
      throw new ApiError(
        400,
        'This listing is configured for rental only and cannot be purchased.',
        'LISTING_NOT_FOR_SALE'
      );
    }

    if ((currentListing.availableQuantity ?? 0) <= 0) {
      throw new ApiError(409, 'This product is currently out of stock.', 'OUT_OF_STOCK');
    }

    if ((currentListing.availableQuantity ?? 0) < quantity) {
      throw new ApiError(
        409,
        `Only ${currentListing.availableQuantity} unit(s) remain available.`,
        'INSUFFICIENT_STOCK'
      );
    }

    const reservedListing = await RentalItem.findOneAndUpdate(
      {
        _id: currentListing._id,
        status: 'ACTIVE',
        moderationStatus: 'APPROVED',
        listingType: { $in: ['SALE', 'SALE_AND_RENT'] },
        availableQuantity: { $gte: quantity },
      },
      {
        $inc: {
          availableQuantity: -quantity,
          reservedQuantity: quantity,
        },
      },
      { returnDocument: 'after', session }
    );

    if (!reservedListing) {
      throw new ApiError(
        409,
        'Insufficient stock available due to concurrent purchase activity.',
        'INSUFFICIENT_STOCK'
      );
    }

    const unitPricePaise = reservedListing.salePricePaise;
    const lineTotalPaise = unitPricePaise * quantity;
    const storeNameSnapshot =
      reservedListing.sellerType === 'COLLEGE'
        ? collegeDoc.storeName || `${collegeDoc.name} Official Store`
        : null;

    const [createdOrder] = await PurchaseOrder.create(
      [
        {
          orderNumber: generatePurchaseOrderNumber(),
          idempotencyKey: normalizedKey,
          requestFingerprint,
          buyerId: buyerUser.id,
          sellerId: reservedListing.ownerId,
          sellerType: reservedListing.sellerType || 'STUDENT',
          storeNameSnapshot,
          collegeId: reservedListing.collegeId,
          items: [
            {
              listingId: reservedListing._id,
              title: reservedListing.title,
              slug: reservedListing.slug || '',
              category: reservedListing.category,
              subcategory: reservedListing.subcategory || '',
              productCondition: reservedListing.condition,
              sellerType: reservedListing.sellerType || 'STUDENT',
              thumbnailUrl: reservedListing.images?.[0]?.url || null,
              quantity,
              unitPricePaise,
              lineTotalPaise,
            },
          ],
          currency: 'INR',
          subtotalPaise: lineTotalPaise,
          totalPaise: lineTotalPaise,
          paymentStatus: 'PENDING',
          orderStatus: 'PENDING_PAYMENT',
          fulfillmentMethod,
          pickupDetails: {
            location: reservedListing.pickupLocation,
            instructions: reservedListing.pickupInstructions || '',
            note: payload.pickupNote || '',
          },
          reservationExpiresAt: new Date(now.getTime() + PURCHASE_RESERVATION_TTL_MS),
          inventoryReleased: false,
          statusHistory: [
            {
              fromStatus: null,
              toStatus: 'PENDING_PAYMENT',
              actorId: buyerUser.id,
              reason: 'Purchase order created and inventory reserved pending payment',
              changedAt: now,
            },
          ],
        },
      ],
      { session }
    );

    return { order: createdOrder, replay: false };
  });

  const populated = await populateOrder(txResult.order);

  if (!txResult.replay) {
    const recipientId = txResult.order.sellerId;
    await createAndEmitNotification({
      recipientId,
      collegeId: txResult.order.collegeId,
      actorId: buyerUser.id,
      type: NOTIFICATION_TYPE.PURCHASE_ORDER_CREATED,
      title:
        txResult.order.sellerType === 'COLLEGE'
          ? 'New Official College Store order'
          : 'New purchase order received',
      message: `Order ${populated.orderNumber} for "${populated.items[0]?.title}" (qty ${populated.items[0]?.quantity}) is awaiting payment.`,
      entityType: 'PURCHASE_ORDER',
      entityId: populated.id,
      idempotencyKey: `purchase_created:${populated.id}`,
    }).catch(() => {});
  }

  return { order: populated, idempotentReplay: txResult.replay };
}

function assertOrderParticipantOrAdmin(actorUser, order) {
  const isAdmin = actorUser.role === 'ADMIN' || actorUser.role === 'SUPER_ADMIN';
  if (isAdmin) {
    assertAdminCollegeScopeMatch(actorUser, order.collegeId?._id || order.collegeId);
    return { isBuyer: false, isSeller: false, isAdmin: true };
  }

  const buyerIdStr = String(order.buyerId?._id || order.buyerId);
  const sellerIdStr = String(order.sellerId?._id || order.sellerId);
  const actorIdStr = String(actorUser.id);

  if (actorIdStr !== buyerIdStr && (order.sellerType !== 'STUDENT' || actorIdStr !== sellerIdStr)) {
    throw new ApiError(
      403,
      'You do not have permission to access this purchase order.',
      'ORDER_ACCESS_DENIED'
    );
  }

  return {
    isBuyer: actorIdStr === buyerIdStr,
    isSeller: order.sellerType === 'STUDENT' && actorIdStr === sellerIdStr,
    isAdmin: false,
  };
}

export async function getPurchaseOrderById(actorUser, orderId) {
  const order = await PurchaseOrder.findById(orderId)
    .populate('buyerId', SAFE_USER_SELECT)
    .populate('sellerId', SAFE_USER_SELECT)
    .populate('collegeId', 'name storeName');

  if (!order) {
    throw new ApiError(404, 'Purchase order not found.', 'PURCHASE_ORDER_NOT_FOUND');
  }

  assertOrderParticipantOrAdmin(actorUser, order);
  return sanitizePurchaseOrder(order);
}

export async function listMyPurchaseOrders(user, query) {
  const filter = {};
  if (query.role === 'seller') {
    filter.sellerId = user.id;
    filter.sellerType = 'STUDENT';
  } else {
    filter.buyerId = user.id;
  }

  if (query.status && query.status !== 'ALL') {
    filter.orderStatus = query.status;
  }
  if (query.sellerType && query.sellerType !== 'ALL') {
    filter.sellerType = query.sellerType;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    PurchaseOrder.find(filter)
      .populate('buyerId', SAFE_USER_SELECT)
      .populate('sellerId', SAFE_USER_SELECT)
      .populate('collegeId', 'name storeName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    PurchaseOrder.countDocuments(filter),
  ]);

  return {
    orders: docs.map(sanitizePurchaseOrder),
    pagination: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
  };
}

const ALLOWED_FULFILLMENT_TRANSITIONS = {
  CONFIRMED: ['PREPARING', 'READY_FOR_PICKUP'],
  PREPARING: ['READY_FOR_PICKUP'],
  READY_FOR_PICKUP: ['COMPLETED'],
};

export async function transitionPurchaseOrderStatus(actorUser, orderId, { status: nextStatus, reason = '' }) {
  const order = await PurchaseOrder.findById(orderId);
  if (!order) {
    throw new ApiError(404, 'Purchase order not found.', 'PURCHASE_ORDER_NOT_FOUND');
  }

  const { isBuyer, isSeller, isAdmin } = assertOrderParticipantOrAdmin(actorUser, order);
  const canSellerAct = order.sellerType === 'COLLEGE' ? isAdmin : isSeller;

  if (nextStatus === 'PREPARING' || nextStatus === 'READY_FOR_PICKUP') {
    if (!canSellerAct) {
      throw new ApiError(
        403,
        order.sellerType === 'COLLEGE'
          ? 'Only authorized College Store administrators can advance store fulfillment.'
          : 'Only the seller can mark this order preparing or ready for pickup.',
        'FORBIDDEN_ORDER_TRANSITION'
      );
    }
  } else if (nextStatus === 'COMPLETED') {
    if (!isBuyer && !canSellerAct) {
      throw new ApiError(
        403,
        'Only the buyer or authorized seller can confirm order pickup completion.',
        'FORBIDDEN_ORDER_TRANSITION'
      );
    }
  }

  const allowedNext = ALLOWED_FULFILLMENT_TRANSITIONS[order.orderStatus] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new ApiError(
      409,
      `Order cannot transition from ${order.orderStatus} to ${nextStatus}.`,
      'INVALID_ORDER_STATE'
    );
  }

  const now = new Date();
  const prevStatus = order.orderStatus;
  order.orderStatus = nextStatus;
  if (nextStatus === 'PREPARING') order.preparingAt = now;
  if (nextStatus === 'READY_FOR_PICKUP') order.readyForPickupAt = now;
  if (nextStatus === 'COMPLETED') order.completedAt = now;

  order.statusHistory.push({
    fromStatus: prevStatus,
    toStatus: nextStatus,
    actorId: actorUser.id,
    reason: reason || `Order status updated to ${nextStatus}`,
    changedAt: now,
  });

  await order.save();

  if (isAdmin) {
    await recordAuditLog({
      actorId: actorUser.id,
      actorRole: actorUser.role,
      collegeId: order.collegeId,
      action: 'PURCHASE_ORDER_STATUS_UPDATED',
      targetType: 'PURCHASE_ORDER',
      targetId: String(order._id),
      reason: `${prevStatus} -> ${nextStatus}: ${reason || 'Fulfillment update'}`,
    });
  }

  const populated = await populateOrder(order);

  const notifyRecipient = isBuyer ? order.sellerId : order.buyerId;
  await createAndEmitNotification({
    recipientId: notifyRecipient,
    collegeId: order.collegeId,
    actorId: actorUser.id,
    type: NOTIFICATION_TYPE.PURCHASE_ORDER_UPDATED,
    title: `Order ${populated.orderNumber}: ${nextStatus.replace(/_/g, ' ')}`,
    message: `Order "${populated.items[0]?.title}" updated from ${prevStatus} to ${nextStatus}.`,
    entityType: 'PURCHASE_ORDER',
    entityId: populated.id,
    idempotencyKey: `purchase_status:${populated.id}:${nextStatus}`,
  }).catch(() => {});

  return populated;
}

export async function cancelPurchaseOrder(actorUser, orderId, { reason, idempotencyKey = null }) {
  const preloaded = await PurchaseOrder.findById(orderId);
  if (!preloaded) {
    throw new ApiError(404, 'Purchase order not found.', 'PURCHASE_ORDER_NOT_FOUND');
  }

  const { isBuyer, isSeller, isAdmin } = assertOrderParticipantOrAdmin(actorUser, preloaded);
  if (!isBuyer && !isSeller && !isAdmin) {
    throw new ApiError(403, 'Not authorized to cancel this order.', 'ORDER_ACCESS_DENIED');
  }

  if (
    ['CANCELLED', 'REFUNDED', 'REFUND_PENDING', 'COMPLETED', 'DISPUTED'].includes(
      preloaded.orderStatus
    )
  ) {
    throw new ApiError(
      409,
      `Order cannot be cancelled while its status is ${preloaded.orderStatus}.`,
      'ORDER_CANNOT_BE_CANCELLED'
    );
  }

  const cleanIdempotencyKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 128)
      : `cancel:${orderId}:${actorUser.id}`;

  const now = new Date();
  let gatewayRefundCall = null;

  if (preloaded.paymentStatus === 'PAID') {
    const paidPayment = await Payment.findOne({
      targetType: 'PURCHASE',
      purchaseOrderId: preloaded._id,
      status: { $in: PAID_PAYMENT_STATUSES },
    });

    if (paidPayment && paidPayment.provider === 'RAZORPAY' && paidPayment.providerPaymentId) {
      const existingRefund = await Refund.findOne({
        paymentId: paidPayment._id,
        idempotencyKey: cleanIdempotencyKey,
      });
      if (existingRefund) {
        return {
          order: await getPurchaseOrderById(actorUser, orderId),
          refund: sanitizeRefund(existingRefund),
          idempotentReplay: true,
        };
      }

      const provider = getPaymentProvider('RAZORPAY');
      gatewayRefundCall = await provider.createRefund({
        paymentId: paidPayment.providerPaymentId,
        amountPaise: paidPayment.totalPayablePaise,
        speed: 'normal',
        notes: {
          purchaseOrderId: preloaded._id.toString(),
          orderNumber: preloaded.orderNumber,
          reasonCategory: 'PURCHASE_CANCELLATION',
        },
      });
    }
  }

  const txResult = await runInTransaction(async (session) => {
    const order = await PurchaseOrder.findById(orderId).session(session);
    if (!order) {
      throw new ApiError(404, 'Purchase order not found.', 'PURCHASE_ORDER_NOT_FOUND');
    }

    if (
      ['CANCELLED', 'REFUNDED', 'REFUND_PENDING', 'COMPLETED', 'DISPUTED'].includes(
        order.orderStatus
      )
    ) {
      throw new ApiError(
        409,
        `Order cannot be cancelled while status is ${order.orderStatus}.`,
        'ORDER_CANNOT_BE_CANCELLED'
      );
    }

    const prevStatus = order.orderStatus;

    // Release inventory exactly once
    if (!order.inventoryReleased) {
      for (const item of order.items) {
        if (prevStatus === 'PENDING_PAYMENT') {
          await RentalItem.updateOne(
            { _id: item.listingId, reservedQuantity: { $gte: item.quantity } },
            { $inc: { availableQuantity: item.quantity, reservedQuantity: -item.quantity } },
            { session }
          );
        } else {
          await RentalItem.updateOne(
            { _id: item.listingId },
            {
              $inc: {
                availableQuantity: item.quantity,
                soldQuantity: -Math.min(item.quantity, 1000000),
              },
            },
            { session }
          );
          await RentalItem.updateOne(
            { _id: item.listingId, soldQuantity: { $lt: 0 } },
            { $set: { soldQuantity: 0 } },
            { session }
          );
        }
      }
      order.inventoryReleased = true;
    }

    let createdRefund = null;

    if (order.paymentStatus === 'PENDING' || order.paymentStatus === 'FAILED') {
      order.orderStatus = 'CANCELLED';
      order.paymentStatus = 'CANCELLED';
      order.cancellationStatus = 'CANCELLED';
      order.cancellationReason = reason;
      order.cancelledById = actorUser.id;
      order.cancelledAt = now;
      order.reservationExpiresAt = null;
      order.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: 'CANCELLED',
        actorId: actorUser.id,
        reason,
        changedAt: now,
      });

      await Payment.updateMany(
        {
          targetType: 'PURCHASE',
          purchaseOrderId: order._id,
          status: { $in: OPEN_PAYMENT_STATUSES },
        },
        { $set: { status: 'CANCELLED', cancelledAt: now } },
        { session }
      );
    } else {
      const paidPayment = await Payment.findOne({
        targetType: 'PURCHASE',
        purchaseOrderId: order._id,
        status: { $in: PAID_PAYMENT_STATUSES },
      }).session(session);

      if (!paidPayment) {
        throw new ApiError(409, 'Paid payment record could not be located for refund.', 'PAYMENT_NOT_FOUND');
      }

      const gwStatus = String(gatewayRefundCall?.status || '').toLowerCase();
      const isMockOrProcessed =
        paidPayment.provider === 'MOCK' || gwStatus === 'processed';

      const refundStatusValue = isMockOrProcessed ? 'PROCESSED' : 'PENDING';
      const [refundDoc] = await Refund.create(
        [
          {
            paymentId: paidPayment._id,
            targetType: 'PURCHASE',
            purchaseOrderId: order._id,
            collegeId: order.collegeId,
            provider: paidPayment.provider,
            providerEnvironment: paidPayment.providerEnvironment,
            providerPaymentId:
              paidPayment.providerPaymentId || paidPayment.transactionReference || String(paidPayment._id),
            providerRefundId:
              gatewayRefundCall?.id ||
              (paidPayment.provider === 'MOCK'
                ? `mock_rf_${crypto.randomBytes(6).toString('hex')}`
                : null),
            amountPaise: paidPayment.totalPayablePaise,
            currency: 'INR',
            status: refundStatusValue,
            reasonCategory: 'PURCHASE_CANCELLATION',
            reasonNote: reason,
            idempotencyKey: cleanIdempotencyKey,
            initiatedBy: actorUser.id,
            processedAt: isMockOrProcessed ? now : null,
          },
        ],
        { session }
      );
      createdRefund = refundDoc;

      paidPayment.refundedAmountPaise = paidPayment.totalPayablePaise;
      paidPayment.refundStatus = isMockOrProcessed ? 'FULL' : 'PENDING';
      paidPayment.status = isMockOrProcessed ? 'REFUNDED' : 'REFUND_PENDING';
      await paidPayment.save({ session });

      order.orderStatus = isMockOrProcessed ? 'REFUNDED' : 'REFUND_PENDING';
      order.paymentStatus = isMockOrProcessed ? 'REFUNDED' : 'REFUND_PENDING';
      order.refundStatus = isMockOrProcessed ? 'FULL' : 'PENDING';
      order.refundedAmountPaise = paidPayment.totalPayablePaise;
      order.cancellationStatus = 'CANCELLED';
      order.cancellationReason = reason;
      order.cancelledById = actorUser.id;
      order.cancelledAt = now;
      order.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: order.orderStatus,
        actorId: actorUser.id,
        reason: `Order cancelled & refund ${refundStatusValue.toLowerCase()}: ${reason}`,
        changedAt: now,
      });
    }

    await order.save({ session });
    return { order, refund: createdRefund };
  });

  if (isAdmin) {
    await recordAuditLog({
      actorId: actorUser.id,
      actorRole: actorUser.role,
      collegeId: txResult.order.collegeId,
      action: 'PURCHASE_ORDER_CANCELLED',
      targetType: 'PURCHASE_ORDER',
      targetId: String(txResult.order._id),
      reason,
    });
  }

  const populated = await populateOrder(txResult.order);
  const recipientId = isBuyer ? txResult.order.sellerId : txResult.order.buyerId;

  await createAndEmitNotification({
    recipientId,
    collegeId: txResult.order.collegeId,
    actorId: actorUser.id,
    type: NOTIFICATION_TYPE.PURCHASE_ORDER_CANCELLED,
    title: `Purchase order ${populated.orderNumber} ${populated.orderStatus.toLowerCase()}`,
    message: `Order "${populated.items[0]?.title}" was cancelled: ${reason}`,
    entityType: 'PURCHASE_ORDER',
    entityId: populated.id,
    idempotencyKey: `purchase_cancelled:${populated.id}`,
  }).catch(() => {});

  return {
    order: populated,
    refund: txResult.refund ? sanitizeRefund(txResult.refund) : null,
    idempotentReplay: false,
  };
}

export async function expireStalePurchaseOrders() {
  const now = new Date();
  const candidates = await PurchaseOrder.find({
    orderStatus: 'PENDING_PAYMENT',
    reservationExpiresAt: { $lte: now },
  })
    .select('_id')
    .limit(100);

  let expiredCount = 0;

  for (const candidate of candidates) {
    try {
      await runInTransaction(async (session) => {
        const order = await PurchaseOrder.findOne({
          _id: candidate._id,
          orderStatus: 'PENDING_PAYMENT',
          reservationExpiresAt: { $lte: now },
        }).session(session);
        if (!order) return;

        if (!order.inventoryReleased) {
          for (const item of order.items) {
            await RentalItem.updateOne(
              { _id: item.listingId, reservedQuantity: { $gte: item.quantity } },
              { $inc: { availableQuantity: item.quantity, reservedQuantity: -item.quantity } },
              { session }
            );
          }
          order.inventoryReleased = true;
        }

        order.orderStatus = 'CANCELLED';
        order.paymentStatus = 'EXPIRED';
        order.cancellationStatus = 'CANCELLED';
        order.cancellationReason = 'Payment window expired before checkout completion';
        order.expiredAt = now;
        order.reservationExpiresAt = null;
        order.statusHistory.push({
          fromStatus: 'PENDING_PAYMENT',
          toStatus: 'CANCELLED',
          actorId: null,
          reason: 'Reservation expired cleanly and inventory released',
          changedAt: now,
        });
        await order.save({ session });

        await Payment.updateMany(
          {
            targetType: 'PURCHASE',
            purchaseOrderId: order._id,
            status: { $in: OPEN_PAYMENT_STATUSES },
          },
          { $set: { status: 'EXPIRED', expiredAt: now } },
          { session }
        );
        expiredCount += 1;
      });
    } catch {
      // Continue processing remaining expired purchase holds
    }
  }

  return { expiredCount };
}
