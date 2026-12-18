import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { Booking, sanitizeBooking } from '../../models/Booking.js';
import { sanitizeDepositHold } from '../../models/DepositHold.js';
import { HandoverToken, sanitizeHandoverToken } from '../../models/HandoverToken.js';
import { emitBookingDomainEvents } from '../../realtime/domainEvents.js';
import { ApiError } from '../../utils/ApiError.js';
import { getTodayLocalDateString } from '../../utils/dateHelpers.js';
import { runInTransaction } from '../../utils/transaction.js';
import { releaseDepositFullOnReturn } from '../deposits/deposit.service.js';
import {
  createNotification,
  emitNotificationEvent,
} from '../notifications/notification.service.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';
import {
  MANUAL_CODE_MAX_ATTEMPTS,
  computeManualCodeHash,
  generateShortManualCode,
  isShortManualCodeAttempt,
  normalizeManualCodeInput,
  timingSafeEqualHex,
} from './manualCode.js';

function hashRawToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function canActAsHandoverOwner(actorUser, booking) {
  if (booking?.sellerType === 'COLLEGE') {
    if (actorUser.role === 'SUPER_ADMIN') return true;
    if (actorUser.role === 'ADMIN') {
      return (
        Boolean(actorUser.collegeId) &&
        Boolean(booking.collegeId) &&
        String(actorUser.collegeId) === String(booking.collegeId?._id || booking.collegeId)
      );
    }
    return false;
  }
  return String(booking?.ownerId) === String(actorUser.id);
}

function generateRawHandoverToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function parseQrOrLegacyHandoverCode(inputCode, expectedType) {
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

async function recordFailedManualAttemptAndThrow(tokenDoc, now) {
  const maxAttempts = tokenDoc.manualMaxAttempts || MANUAL_CODE_MAX_ATTEMPTS;
  const updated = await HandoverToken.findOneAndUpdate(
    {
      _id: tokenDoc._id,
      status: 'ACTIVE',
      manualLockedAt: null,
      manualAttemptCount: { $lt: maxAttempts },
    },
    { $inc: { manualAttemptCount: 1 } },
    { new: true }
  );

  const nextCount = updated ? updated.manualAttemptCount : maxAttempts;
  if (nextCount >= maxAttempts) {
    await HandoverToken.updateOne(
      { _id: tokenDoc._id, manualLockedAt: null },
      { $set: { manualLockedAt: now } }
    );
    throw new ApiError(
      429,
      'Maximum incorrect manual code attempts reached for this code. Please generate a new handover code.',
      'MANUAL_CODE_MAX_ATTEMPTS'
    );
  }

  const remaining = Math.max(0, maxAttempts - nextCount);
  throw new ApiError(
    400,
    `Invalid manual handover code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before this code locks.`,
    'INVALID_MANUAL_CODE',
    { attemptsRemaining: remaining }
  );
}

async function resolveShortManualToken({ actorUser, code, bookingId, expectedType, now }) {
  if (!actorUser.collegeId) {
    throw new ApiError(403, 'College membership is required for handover verification.', 'COLLEGE_SCOPE_REQUIRED');
  }

  const { compactCode, isValidFormat } = normalizeManualCodeInput(code);

  if (bookingId) {
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    }
    if (!booking.collegeId || String(booking.collegeId) !== String(actorUser.collegeId)) {
      throw new ApiError(
        403,
        'You are not authorized to verify handover codes for bookings outside your college.',
        'CROSS_COLLEGE_ACCESS'
      );
    }

    if (expectedType === 'PICKUP') {
      if (booking.renterId.toString() !== actorUser.id) {
        throw new ApiError(
          403,
          'Only the renter of this booking can confirm pickup.',
          'NOT_EXPECTED_RENTER'
        );
      }
    } else if (!canActAsHandoverOwner(actorUser, booking)) {
      throw new ApiError(
        403,
        'Only the item owner can confirm item return.',
        'NOT_EXPECTED_OWNER'
      );
    }

    const allowedStatuses = expectedType === 'PICKUP' ? ['CONFIRMED'] : ['ACTIVE', 'RETURN_REQUESTED'];
    if (!allowedStatuses.includes(booking.status)) {
      throw new ApiError(
        409,
        `${expectedType === 'PICKUP' ? 'Pickup' : 'Return'} cannot be confirmed while booking is ${booking.status}.`,
        'INVALID_BOOKING_STATE'
      );
    }

    const tokenDoc = await HandoverToken.findOne({
      bookingId: booking._id,
      type: expectedType,
      collegeId: booking.collegeId,
    })
      .select('+manualCodeHash')
      .sort({ createdAt: -1 });

    if (!tokenDoc) {
      throw new ApiError(
        404,
        `No active ${expectedType.toLowerCase()} handover code exists for this booking.`,
        'HANDOVER_TOKEN_NOT_FOUND'
      );
    }
    if (tokenDoc.status === 'CONSUMED') {
      throw new ApiError(
        409,
        `This ${expectedType.toLowerCase()} handover code has already been used.`,
        'HANDOVER_TOKEN_USED'
      );
    }
    if (tokenDoc.status === 'REVOKED') {
      throw new ApiError(
        409,
        `This ${expectedType.toLowerCase()} handover code was invalidated when a newer code or dispute was created.`,
        'HANDOVER_TOKEN_REVOKED'
      );
    }
    if (!tokenDoc.manualCodeHash || !tokenDoc.manualCodeExpiresAt) {
      throw new ApiError(
        400,
        'This active handover token requires scanning the QR code or generating a fresh code for short manual entry.',
        'LEGACY_QR_ONLY_TOKEN'
      );
    }
    if (tokenDoc.status === 'EXPIRED' || tokenDoc.manualCodeExpiresAt <= now) {
      throw new ApiError(
        409,
        `This manual ${expectedType.toLowerCase()} code has expired. Please generate a fresh code.`,
        'MANUAL_CODE_EXPIRED'
      );
    }
    if (
      tokenDoc.manualLockedAt ||
      (tokenDoc.manualAttemptCount ?? 0) >= (tokenDoc.manualMaxAttempts || MANUAL_CODE_MAX_ATTEMPTS)
    ) {
      throw new ApiError(
        429,
        'Maximum incorrect manual code attempts reached for this code. Please generate a new handover code.',
        'MANUAL_CODE_MAX_ATTEMPTS'
      );
    }

    if (!isValidFormat) {
      await recordFailedManualAttemptAndThrow(tokenDoc, now);
    }

    const candidateHash = computeManualCodeHash({
      bookingId: booking._id,
      type: expectedType,
      expectedConsumerId: tokenDoc.expectedConsumerId,
      collegeId: booking.collegeId,
      compactCode,
    });

    if (!timingSafeEqualHex(candidateHash, tokenDoc.manualCodeHash)) {
      await recordFailedManualAttemptAndThrow(tokenDoc, now);
    }

    return tokenDoc;
  }

  // Fallback when bookingId is omitted: inspect only ACTIVE manual tokens targeted at this exact user & college.
  const activeCandidates = await HandoverToken.find({
    expectedConsumerId: actorUser.id,
    collegeId: actorUser.collegeId,
    type: expectedType,
    status: 'ACTIVE',
    manualCodeHash: { $ne: null },
  })
    .select('+manualCodeHash')
    .sort({ createdAt: -1 })
    .limit(10);

  if (isValidFormat) {
    for (const candidate of activeCandidates) {
      const candidateHash = computeManualCodeHash({
        bookingId: candidate.bookingId,
        type: expectedType,
        expectedConsumerId: actorUser.id,
        collegeId: candidate.collegeId,
        compactCode,
      });
      if (timingSafeEqualHex(candidateHash, candidate.manualCodeHash)) {
        if (
          candidate.manualLockedAt ||
          (candidate.manualAttemptCount ?? 0) >=
            (candidate.manualMaxAttempts || MANUAL_CODE_MAX_ATTEMPTS)
        ) {
          throw new ApiError(
            429,
            'Maximum incorrect manual code attempts reached for this code. Please generate a new handover code.',
            'MANUAL_CODE_MAX_ATTEMPTS'
          );
        }
        if (!candidate.manualCodeExpiresAt || candidate.manualCodeExpiresAt <= now) {
          throw new ApiError(
            409,
            `This manual ${expectedType.toLowerCase()} code has expired. Please generate a fresh code.`,
            'MANUAL_CODE_EXPIRED'
          );
        }
        return candidate;
      }
    }

    // Check recent non-active tokens belonging to this user so consumed/revoked/expired replay returns 409.
    const recentInactive = await HandoverToken.find({
      expectedConsumerId: actorUser.id,
      collegeId: actorUser.collegeId,
      type: expectedType,
      status: { $in: ['CONSUMED', 'REVOKED', 'EXPIRED'] },
      manualCodeHash: { $ne: null },
    })
      .select('+manualCodeHash')
      .sort({ createdAt: -1 })
      .limit(20);

    for (const prev of recentInactive) {
      const prevHash = computeManualCodeHash({
        bookingId: prev.bookingId,
        type: expectedType,
        expectedConsumerId: actorUser.id,
        collegeId: prev.collegeId,
        compactCode,
      });
      if (timingSafeEqualHex(prevHash, prev.manualCodeHash)) {
        if (prev.status === 'CONSUMED') {
          throw new ApiError(
            409,
            `This ${expectedType.toLowerCase()} handover code has already been used.`,
            'HANDOVER_TOKEN_USED'
          );
        }
        if (prev.status === 'REVOKED') {
          throw new ApiError(
            409,
            `This ${expectedType.toLowerCase()} handover code was revoked and is no longer valid.`,
            'HANDOVER_TOKEN_REVOKED'
          );
        }
        throw new ApiError(
          409,
          `This manual ${expectedType.toLowerCase()} code has expired. Please generate a fresh code.`,
          'MANUAL_CODE_EXPIRED'
        );
      }
    }

    // Reject self-confirmation cleanly (403) when the issuer attempts to consume their own active manual code.
    const selfIssuedActive = await HandoverToken.find({
      issuedById: actorUser.id,
      collegeId: actorUser.collegeId,
      type: expectedType,
      status: 'ACTIVE',
      manualCodeHash: { $ne: null },
    })
      .select('+manualCodeHash')
      .sort({ createdAt: -1 })
      .limit(10);

    for (const ownToken of selfIssuedActive) {
      const ownHash = computeManualCodeHash({
        bookingId: ownToken.bookingId,
        type: expectedType,
        expectedConsumerId: ownToken.expectedConsumerId,
        collegeId: ownToken.collegeId,
        compactCode,
      });
      if (timingSafeEqualHex(ownHash, ownToken.manualCodeHash)) {
        throw new ApiError(
          403,
          expectedType === 'PICKUP'
            ? 'Only the renter of this booking can confirm pickup using this handover code.'
            : 'Only the item owner can confirm item return using this handover code.',
          expectedType === 'PICKUP' ? 'NOT_EXPECTED_RENTER' : 'NOT_EXPECTED_OWNER'
        );
      }
    }
  }

  if (activeCandidates.length === 1) {
    const single = activeCandidates[0];
    if (
      single.manualLockedAt ||
      (single.manualAttemptCount ?? 0) >= (single.manualMaxAttempts || MANUAL_CODE_MAX_ATTEMPTS)
    ) {
      throw new ApiError(
        429,
        'Maximum incorrect manual code attempts reached for this code. Please generate a new handover code.',
        'MANUAL_CODE_MAX_ATTEMPTS'
      );
    }
    if (single.manualCodeExpiresAt && single.manualCodeExpiresAt <= now) {
      throw new ApiError(
        409,
        `This manual ${expectedType.toLowerCase()} code has expired. Please generate a fresh code.`,
        'MANUAL_CODE_EXPIRED'
      );
    }
    await recordFailedManualAttemptAndThrow(single, now);
  }

  throw new ApiError(
    400,
    `Invalid, expired, or unrecognized manual ${expectedType.toLowerCase()} code.`,
    'INVALID_MANUAL_CODE'
  );
}

export async function generatePickupToken({ ownerUser, bookingId }) {
  const now = new Date();
  const qrTtlMs = env.QR_HANDOVER_TTL_MINUTES * 60 * 1000;
  const manualTtlMs = env.MANUAL_HANDOVER_TTL_MINUTES * 60 * 1000;
  const expiresAt = new Date(now.getTime() + qrTtlMs);
  const manualCodeExpiresAt = new Date(now.getTime() + manualTtlMs);
  const rawToken = generateRawHandoverToken();
  const tokenHash = hashRawToken(rawToken);
  const tokenHint = rawToken.slice(-6);
  const manual = generateShortManualCode();

  const txResult = await runInTransaction(async (session) => {
    const booking = await Booking.findById(bookingId).session(session);
    if (!booking) {
      throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    }

    if (!canActAsHandoverOwner(ownerUser, booking)) {
      throw new ApiError(
        403,
        'Only the listing owner can generate a pickup QR code.',
        'NOT_BOOKING_OWNER'
      );
    }

    if (
      ownerUser.role !== 'SUPER_ADMIN' &&
      (!booking.collegeId || String(booking.collegeId) !== String(ownerUser.collegeId || ''))
    ) {
      throw new ApiError(403, 'Booking belongs to a different campus.', 'CROSS_COLLEGE_ACCESS');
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

    const manualCodeHash = computeManualCodeHash({
      bookingId: booking._id,
      type: 'PICKUP',
      expectedConsumerId: booking.renterId,
      collegeId: booking.collegeId,
      compactCode: manual.compactCode,
    });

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
          manualCodeHash,
          manualCodeExpiresAt,
          manualAttemptCount: 0,
          manualMaxAttempts: MANUAL_CODE_MAX_ATTEMPTS,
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

  emitBookingDomainEvents({
    booking: txResult.booking,
    action: 'PICKUP_QR_GENERATED',
    handover: {
      type: 'PICKUP',
      status: 'ACTIVE',
      expiresAt: txResult.tokenDoc.expiresAt,
      manualCodeExpiresAt: txResult.tokenDoc.manualCodeExpiresAt,
    },
  });

  return {
    qrPayload: `CAMPUSX:PICKUP:${rawToken}`,
    manualCode: manual.displayCode,
    token: sanitizeHandoverToken(txResult.tokenDoc),
    booking: sanitizeBooking(txResult.booking),
  };
}

export async function consumePickupToken({ renterUser, code, bookingId = undefined }) {
  const now = new Date();
  const isManual = isShortManualCodeAttempt(code);
  let matchedManualToken = null;
  let tokenHash = null;

  if (isManual) {
    matchedManualToken = await resolveShortManualToken({
      actorUser: renterUser,
      code,
      bookingId,
      expectedType: 'PICKUP',
      now,
    });
  } else {
    const rawToken = parseQrOrLegacyHandoverCode(code, 'PICKUP');
    tokenHash = hashRawToken(rawToken);
  }

  const txResult = await runInTransaction(async (session) => {
    const tokenDoc = isManual
      ? await HandoverToken.findById(matchedManualToken._id).session(session)
      : await HandoverToken.findOne({ tokenHash }).session(session);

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

    if (bookingId && tokenDoc.bookingId.toString() !== String(bookingId)) {
      throw new ApiError(
        400,
        'This handover code does not belong to the selected booking.',
        'HANDOVER_BOOKING_MISMATCH'
      );
    }

    if (!tokenDoc.collegeId || String(tokenDoc.collegeId) !== String(renterUser.collegeId || '')) {
      throw new ApiError(
        403,
        'You are not authorized to confirm handovers for bookings outside your college.',
        'CROSS_COLLEGE_ACCESS'
      );
    }

    if (tokenDoc.expectedConsumerId.toString() !== renterUser.id) {
      throw new ApiError(
        403,
        'Only the renter of this booking can confirm pickup using this handover code.',
        'NOT_EXPECTED_RENTER'
      );
    }

    if (tokenDoc.status === 'CONSUMED') {
      throw new ApiError(409, 'This pickup handover code has already been used.', 'HANDOVER_TOKEN_USED');
    }
    if (tokenDoc.status === 'REVOKED') {
      throw new ApiError(
        409,
        'This pickup handover code was revoked because a newer code was generated.',
        'HANDOVER_TOKEN_REVOKED'
      );
    }

    if (isManual) {
      if (
        tokenDoc.manualLockedAt ||
        (tokenDoc.manualAttemptCount ?? 0) >= (tokenDoc.manualMaxAttempts || MANUAL_CODE_MAX_ATTEMPTS)
      ) {
        throw new ApiError(
          429,
          'Maximum incorrect manual code attempts reached for this code.',
          'MANUAL_CODE_MAX_ATTEMPTS'
        );
      }
      if (!tokenDoc.manualCodeExpiresAt || tokenDoc.manualCodeExpiresAt <= now) {
        return { expired: true, manualExpired: true };
      }
    } else if (tokenDoc.status === 'EXPIRED' || tokenDoc.expiresAt <= now) {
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

    const consumeFilter = isManual
      ? {
          _id: tokenDoc._id,
          status: 'ACTIVE',
          manualLockedAt: null,
          manualAttemptCount: { $lt: tokenDoc.manualMaxAttempts || MANUAL_CODE_MAX_ATTEMPTS },
          manualCodeExpiresAt: { $gt: now },
        }
      : {
          _id: tokenDoc._id,
          status: 'ACTIVE',
          expiresAt: { $gt: now },
        };

    const consumedToken = await HandoverToken.findOneAndUpdate(
      consumeFilter,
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
            reason: isManual
              ? 'Renter entered manual pickup verification code and confirmed item handover'
              : 'Renter scanned pickup QR code and confirmed item handover',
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
      message: `Pickup handover confirmed via ${isManual ? 'manual verification code' : 'QR code'}. The rental is now ACTIVE (${updatedBooking.startDate} to ${updatedBooking.endDate}).`,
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
      txResult.manualExpired
        ? 'This manual pickup code has expired. Please ask the owner to generate a fresh code.'
        : 'This pickup QR code has expired. Please ask the owner to generate a fresh code.',
      txResult.manualExpired ? 'MANUAL_CODE_EXPIRED' : 'HANDOVER_TOKEN_EXPIRED'
    );
  }

  for (const notif of txResult.notifications || []) {
    emitNotificationEvent(notif);
  }

  emitBookingDomainEvents({
    booking: txResult.booking,
    action: 'PICKUP_CONFIRMED',
    handover: {
      type: 'PICKUP',
      status: 'CONSUMED',
      method: isManual ? 'MANUAL_CODE' : 'QR',
    },
  });

  return {
    token: sanitizeHandoverToken(txResult.tokenDoc),
    booking: sanitizeBooking(txResult.booking),
  };
}

export async function generateReturnToken({ renterUser, bookingId }) {
  const now = new Date();
  const qrTtlMs = env.QR_HANDOVER_TTL_MINUTES * 60 * 1000;
  const manualTtlMs = env.MANUAL_HANDOVER_TTL_MINUTES * 60 * 1000;
  const expiresAt = new Date(now.getTime() + qrTtlMs);
  const manualCodeExpiresAt = new Date(now.getTime() + manualTtlMs);
  const rawToken = generateRawHandoverToken();
  const tokenHash = hashRawToken(rawToken);
  const tokenHint = rawToken.slice(-6);
  const manual = generateShortManualCode();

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

    if (!booking.collegeId || String(booking.collegeId) !== String(renterUser.collegeId || '')) {
      throw new ApiError(403, 'Booking belongs to a different campus.', 'CROSS_COLLEGE_ACCESS');
    }

    if (!['ACTIVE', 'RETURN_REQUESTED'].includes(booking.status)) {
      throw new ApiError(
        409,
        `Return QR code can only be generated when booking is ACTIVE or RETURN_REQUESTED (current status: ${booking.status}).`,
        'INVALID_BOOKING_STATE'
      );
    }

    const manualCodeHash = computeManualCodeHash({
      bookingId: booking._id,
      type: 'RETURN',
      expectedConsumerId: booking.ownerId,
      collegeId: booking.collegeId,
      compactCode: manual.compactCode,
    });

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

    const transitionedFromActive = booking.status === 'ACTIVE';
    let updatedBooking = booking;
    if (transitionedFromActive) {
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
              reason: 'Renter generated return handover code for owner inspection',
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
          manualCodeHash,
          manualCodeExpiresAt,
          manualAttemptCount: 0,
          manualMaxAttempts: MANUAL_CODE_MAX_ATTEMPTS,
          issuedById: renterUser.id,
          expectedConsumerId: updatedBooking.ownerId,
          status: 'ACTIVE',
          expiresAt,
        },
      ],
      { session }
    );

    const returnNotif = transitionedFromActive
      ? await createNotification({
          recipientId: updatedBooking.ownerId,
          collegeId: updatedBooking.collegeId,
          actorId: renterUser.id,
          type: NOTIFICATION_TYPE.RENTAL_RETURN_REQUESTED,
          title: 'Rental return requested',
          message: 'The renter generated a return handover code and is ready to return the item.',
          entityType: 'BOOKING',
          entityId: updatedBooking._id,
          idempotencyKey: `rental_return_requested:${updatedBooking._id.toString()}`,
          session,
        })
      : null;

    return {
      tokenDoc: createdToken,
      booking: updatedBooking,
      transitionedFromActive,
      notifications: returnNotif?.created ? [returnNotif.notification] : [],
    };
  });

  for (const notif of txResult.notifications || []) {
    emitNotificationEvent(notif);
  }

  emitBookingDomainEvents({
    booking: txResult.booking,
    action: txResult.transitionedFromActive ? 'RETURN_REQUESTED' : 'RETURN_QR_GENERATED',
    handover: {
      type: 'RETURN',
      status: 'ACTIVE',
      expiresAt: txResult.tokenDoc.expiresAt,
      manualCodeExpiresAt: txResult.tokenDoc.manualCodeExpiresAt,
    },
  });

  return {
    qrPayload: `CAMPUSX:RETURN:${rawToken}`,
    manualCode: manual.displayCode,
    token: sanitizeHandoverToken(txResult.tokenDoc),
    booking: sanitizeBooking(txResult.booking),
  };
}

export async function consumeReturnToken({ ownerUser, code, bookingId = undefined }) {
  const now = new Date();
  const isManual = isShortManualCodeAttempt(code);
  let matchedManualToken = null;
  let tokenHash = null;

  if (isManual) {
    matchedManualToken = await resolveShortManualToken({
      actorUser: ownerUser,
      code,
      bookingId,
      expectedType: 'RETURN',
      now,
    });
  } else {
    const rawToken = parseQrOrLegacyHandoverCode(code, 'RETURN');
    tokenHash = hashRawToken(rawToken);
  }

  const txResult = await runInTransaction(async (session) => {
    const tokenDoc = isManual
      ? await HandoverToken.findById(matchedManualToken._id).session(session)
      : await HandoverToken.findOne({ tokenHash }).session(session);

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

    if (bookingId && tokenDoc.bookingId.toString() !== String(bookingId)) {
      throw new ApiError(
        400,
        'This handover code does not belong to the selected booking.',
        'HANDOVER_BOOKING_MISMATCH'
      );
    }

    if (
      ownerUser.role !== 'SUPER_ADMIN' &&
      (!tokenDoc.collegeId || String(tokenDoc.collegeId) !== String(ownerUser.collegeId || ''))
    ) {
      throw new ApiError(
        403,
        'You are not authorized to confirm handovers for bookings outside your college.',
        'CROSS_COLLEGE_ACCESS'
      );
    }

    if (tokenDoc.expectedConsumerId.toString() !== ownerUser.id) {
      // Allow college store admin verification when booking belongs to their college store
      const collegeStoreBooking = await Booking.findById(tokenDoc.bookingId).session(session);
      if (
        !collegeStoreBooking ||
        collegeStoreBooking.sellerType !== 'COLLEGE' ||
        !canActAsHandoverOwner(ownerUser, collegeStoreBooking)
      ) {
        throw new ApiError(
          403,
          'Only the item owner can confirm item return using this handover code.',
          'NOT_EXPECTED_OWNER'
        );
      }
    }

    if (tokenDoc.status === 'CONSUMED') {
      throw new ApiError(409, 'This return handover code has already been used.', 'HANDOVER_TOKEN_USED');
    }
    if (tokenDoc.status === 'REVOKED') {
      throw new ApiError(
        409,
        'This return handover code was revoked and is no longer valid.',
        'HANDOVER_TOKEN_REVOKED'
      );
    }

    if (isManual) {
      if (
        tokenDoc.manualLockedAt ||
        (tokenDoc.manualAttemptCount ?? 0) >= (tokenDoc.manualMaxAttempts || MANUAL_CODE_MAX_ATTEMPTS)
      ) {
        throw new ApiError(
          429,
          'Maximum incorrect manual code attempts reached for this code.',
          'MANUAL_CODE_MAX_ATTEMPTS'
        );
      }
      if (!tokenDoc.manualCodeExpiresAt || tokenDoc.manualCodeExpiresAt <= now) {
        return { expired: true, manualExpired: true };
      }
    } else if (tokenDoc.status === 'EXPIRED' || tokenDoc.expiresAt <= now) {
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

    const consumeFilter = isManual
      ? {
          _id: tokenDoc._id,
          status: 'ACTIVE',
          manualLockedAt: null,
          manualAttemptCount: { $lt: tokenDoc.manualMaxAttempts || MANUAL_CODE_MAX_ATTEMPTS },
          manualCodeExpiresAt: { $gt: now },
        }
      : {
          _id: tokenDoc._id,
          status: 'ACTIVE',
          expiresAt: { $gt: now },
        };

    const consumedToken = await HandoverToken.findOneAndUpdate(
      consumeFilter,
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
            reason: isManual
              ? 'Owner entered manual return verification code and confirmed satisfactory item return'
              : 'Owner scanned return QR code and confirmed satisfactory item return',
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
      txResult.manualExpired
        ? 'This manual return code has expired. Please ask the renter to generate a fresh code.'
        : 'This return QR code has expired. Please ask the renter to generate a fresh code.',
      txResult.manualExpired ? 'MANUAL_CODE_EXPIRED' : 'HANDOVER_TOKEN_EXPIRED'
    );
  }

  for (const notif of txResult.notifications || []) {
    emitNotificationEvent(notif);
  }

  emitBookingDomainEvents({
    booking: txResult.booking,
    action: 'RETURN_CONFIRMED',
    handover: {
      type: 'RETURN',
      status: 'CONSUMED',
      method: isManual ? 'MANUAL_CODE' : 'QR',
    },
    depositHold: txResult.depositHold,
  });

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
