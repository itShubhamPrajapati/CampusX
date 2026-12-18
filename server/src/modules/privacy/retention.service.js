import crypto from 'node:crypto';
import { AuditLog } from '../../models/AuditLog.js';
import { Booking } from '../../models/Booking.js';
import { ConsentRecord } from '../../models/ConsentRecord.js';
import { Conversation } from '../../models/Conversation.js';
import { DataNomination } from '../../models/DataNomination.js';
import { Dispute } from '../../models/Dispute.js';
import { EmailOTP } from '../../models/EmailOTP.js';
import { HandoverToken } from '../../models/HandoverToken.js';
import { Message } from '../../models/Message.js';
import { Notification } from '../../models/Notification.js';
import { PasswordResetToken } from '../../models/PasswordResetToken.js';
import { OPEN_PURCHASE_ORDER_STATUSES, PurchaseOrder } from '../../models/PurchaseOrder.js';
import { RefreshSession } from '../../models/RefreshSession.js';
import { RentalItem } from '../../models/RentalItem.js';
import { Report } from '../../models/Report.js';
import { RetentionJobRun, sanitizeRetentionJobRun } from '../../models/RetentionJobRun.js';
import { RetentionPolicyRule, sanitizeRetentionPolicyRule } from '../../models/RetentionPolicyRule.js';
import { Review } from '../../models/Review.js';
import { Service } from '../../models/Service.js';
import { ServiceOrder } from '../../models/ServiceOrder.js';
import { ServiceProviderProfile } from '../../models/ServiceProviderProfile.js';
import { User } from '../../models/User.js';
import { VendorDeletionTask } from '../../models/VendorDeletionTask.js';
import { storageService } from '../../services/storage/storage.service.js';
import {
  deleteFirebaseUser,
  revokeFirebaseUserTokens,
} from '../../config/firebaseAdmin.js';
import { ApiError } from '../../utils/ApiError.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';
import { ensureDefaultPrivacySeed } from './privacySeed.service.js';

const OPEN_BOOKING_STATUSES = [
  'REQUESTED',
  'ACCEPTED',
  'PAYMENT_PENDING',
  'CONFIRMED',
  'ACTIVE',
  'RETURN_REQUESTED',
  'DISPUTED',
];

const OPEN_SERVICE_ORDER_STATUSES = [
  'REQUESTED',
  'ACCEPTED',
  'PAYMENT_PENDING',
  'IN_PROGRESS',
  'SUBMITTED',
  'REVISION_REQUESTED',
];

function subtractDays(now, days) {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

export async function listRetentionPolicies() {
  await ensureDefaultPrivacySeed();
  const rules = await RetentionPolicyRule.find().sort({ categoryKey: 1 });
  return rules.map(sanitizeRetentionPolicyRule);
}

export async function updateRetentionPolicy({ adminUser, categoryKey, payload }) {
  if (adminUser?.role !== 'SUPER_ADMIN') {
    throw new ApiError(
      403,
      'Only SUPER_ADMIN may modify platform-wide retention schedule rules.',
      'SUPER_ADMIN_REQUIRED'
    );
  }
  await ensureDefaultPrivacySeed();
  const rule = await RetentionPolicyRule.findOne({ categoryKey });
  if (!rule) {
    throw new ApiError(404, `Retention policy '${categoryKey}' not found.`, 'RETENTION_RULE_NOT_FOUND');
  }

  if (
    payload.retentionDays !== undefined &&
    Number(payload.retentionDays) < Number(rule.legalMinimumDays)
  ) {
    throw new ApiError(
      400,
      `Retention period for '${categoryKey}' cannot be set below the statutory minimum of ${rule.legalMinimumDays} days (${rule.statutoryBasis}).`,
      'RETENTION_BELOW_LEGAL_MINIMUM'
    );
  }

  if (payload.retentionDays !== undefined) rule.retentionDays = Number(payload.retentionDays);
  if (payload.autoRunEnabled !== undefined) rule.autoRunEnabled = Boolean(payload.autoRunEnabled);
  if (payload.preNoticeHours !== undefined) rule.preNoticeHours = Number(payload.preNoticeHours);
  rule.updatedById = adminUser.id;
  await rule.save();

  await AuditLog.create({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: adminUser.collegeId || null,
    action: 'RETENTION_POLICY_UPDATED',
    targetType: 'RETENTION_POLICY',
    targetId: String(rule._id),
    reason: `Updated ${categoryKey} retentionDays=${rule.retentionDays}, autoRun=${rule.autoRunEnabled}`,
    metadata: {
      categoryKey,
      retentionDays: rule.retentionDays,
      autoRunEnabled: rule.autoRunEnabled,
    },
  });

  return sanitizeRetentionPolicyRule(rule);
}

export async function listRetentionJobRuns(limit = 20) {
  const runs = await RetentionJobRun.find().sort({ createdAt: -1 }).limit(Math.min(100, limit));
  return runs.map(sanitizeRetentionJobRun);
}

/**
 * Evaluates legal hold and active marketplace commitments prior to account anonymization/erasure.
 */
export async function checkUserErasureEligibility(userId) {
  const user = await User.findById(userId).select('privacyPreferences accountStatus role');
  if (!user) {
    throw new ApiError(404, 'User account not found.', 'USER_NOT_FOUND');
  }

  const [openBookingsCount, openOrdersCount, openPurchaseOrdersCount, openDisputesCount] =
    await Promise.all([
      Booking.countDocuments({
        $or: [{ renterId: userId }, { ownerId: userId }],
        status: { $in: OPEN_BOOKING_STATUSES },
      }),
      ServiceOrder.countDocuments({
        $or: [{ buyerId: userId }, { providerId: userId }],
        status: { $in: OPEN_SERVICE_ORDER_STATUSES },
      }),
      PurchaseOrder.countDocuments({
        $or: [{ buyerId: userId }, { sellerId: userId }],
        orderStatus: { $in: OPEN_PURCHASE_ORDER_STATUSES },
      }),
      Dispute.countDocuments({
        $or: [{ renterId: userId }, { ownerId: userId }],
        status: { $in: ['OPEN', 'UNDER_REVIEW'] },
      }),
    ]);

  const legalHoldActive = Boolean(user.privacyPreferences?.legalHold?.active);
  const blockReasons = [];
  if (legalHoldActive) {
    blockReasons.push(
      `Account is under an active legal hold: ${user.privacyPreferences.legalHold.reason || 'regulatory or dispute investigation'}`
    );
  }
  if (openBookingsCount > 0) {
    blockReasons.push(`${openBookingsCount} open or active rental booking(s) must complete or cancel first.`);
  }
  if (openOrdersCount > 0) {
    blockReasons.push(`${openOrdersCount} active service order(s) must complete or cancel first.`);
  }
  if (openPurchaseOrdersCount > 0) {
    blockReasons.push(
      `${openPurchaseOrdersCount} open or active marketplace purchase order(s) must complete or cancel first.`
    );
  }
  if (openDisputesCount > 0) {
    blockReasons.push(`${openDisputesCount} unresolved dispute(s) preserve records under legal hold.`);
  }

  return {
    eligible: blockReasons.length === 0,
    legalHoldActive,
    openBookingsCount,
    openOrdersCount,
    openPurchaseOrdersCount,
    openDisputesCount,
    blockReasons,
    preservedCategories: [
      'Financial Payments, Refunds & Immutable Deposit Ledgers (statutory accounting floor)',
      'Completed/Historical Bookings & Service Orders (counterparty audit trail)',
      'Immutable Security Audit Logs (Rule 6(1)(e) minimum 1-year floor)',
      'Resolved Safety Reports & Reviews (anonymized user reference)',
    ],
  };
}

/**
 * Idempotently deletes external vendor assets (Cloudinary/S3) and logs VendorDeletionTask records.
 */
async function deleteUserListingAssetsWithTracking({ userId, requestId = null }) {
  let filesDeletedCount = 0;
  let vendorTasksCreatedCount = 0;

  const trackAndDelete = async ({ vendorKey, resourceType, externalRef, deleter }) => {
    if (!externalRef) return;
    const task = await VendorDeletionTask.create({
      vendorKey,
      requestId,
      userId,
      resourceType,
      externalReferenceId: externalRef,
      status: 'PENDING',
      attemptedAt: new Date(),
    });
    vendorTasksCreatedCount += 1;
    try {
      await deleter();
      task.status = 'COMPLETED';
      task.completedAt = new Date();
      task.resultNote = 'Deleted cleanly during erasure execution.';
      filesDeletedCount += 1;
    } catch (err) {
      task.status = 'FAILED';
      task.resultNote = (err?.message || 'Storage delete failed').slice(0, 450);
    }
    await task.save();
  };

  const rentals = await RentalItem.find({ ownerId: userId });
  for (const rental of rentals) {
    for (const img of rental.images || []) {
      const vendorKey = (img.storageProvider || 'local') === 'cloudinary' ? 'cloudinary' : 'local';
      await trackAndDelete({
        vendorKey,
        resourceType: 'RENTAL_IMAGE',
        externalRef: img.publicId,
        deleter: () => storageService.deleteImage(img),
      });
    }
    rental.images = [];
    rental.pickupInstructions = '';
    if (rental.status !== 'ARCHIVED') {
      rental.status = 'ARCHIVED';
    }
    await rental.save();
  }

  const services = await Service.find({ providerId: userId });
  for (const svc of services) {
    for (const img of svc.galleryImages || []) {
      const vendorKey = (img.storageProvider || 'local') === 'cloudinary' ? 'cloudinary' : 'local';
      await trackAndDelete({
        vendorKey,
        resourceType: 'SERVICE_IMAGE',
        externalRef: img.publicId,
        deleter: () => storageService.deleteImage(img),
      });
    }
    svc.galleryImages = [];
    svc.thumbnail = null;
    if (svc.status !== 'ARCHIVED') {
      svc.status = 'ARCHIVED';
    }
    await svc.save();
  }

  const profile = await ServiceProviderProfile.findOne({ userId });
  if (profile) {
    for (const item of profile.portfolio || []) {
      const vendorKey = (item.storageProvider || 'local') === 'cloudinary' ? 'cloudinary' : 'local';
      await trackAndDelete({
        vendorKey,
        resourceType: 'PORTFOLIO_IMAGE',
        externalRef: item.publicId,
        deleter: () => storageService.deleteImage({ publicId: item.publicId, storageProvider: item.storageProvider }),
      });
    }
    await ServiceProviderProfile.deleteOne({ _id: profile._id });
  }

  return { filesDeletedCount, vendorTasksCreatedCount };
}

/**
 * Executes an idempotent user erasure/anonymization preserving statutory financial/audit records.
 */
export async function executeUserAccountErasure({
  userId,
  actorId,
  requestId = null,
  now = new Date(),
}) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');
  }

  if (user.privacyPreferences?.deletionStatus === 'ANONYMIZED') {
    return {
      erased: true,
      alreadyAnonymized: true,
      legalHoldBlocked: false,
      filesDeletedCount: 0,
      vendorTasksCreatedCount: 0,
      preservedCategories: [
        'Financial & Deposit Ledgers',
        'Immutable Security Audit Logs (Rule 6(1)(e))',
      ],
    };
  }

  const eligibility = await checkUserErasureEligibility(userId);
  if (!eligibility.eligible) {
    if (eligibility.legalHoldActive || eligibility.openDisputesCount > 0) {
      user.privacyPreferences = {
        ...(user.privacyPreferences || {}),
        deletionStatus: 'LEGAL_HOLD',
      };
      await user.save();
    }
    return {
      erased: false,
      alreadyAnonymized: false,
      legalHoldBlocked: true,
      blockReasons: eligibility.blockReasons,
      preservedCategories: eligibility.preservedCategories,
    };
  }

  const assetStats = await deleteUserListingAssetsWithTracking({ userId, requestId });

  if (user.firebaseUid) {
    const firebaseTask = await VendorDeletionTask.create({
      vendorKey: 'firebase_auth',
      requestId,
      userId,
      resourceType: 'AUTH_IDENTITY',
      externalReferenceId: `uid:${String(user._id)}`,
      status: 'PENDING',
      attemptedAt: now,
    });
    assetStats.vendorTasksCreatedCount += 1;
    try {
      await revokeFirebaseUserTokens(user.firebaseUid);
      await deleteFirebaseUser(user.firebaseUid);
      firebaseTask.status = 'COMPLETED';
      firebaseTask.completedAt = new Date();
      firebaseTask.resultNote = 'Firebase Authentication identity revoked and deleted.';
    } catch (err) {
      if (err?.code === 'auth/user-not-found') {
        firebaseTask.status = 'COMPLETED';
        firebaseTask.completedAt = new Date();
        firebaseTask.resultNote = 'Firebase Authentication identity already removed (idempotent).';
      } else {
        firebaseTask.status = 'FAILED';
        firebaseTask.resultNote = (err?.message || 'Firebase identity deletion failed').slice(0, 450);
      }
    }
    await firebaseTask.save();
  }

  // Delete ephemeral auth tokens & revoke refresh sessions
  await Promise.all([
    EmailOTP.deleteMany({ userId }),
    PasswordResetToken.deleteMany({ userId }),
    RefreshSession.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: now } }
    ),
    Notification.deleteMany({ recipientId: userId }),
    DataNomination.updateOne(
      { userId },
      {
        $set: {
          nomineeName: 'Removed on Erasure',
          nomineeRelationship: 'Removed',
          nomineeContactEmail: `removed+${String(userId)}@anonymized.campusx.local`,
          status: 'REVOKED',
          consentConfirmedByPrincipal: false,
        },
        $push: {
          history: {
            action: 'REVOKED',
            timestamp: now,
            note: 'Automatically revoked and redacted during account erasure',
          },
        },
      }
    ),
    ConsentRecord.updateMany(
      { userId, status: { $ne: 'WITHDRAWN' } },
      {
        $set: { status: 'WITHDRAWN', withdrawnAt: now },
        $push: {
          events: {
            action: 'WITHDRAWN',
            noticeVersion: user.privacyPreferences?.essentialNoticeVersion || '1.0.0',
            collectionMethod: 'PRIVACY_CENTER',
            reason: 'Account erased and anonymized',
            actorId,
            timestamp: now,
          },
        },
      }
    ),
  ]);

  // Anonymize personal profile fields while keeping ObjectId links intact for financial/deposit integrity
  user.fullName = 'Deleted CampusX User';
  user.email = `deleted+${user._id.toString()}@anonymized.campusx.local`;
  user.studentId = null;
  user.department = null;
  user.academicYear = null;
  user.profileImage = null;
  user.accountStatus = 'SUSPENDED';
  user.firebaseUid = undefined;
  user.passwordHash = crypto.randomBytes(32).toString('hex');
  user.mfa = {
    enabled: false,
    secretEncrypted: null,
    pendingSecretEncrypted: null,
    recoveryCodeHashes: [],
    enrolledAt: null,
    lastVerifiedAt: null,
  };
  user.privacyPreferences = {
    ...(user.privacyPreferences || {}),
    deletionStatus: 'ANONYMIZED',
    deletedAt: user.privacyPreferences?.deletedAt || now,
    anonymizedAt: now,
  };
  await user.save();

  let resolvedActorRole = 'STUDENT';
  if (actorId && String(actorId) !== String(user._id)) {
    const actorDoc = await User.findById(actorId).select('role').lean();
    resolvedActorRole = actorDoc?.role || 'ADMIN';
  }

  await AuditLog.create({
    actorId: actorId || user._id,
    actorRole: resolvedActorRole,
    collegeId: user.collegeId || null,
    action: 'DPDP_ACCOUNT_ANONYMIZED',
    targetType: 'USER',
    targetId: String(user._id),
    reason: 'Account PII anonymized under DPDP Sec 12 erasure workflow; financial/audit records preserved',
    metadata: {
      requestId: requestId ? String(requestId) : null,
      filesDeletedCount: assetStats.filesDeletedCount,
      vendorTasksCreatedCount: assetStats.vendorTasksCreatedCount,
    },
  });

  return {
    erased: true,
    alreadyAnonymized: false,
    legalHoldBlocked: false,
    filesDeletedCount: assetStats.filesDeletedCount,
    vendorTasksCreatedCount: assetStats.vendorTasksCreatedCount,
    preservedCategories: eligibility.preservedCategories,
  };
}

export async function setUserLegalHold({ adminUser, userId, active, reason = '' }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'Student/user account not found.', 'USER_NOT_FOUND');
  }

  if (
    adminUser.role === 'ADMIN' &&
    (!user.collegeId || String(user.collegeId) !== String(adminUser.collegeId))
  ) {
    throw new ApiError(403, 'Cannot manage legal hold outside your college.', 'COLLEGE_SCOPE_DENIED');
  }

  const now = new Date();
  user.privacyPreferences = {
    ...(user.privacyPreferences || {}),
    deletionStatus: active
      ? 'LEGAL_HOLD'
      : user.privacyPreferences?.deletionStatus === 'LEGAL_HOLD'
        ? 'ACTIVE'
        : user.privacyPreferences?.deletionStatus || 'ACTIVE',
    legalHold: {
      active: Boolean(active),
      reason: active ? String(reason || 'Regulatory or dispute preservation').trim() : '',
      placedAt: active ? now : null,
      placedById: active ? adminUser.id : null,
    },
  };
  await user.save();

  await AuditLog.create({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: user.collegeId || adminUser.collegeId || null,
    action: active ? 'DPDP_LEGAL_HOLD_PLACED' : 'DPDP_LEGAL_HOLD_RELEASED',
    targetType: 'USER',
    targetId: String(user._id),
    reason: reason || (active ? 'Legal hold placed' : 'Legal hold released'),
  });

  return {
    userId: String(user._id),
    legalHoldActive: Boolean(user.privacyPreferences.legalHold.active),
    deletionStatus: user.privacyPreferences.deletionStatus,
    reason: user.privacyPreferences.legalHold.reason,
  };
}

/**
 * Idempotent scheduled/manual retention engine.
 * Evaluates retention rules safely; respects legal holds and 1-year AuditLog floor.
 */
export async function runRetentionEvaluation({
  dryRun = false,
  trigger = 'MANUAL_EXECUTE',
  triggeredById = null,
  adminUser = null,
  now = new Date(),
} = {}) {
  if (adminUser && adminUser.role !== 'SUPER_ADMIN') {
    throw new ApiError(
      403,
      'Only SUPER_ADMIN may trigger platform-wide retention evaluation runs.',
      'SUPER_ADMIN_REQUIRED'
    );
  }
  await ensureDefaultPrivacySeed();

  const runId = `CX-RET-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  const runDoc = await RetentionJobRun.create({
    runId,
    trigger,
    dryRun: Boolean(dryRun),
    status: 'RUNNING',
    triggeredById,
    startedAt: now,
  });

  try {
    const policies = await RetentionPolicyRule.find().sort({ categoryKey: 1 });
    const results = [];

    for (const rule of policies) {
      const effectiveDays = Math.max(rule.retentionDays, rule.legalMinimumDays);
      const cutoff = subtractDays(now, effectiveDays);
      const row = {
        categoryKey: rule.categoryKey,
        evaluatedCount: 0,
        deletedCount: 0,
        anonymizedCount: 0,
        skippedLegalHoldCount: 0,
        filesDeletedCount: 0,
        vendorTasksCreatedCount: 0,
        notes: '',
      };

      if (rule.categoryKey === 'email_otp') {
        const filter = { expiresAt: { $lt: cutoff } };
        row.evaluatedCount = await EmailOTP.countDocuments(filter);
        if (!dryRun && row.evaluatedCount > 0) {
          const del = await EmailOTP.deleteMany(filter);
          row.deletedCount = del.deletedCount || 0;
        }
      } else if (rule.categoryKey === 'password_reset_token') {
        const filter = { expiresAt: { $lt: cutoff } };
        row.evaluatedCount = await PasswordResetToken.countDocuments(filter);
        if (!dryRun && row.evaluatedCount > 0) {
          const del = await PasswordResetToken.deleteMany(filter);
          row.deletedCount = del.deletedCount || 0;
        }
      } else if (rule.categoryKey === 'refresh_session') {
        const filter = {
          $or: [{ expiresAt: { $lt: cutoff } }, { revokedAt: { $ne: null, $lt: cutoff } }],
        };
        row.evaluatedCount = await RefreshSession.countDocuments(filter);
        if (!dryRun && row.evaluatedCount > 0) {
          const del = await RefreshSession.deleteMany(filter);
          row.deletedCount = del.deletedCount || 0;
        }
      } else if (rule.categoryKey === 'notifications') {
        const filter = { createdAt: { $lt: cutoff } };
        row.evaluatedCount = await Notification.countDocuments(filter);
        if (!dryRun && row.evaluatedCount > 0) {
          const del = await Notification.deleteMany(filter);
          row.deletedCount = del.deletedCount || 0;
        }
      } else if (rule.categoryKey === 'handover_token') {
        const candidates = await HandoverToken.find({
          status: { $in: ['EXPIRED', 'REVOKED', 'CONSUMED'] },
          createdAt: { $lt: cutoff },
        }).select('_id bookingId');
        row.evaluatedCount = candidates.length;
        for (const tok of candidates) {
          const openDispute = await Dispute.exists({
            bookingId: tok.bookingId,
            status: { $in: ['OPEN', 'UNDER_REVIEW'] },
          });
          if (openDispute) {
            row.skippedLegalHoldCount += 1;
            continue;
          }
          if (!dryRun) {
            await HandoverToken.deleteOne({ _id: tok._id });
            row.deletedCount += 1;
          }
        }
      } else if (rule.categoryKey === 'service_order_files') {
        const orders = await ServiceOrder.find({
          status: { $in: ['COMPLETED', 'CANCELLED', 'EXPIRED'] },
          updatedAt: { $lt: cutoff },
        });
        row.evaluatedCount = orders.length;
        for (const ord of orders) {
          const hasHold = await User.exists({
            _id: { $in: [ord.buyerId, ord.providerId] },
            'privacyPreferences.legalHold.active': true,
          });
          if (hasHold) {
            row.skippedLegalHoldCount += 1;
            continue;
          }
          const filesToDelete = [
            ...(ord.requirements?.referenceFiles || []),
            ...(ord.deliveryHistory || []).flatMap((d) => d.files || []),
          ].filter((f) => f?.storageKey);
          if (!dryRun && filesToDelete.length > 0) {
            for (const f of filesToDelete) {
              const vendorKey = f.storageProvider === 's3' ? 'aws_s3_r2' : 'local';
              const task = await VendorDeletionTask.create({
                vendorKey,
                userId: ord.buyerId,
                resourceType: 'SERVICE_ORDER_FILE',
                externalReferenceId: f.storageKey,
                status: 'PENDING',
                attemptedAt: now,
              });
              row.vendorTasksCreatedCount += 1;
              try {
                await storageService.deletePrivateServiceFile(f);
                task.status = 'COMPLETED';
                task.completedAt = new Date();
                row.filesDeletedCount += 1;
              } catch (err) {
                task.status = 'FAILED';
                task.resultNote = (err?.message || 'Delete error').slice(0, 400);
              }
              await task.save();
            }
            if (ord.requirements?.referenceFiles) ord.requirements.referenceFiles = [];
            for (const d of ord.deliveryHistory || []) d.files = [];
            await ord.save();
          }
        }
      } else if (rule.categoryKey === 'disputes_and_evidence') {
        const disputes = await Dispute.find({
          status: { $in: ['RESOLVED_REFUND_FULL', 'RESOLVED_REFUND_PARTIAL', 'RESOLVED_FORFEIT_FULL', 'CLOSED'] },
          resolvedAt: { $lt: cutoff },
        });
        row.evaluatedCount = disputes.length;
        for (const disp of disputes) {
          const heldUser = await User.exists({
            _id: { $in: [disp.renterId, disp.ownerId] },
            'privacyPreferences.legalHold.active': true,
          });
          if (heldUser) {
            row.skippedLegalHoldCount += 1;
            continue;
          }
          const evidenceItems = [
            ...(disp.evidence || []),
            ...(disp.responses || []).flatMap((r) => r.evidence || []),
          ].filter((ev) => ev?.storageKey);
          if (!dryRun && evidenceItems.length > 0) {
            for (const ev of evidenceItems) {
              const vendorKey = ev.storageProvider === 's3' ? 'aws_s3_r2' : 'local';
              const task = await VendorDeletionTask.create({
                vendorKey,
                userId: disp.renterId,
                resourceType: 'DISPUTE_EVIDENCE',
                externalReferenceId: ev.storageKey,
                status: 'PENDING',
                attemptedAt: now,
              });
              row.vendorTasksCreatedCount += 1;
              try {
                await storageService.deletePrivateEvidence(ev);
                task.status = 'COMPLETED';
                task.completedAt = new Date();
                row.filesDeletedCount += 1;
              } catch (err) {
                task.status = 'FAILED';
                task.resultNote = (err?.message || 'Evidence delete error').slice(0, 400);
              }
              await task.save();
            }
            disp.evidence = [];
            for (const resp of disp.responses || []) resp.evidence = [];
            await disp.save();
            row.anonymizedCount += 1;
          }
        }
      } else if (rule.categoryKey === 'chat_messages') {
        const [legalHoldUserIds, openDisputeBookingIds, openReports] = await Promise.all([
          User.find({ 'privacyPreferences.legalHold.active': true }).distinct('_id'),
          Dispute.find({ status: { $in: ['OPEN', 'UNDER_REVIEW'] } }).distinct('bookingId'),
          Report.find({ status: { $in: ['OPEN', 'UNDER_REVIEW'] } })
            .select('targetType targetId reportedUserId')
            .lean(),
        ]);

        const reportedMessageIds = openReports
          .filter((r) => r.targetType === 'MESSAGE' && r.targetId)
          .map((r) => r.targetId);
        const reportedUserIds = openReports.flatMap((r) => [
          ...(r.targetType === 'USER' && r.targetId ? [r.targetId] : []),
          ...(r.reportedUserId ? [r.reportedUserId] : []),
        ]);
        const protectedUserIds = [...legalHoldUserIds, ...reportedUserIds];

        const protectedConversationOrs = [];
        if (openDisputeBookingIds.length > 0) {
          protectedConversationOrs.push({ bookingId: { $in: openDisputeBookingIds } });
        }
        if (protectedUserIds.length > 0) {
          protectedConversationOrs.push({ participants: { $in: protectedUserIds } });
        }
        const protectedConversationIds =
          protectedConversationOrs.length > 0
            ? await Conversation.find({ $or: protectedConversationOrs }).distinct('_id')
            : [];

        const baseAgeFilter = {
          createdAt: { $lt: cutoff },
          text: { $ne: '[Removed under retention policy]' },
        };
        const protectedOrs = [];
        if (reportedMessageIds.length > 0) protectedOrs.push({ _id: { $in: reportedMessageIds } });
        if (protectedConversationIds.length > 0) {
          protectedOrs.push({ conversationId: { $in: protectedConversationIds } });
        }
        if (protectedUserIds.length > 0) {
          protectedOrs.push({ senderId: { $in: protectedUserIds } });
        }

        const totalStaleCount = await Message.countDocuments(baseAgeFilter);
        row.evaluatedCount = totalStaleCount;
        row.skippedLegalHoldCount =
          protectedOrs.length > 0
            ? await Message.countDocuments({ ...baseAgeFilter, $or: protectedOrs })
            : 0;

        const safeDeleteFilter = {
          ...baseAgeFilter,
          ...(reportedMessageIds.length > 0 ? { _id: { $nin: reportedMessageIds } } : {}),
          ...(protectedConversationIds.length > 0
            ? { conversationId: { $nin: protectedConversationIds } }
            : {}),
          ...(protectedUserIds.length > 0 ? { senderId: { $nin: protectedUserIds } } : {}),
        };

        if (!dryRun && totalStaleCount > row.skippedLegalHoldCount) {
          const res = await Message.updateMany(safeDeleteFilter, {
            $set: { text: '[Removed under retention policy]' },
          });
          row.anonymizedCount = res.modifiedCount || 0;
        }
      } else if (rule.categoryKey === 'user_account_inactive') {
        const candidates = await User.find({
          role: 'STUDENT',
          'privacyPreferences.deletionStatus': { $in: ['ACTIVE', 'DELETION_REQUESTED'] },
          updatedAt: { $lt: cutoff },
        }).select('_id collegeId privacyPreferences.deletionStatus');
        row.evaluatedCount = candidates.length;
        const preNoticeCutoff = new Date(
          now.getTime() - Number(rule.preNoticeHours || 48) * 60 * 60 * 1000
        );
        for (const cand of candidates) {
          const elig = await checkUserErasureEligibility(cand._id);
          if (!elig.eligible) {
            row.skippedLegalHoldCount += 1;
            continue;
          }

          const [recentSession, recentBooking, recentOrder, recentMessage] = await Promise.all([
            RefreshSession.exists({ userId: cand._id, createdAt: { $gte: cutoff } }),
            Booking.exists({
              $or: [{ renterId: cand._id }, { ownerId: cand._id }],
              updatedAt: { $gte: cutoff },
            }),
            ServiceOrder.exists({
              $or: [{ buyerId: cand._id }, { providerId: cand._id }],
              updatedAt: { $gte: cutoff },
            }),
            Message.exists({ senderId: cand._id, createdAt: { $gte: cutoff } }),
          ]);

          if (recentSession || recentBooking || recentOrder || recentMessage) {
            continue;
          }

          if (
            cand.privacyPreferences?.deletionStatus === 'ACTIVE' &&
            Number(rule.preNoticeHours || 0) > 0
          ) {
            const existingPreNotice = await Notification.findOne({
              recipientId: cand._id,
              type: NOTIFICATION_TYPE.SYSTEM_ANNOUNCEMENT,
              entityType: 'SYSTEM',
              title: 'Account Inactivity Erasure Notice (DPDP Rule 8)',
            })
              .sort({ createdAt: -1 })
              .lean();

            if (!existingPreNotice) {
              if (!dryRun && cand.collegeId) {
                await Notification.create({
                  recipientId: cand._id,
                  collegeId: cand.collegeId,
                  type: NOTIFICATION_TYPE.SYSTEM_ANNOUNCEMENT,
                  entityType: 'SYSTEM',
                  title: 'Account Inactivity Erasure Notice (DPDP Rule 8)',
                  body: `Your CampusX account has been inactive past the retention window. Sign in within ${rule.preNoticeHours} hours or your personal data will be erased per DPDP Rules 2025 Rule 8.`,
                  actionUrl: '/privacy',
                });
              }
              continue;
            }
            if (new Date(existingPreNotice.createdAt) > preNoticeCutoff) {
              continue;
            }
          }

          if (!dryRun) {
            const res = await executeUserAccountErasure({
              userId: cand._id,
              actorId: triggeredById,
              now,
            });
            if (res.erased && !res.alreadyAnonymized) {
              row.anonymizedCount += 1;
              row.filesDeletedCount += res.filesDeletedCount || 0;
              row.vendorTasksCreatedCount += res.vendorTasksCreatedCount || 0;
            }
          }
        }
      } else if (rule.categoryKey === 'audit_and_security_logs') {
        // DPDP Rule 6(1)(e): AuditLog is immutable and preserved for >= 365 days
        row.evaluatedCount = await AuditLog.countDocuments();
        row.notes = `Immutable AuditLog preserved (Rule 6(1)(e) minimum ${rule.legalMinimumDays}d floor enforced).`;
      } else if (rule.categoryKey === 'bookings_and_payments') {
        row.notes = `Financial & ledger records preserved under ${effectiveDays}d statutory window.`;
      } else if (rule.categoryKey === 'reviews_and_reports') {
        row.evaluatedCount = await Review.countDocuments({ createdAt: { $lt: cutoff } });
        row.notes = 'Safety/review integrity preserved unless account anonymized.';
      } else {
        row.notes = `Evaluated under ${effectiveDays}d (${rule.actionOnExpiry}).`;
      }

      if (!dryRun) {
        rule.lastEvaluatedAt = now;
        await rule.save();
      }
      results.push(row);
    }

    runDoc.status = 'COMPLETED';
    runDoc.finishedAt = new Date();
    runDoc.results = results;
    await runDoc.save();

    if (triggeredById) {
      let actorRole = adminUser?.role || null;
      if (!actorRole) {
        const actorDoc = await User.findById(triggeredById).select('role').lean();
        actorRole = actorDoc?.role || 'SUPER_ADMIN';
      }
      await AuditLog.create({
        actorId: triggeredById,
        actorRole,
        action: dryRun ? 'RETENTION_DRY_RUN_EXECUTED' : 'RETENTION_JOB_EXECUTED',
        targetType: 'RETENTION_JOB',
        targetId: String(runDoc._id),
        reason: `Retention run ${runDoc.runId} (${trigger}) completed`,
        metadata: { runId: runDoc.runId, dryRun },
      });
    }

    return sanitizeRetentionJobRun(runDoc);
  } catch (error) {
    runDoc.status = 'FAILED';
    runDoc.finishedAt = new Date();
    runDoc.errorSummary = (error?.message || 'Retention run error').slice(0, 450);
    await runDoc.save();
    throw error;
  }
}
