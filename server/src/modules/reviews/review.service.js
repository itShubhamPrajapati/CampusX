import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { Booking } from '../../models/Booking.js';
import { PurchaseOrder } from '../../models/PurchaseOrder.js';
import { Review, sanitizeReview } from '../../models/Review.js';
import { ServiceOrder } from '../../models/ServiceOrder.js';
import { User } from '../../models/User.js';
import { ApiError } from '../../utils/ApiError.js';
import { sanitizePlainText } from '../../utils/sanitizeText.js';
import { createAndEmitNotification } from '../notifications/notification.service.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';

const SAFE_USER_POPULATE = 'fullName department academicYear profileImage';

const sanitizePlainReviewComment = sanitizePlainText;

function toIdString(val) {
  if (!val) return '';
  return val._id ? val._id.toString() : val.toString();
}

async function resolveTargetForReview({
  reviewerUser,
  targetType,
  bookingId,
  serviceOrderId,
  purchaseOrderId,
}) {
  const reviewerIdStr = String(reviewerUser.id);
  const userCollegeStr = reviewerUser.collegeId ? String(reviewerUser.collegeId) : '';

  if (targetType === 'RENTAL_BOOKING') {
    const booking = await Booking.findById(bookingId)
      .populate('renterId', SAFE_USER_POPULATE)
      .populate('ownerId', SAFE_USER_POPULATE)
      .populate('itemId', 'title');

    if (!booking) {
      throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    }

    if (userCollegeStr && booking.collegeId.toString() !== userCollegeStr) {
      throw new ApiError(
        403,
        'You can only review bookings within your verified college.',
        'CROSS_COLLEGE_ACCESS'
      );
    }

    const renterIdStr = toIdString(booking.renterId);
    const ownerIdStr = toIdString(booking.ownerId);
    const isRenter = renterIdStr === reviewerIdStr;
    const isOwner = ownerIdStr === reviewerIdStr;

    if (!isRenter && !isOwner) {
      throw new ApiError(
        403,
        'Only the renter or owner of this booking can leave a review.',
        'NOT_BOOKING_PARTICIPANT'
      );
    }

    const revieweeUser = isRenter ? booking.ownerId : booking.renterId;
    const revieweeIdStr = toIdString(revieweeUser);
    if (!revieweeIdStr || revieweeIdStr === reviewerIdStr) {
      throw new ApiError(400, 'Self-reviews are not allowed.', 'SELF_REVIEW_NOT_ALLOWED');
    }

    return {
      targetDoc: booking,
      isCompleted: booking.status === 'COMPLETED',
      status: booking.status,
      collegeId: booking.collegeId,
      revieweeId: revieweeIdStr,
      revieweeUser,
      contextLabel: booking.itemId?.title || 'Rental Booking',
    };
  }

  if (targetType === 'PURCHASE_ORDER') {
    const purchaseOrder = await PurchaseOrder.findById(purchaseOrderId)
      .populate('buyerId', SAFE_USER_POPULATE)
      .populate('sellerId', SAFE_USER_POPULATE);

    if (!purchaseOrder) {
      throw new ApiError(404, 'Purchase order not found.', 'PURCHASE_ORDER_NOT_FOUND');
    }

    if (userCollegeStr && purchaseOrder.collegeId.toString() !== userCollegeStr) {
      throw new ApiError(
        403,
        'You can only review purchase orders within your verified college.',
        'CROSS_COLLEGE_ACCESS'
      );
    }

    const buyerIdStr = toIdString(purchaseOrder.buyerId);
    const sellerIdStr = toIdString(purchaseOrder.sellerId);
    const isBuyer = buyerIdStr === reviewerIdStr;
    const isSeller = purchaseOrder.sellerType === 'STUDENT' && sellerIdStr === reviewerIdStr;

    if (!isBuyer && !isSeller) {
      throw new ApiError(
        403,
        'Only the buyer or seller of this purchase order can leave a review.',
        'NOT_ORDER_PARTICIPANT'
      );
    }

    const revieweeUser = isBuyer ? purchaseOrder.sellerId : purchaseOrder.buyerId;
    const revieweeIdStr = toIdString(revieweeUser);
    if (!revieweeIdStr || revieweeIdStr === reviewerIdStr) {
      throw new ApiError(400, 'Self-reviews are not allowed.', 'SELF_REVIEW_NOT_ALLOWED');
    }

    return {
      targetDoc: purchaseOrder,
      isCompleted: purchaseOrder.orderStatus === 'COMPLETED',
      status: purchaseOrder.orderStatus,
      collegeId: purchaseOrder.collegeId,
      revieweeId: revieweeIdStr,
      revieweeUser:
        isBuyer && purchaseOrder.sellerType === 'COLLEGE'
          ? {
              _id: revieweeIdStr,
              fullName: purchaseOrder.storeNameSnapshot || 'Official College Store',
              department: 'Campus Store',
              academicYear: '',
              profileImage: '',
            }
          : revieweeUser,
      contextLabel: purchaseOrder.items?.[0]?.title || purchaseOrder.orderNumber || 'Purchase Order',
    };
  }

  const order = await ServiceOrder.findById(serviceOrderId)
    .populate('buyerId', SAFE_USER_POPULATE)
    .populate('providerId', SAFE_USER_POPULATE);

  if (!order) {
    throw new ApiError(404, 'Service order not found.', 'SERVICE_ORDER_NOT_FOUND');
  }

  if (userCollegeStr && order.collegeId.toString() !== userCollegeStr) {
    throw new ApiError(
      403,
      'You can only review service orders within your verified college.',
      'CROSS_COLLEGE_ACCESS'
    );
  }

  const buyerIdStr = toIdString(order.buyerId);
  const providerIdStr = toIdString(order.providerId);
  const isBuyer = buyerIdStr === reviewerIdStr;
  const isProvider = providerIdStr === reviewerIdStr;

  if (!isBuyer && !isProvider) {
    throw new ApiError(
      403,
      'Only the buyer or service provider of this order can leave a review.',
      'NOT_ORDER_PARTICIPANT'
    );
  }

  const revieweeUser = isBuyer ? order.providerId : order.buyerId;
  const revieweeIdStr = toIdString(revieweeUser);
  if (!revieweeIdStr || revieweeIdStr === reviewerIdStr) {
    throw new ApiError(400, 'Self-reviews are not allowed.', 'SELF_REVIEW_NOT_ALLOWED');
  }

  return {
    targetDoc: order,
    isCompleted: order.status === 'COMPLETED',
    status: order.status,
    collegeId: order.collegeId,
    revieweeId: revieweeIdStr,
    revieweeUser,
    contextLabel: order.serviceTitleSnapshot || order.orderNumber || 'Service Order',
  };
}

export async function createReview(reviewerUser, payload) {
  const { targetType, bookingId, serviceOrderId, purchaseOrderId, rating, comment } = payload;

  const target = await resolveTargetForReview({
    reviewerUser,
    targetType,
    bookingId,
    serviceOrderId,
    purchaseOrderId,
  });

  if (!target.isCompleted) {
    throw new ApiError(
      409,
      `Reviews can only be submitted after completion (current status: ${target.status}).`,
      'TRANSACTION_NOT_COMPLETED'
    );
  }

  const existingFilter =
    targetType === 'RENTAL_BOOKING'
      ? { bookingId: target.targetDoc._id, reviewerId: reviewerUser.id }
      : targetType === 'PURCHASE_ORDER'
        ? { purchaseOrderId: target.targetDoc._id, reviewerId: reviewerUser.id }
        : { serviceOrderId: target.targetDoc._id, reviewerId: reviewerUser.id };

  const existing = await Review.findOne(existingFilter).select('_id');
  if (existing) {
    throw new ApiError(
      409,
      'You have already submitted a review for this transaction.',
      'DUPLICATE_REVIEW'
    );
  }

  const cleanComment = sanitizePlainReviewComment(comment);

  let createdReview;
  try {
    createdReview = await Review.create({
      reviewerId: reviewerUser.id,
      revieweeId: target.revieweeId,
      collegeId: target.collegeId,
      targetType,
      bookingId: targetType === 'RENTAL_BOOKING' ? target.targetDoc._id : null,
      serviceOrderId: targetType === 'SERVICE_ORDER' ? target.targetDoc._id : null,
      purchaseOrderId: targetType === 'PURCHASE_ORDER' ? target.targetDoc._id : null,
      rating,
      comment: cleanComment,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(
        409,
        'You have already submitted a review for this transaction.',
        'DUPLICATE_REVIEW'
      );
    }
    throw error;
  }

  const populated = await Review.findById(createdReview._id)
    .populate('reviewerId', SAFE_USER_POPULATE)
    .populate('revieweeId', SAFE_USER_POPULATE);

  await createAndEmitNotification({
    recipientId: target.revieweeId,
    collegeId: target.collegeId,
    actorId: reviewerUser.id,
    type: NOTIFICATION_TYPE.NEW_REVIEW,
    title: `New ${rating}-star review received`,
    message: `${reviewerUser.fullName || 'A peer'} rated your ${
      targetType === 'RENTAL_BOOKING'
        ? 'rental'
        : targetType === 'PURCHASE_ORDER'
          ? 'purchase order'
          : 'service order'
    } ("${target.contextLabel}") ${rating}/5.`,
    entityType: 'REVIEW',
    entityId: createdReview._id,
    idempotencyKey: `new_review:${createdReview._id.toString()}`,
  });

  return sanitizeReview(populated);
}

export async function updateReview(reviewerUser, reviewId, { comment }) {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw new ApiError(404, 'Review not found.', 'REVIEW_NOT_FOUND');
  }

  if (review.reviewerId.toString() !== String(reviewerUser.id)) {
    throw new ApiError(403, 'You can only edit your own reviews.', 'NOT_REVIEW_AUTHOR');
  }

  if (review.isHidden) {
    throw new ApiError(
      403,
      'This review has been moderated by an administrator and cannot be edited.',
      'REVIEW_HIDDEN'
    );
  }

  const windowMs = env.REVIEW_EDIT_WINDOW_MINUTES * 60 * 1000;
  if (windowMs <= 0 || Date.now() - review.createdAt.getTime() > windowMs) {
    throw new ApiError(
      403,
      `Reviews can only be edited within ${env.REVIEW_EDIT_WINDOW_MINUTES} minutes of submission.`,
      'REVIEW_EDIT_WINDOW_EXPIRED'
    );
  }

  review.comment = sanitizePlainReviewComment(comment);
  review.editedAt = new Date();
  await review.save();

  const populated = await Review.findById(review._id)
    .populate('reviewerId', SAFE_USER_POPULATE)
    .populate('revieweeId', SAFE_USER_POPULATE);

  return sanitizeReview(populated);
}

export async function checkReviewEligibility(reviewerUser, query) {
  if (query.bookingId || query.serviceOrderId || query.purchaseOrderId) {
    const inferredTargetType =
      query.targetType ||
      (query.bookingId
        ? 'RENTAL_BOOKING'
        : query.purchaseOrderId
          ? 'PURCHASE_ORDER'
          : 'SERVICE_ORDER');

    if (inferredTargetType === 'RENTAL_BOOKING' && !query.bookingId) {
      throw new ApiError(400, 'bookingId is required for RENTAL_BOOKING eligibility check.', 'INVALID_QUERY');
    }
    if (inferredTargetType === 'SERVICE_ORDER' && !query.serviceOrderId) {
      throw new ApiError(400, 'serviceOrderId is required for SERVICE_ORDER eligibility check.', 'INVALID_QUERY');
    }
    if (inferredTargetType === 'PURCHASE_ORDER' && !query.purchaseOrderId) {
      throw new ApiError(400, 'purchaseOrderId is required for PURCHASE_ORDER eligibility check.', 'INVALID_QUERY');
    }

    const target = await resolveTargetForReview({
      reviewerUser,
      targetType: inferredTargetType,
      bookingId: query.bookingId,
      serviceOrderId: query.serviceOrderId,
      purchaseOrderId: query.purchaseOrderId,
    });

    const existingFilter =
      inferredTargetType === 'RENTAL_BOOKING'
        ? { bookingId: target.targetDoc._id, reviewerId: reviewerUser.id }
        : inferredTargetType === 'PURCHASE_ORDER'
          ? { purchaseOrderId: target.targetDoc._id, reviewerId: reviewerUser.id }
          : { serviceOrderId: target.targetDoc._id, reviewerId: reviewerUser.id };

    const existingDoc = await Review.findOne(existingFilter)
      .populate('reviewerId', SAFE_USER_POPULATE)
      .populate('revieweeId', SAFE_USER_POPULATE);

    const alreadyReviewed = Boolean(existingDoc);
    const eligible = target.isCompleted && !alreadyReviewed;

    let reason = null;
    if (alreadyReviewed) {
      reason = 'ALREADY_REVIEWED';
    } else if (!target.isCompleted) {
      reason = 'TRANSACTION_NOT_COMPLETED';
    }

    return {
      eligible,
      alreadyReviewed,
      reason,
      targetType: inferredTargetType,
      targetId: target.targetDoc._id.toString(),
      status: target.status,
      contextLabel: target.contextLabel,
      reviewee: target.revieweeUser
        ? {
            id: toIdString(target.revieweeUser),
            fullName: target.revieweeUser.fullName || 'Campus Peer',
            department: target.revieweeUser.department || '',
            academicYear: target.revieweeUser.academicYear || '',
            profileImage: target.revieweeUser.profileImage || '',
          }
        : null,
      existingReview: existingDoc ? sanitizeReview(existingDoc, { includeModeration: true }) : null,
      editWindowMinutes: env.REVIEW_EDIT_WINDOW_MINUTES,
    };
  }

  // No specific transaction ID passed -> list all completed rentals & service orders awaiting review
  const [completedBookings, completedOrders, completedPurchases] = await Promise.all([
    Booking.find({
      status: 'COMPLETED',
      $or: [{ renterId: reviewerUser.id }, { ownerId: reviewerUser.id }],
    })
      .sort({ completedAt: -1 })
      .limit(50)
      .populate('renterId', SAFE_USER_POPULATE)
      .populate('ownerId', SAFE_USER_POPULATE)
      .populate('itemId', 'title'),
    ServiceOrder.find({
      status: 'COMPLETED',
      $or: [{ buyerId: reviewerUser.id }, { providerId: reviewerUser.id }],
    })
      .sort({ completedAt: -1 })
      .limit(50)
      .populate('buyerId', SAFE_USER_POPULATE)
      .populate('providerId', SAFE_USER_POPULATE),
    PurchaseOrder.find({
      orderStatus: 'COMPLETED',
      $or: [
        { buyerId: reviewerUser.id },
        { sellerId: reviewerUser.id, sellerType: 'STUDENT' },
      ],
    })
      .sort({ completedAt: -1 })
      .limit(50)
      .populate('buyerId', SAFE_USER_POPULATE)
      .populate('sellerId', SAFE_USER_POPULATE),
  ]);

  const bookingIds = completedBookings.map((b) => b._id);
  const orderIds = completedOrders.map((o) => o._id);
  const purchaseOrderIds = completedPurchases.map((p) => p._id);

  const authoredReviews = await Review.find({
    reviewerId: reviewerUser.id,
    $or: [
      ...(bookingIds.length ? [{ bookingId: { $in: bookingIds } }] : []),
      ...(orderIds.length ? [{ serviceOrderId: { $in: orderIds } }] : []),
      ...(purchaseOrderIds.length ? [{ purchaseOrderId: { $in: purchaseOrderIds } }] : []),
    ],
  }).select('bookingId serviceOrderId purchaseOrderId');

  const reviewedBookingSet = new Set(
    authoredReviews.filter((r) => r.bookingId).map((r) => r.bookingId.toString())
  );
  const reviewedOrderSet = new Set(
    authoredReviews.filter((r) => r.serviceOrderId).map((r) => r.serviceOrderId.toString())
  );
  const reviewedPurchaseSet = new Set(
    authoredReviews.filter((r) => r.purchaseOrderId).map((r) => r.purchaseOrderId.toString())
  );

  const pendingItems = [];

  for (const booking of completedBookings) {
    if (reviewedBookingSet.has(booking._id.toString())) continue;
    const isRenter = toIdString(booking.renterId) === String(reviewerUser.id);
    const peer = isRenter ? booking.ownerId : booking.renterId;
    pendingItems.push({
      targetType: 'RENTAL_BOOKING',
      targetId: booking._id.toString(),
      bookingId: booking._id.toString(),
      serviceOrderId: null,
      title: booking.itemId?.title || 'Rental Booking',
      subtitle: `${booking.startDate} to ${booking.endDate}`,
      roleLabel: isRenter ? 'Rate Owner' : 'Rate Renter',
      completedAt: booking.completedAt || booking.updatedAt,
      reviewee: peer
        ? {
            id: toIdString(peer),
            fullName: peer.fullName,
            department: peer.department || '',
            profileImage: peer.profileImage || '',
          }
        : null,
    });
  }

  for (const order of completedOrders) {
    if (reviewedOrderSet.has(order._id.toString())) continue;
    const isBuyer = toIdString(order.buyerId) === String(reviewerUser.id);
    const peer = isBuyer ? order.providerId : order.buyerId;
    pendingItems.push({
      targetType: 'SERVICE_ORDER',
      targetId: order._id.toString(),
      bookingId: null,
      serviceOrderId: order._id.toString(),
      title: order.serviceTitleSnapshot,
      subtitle: order.orderNumber,
      roleLabel: isBuyer ? 'Rate Provider' : 'Rate Buyer',
      completedAt: order.completedAt || order.updatedAt,
      reviewee: peer
        ? {
            id: toIdString(peer),
            fullName: peer.fullName,
            department: peer.department || '',
            profileImage: peer.profileImage || '',
          }
        : null,
    });
  }

  for (const po of completedPurchases) {
    if (reviewedPurchaseSet.has(po._id.toString())) continue;
    const isBuyer = toIdString(po.buyerId) === String(reviewerUser.id);
    const peer = isBuyer ? po.sellerId : po.buyerId;
    pendingItems.push({
      targetType: 'PURCHASE_ORDER',
      targetId: po._id.toString(),
      bookingId: null,
      serviceOrderId: null,
      purchaseOrderId: po._id.toString(),
      title: po.items?.[0]?.title || 'Marketplace Purchase',
      subtitle: po.orderNumber,
      roleLabel: isBuyer ? 'Rate Seller' : 'Rate Buyer',
      completedAt: po.completedAt || po.updatedAt,
      reviewee: peer
        ? {
            id: toIdString(peer),
            fullName:
              isBuyer && po.sellerType === 'COLLEGE'
                ? po.storeNameSnapshot || 'Official College Store'
                : peer.fullName,
            department: peer.department || '',
            profileImage: peer.profileImage || '',
          }
        : null,
    });
  }

  pendingItems.sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));

  return {
    pendingItems,
    pendingCount: pendingItems.length,
    editWindowMinutes: env.REVIEW_EDIT_WINDOW_MINUTES,
  };
}

export async function getUserReputationStats(targetUserId) {
  const userOid = new mongoose.Types.ObjectId(targetUserId);

  const [reviewAgg, completedRentalCount, completedServiceOrderCount] = await Promise.all([
    Review.aggregate([
      {
        $match: {
          revieweeId: userOid,
          isHidden: false,
        },
      },
      {
        $group: {
          _id: null,
          totalReviews: { $sum: 1 },
          averageRating: { $avg: '$rating' },
          star5: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } },
          star4: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
          star3: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
          star2: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
          star1: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
          rentalReviewCount: {
            $sum: { $cond: [{ $eq: ['$targetType', 'RENTAL_BOOKING'] }, 1, 0] },
          },
          serviceReviewCount: {
            $sum: { $cond: [{ $eq: ['$targetType', 'SERVICE_ORDER'] }, 1, 0] },
          },
        },
      },
    ]),
    Booking.countDocuments({
      status: 'COMPLETED',
      $or: [{ renterId: userOid }, { ownerId: userOid }],
    }),
    ServiceOrder.countDocuments({
      status: 'COMPLETED',
      $or: [{ buyerId: userOid }, { providerId: userOid }],
    }),
  ]);

  const agg = reviewAgg[0] || null;
  const totalReviews = agg ? agg.totalReviews : 0;
  const averageRating = agg && totalReviews > 0 ? Math.round(agg.averageRating * 100) / 100 : 0;

  return {
    averageRating,
    totalReviews,
    completedRentalCount,
    completedServiceOrderCount,
    totalCompletedTransactions: completedRentalCount + completedServiceOrderCount,
    rentalReviewCount: agg ? agg.rentalReviewCount : 0,
    serviceReviewCount: agg ? agg.serviceReviewCount : 0,
    ratingBreakdown: {
      5: agg ? agg.star5 : 0,
      4: agg ? agg.star4 : 0,
      3: agg ? agg.star3 : 0,
      2: agg ? agg.star2 : 0,
      1: agg ? agg.star1 : 0,
    },
  };
}

export async function listReviewsForUser(viewerUser, targetUserId, query) {
  const targetUser = await User.findById(targetUserId).select('_id collegeId role accountStatus');
  if (!targetUser) {
    throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');
  }

  if (
    viewerUser.role !== 'SUPER_ADMIN' &&
    (!viewerUser.collegeId ||
      !targetUser.collegeId ||
      targetUser.collegeId.toString() !== String(viewerUser.collegeId))
  ) {
    throw new ApiError(
      403,
      'You can only view reviews for students in your college.',
      'CROSS_COLLEGE_ACCESS'
    );
  }

  const filter = {
    revieweeId: targetUser._id,
    isHidden: false,
  };
  if (query.targetType && query.targetType !== 'ALL') {
    filter.targetType = query.targetType;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total, reputation] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('reviewerId', SAFE_USER_POPULATE)
      .populate('revieweeId', SAFE_USER_POPULATE),
    Review.countDocuments(filter),
    getUserReputationStats(targetUserId),
  ]);

  return {
    reviews: docs.map((doc) => sanitizeReview(doc)),
    reputation,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function listMyAuthoredReviews(viewerUser, query) {
  const filter = { reviewerId: viewerUser.id };
  if (query.targetType && query.targetType !== 'ALL') {
    filter.targetType = query.targetType;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('reviewerId', SAFE_USER_POPULATE)
      .populate('revieweeId', SAFE_USER_POPULATE),
    Review.countDocuments(filter),
  ]);

  return {
    reviews: docs.map((doc) => sanitizeReview(doc, { includeModeration: true })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getReviewById(viewerUser, reviewId) {
  const review = await Review.findById(reviewId)
    .populate('reviewerId', SAFE_USER_POPULATE)
    .populate('revieweeId', SAFE_USER_POPULATE);

  if (!review) {
    throw new ApiError(404, 'Review not found.', 'REVIEW_NOT_FOUND');
  }

  if (
    viewerUser.role !== 'SUPER_ADMIN' &&
    (!viewerUser.collegeId || review.collegeId.toString() !== String(viewerUser.collegeId))
  ) {
    throw new ApiError(403, 'Review is not accessible outside your college.', 'CROSS_COLLEGE_ACCESS');
  }

  const isAdmin = viewerUser.role === 'ADMIN' || viewerUser.role === 'SUPER_ADMIN';
  const isAuthor = toIdString(review.reviewerId) === String(viewerUser.id);
  if (review.isHidden && !isAdmin && !isAuthor) {
    throw new ApiError(404, 'Review not found.', 'REVIEW_NOT_FOUND');
  }

  return sanitizeReview(review, { includeModeration: isAdmin || isAuthor });
}
