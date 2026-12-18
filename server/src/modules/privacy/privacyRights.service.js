import crypto from 'node:crypto';
import { AuditLog } from '../../models/AuditLog.js';
import { Booking } from '../../models/Booking.js';
import { Conversation } from '../../models/Conversation.js';
import { DataNomination, sanitizeDataNomination } from '../../models/DataNomination.js';
import {
  DataPrincipalRequest,
  sanitizeDataPrincipalRequest,
} from '../../models/DataPrincipalRequest.js';
import { DepositHold } from '../../models/DepositHold.js';
import { Message } from '../../models/Message.js';
import { Notification } from '../../models/Notification.js';
import {
  ParentalConsentRecord,
  sanitizeParentalConsentRecord,
} from '../../models/ParentalConsentRecord.js';
import { Payment } from '../../models/Payment.js';
import { PrivacyGrievance, sanitizePrivacyGrievance } from '../../models/PrivacyGrievance.js';
import { PurchaseOrder } from '../../models/PurchaseOrder.js';
import { RentalItem } from '../../models/RentalItem.js';
import { Review } from '../../models/Review.js';
import { Service } from '../../models/Service.js';
import { ServiceOrder } from '../../models/ServiceOrder.js';
import { ServiceProviderProfile } from '../../models/ServiceProviderProfile.js';
import { User, sanitizeUser } from '../../models/User.js';
import { VendorProcessor, sanitizeVendorProcessor } from '../../models/VendorProcessor.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { listUserConsents } from './consent.service.js';
import { getPrivacyFeatureFlags } from './privacy.config.js';
import { ensureDefaultPrivacySeed } from './privacySeed.service.js';
import {
  checkUserErasureEligibility,
  executeUserAccountErasure,
} from './retention.service.js';

function addDays(baseDate, days) {
  return new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);
}

function generatePrivacyRef(prefix) {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

export function isChildrenWorkflowEnabled() {
  if (env.NODE_ENV === 'test' && process.env.DPDP_CHILDREN_MODE_ENABLED === 'true') {
    return true;
  }
  return Boolean(env.DPDP_CHILDREN_MODE_ENABLED);
}

export async function getPrivacyOverviewForUser(userId) {
  await ensureDefaultPrivacySeed();
  const [userDoc, consentBundle, nominationDoc, requests, grievances, erasureEligibility, parentalDoc] =
    await Promise.all([
      User.findById(userId).populate('collegeId', 'name status emailDomains'),
      listUserConsents(userId),
      DataNomination.findOne({ userId }),
      DataPrincipalRequest.find({ userId }).sort({ createdAt: -1 }).limit(10),
      PrivacyGrievance.find({ userId }).sort({ createdAt: -1 }).limit(10),
      checkUserErasureEligibility(userId),
      ParentalConsentRecord.findOne({ childUserId: userId }),
    ]);

  return {
    user: sanitizeUser(userDoc),
    features: getPrivacyFeatureFlags(),
    notice: consentBundle.notice,
    consents: consentBundle.consents,
    nomination: sanitizeDataNomination(nominationDoc),
    parentalConsent: sanitizeParentalConsentRecord(parentalDoc),
    erasureEligibility,
    recentRequests: requests.map(sanitizeDataPrincipalRequest),
    recentGrievances: grievances.map(sanitizePrivacyGrievance),
  };
}

/**
 * Generates an authenticated, strictly self-scoped JSON export satisfying DPDP Section 11
 * (personal data summary + identities of Data Processors shared with).
 */
export async function buildUserPersonalDataExport(userId) {
  await ensureDefaultPrivacySeed();
  const userDoc = await User.findById(userId).populate('collegeId', 'name status');
  if (!userDoc) {
    throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');
  }

  const [
    consentBundle,
    nominationDoc,
    parentalDoc,
    rentals,
    bookings,
    purchaseOrders,
    payments,
    deposits,
    serviceProfile,
    services,
    serviceOrders,
    conversationsCount,
    messagesSent,
    notificationsCount,
    reviewsWritten,
    requests,
    grievances,
    vendors,
  ] = await Promise.all([
    listUserConsents(userId),
    DataNomination.findOne({ userId }).lean(),
    ParentalConsentRecord.findOne({ childUserId: userId }).lean(),
    RentalItem.find({ ownerId: userId })
      .select('title category condition listingType status pricing salePricePaise stockQuantity pickupLocation createdAt')
      .lean(),
    Booking.find({ $or: [{ renterId: userId }, { ownerId: userId }] })
      .select('bookingNumber status startDate endDate rentalDays priceSnapshot createdAt')
      .lean(),
    PurchaseOrder.find({ $or: [{ buyerId: userId }, { sellerId: userId }] })
      .select('orderNumber sellerType orderStatus paymentStatus totalPaise items createdAt')
      .lean(),
    Payment.find({
      $or: [{ renterId: userId }, { ownerId: userId }, { buyerId: userId }, { providerId: userId }],
    })
      .select('transactionReference targetType provider status totalPayablePaise currency createdAt')
      .lean(),
    DepositHold.find({ $or: [{ renterId: userId }, { ownerId: userId }] })
      .select('status heldAmountPaise refundedAmountPaise forfeitedAmountPaise heldAt releasedAt')
      .lean(),
    ServiceProviderProfile.findOne({ userId }).select('headline bio skills isAvailable createdAt').lean(),
    Service.find({ providerId: userId }).select('title category status pricing deliveryDays createdAt').lean(),
    ServiceOrder.find({ $or: [{ buyerId: userId }, { providerId: userId }] })
      .select('orderNumber serviceTitleSnapshot status priceSnapshot createdAt')
      .lean(),
    Conversation.countDocuments({ participants: userId }),
    Message.find({ senderId: userId }).select('conversationId text createdAt').sort({ createdAt: -1 }).limit(200).lean(),
    Notification.countDocuments({ recipientId: userId }),
    Review.find({ reviewerId: userId }).select('targetType rating comment createdAt').lean(),
    DataPrincipalRequest.find({ userId }).sort({ createdAt: -1 }).lean(),
    PrivacyGrievance.find({ userId }).sort({ createdAt: -1 }).lean(),
    VendorProcessor.find({ isActive: true }).sort({ vendorKey: 1 }).lean(),
  ]);

  await AuditLog.create({
    actorId: userDoc._id,
    actorRole: userDoc.role,
    collegeId: userDoc.collegeId?._id || userDoc.collegeId || null,
    action: 'DPDP_DATA_EXPORT_DOWNLOADED',
    targetType: 'EXPORT',
    targetId: String(userDoc._id),
    reason: 'Authenticated Data Principal accessed personal data summary & export (DPDP Sec 11)',
  });

  return {
    exportedAt: new Date().toISOString(),
    statutoryBasis: 'India DPDP Act 2023 Section 11 — Right to Access Information about Personal Data',
    profile: {
      ...sanitizeUser(userDoc),
      firebaseUid: userDoc.firebaseUid || null,
    },
    noticeVersion: consentBundle.notice?.version || '1.0.0',
    consents: consentBundle.consents.map((c) => ({
      purposeKey: c.purposeKey,
      title: c.title,
      status: c.status,
      noticeVersion: c.record?.noticeVersion || null,
      consentedAt: c.record?.consentedAt || null,
      withdrawnAt: c.record?.withdrawnAt || null,
    })),
    nomination: nominationDoc ? sanitizeDataNomination(nominationDoc) : null,
    parentalConsent: parentalDoc ? sanitizeParentalConsentRecord(parentalDoc) : null,
    marketplace: {
      rentalListingsOwned: rentals,
      bookings,
      purchaseOrders,
      serviceProviderProfile: serviceProfile,
      servicesOffered: services,
      serviceOrders,
    },
    financial: {
      payments,
      depositHolds: deposits,
    },
    communicationsAndReviews: {
      conversationsParticipatedCount: conversationsCount,
      notificationsStoredCount: notificationsCount,
      messagesAuthoredSample: messagesSent,
      reviewsWritten,
    },
    privacyGovernanceHistory: {
      requests: requests.map(sanitizeDataPrincipalRequest),
      grievances: grievances.map(sanitizePrivacyGrievance),
    },
    processorsSharedWith: vendors.map(sanitizeVendorProcessor),
  };
}

export async function createDataPrincipalRequest({ user, payload }) {
  const now = new Date();
  const dueAt = addDays(now, env.DPDP_RIGHTS_SLA_DAYS);
  const requestNumber = generatePrivacyRef('CX-DPDP');

  let initialStatus = 'SUBMITTED';
  let responseSummary = '';
  let legalHoldBlocked = false;
  let preservedCategories = [];
  let completedAt = null;
  const sanitizedDetails = {};

  if (payload.requestType === 'CORRECTION') {
    if (payload.details?.fullName) sanitizedDetails.fullName = String(payload.details.fullName).trim();
    if (payload.details?.department) sanitizedDetails.department = String(payload.details.department).trim();
    if (payload.details?.note) sanitizedDetails.note = String(payload.details.note).trim();

    if (!sanitizedDetails.fullName && !sanitizedDetails.department && !sanitizedDetails.note) {
      throw new ApiError(
        422,
        'Provide at least one field correction (fullName or department) or correction note.',
        'CORRECTION_DETAILS_REQUIRED'
      );
    }

    // Safe immediate self-service correction for allowed identity fields
    const userUpdates = {};
    if (sanitizedDetails.fullName) userUpdates.fullName = sanitizedDetails.fullName;
    if (sanitizedDetails.department) userUpdates.department = sanitizedDetails.department;

    if (Object.keys(userUpdates).length > 0 && payload.applyImmediately !== false) {
      await User.updateOne({ _id: user.id }, { $set: userUpdates });
      initialStatus = 'COMPLETED';
      completedAt = now;
      responseSummary = `Updated profile field(s): ${Object.keys(userUpdates).join(', ')}.`;
    } else {
      initialStatus = 'IN_REVIEW';
    }
  } else if (payload.requestType === 'ACCESS') {
    sanitizedDetails.note = String(payload.details?.note || 'Summary & machine-readable export requested').trim();
    initialStatus = 'COMPLETED';
    completedAt = now;
    responseSummary = 'Self-service DPDP Section 11 data export summary is available for immediate download in your Privacy Center.';
  } else if (payload.requestType === 'ERASURE' || payload.requestType === 'ACCOUNT_DELETION') {
    sanitizedDetails.reason = String(payload.details?.reason || '').trim();
    const elig = await checkUserErasureEligibility(user.id);
    legalHoldBlocked = !elig.eligible;
    preservedCategories = elig.preservedCategories;

    if (!elig.eligible) {
      initialStatus = 'IN_REVIEW';
      responseSummary = `Erasure request queued for Privacy Reviewer inspection; blocked currently by: ${elig.blockReasons.join(' ')}`;
      await User.updateOne(
        { _id: user.id },
        {
          $set: {
            'privacyPreferences.deletionStatus':
              elig.legalHoldActive || elig.openDisputesCount > 0 ? 'LEGAL_HOLD' : 'DELETION_REQUESTED',
          },
        }
      );
    } else {
      initialStatus = 'IN_REVIEW';
      responseSummary = 'Eligible for anonymization; queued for Privacy Officer confirmation or direct self-deletion confirmation.';
      await User.updateOne(
        { _id: user.id },
        { $set: { 'privacyPreferences.deletionStatus': 'DELETION_REQUESTED' } }
      );
    }
  } else if (payload.requestType === 'NOMINATION') {
    sanitizedDetails.note = String(payload.details?.note || 'Section 14 nomination recorded').trim();
    initialStatus = 'COMPLETED';
    completedAt = now;
    responseSummary = 'Nomination request recorded under DPDP Section 14.';
  }

  const reqDoc = await DataPrincipalRequest.create({
    requestNumber,
    userId: user.id,
    collegeId: user.collegeId || null,
    requestType: payload.requestType,
    status: initialStatus,
    identityVerifiedAt: now,
    identityVerificationMethod: 'AUTHENTICATED_SESSION',
    dueAt,
    details: sanitizedDetails,
    legalHoldBlocked,
    preservedCategories,
    responseSummary,
    completedAt,
    actionHistory: [
      {
        action: 'REQUEST_SUBMITTED',
        fromStatus: null,
        toStatus: initialStatus,
        actorId: user.id,
        note: responseSummary || `Submitted ${payload.requestType} request`,
        createdAt: now,
      },
    ],
  });

  await AuditLog.create({
    actorId: user.id,
    actorRole: user.role,
    collegeId: user.collegeId || null,
    action: 'DPDP_RIGHTS_REQUEST_CREATED',
    targetType: 'PRIVACY_REQUEST',
    targetId: String(reqDoc._id),
    reason: `Submitted ${payload.requestType} request (${requestNumber})`,
    metadata: {
      requestNumber,
      requestType: payload.requestType,
      status: initialStatus,
    },
  });

  return sanitizeDataPrincipalRequest(reqDoc);
}

export async function requestAccountDeletion({ user, reason = '', confirmDeletion = false }) {
  if (!confirmDeletion) {
    throw new ApiError(
      422,
      'Explicit confirmation is required before requesting account deletion.',
      'DELETION_CONFIRMATION_REQUIRED'
    );
  }

  const now = new Date();
  const dueAt = addDays(now, env.DPDP_RIGHTS_SLA_DAYS);
  const requestNumber = generatePrivacyRef('CX-DEL');

  const reqDoc = await DataPrincipalRequest.create({
    requestNumber,
    userId: user.id,
    collegeId: user.collegeId || null,
    requestType: 'ACCOUNT_DELETION',
    status: 'IN_REVIEW',
    identityVerifiedAt: now,
    identityVerificationMethod: 'EXPLICIT_AUTHENTICATED_CONFIRMATION',
    dueAt,
    details: { reason: String(reason || '').trim() },
    actionHistory: [
      {
        action: 'DELETION_REQUESTED',
        fromStatus: null,
        toStatus: 'IN_REVIEW',
        actorId: user.id,
        note: 'User confirmed account deletion request.',
        createdAt: now,
      },
    ],
  });

  const outcome = await executeUserAccountErasure({
    userId: user.id,
    actorId: user.id,
    requestId: reqDoc._id,
    now,
  });

  if (outcome.erased) {
    reqDoc.status = 'COMPLETED';
    reqDoc.completedAt = new Date();
    reqDoc.legalHoldBlocked = false;
    reqDoc.preservedCategories = outcome.preservedCategories;
    reqDoc.responseSummary =
      'Personal profile anonymized and listing/portfolio media deleted. Legally required financial, deposit ledger, and security logs remain preserved.';
    reqDoc.closureReason = 'Self-service DPDP Section 12 account erasure executed.';
  } else {
    reqDoc.status = 'PARTIALLY_FULFILLED';
    reqDoc.legalHoldBlocked = true;
    reqDoc.preservedCategories = outcome.preservedCategories;
    reqDoc.responseSummary = `Account deletion paused due to active legal hold or open obligations: ${(
      outcome.blockReasons || []
    ).join(' ')}`;
  }

  reqDoc.actionHistory.push({
    action: outcome.erased ? 'ACCOUNT_ANONYMIZED' : 'HELD_BY_LEGAL_OBLIGATION',
    fromStatus: 'IN_REVIEW',
    toStatus: reqDoc.status,
    actorId: user.id,
    note: reqDoc.responseSummary,
    createdAt: new Date(),
  });
  await reqDoc.save();

  return {
    request: sanitizeDataPrincipalRequest(reqDoc),
    erased: outcome.erased,
    legalHoldBlocked: outcome.legalHoldBlocked,
    blockReasons: outcome.blockReasons || [],
    preservedCategories: outcome.preservedCategories || [],
  };
}

export async function listUserRequests(userId) {
  const docs = await DataPrincipalRequest.find({ userId }).sort({ createdAt: -1 }).limit(50);
  return docs.map(sanitizeDataPrincipalRequest);
}

export async function getUserRequestById(userId, requestId) {
  const doc = await DataPrincipalRequest.findById(requestId);
  if (!doc) {
    throw new ApiError(404, 'Privacy request not found.', 'PRIVACY_REQUEST_NOT_FOUND');
  }
  if (String(doc.userId) !== String(userId)) {
    throw new ApiError(403, 'You are not authorized to inspect another student’s privacy request.', 'REQUEST_ACCESS_DENIED');
  }
  return sanitizeDataPrincipalRequest(doc);
}

export async function getUserNomination(userId) {
  const doc = await DataNomination.findOne({ userId });
  return sanitizeDataNomination(doc);
}

export async function upsertUserNomination({ user, payload }) {
  const now = new Date();
  const existing = await DataNomination.findOne({ userId: user.id });

  const doc = await DataNomination.findOneAndUpdate(
    { userId: user.id },
    {
      $set: {
        nomineeName: payload.nomineeName.trim(),
        nomineeRelationship: payload.nomineeRelationship.trim(),
        nomineeContactEmail: payload.nomineeContactEmail.trim().toLowerCase(),
        status: 'ACTIVE',
        consentConfirmedByPrincipal: true,
      },
      $push: {
        history: {
          action: existing ? 'UPDATED' : 'SET',
          timestamp: now,
          note: 'DPDP Section 14 nominee designated by Data Principal.',
        },
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  await AuditLog.create({
    actorId: user.id,
    actorRole: user.role,
    collegeId: user.collegeId || null,
    action: 'DPDP_NOMINATION_UPDATED',
    targetType: 'DATA_NOMINATION',
    targetId: String(doc._id),
    reason: 'Updated DPDP Section 14 data nomination',
  });

  return sanitizeDataNomination(doc);
}

export async function revokeUserNomination(user) {
  const doc = await DataNomination.findOne({ userId: user.id });
  if (!doc) {
    throw new ApiError(404, 'No active nomination found.', 'NOMINATION_NOT_FOUND');
  }
  doc.status = 'REVOKED';
  doc.history.push({
    action: 'REVOKED',
    timestamp: new Date(),
    note: 'Nomination revoked by Data Principal.',
  });
  await doc.save();

  await AuditLog.create({
    actorId: user.id,
    actorRole: user.role,
    collegeId: user.collegeId || null,
    action: 'DPDP_NOMINATION_REVOKED',
    targetType: 'DATA_NOMINATION',
    targetId: String(doc._id),
    reason: 'Revoked DPDP Section 14 data nomination',
  });

  return sanitizeDataNomination(doc);
}

export async function createGrievance({ user, payload }) {
  const now = new Date();
  const slaDays = Math.min(90, Math.max(1, env.DPDP_GRIEVANCE_SLA_DAYS));
  const dueAt = addDays(now, slaDays);
  const grievanceNumber = generatePrivacyRef('CX-GRV');

  const doc = await PrivacyGrievance.create({
    grievanceNumber,
    userId: user.id,
    collegeId: user.collegeId || null,
    category: payload.category,
    subject: payload.subject.trim(),
    description: payload.description.trim(),
    relatedRequestId: payload.relatedRequestId || null,
    status: 'OPEN',
    slaDays,
    dueAt,
    actionHistory: [
      {
        action: 'GRIEVANCE_OPENED',
        fromStatus: null,
        toStatus: 'OPEN',
        actorId: user.id,
        note: 'Registered under DPDP Sec 13 & Rule 14 grievance mechanism.',
        createdAt: now,
      },
    ],
  });

  await AuditLog.create({
    actorId: user.id,
    actorRole: user.role,
    collegeId: user.collegeId || null,
    action: 'DPDP_GRIEVANCE_CREATED',
    targetType: 'PRIVACY_GRIEVANCE',
    targetId: String(doc._id),
    reason: `Opened grievance ${grievanceNumber} (${payload.category})`,
    metadata: { grievanceNumber, category: payload.category, slaDays },
  });

  return sanitizePrivacyGrievance(doc);
}

export async function listUserGrievances(userId) {
  const docs = await PrivacyGrievance.find({ userId }).sort({ createdAt: -1 }).limit(50);
  return docs.map(sanitizePrivacyGrievance);
}

export async function getUserGrievanceById(userId, grievanceId) {
  const doc = await PrivacyGrievance.findById(grievanceId);
  if (!doc) {
    throw new ApiError(404, 'Privacy grievance not found.', 'GRIEVANCE_NOT_FOUND');
  }
  if (String(doc.userId) !== String(userId)) {
    throw new ApiError(403, 'You are not authorized to view another user’s grievance.', 'GRIEVANCE_ACCESS_DENIED');
  }
  return sanitizePrivacyGrievance(doc);
}

/**
 * DPDP Section 9 + Rules 10-11 verifiable parental consent workflow.
 * Remains strictly feature-flagged OFF in production until reviewed by privacy counsel.
 */
export async function submitParentalConsent({ user, payload }) {
  if (!isChildrenWorkflowEnabled()) {
    throw new ApiError(
      403,
      'Under-18 verifiable parental consent onboarding is currently disabled pending Indian legal counsel review (DPDP Rules 10-11).',
      'CHILDREN_WORKFLOW_DISABLED'
    );
  }

  const now = new Date();
  const doc = await ParentalConsentRecord.findOneAndUpdate(
    { childUserId: user.id },
    {
      $set: {
        parentName: payload.parentName.trim(),
        parentEmail: payload.parentEmail.trim().toLowerCase(),
        relationship: payload.relationship.trim(),
        verificationMethod: 'GUARDIAN_OTP_STAGED',
        status: 'PENDING',
        consentVersion: payload.consentVersion || '1.0.0',
        trackingProhibited: true,
        behavioralMonitoringProhibited: true,
        targetedAdsProhibited: true,
      },
      $push: {
        auditEvents: {
          action: 'PARENTAL_CONSENT_SUBMITTED',
          actorId: user.id,
          note: 'Submitted guardian details under feature-flagged Sec 9 workflow (zero tracking/behavioral ads).',
          timestamp: now,
        },
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  await User.updateOne(
    { _id: user.id },
    {
      $set: {
        'ageDeclaration.declaredAdult': false,
        'ageDeclaration.declaredAt': now,
        'ageDeclaration.ageVerificationStatus': 'CHILD_PENDING_PARENTAL_CONSENT',
      },
    }
  );

  await AuditLog.create({
    actorId: user.id,
    actorRole: user.role,
    collegeId: user.collegeId || null,
    action: 'DPDP_PARENTAL_CONSENT_SUBMITTED',
    targetType: 'PARENTAL_CONSENT',
    targetId: String(doc._id),
    reason: 'Feature-flagged Sec 9 parental consent submitted',
  });

  return sanitizeParentalConsentRecord(doc);
}

export async function getParentalConsentStatus(userId) {
  const doc = await ParentalConsentRecord.findOne({ childUserId: userId });
  return {
    childrenModeEnabled: isChildrenWorkflowEnabled(),
    record: sanitizeParentalConsentRecord(doc),
  };
}
