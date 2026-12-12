import { Payment } from '../../models/Payment.js';
import { ServiceOrder } from '../../models/ServiceOrder.js';

const EXPIRABLE_ORDER_STATUSES = ['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING'];

function getOrderExpiryReason(status) {
  if (status === 'REQUESTED') {
    return 'Service order request expired after provider response deadline';
  }
  if (status === 'PAYMENT_PENDING') {
    return 'Service order expired because mock payment was not completed before checkout hold expiry';
  }
  return 'Accepted service order hold expired prior to simulated payment';
}

export async function expireStaleServiceOrders({ now = new Date(), batchSize = 100 } = {}) {
  const candidates = await ServiceOrder.find({
    status: { $in: EXPIRABLE_ORDER_STATUSES },
    holdExpiresAt: { $lte: now },
  })
    .select('_id status')
    .sort({ holdExpiresAt: 1 })
    .limit(batchSize)
    .lean();

  let expiredCount = 0;

  for (const candidate of candidates) {
    try {
      const result = await ServiceOrder.updateOne(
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
              reason: getOrderExpiryReason(candidate.status),
              changedAt: now,
            },
          },
        }
      );

      if (result.modifiedCount > 0) {
        expiredCount += 1;
        if (candidate.status === 'PAYMENT_PENDING' || candidate.status === 'ACCEPTED') {
          await Payment.updateMany(
            { serviceOrderId: candidate._id, status: { $in: ['CREATED', 'INITIATED', 'PENDING'] } },
            {
              $set: {
                status: 'EXPIRED',
                expiredAt: now,
              },
            }
          );
        }
      }
    } catch (err) {
      console.error(`[JOB] ServiceOrder expiry candidate failed (${candidate._id}):`, err?.message);
    }
  }

  return {
    scanned: candidates.length,
    expiredCount,
  };
}
