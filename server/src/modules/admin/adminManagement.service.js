import { Booking, sanitizeBooking } from '../../models/Booking.js';
import { DepositHold, sanitizeDepositHold } from '../../models/DepositHold.js';
import { Dispute } from '../../models/Dispute.js';
import { Payment, sanitizePayment } from '../../models/Payment.js';
import { PurchaseOrder, sanitizePurchaseOrder } from '../../models/PurchaseOrder.js';
import { RefreshSession } from '../../models/RefreshSession.js';
import { RentalItem, sanitizeRentalItem } from '../../models/RentalItem.js';
import { Report } from '../../models/Report.js';
import { Service, sanitizeService } from '../../models/Service.js';
import { ServiceOrder, sanitizeServiceOrder } from '../../models/ServiceOrder.js';
import { User } from '../../models/User.js';
import {
  revokeFirebaseUserTokens,
  setFirebaseUserDisabled,
} from '../../config/firebaseAdmin.js';
import { ApiError } from '../../utils/ApiError.js';
import { localDateToUtcMidnight } from '../../utils/dateHelpers.js';
import { buildBlockingHoldFilter } from '../bookings/availability.service.js';
import { createAndEmitNotification } from '../notifications/notification.service.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';
import { recordAuditLog } from './adminAudit.service.js';
import { applyScopeMatch, resolveAdminCollegeScope } from './adminScope.js';

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeSafeAdminUserRow(userDoc) {
  return {
    id: String(userDoc._id),
    fullName: userDoc.fullName,
    department: userDoc.department || '',
    academicYear: userDoc.academicYear || '',
    role: userDoc.role,
    college: userDoc.collegeId
      ? { id: String(userDoc.collegeId._id || userDoc.collegeId), name: userDoc.collegeId.name || '' }
      : null,
    isEmailVerified: Boolean(userDoc.emailVerifiedAt),
    verificationStatus: userDoc.verificationStatus,
    accountStatus: userDoc.accountStatus,
    createdAt: userDoc.createdAt,
  };
}

export async function listAdminUsers(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  let filter = applyScopeMatch({ role: 'STUDENT' }, scope);

  if (query.verificationStatus && query.verificationStatus !== 'ALL') {
    filter.verificationStatus = query.verificationStatus;
  }
  if (query.accountStatus && query.accountStatus !== 'ALL') {
    filter.accountStatus = query.accountStatus;
  }
  if (query.academicYear && query.academicYear !== 'ALL') {
    filter.academicYear = query.academicYear;
  }
  if (query.department) {
    filter.department = new RegExp(escapeRegex(query.department), 'i');
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ fullName: rx }, { department: rx }];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    User.find(filter)
      .select(
        'fullName department academicYear role collegeId emailVerifiedAt verificationStatus accountStatus createdAt'
      )
      .populate('collegeId', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    users: docs.map(sanitizeSafeAdminUserRow),
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getAdminUserDetails(adminUser, targetUserId) {
  const scope = resolveAdminCollegeScope(adminUser);
  const target = await User.findById(targetUserId)
    .select(
      'fullName department academicYear role collegeId emailVerifiedAt verificationStatus verificationSubmittedAt verificationReviewedAt verificationRejectionReason accountStatus createdAt updatedAt'
    )
    .populate('collegeId', 'name status')
    .lean();

  if (!target) {
    throw new ApiError(404, 'User record not found.', 'USER_NOT_FOUND');
  }

  if (
    !scope.isGlobal &&
    (!target.collegeId || String(target.collegeId._id || target.collegeId) !== scope.collegeIdStr)
  ) {
    throw new ApiError(
      403,
      'You cannot inspect users outside your assigned college.',
      'CROSS_COLLEGE_ADMIN_FORBIDDEN'
    );
  }

  if (adminUser.role === 'ADMIN' && target.role === 'SUPER_ADMIN') {
    throw new ApiError(
      403,
      'College administrators cannot inspect or manage SUPER_ADMIN accounts.',
      'PRIVILEGED_TARGET_FORBIDDEN'
    );
  }

  const [reportsFiledCount, reportsReceivedCount, rentalCount, serviceCount] = await Promise.all([
    Report.countDocuments({ reporterId: target._id }),
    Report.countDocuments({ reportedUserId: target._id }),
    RentalItem.countDocuments({ ownerId: target._id }),
    Service.countDocuments({ providerId: target._id }),
  ]);

  return {
    user: {
      ...sanitizeSafeAdminUserRow(target),
      verificationSubmittedAt: target.verificationSubmittedAt ?? null,
      verificationReviewedAt: target.verificationReviewedAt ?? null,
      verificationRejectionReason: target.verificationRejectionReason ?? null,
      updatedAt: target.updatedAt,
    },
    moderationSummary: {
      reportsFiledCount,
      reportsReceivedCount,
      rentalListingsCount: rentalCount,
      serviceListingsCount: serviceCount,
    },
  };
}

export async function updateAdminUserAccountStatus(adminUser, targetUserId, { accountStatus, reason }) {
  const scope = resolveAdminCollegeScope(adminUser);

  if (String(targetUserId) === String(adminUser.id)) {
    throw new ApiError(
      400,
      'Administrators cannot suspend or restrict their own account.',
      'SELF_MODERATION_FORBIDDEN'
    );
  }

  const target = await User.findById(targetUserId);
  if (!target) {
    throw new ApiError(404, 'Target account not found.', 'USER_NOT_FOUND');
  }

  if (target.role === 'SUPER_ADMIN' && adminUser.role !== 'SUPER_ADMIN') {
    throw new ApiError(
      403,
      'College administrators cannot modify SUPER_ADMIN accounts.',
      'PRIVILEGED_TARGET_FORBIDDEN'
    );
  }

  if (target.role === 'ADMIN' && adminUser.role !== 'SUPER_ADMIN') {
    throw new ApiError(
      403,
      'College administrators cannot suspend fellow ADMIN accounts.',
      'PRIVILEGED_TARGET_FORBIDDEN'
    );
  }

  if (!scope.isGlobal && (!target.collegeId || String(target.collegeId) !== scope.collegeIdStr)) {
    throw new ApiError(
      403,
      'Administrators cannot modify accounts outside their assigned college.',
      'CROSS_COLLEGE_ADMIN_FORBIDDEN'
    );
  }

  const previousStatus = target.accountStatus;
  if (previousStatus === accountStatus) {
    return sanitizeSafeAdminUserRow(target);
  }

  target.accountStatus = accountStatus;
  await target.save();

  if (accountStatus === 'SUSPENDED') {
    await RefreshSession.updateMany(
      { userId: target._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    if (target.firebaseUid) {
      await setFirebaseUserDisabled(target.firebaseUid, true).catch(() => {});
      await revokeFirebaseUserTokens(target.firebaseUid).catch(() => {});
    }
  } else if (
    accountStatus === 'ACTIVE' &&
    target.firebaseUid &&
    target.privacyPreferences?.deletionStatus !== 'ANONYMIZED'
  ) {
    await setFirebaseUserDisabled(target.firebaseUid, false).catch(() => {});
  }

  await recordAuditLog({
    actorUser: adminUser,
    action: accountStatus === 'SUSPENDED' ? 'USER_ACCOUNT_SUSPENDED' : 'USER_ACCOUNT_RESTORED',
    targetType: 'USER',
    targetId: target._id,
    collegeId: target.collegeId,
    reason,
    metadata: {
      previousStatus,
      nextStatus: accountStatus,
    },
  });

  await target.populate('collegeId', 'name');
  return sanitizeSafeAdminUserRow(target);
}

export async function listAdminRentals(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  let filter = applyScopeMatch({}, scope);

  if (query.category && query.category !== 'ALL') {
    filter.category = query.category;
  }
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }
  if (query.listingType && query.listingType !== 'ALL') {
    filter.listingType = query.listingType;
  }
  if (query.sellerType && query.sellerType !== 'ALL') {
    filter.sellerType = query.sellerType;
  }
  if (query.moderationStatus && query.moderationStatus !== 'ALL') {
    filter.moderationStatus = query.moderationStatus;
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ title: rx }, { brand: rx }, { pickupLocation: rx }];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    RentalItem.find(filter)
      .populate('ownerId', 'fullName department academicYear')
      .populate('collegeId', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    RentalItem.countDocuments(filter),
  ]);

  return {
    listings: docs.map(sanitizeRentalItem),
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function moderateAdminRentalStatus(adminUser, listingId, { status, reason }) {
  const scope = resolveAdminCollegeScope(adminUser);
  const item = await RentalItem.findById(listingId);
  if (!item) {
    throw new ApiError(404, 'Rental listing not found.', 'RENTAL_NOT_FOUND');
  }

  if (!scope.isGlobal && String(item.collegeId) !== scope.collegeIdStr) {
    throw new ApiError(
      403,
      'You can only moderate rental listings within your assigned college.',
      'CROSS_COLLEGE_ADMIN_FORBIDDEN'
    );
  }

  if (item.status === 'ARCHIVED') {
    throw new ApiError(409, 'Archived listings cannot be modified.', 'ARCHIVED_LISTING_IMMUTABLE');
  }

  if (item.status === 'DRAFT' && status === 'ACTIVE') {
    throw new ApiError(
      409,
      'Draft rental listings must be completed and published by their owner before activation.',
      'DRAFT_MUST_BE_PUBLISHED_BY_OWNER'
    );
  }

  if (status === 'ARCHIVED') {
    const activeHold = await Booking.exists({
      itemId: item._id,
      ...buildBlockingHoldFilter(new Date()),
    });
    if (activeHold) {
      throw new ApiError(
        409,
        'Cannot archive a listing while active or pending booking holds exist; pause it instead.',
        'ACTIVE_BOOKING_HOLD_EXISTS'
      );
    }
  }

  const previousStatus = item.status;
  item.status = status;
  await item.save();

  await recordAuditLog({
    actorUser: adminUser,
    action: `RENTAL_LISTING_${status}`,
    targetType: 'RENTAL_ITEM',
    targetId: item._id,
    collegeId: item.collegeId,
    reason,
    metadata: {
      title: item.title,
      previousStatus,
      nextStatus: status,
    },
  });

  await item.populate('ownerId', 'fullName department academicYear');
  return sanitizeRentalItem(item);
}

export async function moderateAdminMarketplaceApproval(
  adminUser,
  listingId,
  { moderationStatus, reason = '' }
) {
  const scope = resolveAdminCollegeScope(adminUser);
  const item = await RentalItem.findById(listingId);
  if (!item) {
    throw new ApiError(404, 'Marketplace listing not found.', 'RENTAL_NOT_FOUND');
  }

  if (!scope.isGlobal && String(item.collegeId) !== scope.collegeIdStr) {
    throw new ApiError(
      403,
      'You can only moderate listings within your assigned college.',
      'CROSS_COLLEGE_ADMIN_FORBIDDEN'
    );
  }

  if (item.status === 'ARCHIVED') {
    throw new ApiError(409, 'Archived listings cannot be modified.', 'ARCHIVED_LISTING_IMMUTABLE');
  }

  if (moderationStatus === 'APPROVED' && (!item.images || item.images.length < 1)) {
    throw new ApiError(
      409,
      'Cannot approve a listing that has no uploaded product images.',
      'LISTING_IMAGES_REQUIRED'
    );
  }

  const prevModeration = item.moderationStatus;
  item.moderationStatus = moderationStatus;
  item.moderationReason = moderationStatus === 'APPROVED' ? '' : reason.trim();
  item.moderatedById = adminUser.id;
  item.moderatedAt = new Date();
  item.status = moderationStatus === 'APPROVED' ? 'ACTIVE' : 'PAUSED';
  await item.save();

  await recordAuditLog({
    actorUser: adminUser,
    action: `LISTING_MODERATION_${moderationStatus}`,
    targetType: 'RENTAL_ITEM',
    targetId: item._id,
    collegeId: item.collegeId,
    reason: reason.trim() || `Moderation updated to ${moderationStatus}`,
    metadata: {
      title: item.title,
      previousModerationStatus: prevModeration,
      nextModerationStatus: moderationStatus,
    },
  });

  if (item.sellerType === 'STUDENT' && item.ownerId) {
    await createAndEmitNotification({
      recipientId: item.ownerId,
      collegeId: item.collegeId,
      actorId: adminUser.id,
      type: NOTIFICATION_TYPE.LISTING_MODERATION_UPDATED,
      title:
        moderationStatus === 'APPROVED'
          ? 'Your listing is live on CampusX'
          : `Listing ${moderationStatus.toLowerCase()}`,
      message:
        moderationStatus === 'APPROVED'
          ? `"${item.title}" was approved and is now visible to verified campus peers.`
          : `"${item.title}" was marked ${moderationStatus}: ${item.moderationReason}`,
      entityType: 'LISTING',
      entityId: item._id,
      idempotencyKey: `listing_mod:${item._id.toString()}:${moderationStatus}:${Date.now()}`,
    }).catch(() => {});
  }

  await item.populate('ownerId', 'fullName department academicYear');
  await item.populate('collegeId', 'name storeName');
  return sanitizeRentalItem(item);
}

export async function listAdminServices(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  let filter = applyScopeMatch({}, scope);

  if (query.category && query.category !== 'ALL') {
    filter.category = query.category;
  }
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }
  if (query.listingType && query.listingType !== 'ALL') {
    filter.listingType = query.listingType;
  }
  if (query.sellerType && query.sellerType !== 'ALL') {
    filter.sellerType = query.sellerType;
  }
  if (query.moderationStatus && query.moderationStatus !== 'ALL') {
    filter.moderationStatus = query.moderationStatus;
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ title: rx }, { tags: rx }];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    Service.find(filter)
      .populate('providerId', 'fullName department academicYear')
      .populate('collegeId', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    Service.countDocuments(filter),
  ]);

  return {
    services: docs.map(sanitizeService),
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function moderateAdminServiceStatus(adminUser, serviceId, { status, reason }) {
  const scope = resolveAdminCollegeScope(adminUser);
  const service = await Service.findById(serviceId);
  if (!service) {
    throw new ApiError(404, 'Service listing not found.', 'SERVICE_NOT_FOUND');
  }

  if (!scope.isGlobal && String(service.collegeId) !== scope.collegeIdStr) {
    throw new ApiError(
      403,
      'You can only moderate service listings within your assigned college.',
      'CROSS_COLLEGE_ADMIN_FORBIDDEN'
    );
  }

  if (service.status === 'ARCHIVED') {
    throw new ApiError(409, 'Archived services cannot be modified.', 'ARCHIVED_SERVICE_IMMUTABLE');
  }

  if (service.status === 'DRAFT' && status === 'ACTIVE') {
    throw new ApiError(
      409,
      'Draft services must be completed and published by their provider before activation.',
      'DRAFT_MUST_BE_PUBLISHED_BY_PROVIDER'
    );
  }

  if (status === 'ARCHIVED') {
    const activeOrders = await ServiceOrder.exists({
      serviceId: service._id,
      status: { $in: ['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING', 'IN_PROGRESS', 'SUBMITTED', 'REVISION_REQUESTED'] },
    });
    if (activeOrders) {
      throw new ApiError(
        409,
        'Cannot archive a service while active service orders are open; pause it instead.',
        'ACTIVE_SERVICE_ORDER_EXISTS'
      );
    }
  }

  const previousStatus = service.status;
  service.status = status;
  await service.save();

  await recordAuditLog({
    actorUser: adminUser,
    action: `SERVICE_LISTING_${status}`,
    targetType: 'SERVICE',
    targetId: service._id,
    collegeId: service.collegeId,
    reason,
    metadata: {
      title: service.title,
      previousStatus,
      nextStatus: status,
    },
  });

  await service.populate('providerId', 'fullName department academicYear');
  return sanitizeService(service);
}

export async function listAdminTransactions(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  let filter = applyScopeMatch({}, scope);

  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  if (query.fromDate || query.toDate) {
    const tz = 'Asia/Kolkata';
    const dateField =
      query.tab === 'bookings' || query.tab === 'serviceOrders' ? 'requestedAt' : 'createdAt';
    filter[dateField] = {};
    if (query.fromDate) {
      filter[dateField].$gte = localDateToUtcMidnight(query.fromDate, tz);
    }
    if (query.toDate) {
      const endStart = localDateToUtcMidnight(query.toDate, tz);
      filter[dateField].$lt = new Date(endStart.getTime() + 24 * 60 * 60 * 1000);
    }
  }

  const skip = (query.page - 1) * query.limit;

  if (query.tab === 'bookings') {
    if (query.search) {
      filter.bookingNumber = new RegExp(escapeRegex(query.search), 'i');
    }
    const [docs, total] = await Promise.all([
      Booking.find(filter)
        .populate('itemId', 'title category')
        .populate('ownerId', 'fullName department')
        .populate('renterId', 'fullName department')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit),
      Booking.countDocuments(filter),
    ]);

    const bookingIds = docs.map((b) => b._id);
    const disputes = bookingIds.length
      ? await Dispute.find({ bookingId: { $in: bookingIds } })
          .select('bookingId status')
          .lean()
      : [];
    const disputeMap = new Map(disputes.map((d) => [String(d.bookingId), { id: String(d._id), status: d.status }]));

    return {
      tab: 'bookings',
      readOnly: true,
      disclaimer: 'CAMPUSX DEMO PAYMENT SYSTEM — Oversight view is strictly read-only.',
      items: docs.map((d) => ({
        ...sanitizeBooking(d),
        dispute: disputeMap.get(String(d._id)) || null,
      })),
      scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  if (query.tab === 'serviceOrders') {
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ orderNumber: rx }, { serviceTitleSnapshot: rx }];
    }
    const [docs, total] = await Promise.all([
      ServiceOrder.find(filter)
        .populate('serviceId', 'title category')
        .populate('buyerId', 'fullName department')
        .populate('providerId', 'fullName department')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit),
      ServiceOrder.countDocuments(filter),
    ]);

    return {
      tab: 'serviceOrders',
      readOnly: true,
      disclaimer: 'CAMPUSX DEMO PAYMENT SYSTEM — Oversight view is strictly read-only.',
      items: docs.map(sanitizeServiceOrder),
      scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  if (query.tab === 'purchaseOrders') {
    if (query.status && query.status !== 'ALL') {
      delete filter.status;
      filter.orderStatus = query.status;
    }
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ orderNumber: rx }, { 'items.title': rx }];
    }
    const [docs, total] = await Promise.all([
      PurchaseOrder.find(filter)
        .populate('buyerId', 'fullName department')
        .populate('sellerId', 'fullName department')
        .populate('collegeId', 'name storeName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit),
      PurchaseOrder.countDocuments(filter),
    ]);

    return {
      tab: 'purchaseOrders',
      readOnly: true,
      disclaimer:
        'Test Mode / Simulated reporting only. Purchase order totals reflect simulated checkout volume.',
      items: docs.map(sanitizePurchaseOrder),
      scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  if (query.tab === 'payments') {
    if (query.provider && query.provider !== 'ALL') {
      filter.provider = query.provider;
    }
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [
        { transactionReference: rx },
        { receiptNumber: rx },
        { providerOrderId: rx },
        { providerPaymentId: rx },
      ];
    }
    const [docs, total] = await Promise.all([
      Payment.find(filter)
        .populate('renterId', 'fullName')
        .populate('buyerId', 'fullName')
        .populate('ownerId', 'fullName')
        .populate('providerId', 'fullName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit),
      Payment.countDocuments(filter),
    ]);

    return {
      tab: 'payments',
      readOnly: true,
      disclaimer:
        'Razorpay Test Mode transactions are simulated and do not represent real collected funds. Mock payments remain local demo simulations.',
      items: docs.map(sanitizePayment),
      scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  // depositHolds
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    const bookingScopeFilter = applyScopeMatch({ bookingNumber: rx }, scope);
    const userScopeFilter = applyScopeMatch({ fullName: rx }, scope);
    const [matchedBookings, matchedUsers] = await Promise.all([
      Booking.find(bookingScopeFilter).select('_id').limit(200).lean(),
      User.find(userScopeFilter).select('_id').limit(200).lean(),
    ]);
    const bookingIds = matchedBookings.map((b) => b._id);
    const userIds = matchedUsers.map((u) => u._id);
    filter.$or = [
      { bookingId: { $in: bookingIds } },
      { renterId: { $in: userIds } },
      { ownerId: { $in: userIds } },
    ];
  }

  const [docs, total] = await Promise.all([
    DepositHold.find(filter)
      .populate('renterId', 'fullName')
      .populate('ownerId', 'fullName')
      .populate('bookingId', 'bookingNumber status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    DepositHold.countDocuments(filter),
  ]);

  return {
    tab: 'depositHolds',
    readOnly: true,
    disclaimer: 'CAMPUSX DEMO DEPOSIT LEDGER — Virtual simulated security deposit holds only.',
    items: docs.map(sanitizeDepositHold),
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
