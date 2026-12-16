import crypto from 'node:crypto';
import { AuditLog } from '../../models/AuditLog.js';
import {
  BreachIncident,
  sanitizeBreachIncident,
} from '../../models/BreachIncident.js';
import { ConsentRecord } from '../../models/ConsentRecord.js';
import {
  DataPrincipalRequest,
  sanitizeDataPrincipalRequest,
} from '../../models/DataPrincipalRequest.js';
import {
  ParentalConsentRecord,
  sanitizeParentalConsentRecord,
} from '../../models/ParentalConsentRecord.js';
import { PrivacyGrievance, sanitizePrivacyGrievance } from '../../models/PrivacyGrievance.js';
import { PrivacyNotice } from '../../models/PrivacyNotice.js';
import { User, sanitizeUser } from '../../models/User.js';
import {
  VendorDeletionTask,
  sanitizeVendorDeletionTask,
} from '../../models/VendorDeletionTask.js';
import { VendorProcessor, sanitizeVendorProcessor } from '../../models/VendorProcessor.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { applyScopeMatch, resolveAdminCollegeScope } from '../admin/adminScope.js';
import { getPrivacyFeatureFlags } from './privacy.config.js';
import { ensureDefaultPrivacySeed } from './privacySeed.service.js';
import {
  executeUserAccountErasure,
  listRetentionJobRuns,
  listRetentionPolicies,
  setUserLegalHold,
} from './retention.service.js';

function generateIncidentNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CX-INC-${datePart}-${rand}`;
}

export async function getAdminPrivacyOverview({ adminUser, requestedCollegeId = null }) {
  await ensureDefaultPrivacySeed();
  const scope = resolveAdminCollegeScope(adminUser, requestedCollegeId);
  const reqFilter = applyScopeMatch({}, scope);
  const incFilter = scope.isGlobal
    ? {}
    : { collegeId: scope.collegeId };

  const [
    pendingRequestsCount,
    openGrievancesCount,
    openIncidentsCount,
    activeConsentsCount,
    reconsentRequiredCount,
    vendorPendingReviewCount,
    legalHoldUsersCount,
    currentNotice,
    retentionRules,
    recentRuns,
  ] = await Promise.all([
    DataPrincipalRequest.countDocuments({
      ...reqFilter,
      status: { $in: ['SUBMITTED', 'IDENTITY_VERIFICATION', 'IN_REVIEW', 'ACTION_REQUIRED', 'ESCALATED'] },
    }),
    PrivacyGrievance.countDocuments({
      ...reqFilter,
      status: { $in: ['OPEN', 'ACKNOWLEDGED', 'INVESTIGATING', 'ESCALATED_TO_DPBI'] },
    }),
    BreachIncident.countDocuments({
      ...incFilter,
      status: { $ne: 'CLOSED' },
    }),
    ConsentRecord.countDocuments({ ...reqFilter, status: 'GRANTED' }),
    ConsentRecord.countDocuments({ ...reqFilter, status: 'RECONSENT_REQUIRED' }),
    VendorProcessor.countDocuments({ reviewStatus: { $ne: 'VERIFIED' }, isActive: true }),
    User.countDocuments({
      ...(scope.isGlobal ? {} : { collegeId: scope.collegeId }),
      'privacyPreferences.legalHold.active': true,
    }),
    PrivacyNotice.findOne({ isCurrent: true }).lean(),
    listRetentionPolicies(),
    listRetentionJobRuns(5),
  ]);

  return {
    features: getPrivacyFeatureFlags(),
    currentNoticeVersion: currentNotice?.version || '1.0.0',
    metrics: {
      pendingRequestsCount,
      openGrievancesCount,
      openIncidentsCount,
      activeConsentsCount,
      reconsentRequiredCount,
      vendorPendingReviewCount,
      legalHoldUsersCount,
    },
    retentionPoliciesCount: retentionRules.length,
    recentRetentionRuns: recentRuns,
  };
}

export async function listAdminPrivacyRequests({
  adminUser,
  status = 'ALL',
  requestType = 'ALL',
  collegeId = null,
}) {
  const scope = resolveAdminCollegeScope(adminUser, collegeId);
  const filter = applyScopeMatch({}, scope);
  if (status && status !== 'ALL') filter.status = status;
  if (requestType && requestType !== 'ALL') filter.requestType = requestType;

  const docs = await DataPrincipalRequest.find(filter)
    .populate('userId', 'fullName role')
    .populate('assignedReviewerId', 'fullName role')
    .sort({ createdAt: -1 })
    .limit(100);

  return docs.map(sanitizeDataPrincipalRequest);
}

export async function reviewAdminPrivacyRequest({ adminUser, requestId, payload }) {
  const scope = resolveAdminCollegeScope(adminUser);
  const doc = await DataPrincipalRequest.findById(requestId);
  if (!doc) {
    throw new ApiError(404, 'Privacy request not found.', 'PRIVACY_REQUEST_NOT_FOUND');
  }

  if (!scope.isGlobal && doc.collegeId && String(doc.collegeId) !== scope.collegeIdStr) {
    throw new ApiError(403, 'Cross-college privacy request review is forbidden.', 'COLLEGE_SCOPE_DENIED');
  }

  const now = new Date();
  const prevStatus = doc.status;

  if (payload.assignToSelf) {
    doc.assignedReviewerId = adminUser.id;
  }
  if (payload.identityVerified !== undefined) {
    doc.identityVerifiedAt = payload.identityVerified ? now : null;
  }
  if (payload.responseSummary !== undefined) doc.responseSummary = payload.responseSummary.trim();
  if (payload.closureReason !== undefined) doc.closureReason = payload.closureReason.trim();
  if (payload.escalationNote !== undefined) {
    doc.escalationNote = payload.escalationNote.trim();
    if (payload.status === 'ESCALATED') doc.escalatedAt = now;
  }

  let erasureOutcome = null;
  if (
    payload.executeErasure &&
    ['ERASURE', 'ACCOUNT_DELETION'].includes(doc.requestType)
  ) {
    erasureOutcome = await executeUserAccountErasure({
      userId: doc.userId,
      actorId: adminUser.id,
      requestId: doc._id,
      now,
    });
    doc.legalHoldBlocked = Boolean(erasureOutcome.legalHoldBlocked);
    doc.preservedCategories = erasureOutcome.preservedCategories || [];
    if (erasureOutcome.erased) {
      doc.status = 'COMPLETED';
      doc.completedAt = now;
      if (!doc.responseSummary) {
        doc.responseSummary = 'Approved and anonymized user PII cleanly while preserving statutory ledgers.';
      }
    } else {
      doc.status = 'PARTIALLY_FULFILLED';
      if (!doc.responseSummary) {
        doc.responseSummary = `Blocked by legal hold or open obligations: ${(erasureOutcome.blockReasons || []).join(' ')}`;
      }
    }
  } else if (payload.status) {
    doc.status = payload.status;
    if (['COMPLETED', 'REJECTED'].includes(payload.status)) {
      doc.completedAt = now;
    }
  }

  doc.actionHistory.push({
    action: payload.executeErasure ? 'ADMIN_EXECUTED_ERASURE' : 'ADMIN_UPDATED_REQUEST',
    fromStatus: prevStatus,
    toStatus: doc.status,
    actorId: adminUser.id,
    note: payload.actionNote || payload.closureReason || payload.responseSummary || '',
    createdAt: now,
  });

  await doc.save();

  await AuditLog.create({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: doc.collegeId || scope.collegeId || null,
    action: 'DPDP_ADMIN_REQUEST_UPDATED',
    targetType: 'PRIVACY_REQUEST',
    targetId: String(doc._id),
    reason: `Updated request ${doc.requestNumber} from ${prevStatus} to ${doc.status}`,
    metadata: { requestNumber: doc.requestNumber, fromStatus: prevStatus, toStatus: doc.status },
  });

  return {
    request: sanitizeDataPrincipalRequest(doc),
    erasureOutcome,
  };
}

export async function listAdminGrievances({ adminUser, status = 'ALL', collegeId = null }) {
  const scope = resolveAdminCollegeScope(adminUser, collegeId);
  const filter = applyScopeMatch({}, scope);
  if (status && status !== 'ALL') filter.status = status;

  const docs = await PrivacyGrievance.find(filter)
    .populate('userId', 'fullName')
    .populate('assignedOfficerId', 'fullName')
    .sort({ createdAt: -1 })
    .limit(100);

  return docs.map(sanitizePrivacyGrievance);
}

export async function updateAdminGrievance({ adminUser, grievanceId, payload }) {
  const scope = resolveAdminCollegeScope(adminUser);
  const doc = await PrivacyGrievance.findById(grievanceId);
  if (!doc) {
    throw new ApiError(404, 'Privacy grievance not found.', 'GRIEVANCE_NOT_FOUND');
  }
  if (!scope.isGlobal && doc.collegeId && String(doc.collegeId) !== scope.collegeIdStr) {
    throw new ApiError(403, 'Cross-college grievance access is forbidden.', 'COLLEGE_SCOPE_DENIED');
  }

  const now = new Date();
  const prevStatus = doc.status;
  if (payload.assignToSelf) doc.assignedOfficerId = adminUser.id;
  if (payload.status) {
    doc.status = payload.status;
    if (payload.status === 'ACKNOWLEDGED' && !doc.acknowledgedAt) doc.acknowledgedAt = now;
    if (['RESOLVED', 'CLOSED'].includes(payload.status) && !doc.resolvedAt) doc.resolvedAt = now;
  }
  if (payload.resolutionSummary !== undefined) doc.resolutionSummary = payload.resolutionSummary.trim();
  if (payload.closureReason !== undefined) doc.closureReason = payload.closureReason.trim();
  if (payload.dpbiEscalationNote !== undefined) doc.dpbiEscalationNote = payload.dpbiEscalationNote.trim();

  doc.actionHistory.push({
    action: 'ADMIN_UPDATED_GRIEVANCE',
    fromStatus: prevStatus,
    toStatus: doc.status,
    actorId: adminUser.id,
    note: payload.actionNote || payload.resolutionSummary || payload.closureReason || '',
    createdAt: now,
  });

  await doc.save();

  await AuditLog.create({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: doc.collegeId || scope.collegeId || null,
    action: 'DPDP_ADMIN_GRIEVANCE_UPDATED',
    targetType: 'PRIVACY_GRIEVANCE',
    targetId: String(doc._id),
    reason: `Updated grievance ${doc.grievanceNumber} from ${prevStatus} to ${doc.status}`,
  });

  return sanitizePrivacyGrievance(doc);
}

export async function listBreachIncidents({ adminUser, status = 'ALL' }) {
  const scope = resolveAdminCollegeScope(adminUser);
  const filter = scope.isGlobal
    ? {}
    : { collegeId: scope.collegeId };
  if (status && status !== 'ALL') filter.status = status;

  const docs = await BreachIncident.find(filter).sort({ detectedAt: -1 }).limit(100);
  return docs.map(sanitizeBreachIncident);
}

export async function createBreachIncident({ adminUser, payload }) {
  const scope = resolveAdminCollegeScope(adminUser, payload.collegeId || null);
  const detectedAt = payload.detectedAt ? new Date(payload.detectedAt) : new Date();
  const dpbiDetailedDueAt = new Date(
    detectedAt.getTime() + env.DPDP_BREACH_DPBI_HOURS * 60 * 60 * 1000
  );
  const incidentNumber = generateIncidentNumber();

  const doc = await BreachIncident.create({
    incidentNumber,
    collegeId: scope.collegeId || null,
    title: payload.title.trim(),
    category: payload.category,
    severity: payload.severity || 'MEDIUM',
    detectedAt,
    affectedSystems: payload.affectedSystems || [],
    dataCategoriesInvolved: payload.dataCategoriesInvolved || [],
    estimatedAffectedPrincipalsCount: payload.estimatedAffectedPrincipalsCount ?? 0,
    impactAssessment: payload.impactAssessment.trim(),
    containmentActions: (payload.containmentActions || '').trim(),
    remediationPlan: (payload.remediationPlan || '').trim(),
    status: 'DETECTED',
    responsibleReviewerId: adminUser.id,
    dpbiInitialDueAt: detectedAt,
    dpbiDetailedDueAt,
    notificationDecision: {
      notifyDpbi: false,
      notifyPrincipals: false,
      decisionStatus: 'PENDING_REVIEW',
    },
    timeline: [
      {
        action: 'INCIDENT_CREATED',
        fromStatus: null,
        toStatus: 'DETECTED',
        actorId: adminUser.id,
        note: `Created incident ${incidentNumber}; external notification held pending formal human review.`,
        createdAt: new Date(),
      },
    ],
  });

  await AuditLog.create({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: scope.collegeId || null,
    action: 'DPDP_BREACH_INCIDENT_CREATED',
    targetType: 'BREACH_INCIDENT',
    targetId: String(doc._id),
    reason: `Logged breach incident ${incidentNumber} (${doc.severity})`,
    metadata: { incidentNumber, category: doc.category, severity: doc.severity },
  });

  return sanitizeBreachIncident(doc);
}

export async function updateBreachIncident({ adminUser, incidentId, payload }) {
  const scope = resolveAdminCollegeScope(adminUser);
  const doc = await BreachIncident.findById(incidentId);
  if (!doc) {
    throw new ApiError(404, 'Breach incident not found.', 'INCIDENT_NOT_FOUND');
  }
  if (!scope.isGlobal && doc.collegeId && String(doc.collegeId) !== scope.collegeIdStr) {
    throw new ApiError(403, 'Cannot update incident outside your college scope.', 'COLLEGE_SCOPE_DENIED');
  }

  const now = new Date();
  const prevStatus = doc.status;

  if (payload.containmentActions !== undefined) doc.containmentActions = payload.containmentActions.trim();
  if (payload.impactAssessment !== undefined) doc.impactAssessment = payload.impactAssessment.trim();
  if (payload.remediationPlan !== undefined) doc.remediationPlan = payload.remediationPlan.trim();
  if (payload.lessonsLearned !== undefined) doc.lessonsLearned = payload.lessonsLearned.trim();

  if (payload.notificationDecision) {
    if (
      payload.notificationDecision.decisionStatus === 'APPROVED_FOR_MANUAL_DISPATCH' &&
      !payload.notificationDecision.decisionRationale?.trim()
    ) {
      throw new ApiError(
        422,
        'Decision rationale is required when approving external breach notification.',
        'DECISION_RATIONALE_REQUIRED'
      );
    }
    doc.notificationDecision = {
      notifyDpbi: Boolean(payload.notificationDecision.notifyDpbi),
      notifyPrincipals: Boolean(payload.notificationDecision.notifyPrincipals),
      decisionStatus: payload.notificationDecision.decisionStatus,
      approvedById: adminUser.id,
      approvedAt: now,
      decisionRationale: (payload.notificationDecision.decisionRationale || '').trim(),
    };
  }

  if (payload.recordNotification) {
    if (doc.notificationDecision?.decisionStatus !== 'APPROVED_FOR_MANUAL_DISPATCH') {
      throw new ApiError(
        409,
        'External notifications cannot be recorded until notification decision is APPROVED_FOR_MANUAL_DISPATCH.',
        'NOTIFICATION_APPROVAL_REQUIRED'
      );
    }
    doc.notificationHistory.push({
      recipientType: payload.recordNotification.recipientType,
      channel: payload.recordNotification.channel.trim(),
      dispatchedAt: now,
      recordedById: adminUser.id,
      referenceId: (payload.recordNotification.referenceId || '').trim(),
      summary: payload.recordNotification.summary.trim(),
    });
    if (doc.status !== 'CLOSED') {
      doc.status = 'NOTIFIED';
    }
  } else if (payload.status) {
    if (payload.status === 'NOTIFIED' && doc.notificationDecision?.decisionStatus !== 'APPROVED_FOR_MANUAL_DISPATCH') {
      throw new ApiError(
        409,
        'Cannot mark incident NOTIFIED before authorized human notification approval.',
        'NOTIFICATION_APPROVAL_REQUIRED'
      );
    }
    doc.status = payload.status;
    if (payload.status === 'CLOSED') doc.closedAt = now;
  }

  doc.timeline.push({
    action: payload.recordNotification ? 'NOTIFICATION_RECORDED' : 'INCIDENT_UPDATED',
    fromStatus: prevStatus,
    toStatus: doc.status,
    actorId: adminUser.id,
    note: payload.note || `Updated incident status to ${doc.status}`,
    createdAt: now,
  });

  await doc.save();

  await AuditLog.create({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: doc.collegeId || scope.collegeId || null,
    action: 'DPDP_BREACH_INCIDENT_UPDATED',
    targetType: 'BREACH_INCIDENT',
    targetId: String(doc._id),
    reason: `Updated incident ${doc.incidentNumber} (${prevStatus} -> ${doc.status})`,
  });

  return sanitizeBreachIncident(doc);
}

export async function listVendorProcessors({ adminUser } = {}) {
  await ensureDefaultPrivacySeed();
  const scope = adminUser ? resolveAdminCollegeScope(adminUser) : { isGlobal: true };
  let taskFilter = {};
  if (!scope.isGlobal) {
    const collegeUserIds = await User.find({ collegeId: scope.collegeId }).distinct('_id');
    taskFilter = { userId: { $in: collegeUserIds } };
  }
  const [vendors, tasks] = await Promise.all([
    VendorProcessor.find().sort({ vendorKey: 1 }),
    VendorDeletionTask.find(taskFilter).sort({ createdAt: -1 }).limit(50),
  ]);
  return {
    vendors: vendors.map(sanitizeVendorProcessor),
    deletionTasks: tasks.map(sanitizeVendorDeletionTask),
  };
}

export async function upsertVendorProcessor({ adminUser, payload }) {
  if (adminUser?.role !== 'SUPER_ADMIN') {
    throw new ApiError(
      403,
      'Only SUPER_ADMIN may modify the global third-party processor register.',
      'SUPER_ADMIN_REQUIRED'
    );
  }
  await ensureDefaultPrivacySeed();
  const key = payload.vendorKey.trim().toLowerCase();
  const existing = await VendorProcessor.findOne({ vendorKey: key });

  const doc = await VendorProcessor.findOneAndUpdate(
    { vendorKey: key },
    {
      $set: {
        name: payload.name.trim(),
        category: payload.category.trim(),
        dataCategoriesShared: payload.dataCategoriesShared || [],
        purposes: payload.purposes || [],
        accessLevel: payload.accessLevel.trim(),
        reviewStatus: payload.reviewStatus || 'PENDING_LEGAL_REVIEW',
        dpaStatus: payload.dpaStatus || 'PENDING',
        retentionResponsibility: payload.retentionResponsibility.trim(),
        deletionSlaDays: payload.deletionSlaDays ?? 30,
        incidentContact: payload.incidentContact.trim(),
        hostingRegion: (payload.hostingRegion || '').trim(),
        crossBorderNotes: (payload.crossBorderNotes || '').trim(),
        isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
        lastReviewedAt: new Date(),
        updatedById: adminUser.id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  await AuditLog.create({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: adminUser.collegeId || null,
    action: existing ? 'DPDP_VENDOR_UPDATED' : 'DPDP_VENDOR_ADDED',
    targetType: 'VENDOR_PROCESSOR',
    targetId: String(doc._id),
    reason: `Updated processor register entry ${key} (${doc.reviewStatus})`,
  });

  return sanitizeVendorProcessor(doc);
}

export async function updateAdminPrivacyPermissions({ superAdminUser, targetUserId, permissions }) {
  if (superAdminUser.role !== 'SUPER_ADMIN') {
    throw new ApiError(
      403,
      'Only SUPER_ADMIN may grant or revoke privacy governance permissions.',
      'SUPER_ADMIN_REQUIRED'
    );
  }

  const target = await User.findById(targetUserId).populate('collegeId', 'name status');
  if (!target) {
    throw new ApiError(404, 'Target administrator user not found.', 'USER_NOT_FOUND');
  }
  if (!['ADMIN', 'SUPER_ADMIN'].includes(target.role)) {
    throw new ApiError(400, 'Privacy governance permissions only apply to ADMIN accounts.', 'INVALID_TARGET_ROLE');
  }

  target.privacyPermissions = {
    canManagePrivacyRequests: Boolean(permissions.canManagePrivacyRequests),
    canManageIncidents: Boolean(permissions.canManageIncidents),
    canManageRetention: Boolean(permissions.canManageRetention),
    canViewSensitivePrivacyData: Boolean(permissions.canViewSensitivePrivacyData),
  };
  await target.save();

  await AuditLog.create({
    actorId: superAdminUser.id,
    actorRole: superAdminUser.role,
    collegeId: target.collegeId?._id || target.collegeId || null,
    action: 'DPDP_ADMIN_PERMISSIONS_UPDATED',
    targetType: 'USER',
    targetId: String(target._id),
    reason: 'Updated granular DPDP privacy governance permissions',
    metadata: target.privacyPermissions,
  });

  return sanitizeUser(target);
}

export async function reviewParentalConsentByAdmin({ adminUser, childUserId, status, note = '' }) {
  const scope = resolveAdminCollegeScope(adminUser);
  const childUser = await User.findById(childUserId);
  if (!childUser) {
    throw new ApiError(404, 'Student user not found.', 'USER_NOT_FOUND');
  }
  if (!scope.isGlobal && (!childUser.collegeId || String(childUser.collegeId) !== scope.collegeIdStr)) {
    throw new ApiError(403, 'Cross-college parental consent review is forbidden.', 'COLLEGE_SCOPE_DENIED');
  }

  const record = await ParentalConsentRecord.findOne({ childUserId });
  if (!record) {
    throw new ApiError(404, 'Parental consent record not found.', 'PARENTAL_CONSENT_NOT_FOUND');
  }

  const now = new Date();
  record.status = status;
  if (status === 'VERIFIED') {
    record.verificationMethod = 'ADMIN_VERIFIED';
    record.verifiedAt = now;
  } else if (status === 'REVOKED') {
    record.revokedAt = now;
  }
  record.auditEvents.push({
    action: `ADMIN_${status}`,
    actorId: adminUser.id,
    note: note || `Admin updated parental consent status to ${status}`,
    timestamp: now,
  });
  await record.save();

  childUser.ageDeclaration = {
    ...(childUser.ageDeclaration || {}),
    ageVerificationStatus:
      status === 'VERIFIED'
        ? 'PARENT_VERIFIED'
        : status === 'REJECTED' || status === 'REVOKED'
          ? 'BLOCKED_UNDER_18'
          : 'CHILD_PENDING_PARENTAL_CONSENT',
  };
  await childUser.save();

  await AuditLog.create({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: childUser.collegeId || null,
    action: 'DPDP_PARENTAL_CONSENT_REVIEWED',
    targetType: 'PARENTAL_CONSENT',
    targetId: String(record._id),
    reason: `Parental consent marked ${status}`,
  });

  return sanitizeParentalConsentRecord(record);
}

export { setUserLegalHold };
