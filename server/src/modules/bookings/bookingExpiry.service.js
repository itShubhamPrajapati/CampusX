import { Booking } from '../../models/Booking.js';
import { HandoverToken } from '../../models/HandoverToken.js';
import { Payment } from '../../models/Payment.js';
import { emitBookingDomainEvents } from '../../realtime/domainEvents.js';

const EXPIRABLE_STATUSES = ['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING'];

function getExpiryReason(status) {
  if (status === 'REQUESTED') {
    return 'Booking request expired after owner response window';
  }
  if (status === 'PAYMENT_PENDING') {
    return 'Booking expired because mock payment was not completed before checkout hold expiry';
  }
  return 'Accepted booking hold expired before payment completion';
}

export async function expireStaleBookings({ now = new Date(), batchSize = 100 } = {}) {
  const candidates = await Booking.find({
    status: { $in: EXPIRABLE_STATUSES },
    holdExpiresAt: { $lte: now },
  })
    .select('_id status ownerId renterId itemId collegeId')
    .sort({ holdExpiresAt: 1 })
    .limit(batchSize)
    .lean();

  let expiredCount = 0;

  for (const candidate of candidates) {
    try {
      const result = await Booking.updateOne(
        {
          _id: candidate._id,
          status: candidate.status,
          holdExpiresAt: { $lte: now },
        },
        {
          $set: { status: 'EXPIRED' },
          $push: {
            statusHistory: {
              fromStatus: candidate.status,
              toStatus: 'EXPIRED',
              actorId: null,
              reason: getExpiryReason(candidate.status),
              changedAt: now,
            },
          },
        }
      );

      if (result.modifiedCount > 0) {
        expiredCount += 1;
        if (candidate.status === 'PAYMENT_PENDING' || candidate.status === 'ACCEPTED') {
          await Payment.updateMany(
            { bookingId: candidate._id, status: { $in: ['CREATED', 'INITIATED', 'PENDING'] } },
            {
              $set: {
                status: 'EXPIRED',
                expiredAt: now,
              },
            }
          );
        }
        emitBookingDomainEvents({
          booking: { ...candidate, status: 'EXPIRED' },
          action: 'BOOKING_EXPIRED',
        });
      }
    } catch (err) {
      console.error(`[JOB] Booking expiry candidate failed (${candidate._id}):`, err?.message);
    }
  }

  // Sweep stale QR handover tokens whose TTL has elapsed
  const expiredTokensResult = await HandoverToken.updateMany(
    {
      status: 'ACTIVE',
      expiresAt: { $lte: now },
    },
    {
      $set: { status: 'EXPIRED' },
    }
  );

  return {
    scanned: candidates.length,
    expiredCount,
    expiredHandoverTokensCount: expiredTokensResult.modifiedCount || 0,
  };
}
