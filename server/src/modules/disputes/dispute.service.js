import { Booking, sanitizeBooking } from '../../models/Booking.js';
import { DepositHold, sanitizeDepositHold } from '../../models/DepositHold.js';
import { Dispute, sanitizeDispute } from '../../models/Dispute.js';
import { HandoverToken } from '../../models/HandoverToken.js';
import { storageService } from '../../services/storage/storage.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { runInTransaction } from '../../utils/transaction.js';
import {
  markDepositWithheldForDispute,
  settleDepositForDispute,
} from '../deposits/deposit.service.js';
import {
  createNotification,
  emitNotificationEvent,
} from '../notifications/notification.service.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';
import { emitBookingDomainEvents } from '../../realtime/domainEvents.js';
import { recordAuditLog } from '../admin/adminAudit.service.js';
import { applyScopeMatch, resolveAdminCollegeScope } from '../admin/adminScope.js';

const SAFE_ITEM_POPULATE = 'title category pickupLocation images';
const SAFE_USER_POPULATE = 'fullName email department academicYear';
const SAFE_BOOKING_POPULATE =
  'status startDate endDate priceSnapshot activeAt returnRequestedAt disputedAt completedAt';

function resolvePartyRole(doc, userId) {
  const renterStr = doc.renterId?._id ? doc.renterId._id.toString() : doc.renterId.toString();
  const ownerStr = doc.ownerId?._id ? doc.ownerId._id.toString() : doc.ownerId.toString();
  if (renterStr === userId) return 'RENTER';
  if (ownerStr === userId) return 'OWNER';
  return null;
}

function assertCollegeAccessIfAdmin(user, collegeId) {
  const scope = resolveAdminCollegeScope(user);
  if (!scope.isGlobal && String(collegeId) !== scope.collegeIdStr) {
    throw new ApiError(
      403,
      'Admins can only manage disputes within their own campus.',
      'COLLEGE_SCOPE_DENIED'
    );
  }
}

export async function openDispute({ user, bookingId, payload, files = [] }) {
  const now = new Date();

  const existingBooking = await Booking.findById(bookingId);
  if (!existingBooking) {
    throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }

  const partyRole = resolvePartyRole(existingBooking, user.id);
  if (!partyRole) {
    throw new ApiError(
      403,
      'Only the renter or owner of this booking can open a dispute.',
      'NOT_BOOKING_PARTY'
    );
  }

  if (!['ACTIVE', 'RETURN_REQUESTED'].includes(existingBooking.status)) {
    throw new ApiError(
      409,
      `A dispute can only be opened during an ACTIVE or RETURN_REQUESTED rental (current status: ${existingBooking.status}).`,
      'INVALID_BOOKING_STATE_FOR_DISPUTE'
    );
  }

  const existingDispute = await Dispute.findOne({ bookingId: existingBooking._id }).select('_id');
  if (existingDispute) {
    throw new ApiError(
      409,
      'A dispute already exists for this booking.',
      'DISPUTE_ALREADY_EXISTS'
    );
  }

  const holdCheck = await DepositHold.findOne({ bookingId: existingBooking._id }).select(
    'heldAmountPaise status'
  );
  if (!holdCheck) {
    throw new ApiError(
      409,
      'Cannot open a dispute without an associated confirmed payment deposit hold.',
      'DEPOSIT_HOLD_NOT_FOUND'
    );
  }

  const requestedDeduction = payload.requestedDeductionPaise ?? 0;
  if (requestedDeduction > holdCheck.heldAmountPaise) {
    throw new ApiError(
      400,
      'Requested deduction cannot exceed the held security deposit amount.',
      'DEDUCTION_EXCEEDS_DEPOSIT'
    );
  }

  const uploadedEvidence = await storageService.uploadMultiplePrivateEvidence(files, {
    uploadedById: user.id,
  });

  try {
    const txResult = await runInTransaction(async (session) => {
      const booking = await Booking.findOneAndUpdate(
        {
          _id: existingBooking._id,
          status: { $in: ['ACTIVE', 'RETURN_REQUESTED'] },
        },
        {
          $set: {
            status: 'DISPUTED',
            disputedAt: now,
          },
          $push: {
            statusHistory: {
              fromStatus: existingBooking.status,
              toStatus: 'DISPUTED',
              actorId: user.id,
              reason: `Dispute opened by ${partyRole}: ${payload.title}`,
              changedAt: now,
            },
          },
        },
        { new: true, session }
      );

      if (!booking) {
        throw new ApiError(
          409,
          'Booking state changed concurrently and dispute could not be opened.',
          'BOOKING_CONCURRENT_MODIFICATION'
        );
      }

      // Prevent clean QR return completion once a dispute is opened
      await HandoverToken.updateMany(
        { bookingId: booking._id, type: 'RETURN', status: 'ACTIVE' },
        {
          $set: {
            status: 'REVOKED',
            revokedAt: now,
            revokedReason: 'Revoked automatically when a booking dispute was opened',
          },
        },
        { session }
      );

      const [dispute] = await Dispute.create(
        [
          {
            bookingId: booking._id,
            depositHoldId: holdCheck._id,
            itemId: booking.itemId,
            collegeId: booking.collegeId,
            renterId: booking.renterId,
            ownerId: booking.ownerId,
            raisedById: user.id,
            raisedByRole: partyRole,
            reasonCategory: payload.reasonCategory,
            title: payload.title,
            description: payload.description,
            requestedDeductionPaise: requestedDeduction,
            evidence: uploadedEvidence,
            status: 'OPEN',
          },
        ],
        { session }
      );

      const depositHold = await markDepositWithheldForDispute({
        booking,
        dispute,
        actorUser: user,
        actorRole: partyRole,
        session,
        now,
      });

      const recipientId =
        partyRole === 'RENTER' ? booking.ownerId : booking.renterId;
      const disputeNotif = await createNotification({
        recipientId,
        collegeId: booking.collegeId,
        actorId: user.id,
        type: NOTIFICATION_TYPE.RENTAL_DISPUTE_CREATED,
        title: 'Rental dispute opened',
        message: `A dispute (${dispute.reason}) was opened on your rental booking. Deposit release is paused pending review.`,
        entityType: 'BOOKING',
        entityId: booking._id,
        idempotencyKey: `rental_dispute_opened:${dispute._id.toString()}`,
        session,
      });

      return {
        dispute,
        booking,
        depositHold,
        notifications: disputeNotif.created ? [disputeNotif.notification] : [],
      };
    });

    for (const notif of txResult.notifications || []) {
      emitNotificationEvent(notif);
    }

    emitBookingDomainEvents({
      booking: txResult.booking,
      action: 'DISPUTE_OPENED',
      handover: { type: 'RETURN', status: 'REVOKED' },
      depositHold: txResult.depositHold,
      dispute: txResult.dispute,
    });

    return {
      dispute: sanitizeDispute(txResult.dispute),
      booking: sanitizeBooking(txResult.booking),
      depositHold: sanitizeDepositHold(txResult.depositHold),
    };
  } catch (error) {
    await Promise.allSettled(
      uploadedEvidence.map((ev) => storageService.deletePrivateEvidence(ev))
    );
    throw error;
  }
}

export async function respondToDispute({ user, disputeId, message, files = [] }) {
  const dispute = await Dispute.findById(disputeId);
  if (!dispute) {
    throw new ApiError(404, 'Dispute not found.', 'DISPUTE_NOT_FOUND');
  }

  const partyRole = resolvePartyRole(dispute, user.id);
  if (!partyRole) {
    throw new ApiError(
      403,
      'Only the renter or owner involved in this booking can respond to the dispute.',
      'NOT_DISPUTE_PARTY'
    );
  }

  if (!['OPEN', 'UNDER_REVIEW'].includes(dispute.status)) {
    throw new ApiError(
      409,
      `Responses cannot be added once dispute is ${dispute.status}.`,
      'DISPUTE_CLOSED_FOR_RESPONSES'
    );
  }

  const uploadedEvidence = await storageService.uploadMultiplePrivateEvidence(files, {
    uploadedById: user.id,
  });

  try {
    dispute.responses.push({
      responderId: user.id,
      responderRole: partyRole,
      message: message.trim(),
      evidence: uploadedEvidence,
      createdAt: new Date(),
    });
    await dispute.save();
    return sanitizeDispute(dispute);
  } catch (error) {
    await Promise.allSettled(
      uploadedEvidence.map((ev) => storageService.deletePrivateEvidence(ev))
    );
    throw error;
  }
}

export async function listMyDisputes(user, query) {
  const filter = {
    $or: [{ renterId: user.id }, { ownerId: user.id }],
  };
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    Dispute.find(filter)
      .populate('itemId', SAFE_ITEM_POPULATE)
      .populate('bookingId', SAFE_BOOKING_POPULATE)
      .populate('renterId', SAFE_USER_POPULATE)
      .populate('ownerId', SAFE_USER_POPULATE)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    Dispute.countDocuments(filter),
  ]);

  return {
    disputes: docs.map(sanitizeDispute),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getDisputeById(user, disputeId) {
  const dispute = await Dispute.findById(disputeId)
    .populate('itemId', SAFE_ITEM_POPULATE)
    .populate('bookingId', SAFE_BOOKING_POPULATE)
    .populate('renterId', SAFE_USER_POPULATE)
    .populate('ownerId', SAFE_USER_POPULATE)
    .populate('raisedById', SAFE_USER_POPULATE)
    .populate('reviewedById', SAFE_USER_POPULATE)
    .populate('resolvedById', SAFE_USER_POPULATE);

  if (!dispute) {
    throw new ApiError(404, 'Dispute not found.', 'DISPUTE_NOT_FOUND');
  }

  const isParty = Boolean(resolvePartyRole(dispute, user.id));
  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';

  if (!isParty && !isAdmin) {
    throw new ApiError(
      403,
      'You are not authorized to access this dispute.',
      'DISPUTE_ACCESS_DENIED'
    );
  }

  if (!isParty && isAdmin) {
    assertCollegeAccessIfAdmin(user, dispute.collegeId);
  }

  const depositHold = await DepositHold.findById(dispute.depositHoldId);

  return {
    dispute: sanitizeDispute(dispute),
    depositHold: depositHold ? sanitizeDepositHold(depositHold) : null,
  };
}

export async function getProtectedDisputeEvidence({
  user,
  disputeId,
  evidenceId,
  delivery = 'stream',
}) {
  const dispute = await Dispute.findById(disputeId);
  if (!dispute) {
    throw new ApiError(404, 'Dispute not found.', 'DISPUTE_NOT_FOUND');
  }

  const isParty = Boolean(resolvePartyRole(dispute, user.id));
  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';

  if (!isParty && !isAdmin) {
    throw new ApiError(
      403,
      'You are not authorized to view dispute evidence.',
      'DISPUTE_EVIDENCE_ACCESS_DENIED'
    );
  }

  if (!isParty && isAdmin) {
    assertCollegeAccessIfAdmin(user, dispute.collegeId);
  } else if (user.role !== 'SUPER_ADMIN') {
    if (!user.collegeId || !dispute.collegeId || dispute.collegeId.toString() !== user.collegeId.toString()) {
      throw new ApiError(
        403,
        'Cross-college dispute evidence access is forbidden.',
        'COLLEGE_SCOPE_DENIED'
      );
    }
  }

  const allEvidence = [
    ...(dispute.evidence || []),
    ...(dispute.responses || []).flatMap((resp) => resp.evidence || []),
  ];

  const target = allEvidence.find((item) => item.evidenceId === evidenceId);
  if (!target) {
    throw new ApiError(404, 'Dispute evidence item not found.', 'EVIDENCE_NOT_FOUND');
  }

  if (delivery === 'signed-url' && target.storageProvider === 's3') {
    const signed = await storageService.getSignedPrivateEvidenceDownload(target);
    return {
      signedUrl: signed.url,
      expiresInSeconds: signed.expiresInSeconds,
      storageProvider: 's3',
      mimeType: target.mimeType,
    };
  }

  const buffer = await storageService.readPrivateEvidenceBuffer(target);
  return {
    buffer,
    mimeType: target.mimeType,
  };
}

export async function adminListDisputes(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser);
  const filter = applyScopeMatch({}, scope);
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    Dispute.find(filter)
      .populate('itemId', SAFE_ITEM_POPULATE)
      .populate('bookingId', SAFE_BOOKING_POPULATE)
      .populate('renterId', SAFE_USER_POPULATE)
      .populate('ownerId', SAFE_USER_POPULATE)
      .populate('depositHoldId', 'status heldAmountPaise refundedAmountPaise forfeitedAmountPaise')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    Dispute.countDocuments(filter),
  ]);

  return {
    disputes: docs.map(sanitizeDispute),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function adminMarkDisputeUnderReview(adminUser, disputeId) {
  const existing = await Dispute.findById(disputeId);
  if (!existing) {
    throw new ApiError(404, 'Dispute not found.', 'DISPUTE_NOT_FOUND');
  }

  assertCollegeAccessIfAdmin(adminUser, existing.collegeId);

  if (existing.status === 'UNDER_REVIEW') {
    return sanitizeDispute(existing);
  }

  if (existing.status !== 'OPEN') {
    throw new ApiError(
      409,
      `Dispute cannot move to UNDER_REVIEW from status ${existing.status}.`,
      'INVALID_DISPUTE_STATE'
    );
  }

  const updated = await Dispute.findOneAndUpdate(
    { _id: existing._id, status: 'OPEN' },
    {
      $set: {
        status: 'UNDER_REVIEW',
        reviewedById: adminUser.id,
        reviewedAt: new Date(),
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(
      409,
      'Dispute status changed concurrently.',
      'DISPUTE_CONCURRENT_MODIFICATION'
    );
  }

  emitBookingDomainEvents({
    booking: { _id: updated.bookingId, ownerId: updated.ownerId, renterId: updated.renterId, collegeId: updated.collegeId, status: 'DISPUTED' },
    action: 'DISPUTE_UNDER_REVIEW',
    dispute: updated,
  });

  return sanitizeDispute(updated);
}

export async function adminResolveDispute({
  adminUser,
  disputeId,
  resolution,
  refundAmountPaise,
  forfeitedAmountPaise,
  resolutionNote,
}) {
  const now = new Date();

  const txResult = await runInTransaction(async (session) => {
    const dispute = await Dispute.findById(disputeId).session(session);
    if (!dispute) {
      throw new ApiError(404, 'Dispute not found.', 'DISPUTE_NOT_FOUND');
    }

    assertCollegeAccessIfAdmin(adminUser, dispute.collegeId);

    if (!['OPEN', 'UNDER_REVIEW'].includes(dispute.status)) {
      throw new ApiError(
        409,
        `This dispute is already ${dispute.status} and cannot be resolved again.`,
        'DISPUTE_ALREADY_RESOLVED'
      );
    }

    const booking = await Booking.findById(dispute.bookingId).session(session);
    if (!booking) {
      throw new ApiError(404, 'Booking associated with dispute not found.', 'BOOKING_NOT_FOUND');
    }
    if (booking.status !== 'DISPUTED') {
      throw new ApiError(
        409,
        `Booking must be in DISPUTED status to resolve (current: ${booking.status}).`,
        'INVALID_BOOKING_STATE'
      );
    }

    const settled = await settleDepositForDispute({
      holdId: dispute.depositHoldId,
      dispute,
      resolution,
      refundAmountPaise,
      forfeitedAmountPaise,
      adminUser,
      resolutionNote,
      session,
      now,
    });

    const resolvedDispute = await Dispute.findOneAndUpdate(
      { _id: dispute._id, status: { $in: ['OPEN', 'UNDER_REVIEW'] } },
      {
        $set: {
          status: 'RESOLVED',
          resolution,
          refundAmountPaise: settled.refundAmountPaise,
          forfeitedAmountPaise: settled.forfeitedAmountPaise,
          resolutionNote,
          resolvedById: adminUser.id,
          resolvedAt: now,
          reviewedById: dispute.reviewedById || adminUser.id,
          reviewedAt: dispute.reviewedAt || now,
        },
      },
      { new: true, session }
    );

    if (!resolvedDispute) {
      throw new ApiError(
        409,
        'Dispute changed concurrently during resolution.',
        'DISPUTE_CONCURRENT_MODIFICATION'
      );
    }

    const completedBooking = await Booking.findOneAndUpdate(
      { _id: booking._id, status: 'DISPUTED' },
      {
        $set: {
          status: 'COMPLETED',
          completedAt: now,
        },
        $push: {
          statusHistory: {
            fromStatus: 'DISPUTED',
            toStatus: 'COMPLETED',
            actorId: adminUser.id,
            reason: `Dispute resolved by admin (${resolution}): ${resolutionNote}`,
            changedAt: now,
          },
        },
      },
      { new: true, session }
    );

    if (!completedBooking) {
      throw new ApiError(
        409,
        'Booking state changed concurrently during dispute resolution.',
        'BOOKING_CONCURRENT_MODIFICATION'
      );
    }

    const [renterNotif, ownerNotif] = await Promise.all([
      createNotification({
        recipientId: completedBooking.renterId,
        collegeId: completedBooking.collegeId,
        actorId: adminUser.id,
        type: NOTIFICATION_TYPE.RENTAL_BOOKING_COMPLETED,
        title: 'Dispute resolved & rental completed',
        message: `Admin resolved the dispute (${resolution}). Your booking is now completed.`,
        entityType: 'BOOKING',
        entityId: completedBooking._id,
        idempotencyKey: `rental_dispute_resolved:${resolvedDispute._id.toString()}:${completedBooking.renterId.toString()}`,
        session,
      }),
      createNotification({
        recipientId: completedBooking.ownerId,
        collegeId: completedBooking.collegeId,
        actorId: adminUser.id,
        type: NOTIFICATION_TYPE.RENTAL_BOOKING_COMPLETED,
        title: 'Dispute resolved & rental completed',
        message: `Admin resolved the dispute (${resolution}). Your booking is now completed.`,
        entityType: 'BOOKING',
        entityId: completedBooking._id,
        idempotencyKey: `rental_dispute_resolved:${resolvedDispute._id.toString()}:${completedBooking.ownerId.toString()}`,
        session,
      }),
    ]);

    await recordAuditLog({
      actorUser: adminUser,
      action: 'DISPUTE_RESOLVED',
      targetType: 'DISPUTE',
      targetId: resolvedDispute._id,
      collegeId: resolvedDispute.collegeId,
      reason: resolutionNote,
      metadata: {
        resolution,
        refundAmountPaise: settled.refundAmountPaise,
        forfeitedAmountPaise: settled.forfeitedAmountPaise,
      },
      session,
    });

    return {
      dispute: resolvedDispute,
      booking: completedBooking,
      depositHold: settled.depositHold,
      notifications: [
        ...(renterNotif.created ? [renterNotif.notification] : []),
        ...(ownerNotif.created ? [ownerNotif.notification] : []),
      ],
    };
  });

  for (const notif of txResult.notifications || []) {
    emitNotificationEvent(notif);
  }

  emitBookingDomainEvents({
    booking: txResult.booking,
    action: 'DISPUTE_RESOLVED',
    depositHold: txResult.depositHold,
    dispute: txResult.dispute,
  });

  return {
    dispute: sanitizeDispute(txResult.dispute),
    booking: sanitizeBooking(txResult.booking),
    depositHold: sanitizeDepositHold(txResult.depositHold),
  };
}
