import { Booking } from '../../models/Booking.js';
import { DepositHold, sanitizeDepositHold } from '../../models/DepositHold.js';
import { DepositLedgerEntry, sanitizeLedgerEntry } from '../../models/DepositLedgerEntry.js';
import { ApiError } from '../../utils/ApiError.js';

const SAFE_USER_POPULATE = 'fullName email department academicYear';

function normalizeActorRole(user) {
  return user?.role || 'STUDENT';
}

/**
 * Creates the initial DepositHold and append-only DepositLedgerEntry inside the
 * payment confirmation transaction.
 */
export async function createDepositHoldWithLedger({
  booking,
  payment,
  actorUser,
  session,
  now = new Date(),
}) {
  const existingHold = await DepositHold.findOne({ bookingId: booking._id }).session(session);
  if (existingHold) {
    throw new ApiError(
      409,
      'A security deposit hold already exists for this booking.',
      'DEPOSIT_HOLD_ALREADY_EXISTS'
    );
  }

  const depositPaise = payment.depositAmountPaise;
  const isZeroDeposit = depositPaise === 0;

  const [depositHold] = await DepositHold.create(
    [
      {
        bookingId: booking._id,
        paymentId: payment._id,
        renterId: booking.renterId,
        ownerId: booking.ownerId,
        collegeId: booking.collegeId,
        currency: 'INR',
        heldAmountPaise: depositPaise,
        refundedAmountPaise: 0,
        forfeitedAmountPaise: 0,
        status: isZeroDeposit ? 'NOT_REQUIRED' : 'HELD',
        heldAt: now,
        releasedAt: isZeroDeposit ? now : null,
        resolutionNote: isZeroDeposit ? 'Zero-deposit listing' : '',
      },
    ],
    { session }
  );

  await DepositLedgerEntry.create(
    [
      {
        depositHoldId: depositHold._id,
        bookingId: booking._id,
        paymentId: payment._id,
        collegeId: booking.collegeId,
        eventType: isZeroDeposit ? 'DEPOSIT_NOT_REQUIRED' : 'DEPOSIT_HELD',
        currency: 'INR',
        amountPaise: depositPaise,
        heldBalanceAfterPaise: depositPaise,
        refundedTotalAfterPaise: 0,
        forfeitedTotalAfterPaise: 0,
        actorId: actorUser.id,
        actorRole: normalizeActorRole(actorUser),
        note: isZeroDeposit
          ? 'Booking confirmed without a refundable security deposit.'
          : 'Virtual security deposit held in CampusX demo ledger upon booking confirmation.',
        idempotencyKey: `initial-hold-${payment._id.toString()}`,
        createdAt: now,
      },
    ],
    { session }
  );

  return depositHold;
}

/**
 * Releases 100% of a held security deposit back to the renter on clean return handover.
 */
export async function releaseDepositFullOnReturn({
  booking,
  actorUser,
  session,
  now = new Date(),
  note = 'Clean QR return confirmed by owner; full security deposit refunded.',
}) {
  const hold = await DepositHold.findOne({ bookingId: booking._id }).session(session);
  if (!hold) {
    throw new ApiError(
      409,
      'Missing security deposit record for this booking.',
      'DEPOSIT_HOLD_NOT_FOUND'
    );
  }

  if (hold.status === 'NOT_REQUIRED' && hold.heldAmountPaise === 0) {
    return hold;
  }

  if (hold.status !== 'HELD') {
    throw new ApiError(
      409,
      `Deposit hold cannot be automatically released from status ${hold.status}.`,
      'INVALID_DEPOSIT_STATE'
    );
  }

  const released = await DepositHold.findOneAndUpdate(
    {
      _id: hold._id,
      status: 'HELD',
      version: hold.version,
    },
    {
      $set: {
        status: 'REFUNDED',
        refundedAmountPaise: hold.heldAmountPaise,
        forfeitedAmountPaise: 0,
        releasedAt: now,
        resolvedById: actorUser.id,
        resolutionNote: note,
      },
      $inc: { version: 1 },
    },
    { new: true, session }
  );

  if (!released) {
    throw new ApiError(
      409,
      'Deposit hold changed concurrently during return handover.',
      'DEPOSIT_CONCURRENT_MODIFICATION'
    );
  }

  await DepositLedgerEntry.create(
    [
      {
        depositHoldId: released._id,
        bookingId: booking._id,
        paymentId: released.paymentId,
        collegeId: released.collegeId,
        eventType: 'DEPOSIT_FULL_REFUND',
        currency: 'INR',
        amountPaise: released.heldAmountPaise,
        heldBalanceAfterPaise: 0,
        refundedTotalAfterPaise: released.heldAmountPaise,
        forfeitedTotalAfterPaise: 0,
        actorId: actorUser.id,
        actorRole: normalizeActorRole(actorUser),
        note,
        idempotencyKey: `return-full-refund-${booking._id.toString()}`,
        createdAt: now,
      },
    ],
    { session }
  );

  return released;
}

/**
 * Places a held deposit into WITHHELD_PENDING_REVIEW when a dispute is opened.
 */
export async function markDepositWithheldForDispute({
  booking,
  dispute,
  actorUser,
  actorRole,
  session,
  now = new Date(),
}) {
  const hold = await DepositHold.findOne({ bookingId: booking._id }).session(session);
  if (!hold) {
    throw new ApiError(
      409,
      'Deposit hold record is missing for this booking.',
      'DEPOSIT_HOLD_NOT_FOUND'
    );
  }

  if (hold.status === 'NOT_REQUIRED' && hold.heldAmountPaise === 0) {
    return hold;
  }

  if (hold.status !== 'HELD') {
    throw new ApiError(
      409,
      `Deposit hold cannot be withheld from current status ${hold.status}.`,
      'INVALID_DEPOSIT_STATE'
    );
  }

  const updated = await DepositHold.findOneAndUpdate(
    {
      _id: hold._id,
      status: 'HELD',
      version: hold.version,
    },
    {
      $set: {
        status: 'WITHHELD_PENDING_REVIEW',
        resolutionNote: `Withheld pending dispute review (${dispute.reasonCategory}).`,
      },
      $inc: { version: 1 },
    },
    { new: true, session }
  );

  if (!updated) {
    throw new ApiError(
      409,
      'Deposit hold changed concurrently while opening dispute.',
      'DEPOSIT_CONCURRENT_MODIFICATION'
    );
  }

  await DepositLedgerEntry.create(
    [
      {
        depositHoldId: updated._id,
        bookingId: booking._id,
        paymentId: updated.paymentId,
        disputeId: dispute._id,
        collegeId: updated.collegeId,
        eventType: 'DEPOSIT_DISPUTE_HOLD',
        currency: 'INR',
        amountPaise: updated.heldAmountPaise,
        heldBalanceAfterPaise: updated.heldAmountPaise,
        refundedTotalAfterPaise: updated.refundedAmountPaise,
        forfeitedTotalAfterPaise: updated.forfeitedAmountPaise,
        actorId: actorUser.id,
        actorRole,
        note: `Security deposit frozen pending admin review of dispute: ${dispute.title}`,
        idempotencyKey: `dispute-hold-${dispute._id.toString()}`,
        createdAt: now,
      },
    ],
    { session }
  );

  return updated;
}

/**
 * Settles a withheld deposit according to admin resolution inside a transaction.
 */
export async function settleDepositForDispute({
  holdId,
  dispute,
  resolution,
  refundAmountPaise,
  forfeitedAmountPaise,
  adminUser,
  resolutionNote,
  session,
  now = new Date(),
}) {
  const hold = await DepositHold.findById(holdId).session(session);
  if (!hold) {
    throw new ApiError(404, 'Deposit hold not found.', 'DEPOSIT_HOLD_NOT_FOUND');
  }

  const isZeroDeposit = hold.status === 'NOT_REQUIRED' && hold.heldAmountPaise === 0;
  if (!isZeroDeposit && hold.status !== 'WITHHELD_PENDING_REVIEW') {
    throw new ApiError(
      409,
      `Deposit hold cannot be resolved from status ${hold.status}.`,
      'INVALID_DEPOSIT_STATE'
    );
  }

  let finalRefund = 0;
  let finalForfeit = 0;
  let nextStatus = hold.status;

  if (isZeroDeposit) {
    if (resolution !== 'FULL_REFUND' && (refundAmountPaise > 0 || forfeitedAmountPaise > 0)) {
      throw new ApiError(
        400,
        'Zero-deposit bookings cannot allocate non-zero refund or forfeit amounts.',
        'INVALID_DEPOSIT_SETTLEMENT'
      );
    }
    finalRefund = 0;
    finalForfeit = 0;
    nextStatus = 'NOT_REQUIRED';
  } else if (resolution === 'FULL_REFUND') {
    finalRefund = hold.heldAmountPaise;
    finalForfeit = 0;
    nextStatus = 'REFUNDED';
  } else if (resolution === 'NO_REFUND') {
    finalRefund = 0;
    finalForfeit = hold.heldAmountPaise;
    nextStatus = 'FORFEITED';
  } else if (resolution === 'PARTIAL_REFUND') {
    if (
      !Number.isSafeInteger(refundAmountPaise) ||
      !Number.isSafeInteger(forfeitedAmountPaise) ||
      refundAmountPaise <= 0 ||
      forfeitedAmountPaise <= 0 ||
      refundAmountPaise + forfeitedAmountPaise !== hold.heldAmountPaise
    ) {
      throw new ApiError(
        400,
        'Partial refund must allocate positive integer paise to both refund and forfeit totaling the held deposit.',
        'INVALID_PARTIAL_REFUND_SPLIT'
      );
    }
    finalRefund = refundAmountPaise;
    finalForfeit = forfeitedAmountPaise;
    nextStatus = 'PARTIALLY_REFUNDED';
  } else {
    throw new ApiError(400, 'Unsupported dispute resolution type.', 'INVALID_RESOLUTION');
  }

  const updated = await DepositHold.findOneAndUpdate(
    {
      _id: hold._id,
      status: hold.status,
      version: hold.version,
    },
    {
      $set: {
        status: nextStatus,
        refundedAmountPaise: finalRefund,
        forfeitedAmountPaise: finalForfeit,
        releasedAt: now,
        resolvedById: adminUser.id,
        resolutionNote,
      },
      $inc: { version: 1 },
    },
    { new: true, session }
  );

  if (!updated) {
    throw new ApiError(
      409,
      'Deposit hold changed concurrently during dispute resolution.',
      'DEPOSIT_CONCURRENT_MODIFICATION'
    );
  }

  if (!isZeroDeposit) {
    const ledgerDocs = [];
    if (resolution === 'FULL_REFUND') {
      ledgerDocs.push({
        depositHoldId: updated._id,
        bookingId: updated.bookingId,
        paymentId: updated.paymentId,
        disputeId: dispute._id,
        collegeId: updated.collegeId,
        eventType: 'DEPOSIT_FULL_REFUND',
        currency: 'INR',
        amountPaise: finalRefund,
        heldBalanceAfterPaise: 0,
        refundedTotalAfterPaise: finalRefund,
        forfeitedTotalAfterPaise: 0,
        actorId: adminUser.id,
        actorRole: adminUser.role,
        note: `Admin dispute resolution (FULL_REFUND): ${resolutionNote}`,
        idempotencyKey: `dispute-resolve-refund-${dispute._id.toString()}`,
        createdAt: now,
      });
    } else if (resolution === 'PARTIAL_REFUND') {
      const remainingAfterRefund = updated.heldAmountPaise - finalRefund;
      ledgerDocs.push({
        depositHoldId: updated._id,
        bookingId: updated.bookingId,
        paymentId: updated.paymentId,
        disputeId: dispute._id,
        collegeId: updated.collegeId,
        eventType: 'DEPOSIT_PARTIAL_REFUND',
        currency: 'INR',
        amountPaise: finalRefund,
        heldBalanceAfterPaise: remainingAfterRefund,
        refundedTotalAfterPaise: finalRefund,
        forfeitedTotalAfterPaise: 0,
        actorId: adminUser.id,
        actorRole: adminUser.role,
        note: `Admin dispute resolution (PARTIAL_REFUND - renter portion): ${resolutionNote}`,
        idempotencyKey: `dispute-resolve-partial-refund-${dispute._id.toString()}`,
        createdAt: now,
      });
      ledgerDocs.push({
        depositHoldId: updated._id,
        bookingId: updated.bookingId,
        paymentId: updated.paymentId,
        disputeId: dispute._id,
        collegeId: updated.collegeId,
        eventType: 'DEPOSIT_FORFEIT_TO_OWNER',
        currency: 'INR',
        amountPaise: finalForfeit,
        heldBalanceAfterPaise: 0,
        refundedTotalAfterPaise: finalRefund,
        forfeitedTotalAfterPaise: finalForfeit,
        actorId: adminUser.id,
        actorRole: adminUser.role,
        note: `Admin dispute resolution (PARTIAL_REFUND - owner compensation): ${resolutionNote}`,
        idempotencyKey: `dispute-resolve-partial-forfeit-${dispute._id.toString()}`,
        createdAt: new Date(now.getTime() + 1),
      });
    } else if (resolution === 'NO_REFUND') {
      ledgerDocs.push({
        depositHoldId: updated._id,
        bookingId: updated.bookingId,
        paymentId: updated.paymentId,
        disputeId: dispute._id,
        collegeId: updated.collegeId,
        eventType: 'DEPOSIT_FORFEIT_TO_OWNER',
        currency: 'INR',
        amountPaise: finalForfeit,
        heldBalanceAfterPaise: 0,
        refundedTotalAfterPaise: 0,
        forfeitedTotalAfterPaise: finalForfeit,
        actorId: adminUser.id,
        actorRole: adminUser.role,
        note: `Admin dispute resolution (NO_REFUND - forfeited to owner): ${resolutionNote}`,
        idempotencyKey: `dispute-resolve-forfeit-${dispute._id.toString()}`,
        createdAt: now,
      });
    }

    if (ledgerDocs.length > 0) {
      await DepositLedgerEntry.create(ledgerDocs, { session, ordered: true });
    }
  }

  return {
    depositHold: updated,
    refundAmountPaise: finalRefund,
    forfeitedAmountPaise: finalForfeit,
  };
}

async function authorizeDepositAccess(user, bookingId) {
  const booking = await Booking.findById(bookingId)
    .select('renterId ownerId collegeId status startDate endDate')
    .lean();

  if (!booking) {
    throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }

  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
  const isRenter = booking.renterId.toString() === user.id;
  const isOwner = booking.ownerId.toString() === user.id;

  if (!isRenter && !isOwner && !isAdmin) {
    throw new ApiError(
      403,
      'You are not authorized to access security deposit records for this booking.',
      'DEPOSIT_ACCESS_DENIED'
    );
  }

  if (
    user.role === 'ADMIN' &&
    !isRenter &&
    !isOwner &&
    user.collegeId &&
    booking.collegeId.toString() !== user.collegeId.toString()
  ) {
    throw new ApiError(
      403,
      'Admins can only inspect deposit holds within their own campus.',
      'COLLEGE_SCOPE_DENIED'
    );
  }

  return booking;
}

export async function listMyDeposits(user, query) {
  const filter = {};
  if (query.role === 'renter') {
    filter.renterId = user.id;
  } else if (query.role === 'owner') {
    filter.ownerId = user.id;
  } else {
    filter.$or = [{ renterId: user.id }, { ownerId: user.id }];
  }

  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    DepositHold.find(filter)
      .populate('bookingId', 'status startDate endDate priceSnapshot itemId')
      .populate('renterId', SAFE_USER_POPULATE)
      .populate('ownerId', SAFE_USER_POPULATE)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    DepositHold.countDocuments(filter),
  ]);

  return {
    deposits: docs.map(sanitizeDepositHold),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getDepositByBookingId(user, bookingId) {
  await authorizeDepositAccess(user, bookingId);

  const hold = await DepositHold.findOne({ bookingId })
    .populate('renterId', SAFE_USER_POPULATE)
    .populate('ownerId', SAFE_USER_POPULATE)
    .populate('resolvedById', SAFE_USER_POPULATE);

  if (!hold) {
    throw new ApiError(
      404,
      'No security deposit record exists for this booking yet.',
      'DEPOSIT_HOLD_NOT_FOUND'
    );
  }

  return sanitizeDepositHold(hold);
}

export async function getDepositLedgerByBookingId(user, bookingId) {
  await authorizeDepositAccess(user, bookingId);

  const entries = await DepositLedgerEntry.find({ bookingId })
    .populate('actorId', SAFE_USER_POPULATE)
    .sort({ createdAt: 1, _id: 1 });

  return entries.map(sanitizeLedgerEntry);
}
