import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { Booking, sanitizeBooking } from '../../models/Booking.js';
import { sanitizeDepositHold } from '../../models/DepositHold.js';
import { HandoverToken, sanitizeHandoverToken } from '../../models/HandoverToken.js';
import { ApiError } from '../../utils/ApiError.js';
import { getTodayLocalDateString } from '../../utils/dateHelpers.js';
import { runInTransaction } from '../../utils/transaction.js';
import { releaseDepositFullOnReturn } from '../deposits/deposit.service.js';
import {
  createNotification,
  emitNotificationEvent,
} from '../notifications/notification.service.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';

function hashRawToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateRawHandoverToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function parseHandoverCode(inputCode, expectedType) {
  const trimmed = String(inputCode || '').trim();
  if (!trimmed) {
    throw new ApiError(400, 'Handover code is required.', 'HANDOVER_CODE_REQUIRED');
  }

  if (trimmed.startsWith('CAMPUSX:')) {
    const parts = trimmed.split(':');
    if (parts.length !== 3 || !parts[2]) {
      throw new ApiError(400, 'Malformed CampusX handover QR payload.', 'INVALID_HANDOVER_QR_FORMAT');
    }
    const [, qrType, rawToken] = parts;
    if (qrType !== expectedType) {
      throw new ApiError(
        400,
        `Invalid QR type: expected a ${expectedType} QR code but received ${qrType}.`,
        'INVALID_HANDOVER_QR_TYPE'
      );
    }
    return rawToken;
  }

  return trimmed;
}

export async function generatePickupToken({ ownerUser, bookingId }) {
  const now = new Date();
  const ttlMs = env.QR_HANDOVER_TTL_MINUTES * 60 * 1000;
  const expiresAt = new Date(now.getTime() + ttlMs);
  const rawToken = generateRawHandoverToken();
  const tokenHash = hashRawToken(rawToken);
  const tokenHint = rawToken.slice(-6);

  const txResult = await runInTransaction(async (session) => {
    const booking = await Booking.findById(bookingId).session(session);
    if (!booking) {
      throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    }

    if (booking.ownerId.toString() !== ownerUser.id) {
      throw new ApiError(
        403,
        'Only the listing owner can generate a pickup QR code.',
        'NOT_BOOKING_OWNER'
      );
    }

    if (booking.status !== 'CONFIRMED') {
      throw new ApiError(
        409,
        `Pickup QR code can only be generated when booking is CONFIRMED (current status: ${booking.status}).`,
        'INVALID_BOOKING_STATE'
      );
    }

    const todayLocal = getTodayLocalDateString(booking.timeZone, now);
    if (todayLocal < booking.startDate) {
      throw new ApiError(
        409,
        `Pickup QR code is not active yet. Pickup opens on ${booking.startDate}.`,
        'PICKUP_WINDOW_NOT_OPEN'
      );
    }
    if (todayLocal > booking.endDate) {
      throw new ApiError(
        409,
        'The scheduled rental period for this booking has already passed.',
        'RENTAL_PERIOD_ENDED'
      );
    }

    await HandoverToken.updateMany(
      { bookingId: booking._id, type: 'PICKUP', status: 'ACTIVE' },
      {
        $set: {
          status: 'REVOKED',
          revokedAt: now,
          revokedReason: 'Superseded by a newly generated pickup QR code',
        },
      },
      { session }
    );

    const [createdToken] = await HandoverToken.create(
      [
        {
          bookingId: booking._id,
          collegeId: booking.collegeId,
          type: 'PICKUP',
          tokenHash,
          tokenHint,
          issuedById: ownerUser.id,
          expectedConsumerId: booking.renterId,
          status: 'ACTIVE',
          expiresAt,
        },
      ],
      { session }
    );

    return { tokenDoc: createdToken, booking };
  });

  return {
    qrPayload: `CAMPUSX:PICKUP:${rawToken}`,
    manualCode: rawToken,
    token: sanitizeHandoverToken(txResult.tokenDoc),
    booking: sanitizeBooking(txResult.booking),
  };
}

export async function consumePickupToken({ renterUser, code }) {
  const rawToken = parseHandoverCode(code, 'PICKUP');
  const tokenHash = hashRawToken(rawToken);
  const now = new Date();

  const txResult = await runInTransaction(async (session) => {
    const tokenDoc = await HandoverToken.findOne({ tokenHash }).session(session);
    if (!tokenDoc) {
      throw new ApiError(404, 'Invalid or unrecognized pickup handover code.', 'HANDOVER_TOKEN_NOT_FOUND');
    }

    if (tokenDoc.type !== 'PICKUP') {
      throw new ApiError(
        400,
        'This code is not a pickup handover code.',
        'INVALID_HANDOVER_QR_TYPE'
      );
    }

    if (tokenDoc.expectedConsumerId.toString() !== renterUser.id) {
      throw new ApiError(
        403,
        'Only the renter of this booking can confirm pickup using this QR code.',
        'NOT_EXPECTED_RENTER'
      );
    }

    if (tokenDoc.status === 'CONSUMED') {
      throw new ApiError(409, 'This pickup QR code has already been used.', 'HANDOVER_TOKEN_USED');
    }
    if (tokenDoc.status === 'REVOKED') {
      throw new ApiError(
        409,
        'This pickup QR code was revoked because a newer code was generated.',
        'HANDOVER_TOKEN_REVOKED'
      );
    }
    if (tokenDoc.status === 'EXPIRED' || tokenDoc.expiresAt <= now) {
      if (tokenDoc.status === 'ACTIVE') {
        await HandoverToken.updateOne(
          { _id: tokenDoc._id, status: 'ACTIVE' },
          { $set: { status: 'EXPIRED' } },
          { session }
        );
      }
      return { expired: true };
    }

    const booking = await Booking.findById(tokenDoc.bookingId).session(session);
    if (!booking) {
      throw new ApiError(404, 'Booking associated with this handover token was not found.', 'BOOKING_NOT_FOUND');
    }

    if (booking.status !== 'CONFIRMED') {
      throw new ApiError(
        409,
        `Booking cannot be picked up from current status ${booking.status}.`,
        'INVALID_BOOKING_STATE'
      );
    }

    const consumedToken = await HandoverToken.findOneAndUpdate(
      {
        _id: tokenDoc._id,
        status: 'ACTIVE',
        expiresAt: { $gt: now },
      },
      {
        $set: {
          status: 'CONSUMED',
          consumedById: renterUser.id,
          consumedAt: now,
        },
      },
      { new: true, session }
    );

    if (!consumedToken) {
      throw new ApiError(
        409,
        'Pickup handover code was already consumed or expired concurrently.',
        'HANDOVER_TOKEN_CONFLICT'
      );
    }

    const updatedBooking = await Booking.findOneAndUpdate(
      { _id: booking._id, status: 'CONFIRMED' },
      {
        $set: {
          status: 'ACTIVE',
          activeAt: now,
        },
        $push: {
          statusHistory: {
            fromStatus: 'CONFIRMED',
            toStatus: 'ACTIVE',
            actorId: renterUser.id,
            reason: 'Renter scanned pickup QR code and confirmed item handover',
            changedAt: now,
          },
        },
      },
      { new: true, session }
    );

    if (!updatedBooking) {
      throw new ApiError(
        409,
        'Booking status changed concurrently during pickup confirmation.',
        'BOOKING_CONCURRENT_MODIFICATION'
      );
    }

    const pickupNotif = await createNotification({
      recipientId: updatedBooking.ownerId,
      collegeId: updatedBooking.collegeId,
      actorId: renterUser.id,
      type: NOTIFICATION_TYPE.RENTAL_HANDOVER_COMPLETED,
      title: 'Rental pickup confirmed',
      message: `Pickup handover confirmed via QR code. The rental is now ACTIVE (${updatedBooking.startDate} to ${updatedBooking.endDate}).`,
      entityType: 'BOOKING',
      entityId: updatedBooking._id,
      idempotencyKey: `rental_pickup_confirmed:${updatedBooking._id.toString()}`,
      session,
    });

    return {
      tokenDoc: consumedToken,
      booking: updatedBooking,
      notifications: pickupNotif.created ? [pickupNotif.notification] : [],
    };
  });

  if (txResult?.expired) {
    throw new ApiError(
      409,
      'This pickup QR code has expired. Please ask the owner to generate a fresh code.',
      'HANDOVER_TOKEN_EXPIRED'
    );
  }

  for (const notif of txResult.notifications || []) {
    emitNotificationEvent(notif);
  }

  return {
    token: sanitizeHandoverToken(txResult.tokenDoc),
    booking: sanitizeBooking(txResult.booking),
  };
}

export async function generateReturnToken({ renterUser, bookingId }) {
  const now = new Date();
  const ttlMs = env.QR_HANDOVER_TTL_MINUTES * 60 * 1000;
  const expiresAt = new Date(now.getTime() + ttlMs);
  const rawToken = generateRawHandoverToken();
  const tokenHash = hashRawToken(rawToken);
  const tokenHint = rawToken.slice(-6);

  const txResult = await runInTransaction(async (session) => {
    const booking = await Booking.findById(bookingId).session(session);
    if (!booking) {
      throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    }

    if (booking.renterId.toString() !== renterUser.id) {
      throw new ApiError(
        403,
        'Only the renter can generate a return QR code.',
        'NOT_BOOKING_RENTER'
      );
    }

    if (!['ACTIVE', 'RETURN_REQUESTED'].includes(booking.status)) {
      throw new ApiError(
        409,
        `Return QR code can only be generated when booking is ACTIVE or RETURN_REQUESTED (current status: ${booking.status}).`,
        'INVALID_BOOKING_STATE'
      );
    }

    await HandoverToken.updateMany(
      { bookingId: booking._id, type: 'RETURN', status: 'ACTIVE' },
      {
        $set: {
          status: 'REVOKED',
          revokedAt: now,
          revokedReason: 'Superseded by a newly generated return QR code',
        },
      },
      { session }
    );

    let updatedBooking = booking;
    if (booking.status === 'ACTIVE') {
      updatedBooking = await Booking.findOneAndUpdate(
        { _id: booking._id, status: 'ACTIVE' },
        {
          $set: {
            status: 'RETURN_REQUESTED',
            returnRequestedAt: now,
          },
          $push: {
            statusHistory: {
              fromStatus: 'ACTIVE',
              toStatus: 'RETURN_REQUESTED',
              actorId: renterUser.id,
              reason: 'Renter generated return QR code for owner inspection',
              changedAt: now,
            },
          },
        },
        { new: true, session }
      );

      if (!updatedBooking) {
        throw new ApiError(
          409,
          'Booking state changed concurrently while initiating return.',
          'BOOKING_CONCURRENT_MODIFICATION'
        );
      }
    }

    const [createdToken] = await HandoverToken.create(
      [
        {
          bookingId: updatedBooking._id,
          collegeId: updatedBooking.collegeId,
          type: 'RETURN',
          tokenHash,
          tokenHint,
          issuedById: renterUser.id,
          expectedConsumerId: updatedBooking.ownerId,
          status: 'ACTIVE',
          expiresAt,
        },
      ],
      { session }
    );

    const returnNotif =
      booking.status === 'ACTIVE'
        ? await createNotification({
            recipientId: updatedBooking.ownerId,
            collegeId: updatedBooking.collegeId,
            actorId: renterUser.id,
            type: NOTIFICATION_TYPE.RENTAL_RETURN_REQUESTED,
            title: 'Rental return requested',
            message: 'The renter generated a return QR code and is ready to return the item.',
            entityType: 'BOOKING',
            entityId: updatedBooking._id,
            idempotencyKey: `rental_return_requested:${updatedBooking._id.toString()}`,
            session,
          })
        : null;

    return {
      tokenDoc: createdToken,
      booking: updatedBooking,
      notifications: returnNotif?.created ? [returnNotif.notification] : [],
    };
  });

  for (const notif of txResult.notifications || []) {
    emitNotificationEvent(notif);
  }

  return {
    qrPayload: `CAMPUSX:RETURN:${rawToken}`,
    manualCode: rawToken,
    token: sanitizeHandoverToken(txResult.tokenDoc),
    booking: sanitizeBooking(txResult.booking),
  };
}

export async function consumeReturnToken({ ownerUser, code }) {
  const rawToken = parseHandoverCode(code, 'RETURN');
  const tokenHash = hashRawToken(rawToken);
  const now = new Date();

  const txResult = await runInTransaction(async (session) => {
    const tokenDoc = await HandoverToken.findOne({ tokenHash }).session(session);
    if (!tokenDoc) {
      throw new ApiError(404, 'Invalid or unrecognized return handover code.', 'HANDOVER_TOKEN_NOT_FOUND');
    }

    if (tokenDoc.type !== 'RETURN') {
      throw new ApiError(
        400,
        'This code is not a return handover code.',
        'INVALID_HANDOVER_QR_TYPE'
      );
    }

    if (tokenDoc.expectedConsumerId.toString() !== ownerUser.id) {
      throw new ApiError(
        403,
        'Only the item owner can confirm item return using this QR code.',
        'NOT_EXPECTED_OWNER'
      );
    }

    if (tokenDoc.status === 'CONSUMED') {
      throw new ApiError(409, 'This return QR code has already been used.', 'HANDOVER_TOKEN_USED');
    }
    if (tokenDoc.status === 'REVOKED') {
      throw new ApiError(
        409,
        'This return QR code was revoked and is no longer valid.',
        'HANDOVER_TOKEN_REVOKED'
      );
    }
    if (tokenDoc.status === 'EXPIRED' || tokenDoc.expiresAt <= now) {
      if (tokenDoc.status === 'ACTIVE') {
        await HandoverToken.updateOne(
          { _id: tokenDoc._id, status: 'ACTIVE' },
          { $set: { status: 'EXPIRED' } },
          { session }
        );
      }
      return { expired: true };
    }

    const booking = await Booking.findById(tokenDoc.bookingId).session(session);
    if (!booking) {
      throw new ApiError(404, 'Booking associated with this handover token was not found.', 'BOOKING_NOT_FOUND');
    }

    if (!['ACTIVE', 'RETURN_REQUESTED'].includes(booking.status)) {
      throw new ApiError(
        409,
        `Return cannot be confirmed from current booking status ${booking.status}.`,
        'INVALID_BOOKING_STATE'
      );
    }

    const consumedToken = await HandoverToken.findOneAndUpdate(
      {
        _id: tokenDoc._id,
        status: 'ACTIVE',
        expiresAt: { $gt: now },
      },
      {
        $set: {
          status: 'CONSUMED',
          consumedById: ownerUser.id,
          consumedAt: now,
        },
      },
      { new: true, session }
    );

    if (!consumedToken) {
      throw new ApiError(
        409,
        'Return handover code was already consumed or expired concurrently.',
        'HANDOVER_TOKEN_CONFLICT'
      );
    }

    const completedBooking = await Booking.findOneAndUpdate(
      { _id: booking._id, status: { $in: ['ACTIVE', 'RETURN_REQUESTED'] } },
      {
        $set: {
          status: 'COMPLETED',
          completedAt: now,
        },
        $push: {
          statusHistory: {
            fromStatus: booking.status,
            toStatus: 'COMPLETED',
            actorId: ownerUser.id,
            reason: 'Owner scanned return QR code and confirmed satisfactory item return',
            changedAt: now,
          },
        },
      },
      { new: true, session }
    );

    if (!completedBooking) {
      throw new ApiError(
        409,
        'Booking state changed concurrently during return confirmation.',
        'BOOKING_CONCURRENT_MODIFICATION'
      );
    }

    const depositHold = await releaseDepositFullOnReturn({
      booking: completedBooking,
      actorUser: ownerUser,
      session,
      now,
    });

    const [renterNotif, ownerNotif] = await Promise.all([
      createNotification({
        recipientId: completedBooking.renterId,
        collegeId: completedBooking.collegeId,
        actorId: ownerUser.id,
        type: NOTIFICATION_TYPE.RENTAL_BOOKING_COMPLETED,
        title: 'Rental completed',
        message: 'Your item return was confirmed and your security deposit hold was released. You can now leave a review.',
        entityType: 'BOOKING',
        entityId: completedBooking._id,
        idempotencyKey: `rental_completed:${completedBooking._id.toString()}:${completedBooking.renterId.toString()}`,
        session,
      }),
      createNotification({
        recipientId: completedBooking.ownerId,
        collegeId: completedBooking.collegeId,
        actorId: completedBooking.renterId,
        type: NOTIFICATION_TYPE.RENTAL_BOOKING_COMPLETED,
        title: 'Rental completed',
        message: 'Return handover completed. You can now rate your experience with the renter.',
        entityType: 'BOOKING',
        entityId: completedBooking._id,
        idempotencyKey: `rental_completed:${completedBooking._id.toString()}:${completedBooking.ownerId.toString()}`,
        session,
      }),
    ]);

    return {
      tokenDoc: consumedToken,
      booking: completedBooking,
      depositHold,
      notifications: [
        ...(renterNotif.created ? [renterNotif.notification] : []),
        ...(ownerNotif.created ? [ownerNotif.notification] : []),
      ],
    };
  });

  if (txResult?.expired) {
    throw new ApiError(
      409,
      'This return QR code has expired. Please ask the renter to generate a fresh code.',
      'HANDOVER_TOKEN_EXPIRED'
    );
  }

  for (const notif of txResult.notifications || []) {
    emitNotificationEvent(notif);
  }

  return {
    token: sanitizeHandoverToken(txResult.tokenDoc),
    booking: sanitizeBooking(txResult.booking),
    depositHold: sanitizeDepositHold(txResult.depositHold),
  };
}

export async function getBookingHandoverStatus({ user, bookingId }) {
  const booking = await Booking.findById(bookingId)
    .select(
      'renterId ownerId collegeId status startDate endDate timeZone confirmedAt activeAt returnRequestedAt completedAt disputedAt'
    )
    .lean();

  if (!booking) {
    throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }

  const isRenter = booking.renterId.toString() === user.id;
  const isOwner = booking.ownerId.toString() === user.id;
  const isSameCollegeAdmin =
    user.role === 'ADMIN' &&
    user.collegeId &&
    booking.collegeId &&
    booking.collegeId.toString() === String(user.collegeId);
  if (!isRenter && !isOwner && !isSameCollegeAdmin && user.role !== 'SUPER_ADMIN') {
    throw new ApiError(
      403,
      'You are not authorized to inspect handover details for this booking.',
      'HANDOVER_ACCESS_DENIED'
    );
  }

  const tokens = await HandoverToken.find({ bookingId })
    .sort({ createdAt: -1 })
    .limit(10);

  return {
    bookingStatus: booking.status,
    tokens: tokens.map(sanitizeHandoverToken),
  };
}
