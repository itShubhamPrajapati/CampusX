import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { Booking, sanitizeBooking } from '../../models/Booking.js';
import { College } from '../../models/College.js';
import { Payment } from '../../models/Payment.js';
import { RentalItem } from '../../models/RentalItem.js';
import { ApiError } from '../../utils/ApiError.js';
import { runInTransaction } from '../../utils/transaction.js';
import {
  getTodayLocalDateString,
  resolveCampusTimeZone,
  validateBookingDateRange,
} from '../../utils/dateHelpers.js';
import { findConflictingBooking } from './availability.service.js';
import { calculateBookingPrice } from './pricing.service.js';
import { createAndEmitNotification } from '../notifications/notification.service.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';
import { emitBookingDomainEvents } from '../../realtime/domainEvents.js';
import { assertConsentNotWithdrawn } from '../privacy/consent.service.js';
import { DPDP_PURPOSE_KEYS } from '../privacy/privacy.config.js';

const SAFE_ITEM_POPULATE = 'title category condition pickupLocation status images sellerType listingType';
const SAFE_USER_POPULATE = 'fullName department academicYear profileImage';
const MAX_TRANSACTION_RETRIES = 4;

function canManageBookingAsOwner(actorUser, booking) {
  if (booking.sellerType === 'COLLEGE') {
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
  return String(booking.ownerId?._id || booking.ownerId) === String(actorUser.id);
}

function buildOwnerBookingQueryFilter(actorUser, bookingId) {
  if (actorUser.role === 'SUPER_ADMIN') {
    return { _id: bookingId, sellerType: 'COLLEGE' };
  }
  if (actorUser.role === 'ADMIN') {
    return { _id: bookingId, sellerType: 'COLLEGE', collegeId: actorUser.collegeId || null };
  }
  return { _id: bookingId, ownerId: actorUser.id, sellerType: { $ne: 'COLLEGE' } };
}

export function computeBookingFingerprint({ itemId, startDate, endDate }) {
  return crypto
    .createHash('sha256')
    .update(`${String(itemId)}|${startDate}|${endDate}`)
    .digest('hex');
}

function generateBookingNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CXB-${datePart}-${randomPart}`;
}

function isRetryableTransactionError(error) {
  if (!error) return false;
  if (error.code === 'LOCK_CONTENTION_RETRY' || error.code === 112) return true;
  if (typeof error.hasErrorLabel === 'function') {
    return (
      error.hasErrorLabel('TransientTransactionError') ||
      error.hasErrorLabel('UnknownTransactionCommitResult')
    );
  }
  return Array.isArray(error.errorLabels) &&
    (error.errorLabels.includes('TransientTransactionError') ||
      error.errorLabels.includes('UnknownTransactionCommitResult'));
}

export async function verifyReplicaSetTransactionSupport() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new ApiError(
      503,
      'Database connection is unavailable for transactional booking.',
      'TRANSACTION_UNAVAILABLE'
    );
  }

  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    const supportsTransactions = Boolean(hello?.setName) || hello?.msg === 'isdbgrid';
    if (!supportsTransactions) {
      throw new ApiError(
        503,
        'MongoDB replica-set transaction support is required for atomic booking.',
        'TRANSACTION_UNAVAILABLE'
      );
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      503,
      'Unable to verify MongoDB transaction support.',
      'TRANSACTION_UNAVAILABLE'
    );
  }
}

async function populateBookingDoc(bookingDoc) {
  await bookingDoc.populate('itemId', SAFE_ITEM_POPULATE);
  await bookingDoc.populate('ownerId', SAFE_USER_POPULATE);
  await bookingDoc.populate('renterId', SAFE_USER_POPULATE);
  return sanitizeBooking(bookingDoc);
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

export async function createBooking(user, { itemId, startDate, endDate, idempotencyKey }) {
  await assertConsentNotWithdrawn(
    user.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transactions consent is withdrawn. Re-grant consent in Privacy Center to place bookings.'
  );
  const normalizedKey = String(idempotencyKey || '').trim();
  if (normalizedKey.length < 8 || normalizedKey.length > 128) {
    throw new ApiError(
      400,
      'A valid Idempotency-Key header (8-128 characters) is required.',
      'IDEMPOTENCY_KEY_REQUIRED'
    );
  }

  const requestFingerprint = computeBookingFingerprint({ itemId, startDate, endDate });

  // Fast-path idempotency check before opening a write transaction
  const existingByKey = await Booking.findOne({
    renterId: user.id,
    idempotencyKey: normalizedKey,
  })
    .populate('itemId', SAFE_ITEM_POPULATE)
    .populate('ownerId', SAFE_USER_POPULATE)
    .populate('renterId', SAFE_USER_POPULATE);

  if (existingByKey) {
    if (existingByKey.requestFingerprint === requestFingerprint) {
      return { booking: sanitizeBooking(existingByKey), idempotentReplay: true };
    }
    throw new ApiError(
      409,
      'Idempotency-Key has already been used for a different booking request.',
      'IDEMPOTENCY_CONFLICT'
    );
  }

  await verifyReplicaSetTransactionSupport();

  const preloadedItem = await RentalItem.findById(itemId).select(
    '_id ownerId collegeId status sellerType listingType moderationStatus minRentalDays maxRentalDays pricing depositPaise'
  );

  if (!preloadedItem) {
    throw new ApiError(404, 'Rental listing not found.', 'RENTAL_NOT_FOUND');
  }

  const itemCollegeId = preloadedItem.collegeId ? String(preloadedItem.collegeId) : '';
  const userCollegeId = user?.collegeId ? String(user.collegeId) : '';
  if (itemCollegeId !== userCollegeId) {
    throw new ApiError(
      403,
      'You cannot book rental listings outside your college.',
      'COLLEGE_ACCESS_DENIED'
    );
  }

  if (
    preloadedItem.sellerType !== 'COLLEGE' &&
    String(preloadedItem.ownerId) === String(user.id)
  ) {
    throw new ApiError(400, 'You cannot book your own rental listing.', 'SELF_BOOKING_NOT_ALLOWED');
  }

  if (!['RENT', 'SALE_AND_RENT'].includes(preloadedItem.listingType || 'RENT')) {
    throw new ApiError(
      400,
      'This item is listed for sale only and cannot be booked for rental.',
      'LISTING_NOT_RENTABLE'
    );
  }

  if (preloadedItem.moderationStatus && preloadedItem.moderationStatus !== 'APPROVED') {
    throw new ApiError(
      403,
      'This listing is not yet approved for rental bookings.',
      'LISTING_NOT_APPROVED'
    );
  }

  if (preloadedItem.status !== 'ACTIVE') {
    throw new ApiError(
      400,
      'This rental listing is not active and cannot receive bookings.',
      'LISTING_NOT_BOOKABLE'
    );
  }

  let timeZone = resolveCampusTimeZone();
  if (preloadedItem.collegeId) {
    const college = await College.findById(preloadedItem.collegeId).select('timezone status');
    if (!college || college.status !== 'ACTIVE') {
      throw new ApiError(403, 'College is currently inactive.', 'INACTIVE_COLLEGE');
    }
    timeZone = resolveCampusTimeZone(college.timezone);
  }

  validateBookingDateRange({
    startDate,
    endDate,
    timeZone,
    minRentalDays: preloadedItem.minRentalDays,
    maxRentalDays: preloadedItem.maxRentalDays,
  });

  const requestTtlMs = env.BOOKING_REQUEST_TTL_HOURS * 60 * 60 * 1000;

  for (let attempt = 1; attempt <= MAX_TRANSACTION_RETRIES; attempt++) {
    const session = await mongoose.startSession();
    try {
      let createdOrReplayed = null;
      let isReplay = false;

      await session.withTransaction(
        async () => {
          const now = new Date();

          const txExisting = await Booking.findOne({
            renterId: user.id,
            idempotencyKey: normalizedKey,
          }).session(session);

          if (txExisting) {
            if (txExisting.requestFingerprint === requestFingerprint) {
              createdOrReplayed = txExisting;
              isReplay = true;
              return;
            }
            throw new ApiError(
              409,
              'Idempotency-Key has already been used for a different booking request.',
              'IDEMPOTENCY_CONFLICT'
            );
          }

          const item = await RentalItem.findById(itemId).session(session);
          if (!item || item.status !== 'ACTIVE') {
            throw new ApiError(
              400,
              'This rental listing is no longer active.',
              'LISTING_NOT_BOOKABLE'
            );
          }

          const currentLockVersion = item.bookingLockVersion ?? 0;
          const versionFilter =
            currentLockVersion === 0
              ? {
                  $or: [
                    { bookingLockVersion: 0 },
                    { bookingLockVersion: null },
                    { bookingLockVersion: { $exists: false } },
                  ],
                }
              : { bookingLockVersion: currentLockVersion };

          // Per-item lock version write serializes concurrent reservation attempts for the same item.
          const lockedItem = await RentalItem.findOneAndUpdate(
            {
              _id: item._id,
              status: 'ACTIVE',
              moderationStatus: 'APPROVED',
              listingType: { $in: ['RENT', 'SALE_AND_RENT'] },
              ...versionFilter,
            },
            {
              $inc: { bookingLockVersion: 1 },
            },
            {
              new: true,
              session,
            }
          );

          if (!lockedItem) {
            const contentionError = new Error('Concurrent booking lock contention');
            contentionError.code = 'LOCK_CONTENTION_RETRY';
            throw contentionError;
          }

          // Re-verify duration against latest committed item limits inside the transaction.
          const txDates = validateBookingDateRange({
            startDate,
            endDate,
            timeZone,
            minRentalDays: lockedItem.minRentalDays,
            maxRentalDays: lockedItem.maxRentalDays,
            now,
          });

          const conflict = await findConflictingBooking({
            itemId: lockedItem._id,
            startAt: txDates.startAt,
            endAt: txDates.endAt,
            now,
            session,
          });

          if (conflict) {
            throw new ApiError(
              409,
              'Selected dates conflict with an existing reservation.',
              'BOOKING_DATE_CONFLICT'
            );
          }

          const price = calculateBookingPrice({
            perDayPaise: lockedItem.pricing.perDayPaise,
            perWeekPaise: lockedItem.pricing.perWeekPaise,
            depositPaise: lockedItem.depositPaise,
            rentalDays: txDates.rentalDays,
          });

          const [newBooking] = await Booking.create(
            [
              {
                bookingNumber: generateBookingNumber(),
                idempotencyKey: normalizedKey,
                requestFingerprint,
                itemId: lockedItem._id,
                ownerId: lockedItem.ownerId,
                sellerType: lockedItem.sellerType || 'STUDENT',
                renterId: user.id,
                collegeId: lockedItem.collegeId ?? null,
                startAt: txDates.startAt,
                endAt: txDates.endAt,
                startDate: txDates.startDate,
                endDate: txDates.endDate,
                timeZone: txDates.timeZone,
                rentalDays: txDates.rentalDays,
                priceSnapshot: {
                  currency: price.currency,
                  perDayPaise: price.perDayPaise,
                  perWeekPaise: price.perWeekPaise,
                  rentalTotalPaise: price.rentalTotalPaise,
                  depositPaise: price.depositPaise,
                  estimatedTotalPaise: price.estimatedTotalPaise,
                  pricingMethod: price.pricingMethod,
                },
                status: 'REQUESTED',
                requestedAt: now,
                holdExpiresAt: new Date(now.getTime() + requestTtlMs),
                statusHistory: [
                  {
                    fromStatus: null,
                    toStatus: 'REQUESTED',
                    actorId: user.id,
                    reason: 'Booking request submitted by renter',
                    changedAt: now,
                  },
                ],
              },
            ],
            { session }
          );

          createdOrReplayed = newBooking;
        },
        {
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
        }
      );

      const populated = await populateBookingDoc(createdOrReplayed);
      if (!isReplay && populated?.id) {
        await createAndEmitNotification({
          recipientId: populated.ownerId,
          collegeId: populated.collegeId,
          actorId: populated.renterId,
          type: NOTIFICATION_TYPE.RENTAL_BOOKING_REQUESTED,
          title: 'New rental booking request',
          message: `You have a new booking request for "${populated.item?.title || 'your item'}" (${populated.startDate} to ${populated.endDate}).`,
          entityType: 'BOOKING',
          entityId: populated.id,
          idempotencyKey: `booking_requested:${populated.id}`,
        });
        emitBookingDomainEvents({
          booking: populated,
          action: 'BOOKING_REQUESTED',
        });
      }
      return { booking: populated, idempotentReplay: isReplay };
    } catch (error) {
      if (error?.code === 11000 && error?.keyPattern?.idempotencyKey) {
        const racedBooking = await Booking.findOne({
          renterId: user.id,
          idempotencyKey: normalizedKey,
        })
          .populate('itemId', SAFE_ITEM_POPULATE)
          .populate('ownerId', SAFE_USER_POPULATE)
          .populate('renterId', SAFE_USER_POPULATE);

        if (racedBooking) {
          if (racedBooking.requestFingerprint === requestFingerprint) {
            return { booking: sanitizeBooking(racedBooking), idempotentReplay: true };
          }
          throw new ApiError(
            409,
            'Idempotency-Key has already been used for a different booking request.',
            'IDEMPOTENCY_CONFLICT'
          );
        }
      }

      if (isRetryableTransactionError(error) && attempt < MAX_TRANSACTION_RETRIES) {
        continue;
      }

      if (error?.code === 'LOCK_CONTENTION_RETRY') {
        throw new ApiError(
          409,
          'Could not complete reservation due to high concurrency on this item. Please try again.',
          'BOOKING_CONCURRENCY_CONFLICT'
        );
      }

      throw error;
    } finally {
      await session.endSession();
    }
  }

  throw new ApiError(
    409,
    'Could not reserve dates due to concurrent booking activity.',
    'BOOKING_CONCURRENCY_CONFLICT'
  );
}

export async function acceptBooking(ownerUser, bookingId) {
  const now = new Date();
  const acceptedTtlMs = env.ACCEPTED_BOOKING_TTL_HOURS * 60 * 60 * 1000;
  const nextExpiry = new Date(now.getTime() + acceptedTtlMs);

  const updated = await Booking.findOneAndUpdate(
    {
      ...buildOwnerBookingQueryFilter(ownerUser, bookingId),
      status: 'REQUESTED',
      holdExpiresAt: { $gt: now },
    },
    {
      $set: {
        status: 'ACCEPTED',
        acceptedAt: now,
        holdExpiresAt: nextExpiry,
      },
      $push: {
        statusHistory: {
          fromStatus: 'REQUESTED',
          toStatus: 'ACCEPTED',
          actorId: ownerUser.id,
          reason:
            ownerUser.role === 'ADMIN' || ownerUser.role === 'SUPER_ADMIN'
              ? 'Booking request accepted by Official College Store admin'
              : 'Booking request accepted by owner',
          changedAt: now,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (updated) {
    const populated = await populateBookingDoc(updated);
    await createAndEmitNotification({
      recipientId: populated.renterId,
      collegeId: populated.collegeId,
      actorId: ownerUser.id,
      type: NOTIFICATION_TYPE.RENTAL_BOOKING_ACCEPTED,
      title: 'Rental booking accepted',
      message: `Your booking request for "${populated.item?.title || 'the item'}" was accepted. Complete mock payment before the hold expires.`,
      entityType: 'BOOKING',
      entityId: populated.id,
      idempotencyKey: `booking_accepted:${populated.id}`,
    });
    emitBookingDomainEvents({
      booking: populated,
      action: 'BOOKING_ACCEPTED',
    });
    return populated;
  }

  const existing = await Booking.findById(bookingId);
  if (!existing) {
    throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }

  if (!canManageBookingAsOwner(ownerUser, existing)) {
    throw new ApiError(403, 'Only the item owner can accept this booking.', 'NOT_BOOKING_OWNER');
  }

  if (existing.status === 'REQUESTED' && existing.holdExpiresAt <= now) {
    await Booking.updateOne(
      { _id: existing._id, status: 'REQUESTED', holdExpiresAt: { $lte: now } },
      {
        $set: { status: 'EXPIRED' },
        $push: {
          statusHistory: {
            fromStatus: 'REQUESTED',
            toStatus: 'EXPIRED',
            actorId: null,
            reason: 'Request hold expired before owner acceptance',
            changedAt: now,
          },
        },
      }
    );
    throw new ApiError(
      409,
      'This booking request has already expired and can no longer be accepted.',
      'BOOKING_EXPIRED'
    );
  }

  throw new ApiError(
    409,
    `Booking cannot be accepted from its current state (${existing.status}).`,
    'INVALID_BOOKING_STATE'
  );
}

export async function rejectBooking(ownerUser, bookingId, { reason = '' } = {}) {
  const now = new Date();
  const cleanReason = reason ? reason.trim() : '';

  const updated = await Booking.findOneAndUpdate(
    {
      ...buildOwnerBookingQueryFilter(ownerUser, bookingId),
      status: 'REQUESTED',
    },
    {
      $set: {
        status: 'REJECTED',
        rejectedAt: now,
        rejectionReason: cleanReason || null,
      },
      $push: {
        statusHistory: {
          fromStatus: 'REQUESTED',
          toStatus: 'REJECTED',
          actorId: ownerUser.id,
          reason: cleanReason || 'Booking request rejected by owner',
          changedAt: now,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (updated) {
    const populated = await populateBookingDoc(updated);
    await createAndEmitNotification({
      recipientId: populated.renterId,
      collegeId: populated.collegeId,
      actorId: ownerUser.id,
      type: NOTIFICATION_TYPE.RENTAL_BOOKING_REJECTED,
      title: 'Rental booking declined',
      message: `Your booking request for "${populated.item?.title || 'the item'}" was declined.`,
      entityType: 'BOOKING',
      entityId: populated.id,
      idempotencyKey: `booking_rejected:${populated.id}`,
    });
    emitBookingDomainEvents({
      booking: populated,
      action: 'BOOKING_REJECTED',
    });
    return populated;
  }

  const existing = await Booking.findById(bookingId);
  if (!existing) {
    throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }

  if (!canManageBookingAsOwner(ownerUser, existing)) {
    throw new ApiError(403, 'Only the item owner can reject this booking.', 'NOT_BOOKING_OWNER');
  }

  throw new ApiError(
    409,
    `Only REQUESTED bookings can be rejected. Current status: ${existing.status}.`,
    'INVALID_BOOKING_STATE'
  );
}

export async function cancelBooking(renterUser, bookingId, { reason }) {
  const now = new Date();
  const existing = await Booking.findById(bookingId);

  if (!existing) {
    throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }

  if (String(existing.renterId) !== String(renterUser.id)) {
    throw new ApiError(
      403,
      'Only the renter who created this booking can cancel it.',
      'NOT_BOOKING_RENTER'
    );
  }

  if (!['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING'].includes(existing.status)) {
    throw new ApiError(
      409,
      `Booking cannot be cancelled from status ${existing.status}.`,
      'INVALID_BOOKING_STATE'
    );
  }

  const todayLocal = getTodayLocalDateString(existing.timeZone, now);
  if (todayLocal >= existing.startDate || now >= existing.startAt) {
    throw new ApiError(
      400,
      'Booking cannot be cancelled on or after the rental start date.',
      'CANCELLATION_WINDOW_CLOSED'
    );
  }

  const cleanReason = reason.trim();
  const updated = await runInTransaction(async (session) => {
    const succeededPayment = await Payment.findOne({
      bookingId,
      status: 'SUCCEEDED',
    })
      .select('_id')
      .session(session);

    if (succeededPayment) {
      throw new ApiError(
        409,
        'Booking cannot be cancelled after mock payment has succeeded.',
        'PAYMENT_ALREADY_SUCCEEDED'
      );
    }

    const cancelledDoc = await Booking.findOneAndUpdate(
      {
        _id: bookingId,
        renterId: renterUser.id,
        status: { $in: ['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING'] },
      },
      {
        $set: {
          status: 'CANCELLED',
          cancelledAt: now,
          cancellationReason: cleanReason,
        },
        $push: {
          statusHistory: {
            fromStatus: existing.status,
            toStatus: 'CANCELLED',
            actorId: renterUser.id,
            reason: cleanReason,
            changedAt: now,
          },
        },
      },
      { new: true, session }
    );

    if (!cancelledDoc) {
      throw new ApiError(
        409,
        'Booking status changed concurrently and could not be cancelled.',
        'INVALID_BOOKING_STATE'
      );
    }

    await Payment.updateMany(
      { bookingId, status: 'INITIATED' },
      { $set: { status: 'CANCELLED', cancelledAt: now } },
      { session }
    );

    return cancelledDoc;
  });

  const populated = await populateBookingDoc(updated);
  emitBookingDomainEvents({
    booking: populated,
    action: 'BOOKING_CANCELLED',
  });
  return populated;
}

export async function listMyBookings(user, query) {
  const filter = { renterId: user.id };
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate('itemId', SAFE_ITEM_POPULATE)
      .populate('ownerId', SAFE_USER_POPULATE)
      .populate('renterId', SAFE_USER_POPULATE)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    Booking.countDocuments(filter),
  ]);

  return {
    bookings: bookings.map(sanitizeBooking),
    meta: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
  };
}

export async function listReceivedBookings(user, query) {
  const filter = { ownerId: user.id };
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate('itemId', SAFE_ITEM_POPULATE)
      .populate('ownerId', SAFE_USER_POPULATE)
      .populate('renterId', SAFE_USER_POPULATE)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    Booking.countDocuments(filter),
  ]);

  return {
    bookings: bookings.map(sanitizeBooking),
    meta: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
  };
}

export async function getBookingDetails(user, bookingId) {
  const booking = await Booking.findById(bookingId)
    .populate('itemId', SAFE_ITEM_POPULATE)
    .populate('ownerId', SAFE_USER_POPULATE)
    .populate('renterId', SAFE_USER_POPULATE);

  if (!booking) {
    throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }

  const isRenter = String(booking.renterId?._id || booking.renterId) === String(user.id);
  const isOwnerOrCollegeAdmin = canManageBookingAsOwner(user, booking);

  if (!isRenter && !isOwnerOrCollegeAdmin) {
    throw new ApiError(
      403,
      'You do not have permission to view this booking.',
      'BOOKING_ACCESS_DENIED'
    );
  }

  return sanitizeBooking(booking);
}
