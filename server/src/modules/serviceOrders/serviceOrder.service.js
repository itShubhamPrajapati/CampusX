import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { College } from '../../models/College.js';
import { Payment } from '../../models/Payment.js';
import { Service } from '../../models/Service.js';
import { ServiceOrder, sanitizeServiceOrder } from '../../models/ServiceOrder.js';
import { storageService } from '../../services/storage/storage.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { resolveCampusTimeZone } from '../../utils/dateHelpers.js';
import { runInTransaction } from '../../utils/transaction.js';
import { assertAdminCollegeScopeMatch } from '../admin/adminScope.js';
import { createAndEmitNotification } from '../notifications/notification.service.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';
import { assertConsentNotWithdrawn } from '../privacy/consent.service.js';
import { DPDP_PURPOSE_KEYS } from '../privacy/privacy.config.js';

const SAFE_USER_POPULATE = 'fullName department academicYear profileImage';
const SAFE_SERVICE_POPULATE = 'title category thumbnail galleryImages status';

function generateOrderNumber(now = new Date()) {
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randomSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CX-SO-${datePart}-${randomSuffix}`;
}

function computeOrderFingerprint({ serviceId, buyerId, description }) {
  return crypto
    .createHash('sha256')
    .update(`${String(serviceId)}|${String(buyerId)}|${String(description || '').trim()}`)
    .digest('hex');
}

async function populateOrderDoc(docOrId) {
  const id = typeof docOrId === 'string' ? docOrId : docOrId?._id;
  if (!id) return null;
  const populated = await ServiceOrder.findById(id)
    .populate('serviceId', SAFE_SERVICE_POPULATE)
    .populate('buyerId', SAFE_USER_POPULATE)
    .populate('providerId', SAFE_USER_POPULATE);
  return sanitizeServiceOrder(populated);
}

export async function createServiceOrder({
  buyerUser,
  serviceId,
  description,
  files = [],
  idempotencyKey = null,
}) {
  if (!buyerUser.collegeId) {
    throw new ApiError(
      403,
      'Your account must belong to an active college before placing service orders.',
      'COLLEGE_MEMBERSHIP_REQUIRED'
    );
  }

  await assertConsentNotWithdrawn(
    buyerUser.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transaction consent is currently withdrawn. Re-enable it in Privacy Center to order services.'
  );

  const cleanKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 128)
      : null;

  const cleanDescription = String(description || '').trim();
  const requestFingerprint = computeOrderFingerprint({
    serviceId,
    buyerId: buyerUser.id,
    description: cleanDescription,
  });

  if (cleanKey) {
    const existingByKey = await ServiceOrder.findOne({
      buyerId: buyerUser.id,
      idempotencyKey: cleanKey,
    });
    if (existingByKey) {
      if (existingByKey.requestFingerprint !== requestFingerprint) {
        throw new ApiError(
          409,
          'Idempotency-Key was already used for a different service order payload.',
          'IDEMPOTENCY_KEY_CONFLICT'
        );
      }
      return {
        order: await populateOrderDoc(existingByKey),
        idempotent: true,
      };
    }
  }

  const service = await Service.findById(serviceId);
  if (!service) {
    throw new ApiError(404, 'Service listing not found.', 'SERVICE_NOT_FOUND');
  }

  if (service.collegeId.toString() !== buyerUser.collegeId.toString()) {
    throw new ApiError(
      403,
      'You can only order services offered within your own college.',
      'COLLEGE_SCOPE_DENIED'
    );
  }

  if (service.status !== 'ACTIVE') {
    throw new ApiError(
      409,
      'This service is not currently active and cannot accept orders.',
      'SERVICE_NOT_ACTIVE'
    );
  }

  if (service.providerId.toString() === buyerUser.id) {
    throw new ApiError(
      400,
      'You cannot place a service order on your own listing.',
      'SELF_ORDER_NOT_ALLOWED'
    );
  }

  const college = await College.findById(buyerUser.collegeId).select('timezone').lean();
  const timeZone = resolveCampusTimeZone(college?.timezone);

  const uploadedRefs = await storageService.uploadMultiplePrivateServiceFiles(files, {
    uploadedById: buyerUser.id,
  });

  try {
    const now = new Date();
    const requestTtlMs = env.SERVICE_ORDER_REQUEST_TTL_HOURS * 60 * 60 * 1000;
    const pricePaise = service.pricing.fixedPricePaise;

    const order = await ServiceOrder.create({
      orderNumber: generateOrderNumber(now),
      idempotencyKey: cleanKey,
      requestFingerprint,
      serviceId: service._id,
      buyerId: buyerUser.id,
      providerId: service.providerId,
      collegeId: service.collegeId,
      serviceTitleSnapshot: service.title,
      serviceCategorySnapshot: service.category,
      deliveryDaysSnapshot: service.deliveryDays,
      revisionsAllowedSnapshot: service.revisionsAllowed,
      timeZone,
      requirements: {
        description: cleanDescription,
        referenceFiles: uploadedRefs,
      },
      priceSnapshot: {
        currency: 'INR',
        servicePricePaise: pricePaise,
        additionalFeesPaise: 0,
        totalPaise: pricePaise,
      },
      status: 'REQUESTED',
      requestedAt: now,
      holdExpiresAt: new Date(now.getTime() + requestTtlMs),
      statusHistory: [
        {
          fromStatus: null,
          toStatus: 'REQUESTED',
          actorId: buyerUser.id,
          reason: 'Buyer submitted service requirements and order request',
          changedAt: now,
        },
      ],
    });

    const populatedOrder = await populateOrderDoc(order);
    await createAndEmitNotification({
      recipientId: populatedOrder.providerId,
      collegeId: populatedOrder.collegeId,
      actorId: populatedOrder.buyerId,
      type: NOTIFICATION_TYPE.SERVICE_ORDER_REQUESTED,
      title: 'New service order request',
      message: `You received a new order (${populatedOrder.orderNumber}) for "${populatedOrder.serviceTitleSnapshot}".`,
      entityType: 'SERVICE_ORDER',
      entityId: populatedOrder.id,
      idempotencyKey: `service_order_requested:${populatedOrder.id}`,
    });

    return {
      order: populatedOrder,
      idempotent: false,
    };
  } catch (error) {
    await Promise.allSettled(
      uploadedRefs.map((fileMeta) => storageService.deletePrivateServiceFile(fileMeta))
    );
    throw error;
  }
}

export async function listMyServiceOrders(buyerUser, query) {
  const filter = { buyerId: buyerUser.id };
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    ServiceOrder.find(filter)
      .populate('serviceId', SAFE_SERVICE_POPULATE)
      .populate('buyerId', SAFE_USER_POPULATE)
      .populate('providerId', SAFE_USER_POPULATE)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    ServiceOrder.countDocuments(filter),
  ]);

  return {
    orders: docs.map(sanitizeServiceOrder),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function listReceivedServiceOrders(providerUser, query) {
  const filter = { providerId: providerUser.id };
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    ServiceOrder.find(filter)
      .populate('serviceId', SAFE_SERVICE_POPULATE)
      .populate('buyerId', SAFE_USER_POPULATE)
      .populate('providerId', SAFE_USER_POPULATE)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    ServiceOrder.countDocuments(filter),
  ]);

  return {
    orders: docs.map(sanitizeServiceOrder),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getServiceOrderById(user, orderId) {
  const order = await ServiceOrder.findById(orderId)
    .populate('serviceId', SAFE_SERVICE_POPULATE)
    .populate('buyerId', SAFE_USER_POPULATE)
    .populate('providerId', SAFE_USER_POPULATE);

  if (!order) {
    throw new ApiError(404, 'Service order not found.', 'SERVICE_ORDER_NOT_FOUND');
  }

  const buyerStr = order.buyerId?._id ? order.buyerId._id.toString() : order.buyerId.toString();
  const providerStr = order.providerId?._id
    ? order.providerId._id.toString()
    : order.providerId.toString();
  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';

  if (user.id !== buyerStr && user.id !== providerStr && !isAdmin) {
    throw new ApiError(
      403,
      'You are not authorized to inspect this service order.',
      'SERVICE_ORDER_ACCESS_DENIED'
    );
  }

  if (user.role === 'ADMIN' && user.id !== buyerStr && user.id !== providerStr) {
    assertAdminCollegeScopeMatch(
      user,
      order.collegeId,
      'Admins can only inspect service orders within their own college.'
    );
  }

  return sanitizeServiceOrder(order);
}

export async function acceptServiceOrder(providerUser, orderId) {
  const now = new Date();
  const existing = await ServiceOrder.findById(orderId);
  if (!existing) {
    throw new ApiError(404, 'Service order not found.', 'SERVICE_ORDER_NOT_FOUND');
  }

  if (existing.providerId.toString() !== providerUser.id) {
    throw new ApiError(
      403,
      'Only the service provider can accept this order.',
      'NOT_ORDER_PROVIDER'
    );
  }

  if (existing.status === 'REQUESTED' && existing.holdExpiresAt && existing.holdExpiresAt <= now) {
    await ServiceOrder.updateOne(
      { _id: existing._id, status: 'REQUESTED' },
      {
        $set: { status: 'EXPIRED' },
        $push: {
          statusHistory: {
            fromStatus: 'REQUESTED',
            toStatus: 'EXPIRED',
            actorId: null,
            reason: 'Service order request expired before provider response',
            changedAt: now,
          },
        },
      }
    );
    throw new ApiError(
      409,
      'This service order request has expired and can no longer be accepted.',
      'SERVICE_ORDER_EXPIRED'
    );
  }

  if (existing.status !== 'REQUESTED') {
    throw new ApiError(
      409,
      `Order cannot be accepted from status ${existing.status}.`,
      'INVALID_SERVICE_ORDER_STATE'
    );
  }

  const paymentTtlMs = env.SERVICE_ORDER_PAYMENT_TTL_HOURS * 60 * 60 * 1000;
  const updated = await ServiceOrder.findOneAndUpdate(
    {
      _id: existing._id,
      providerId: providerUser.id,
      status: 'REQUESTED',
      holdExpiresAt: { $gt: now },
    },
    {
      $set: {
        status: 'ACCEPTED',
        acceptedAt: now,
        holdExpiresAt: new Date(now.getTime() + paymentTtlMs),
      },
      $push: {
        statusHistory: {
          fromStatus: 'REQUESTED',
          toStatus: 'ACCEPTED',
          actorId: providerUser.id,
          reason: 'Provider accepted the service order; waiting for simulated payment',
          changedAt: now,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(
      409,
      'Service order status changed concurrently and could not be accepted.',
      'SERVICE_ORDER_CONFLICT'
    );
  }

  const populatedOrder = await populateOrderDoc(updated);
  await createAndEmitNotification({
    recipientId: populatedOrder.buyerId,
    collegeId: populatedOrder.collegeId,
    actorId: populatedOrder.providerId,
    type: NOTIFICATION_TYPE.SERVICE_ORDER_ACCEPTED,
    title: 'Service order accepted',
    message: `Your order (${populatedOrder.orderNumber}) for "${populatedOrder.serviceTitleSnapshot}" was accepted. Complete mock payment to start work.`,
    entityType: 'SERVICE_ORDER',
    entityId: populatedOrder.id,
    idempotencyKey: `service_order_accepted:${populatedOrder.id}`,
  });
  return populatedOrder;
}

export async function rejectServiceOrder(providerUser, orderId, reason = '') {
  const now = new Date();
  const existing = await ServiceOrder.findById(orderId);
  if (!existing) {
    throw new ApiError(404, 'Service order not found.', 'SERVICE_ORDER_NOT_FOUND');
  }

  if (existing.providerId.toString() !== providerUser.id) {
    throw new ApiError(
      403,
      'Only the service provider can reject this order.',
      'NOT_ORDER_PROVIDER'
    );
  }

  if (existing.status !== 'REQUESTED') {
    throw new ApiError(
      409,
      `Only REQUESTED orders can be rejected (current status: ${existing.status}).`,
      'INVALID_SERVICE_ORDER_STATE'
    );
  }

  const cleanReason = String(reason || '').trim();
  const updated = await ServiceOrder.findOneAndUpdate(
    {
      _id: existing._id,
      providerId: providerUser.id,
      status: 'REQUESTED',
    },
    {
      $set: {
        status: 'REJECTED',
        rejectedAt: now,
        rejectionReason: cleanReason,
        holdExpiresAt: null,
      },
      $push: {
        statusHistory: {
          fromStatus: 'REQUESTED',
          toStatus: 'REJECTED',
          actorId: providerUser.id,
          reason: cleanReason || 'Order declined by service provider',
          changedAt: now,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(
      409,
      'Service order status changed concurrently.',
      'SERVICE_ORDER_CONFLICT'
    );
  }

  const populatedOrder = await populateOrderDoc(updated);
  await createAndEmitNotification({
    recipientId: populatedOrder.buyerId,
    collegeId: populatedOrder.collegeId,
    actorId: populatedOrder.providerId,
    type: NOTIFICATION_TYPE.SERVICE_ORDER_REJECTED,
    title: 'Service order declined',
    message: `Your order (${populatedOrder.orderNumber}) for "${populatedOrder.serviceTitleSnapshot}" was declined by the provider.`,
    entityType: 'SERVICE_ORDER',
    entityId: populatedOrder.id,
    idempotencyKey: `service_order_rejected:${populatedOrder.id}`,
  });
  return populatedOrder;
}

export async function cancelServiceOrder(user, orderId, reason) {
  const now = new Date();
  const existing = await ServiceOrder.findById(orderId);
  if (!existing) {
    throw new ApiError(404, 'Service order not found.', 'SERVICE_ORDER_NOT_FOUND');
  }

  const isBuyer = existing.buyerId.toString() === user.id;
  const isProvider = existing.providerId.toString() === user.id;

  if (!isBuyer && !isProvider) {
    throw new ApiError(
      403,
      'Only the buyer or provider involved in this service order can cancel it.',
      'NOT_ORDER_PARTY'
    );
  }

  // Paid or post-delivery orders cannot be self-cancelled through unpaid cancellation endpoint
  if (!['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING'].includes(existing.status)) {
    throw new ApiError(
      409,
      `Paid or active orders in status ${existing.status} cannot be cancelled directly.`,
      'CANNOT_CANCEL_PAID_ORDER'
    );
  }

  // Provider can cancel an ACCEPTED unpaid order (for REQUESTED they use reject); buyer can cancel REQUESTED/ACCEPTED/PAYMENT_PENDING
  if (isProvider && existing.status === 'PAYMENT_PENDING') {
    throw new ApiError(
      409,
      'Provider cannot cancel while buyer checkout is actively pending.',
      'CHECKOUT_IN_PROGRESS'
    );
  }

  const cleanReason = reason.trim();

  const updated = await runInTransaction(async (session) => {
    const succeededPayment = await Payment.findOne({
      serviceOrderId: existing._id,
      status: 'SUCCEEDED',
    })
      .select('_id')
      .session(session);

    if (succeededPayment) {
      throw new ApiError(
        409,
        'Order cannot be cancelled after mock payment has succeeded.',
        'PAYMENT_ALREADY_SUCCEEDED'
      );
    }

    const cancelled = await ServiceOrder.findOneAndUpdate(
      {
        _id: existing._id,
        status: existing.status,
      },
      {
        $set: {
          status: 'CANCELLED',
          cancelledAt: now,
          cancellationReason: cleanReason,
          holdExpiresAt: null,
        },
        $push: {
          statusHistory: {
            fromStatus: existing.status,
            toStatus: 'CANCELLED',
            actorId: user.id,
            reason: cleanReason,
            changedAt: now,
          },
        },
      },
      { new: true, session }
    );

    if (!cancelled) {
      throw new ApiError(
        409,
        'Service order state changed concurrently and could not be cancelled.',
        'SERVICE_ORDER_CONFLICT'
      );
    }

    await Payment.updateMany(
      { serviceOrderId: existing._id, status: 'INITIATED' },
      { $set: { status: 'CANCELLED', cancelledAt: now } },
      { session }
    );

    return cancelled;
  });

  return populateOrderDoc(updated);
}

export async function submitServiceDelivery({ providerUser, orderId, message, files = [] }) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new ApiError(
      400,
      'Please attach at least one deliverable file (PDF, DOCX, PPTX, XLSX, PNG, JPG, or WebP).',
      'DELIVERY_FILES_REQUIRED'
    );
  }

  const existing = await ServiceOrder.findById(orderId);
  if (!existing) {
    throw new ApiError(404, 'Service order not found.', 'SERVICE_ORDER_NOT_FOUND');
  }

  if (existing.providerId.toString() !== providerUser.id) {
    throw new ApiError(
      403,
      'Only the assigned service provider can submit deliverables for this order.',
      'NOT_ORDER_PROVIDER'
    );
  }

  if (!['IN_PROGRESS', 'REVISION_REQUESTED'].includes(existing.status)) {
    throw new ApiError(
      409,
      `Work cannot be delivered while order status is ${existing.status}.`,
      'INVALID_SERVICE_ORDER_STATE'
    );
  }

  const uploadedFiles = await storageService.uploadMultiplePrivateServiceFiles(files, {
    uploadedById: providerUser.id,
  });

  try {
    const now = new Date();
    const submissionNumber = (existing.deliveryHistory?.length || 0) + 1;

    const updated = await ServiceOrder.findOneAndUpdate(
      {
        _id: existing._id,
        providerId: providerUser.id,
        status: { $in: ['IN_PROGRESS', 'REVISION_REQUESTED'] },
      },
      {
        $set: {
          status: 'SUBMITTED',
          lastSubmittedAt: now,
        },
        $push: {
          deliveryHistory: {
            submissionNumber,
            message: message.trim(),
            files: uploadedFiles,
            submittedAt: now,
          },
          statusHistory: {
            fromStatus: existing.status,
            toStatus: 'SUBMITTED',
            actorId: providerUser.id,
            reason: `Provider submitted delivery #${submissionNumber}`,
            changedAt: now,
          },
        },
      },
      { new: true }
    );

    if (!updated) {
      throw new ApiError(
        409,
        'Order state changed concurrently while saving delivery.',
        'SERVICE_ORDER_CONFLICT'
      );
    }

    const populatedOrder = await populateOrderDoc(updated);
    await createAndEmitNotification({
      recipientId: populatedOrder.buyerId,
      collegeId: populatedOrder.collegeId,
      actorId: populatedOrder.providerId,
      type: NOTIFICATION_TYPE.SERVICE_DELIVERY_SUBMITTED,
      title: 'Service delivery submitted',
      message: `Delivery #${submissionNumber} was submitted for "${populatedOrder.serviceTitleSnapshot}" (${populatedOrder.orderNumber}). Review and approve or request a revision.`,
      entityType: 'SERVICE_ORDER',
      entityId: populatedOrder.id,
      idempotencyKey: `service_delivery_submitted:${populatedOrder.id}:${submissionNumber}`,
    });
    return populatedOrder;
  } catch (error) {
    await Promise.allSettled(
      uploadedFiles.map((fileMeta) => storageService.deletePrivateServiceFile(fileMeta))
    );
    throw error;
  }
}

export async function requestServiceRevision({ buyerUser, orderId, reason }) {
  const existing = await ServiceOrder.findById(orderId);
  if (!existing) {
    throw new ApiError(404, 'Service order not found.', 'SERVICE_ORDER_NOT_FOUND');
  }

  if (existing.buyerId.toString() !== buyerUser.id) {
    throw new ApiError(
      403,
      'Only the buyer who placed this order can request a revision.',
      'NOT_ORDER_BUYER'
    );
  }

  if (existing.status !== 'SUBMITTED') {
    throw new ApiError(
      409,
      `Revisions can only be requested when delivery is SUBMITTED (current status: ${existing.status}).`,
      'INVALID_SERVICE_ORDER_STATE'
    );
  }

  if (
    existing.revisionsAllowedSnapshot <= 0 ||
    existing.revisionCount >= existing.revisionsAllowedSnapshot
  ) {
    throw new ApiError(
      409,
      `Revision limit reached (${existing.revisionsAllowedSnapshot} revisions allowed).`,
      'REVISION_LIMIT_EXCEEDED'
    );
  }

  const now = new Date();
  const cleanReason = reason.trim();

  const updated = await ServiceOrder.findOneAndUpdate(
    {
      _id: existing._id,
      buyerId: buyerUser.id,
      status: 'SUBMITTED',
      revisionCount: { $lt: existing.revisionsAllowedSnapshot },
    },
    {
      $set: { status: 'REVISION_REQUESTED' },
      $inc: { revisionCount: 1 },
      $push: {
        revisionHistory: {
          requestedBy: buyerUser.id,
          reason: cleanReason,
          createdAt: now,
        },
        statusHistory: {
          fromStatus: 'SUBMITTED',
          toStatus: 'REVISION_REQUESTED',
          actorId: buyerUser.id,
          reason: `Revision requested (${existing.revisionCount + 1}/${existing.revisionsAllowedSnapshot}): ${cleanReason}`,
          changedAt: now,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(
      409,
      'Revision could not be requested due to state change or exhausted revision allowance.',
      'REVISION_CONFLICT'
    );
  }

  const populatedOrder = await populateOrderDoc(updated);
  await createAndEmitNotification({
    recipientId: populatedOrder.providerId,
    collegeId: populatedOrder.collegeId,
    actorId: populatedOrder.buyerId,
    type: NOTIFICATION_TYPE.SERVICE_REVISION_REQUESTED,
    title: 'Revision requested on service order',
    message: `The buyer requested revision #${populatedOrder.revisionCount} on "${populatedOrder.serviceTitleSnapshot}" (${populatedOrder.orderNumber}).`,
    entityType: 'SERVICE_ORDER',
    entityId: populatedOrder.id,
    idempotencyKey: `service_revision_requested:${populatedOrder.id}:${populatedOrder.revisionCount}`,
  });
  return populatedOrder;
}

export async function completeServiceOrder({ buyerUser, orderId }) {
  const existing = await ServiceOrder.findById(orderId);
  if (!existing) {
    throw new ApiError(404, 'Service order not found.', 'SERVICE_ORDER_NOT_FOUND');
  }

  if (existing.buyerId.toString() !== buyerUser.id) {
    throw new ApiError(
      403,
      'Only the buyer who commissioned this order can approve delivery and complete it.',
      'NOT_ORDER_BUYER'
    );
  }

  if (existing.status !== 'SUBMITTED') {
    throw new ApiError(
      409,
      `Order can only be completed when status is SUBMITTED (current status: ${existing.status}).`,
      'INVALID_SERVICE_ORDER_STATE'
    );
  }

  const now = new Date();
  const updated = await ServiceOrder.findOneAndUpdate(
    {
      _id: existing._id,
      buyerId: buyerUser.id,
      status: 'SUBMITTED',
    },
    {
      $set: {
        status: 'COMPLETED',
        completedAt: now,
      },
      $push: {
        statusHistory: {
          fromStatus: 'SUBMITTED',
          toStatus: 'COMPLETED',
          actorId: buyerUser.id,
          reason: 'Buyer approved final delivery and marked order COMPLETED',
          changedAt: now,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(
      409,
      'Order status changed concurrently during completion.',
      'SERVICE_ORDER_CONFLICT'
    );
  }

  const populatedOrder = await populateOrderDoc(updated);
  await createAndEmitNotification({
    recipientId: populatedOrder.providerId,
    collegeId: populatedOrder.collegeId,
    actorId: populatedOrder.buyerId,
    type: NOTIFICATION_TYPE.SERVICE_ORDER_COMPLETED,
    title: 'Service order completed',
    message: `The buyer approved final delivery for "${populatedOrder.serviceTitleSnapshot}" (${populatedOrder.orderNumber}). You can now leave a review.`,
    entityType: 'SERVICE_ORDER',
    entityId: populatedOrder.id,
    idempotencyKey: `service_order_completed:${populatedOrder.id}`,
  });
  return populatedOrder;
}

export async function downloadPrivateOrderFile({ user, orderId, fileId, delivery = 'stream' }) {
  const order = await ServiceOrder.findById(orderId);
  if (!order) {
    throw new ApiError(404, 'Service order not found.', 'SERVICE_ORDER_NOT_FOUND');
  }

  const isBuyer = order.buyerId.toString() === user.id;
  const isProvider = order.providerId.toString() === user.id;
  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';

  if (!isBuyer && !isProvider && !isAdmin) {
    throw new ApiError(
      403,
      'You are not authorized to access files belonging to this service order.',
      'ORDER_FILE_ACCESS_DENIED'
    );
  }

  if (user.role === 'ADMIN' && !isBuyer && !isProvider) {
    if (!user.collegeId || !order.collegeId || order.collegeId.toString() !== user.collegeId.toString()) {
      throw new ApiError(
        403,
        'Admins can only download service order files within their own college.',
        'COLLEGE_SCOPE_DENIED'
      );
    }
  } else if (user.role !== 'SUPER_ADMIN') {
    if (!user.collegeId || !order.collegeId || order.collegeId.toString() !== user.collegeId.toString()) {
      throw new ApiError(
        403,
        'Cross-college service order file access is forbidden.',
        'COLLEGE_SCOPE_DENIED'
      );
    }
  }

  const allFiles = [
    ...(order.requirements?.referenceFiles || []),
    ...(order.deliveryHistory || []).flatMap((d) => d.files || []),
  ];

  const targetFile = allFiles.find((item) => item.fileId === fileId);
  if (!targetFile) {
    throw new ApiError(404, 'Order file not found.', 'ORDER_FILE_NOT_FOUND');
  }

  if (delivery === 'signed-url' && targetFile.storageProvider === 's3') {
    const signed = await storageService.getSignedPrivateServiceFileDownload(targetFile);
    return {
      signedUrl: signed.url,
      expiresInSeconds: signed.expiresInSeconds,
      storageProvider: 's3',
      mimeType: targetFile.mimeType,
      originalName: targetFile.originalName,
    };
  }

  const buffer = await storageService.readPrivateServiceFileBuffer(targetFile);
  return {
    buffer,
    mimeType: targetFile.mimeType,
    originalName: targetFile.originalName,
  };
}
