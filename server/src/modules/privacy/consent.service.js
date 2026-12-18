import { AuditLog } from '../../models/AuditLog.js';
import { ConsentRecord, sanitizeConsentRecord } from '../../models/ConsentRecord.js';
import { PrivacyNotice, sanitizePrivacyNotice } from '../../models/PrivacyNotice.js';
import { User } from '../../models/User.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  ALL_DPDP_PURPOSE_KEYS,
  DPDP_PURPOSE_KEYS,
  MANDATORY_SAFEGUARD_PURPOSES,
  getPrivacyFeatureFlags,
} from './privacy.config.js';
import { ensureDefaultPrivacySeed } from './privacySeed.service.js';

export async function getCurrentPrivacyNotice() {
  await ensureDefaultPrivacySeed();
  const notice = await PrivacyNotice.findOne({ isCurrent: true }).sort({ effectiveFrom: -1, createdAt: -1 });
  return {
    notice: sanitizePrivacyNotice(notice),
    features: getPrivacyFeatureFlags(),
  };
}

export async function listPrivacyNoticeHistory() {
  await ensureDefaultPrivacySeed();
  const notices = await PrivacyNotice.find().sort({ effectiveFrom: -1, createdAt: -1 });
  return notices.map(sanitizePrivacyNotice);
}

export async function publishPrivacyNoticeVersion({ adminUser, payload }) {
  if (adminUser?.role !== 'SUPER_ADMIN') {
    throw new ApiError(
      403,
      'Only SUPER_ADMIN may publish platform-wide privacy notice versions.',
      'SUPER_ADMIN_REQUIRED'
    );
  }
  await ensureDefaultPrivacySeed();
  const existingVersion = await PrivacyNotice.findOne({ version: payload.version.trim() });
  if (existingVersion) {
    throw new ApiError(
      409,
      `Privacy notice version ${payload.version} already exists. Historical notice versions are immutable.`,
      'NOTICE_VERSION_EXISTS'
    );
  }

  const now = new Date();
  await PrivacyNotice.updateMany({ isCurrent: true }, { $set: { isCurrent: false } });

  const created = await PrivacyNotice.create({
    version: payload.version.trim(),
    title: payload.title.trim(),
    summary: payload.summary.trim(),
    effectiveFrom: payload.effectiveFrom ? new Date(payload.effectiveFrom) : now,
    isCurrent: true,
    materialChangeRequiredReconsent: Boolean(payload.materialChangeRequiredReconsent),
    languageCode: payload.languageCode || 'en',
    dataFiduciaryContact: payload.dataFiduciaryContact,
    dpbiComplaintInfo: payload.dpbiComplaintInfo.trim(),
    sections: payload.sections || [],
    purposes: payload.purposes || [],
    publishedById: adminUser.id,
    publishedAt: now,
  });

  let flaggedForReconsent = 0;
  if (payload.materialChangeRequiredReconsent) {
    const affectedPurposes = (created.purposes || [])
      .filter((p) => p.reconsentOnMaterialChange && !MANDATORY_SAFEGUARD_PURPOSES.has(p.purposeKey))
      .map((p) => p.purposeKey);
    const targetPurposes =
      affectedPurposes.length > 0
        ? affectedPurposes
        : ALL_DPDP_PURPOSE_KEYS.filter((k) => !MANDATORY_SAFEGUARD_PURPOSES.has(k));

    const updateRes = await ConsentRecord.updateMany(
      { purposeKey: { $in: targetPurposes }, status: 'GRANTED' },
      {
        $set: {
          status: 'RECONSENT_REQUIRED',
          reconsentRequiredAt: now,
        },
        $push: {
          events: {
            action: 'RECONSENT_REQUIRED',
            noticeVersion: created.version,
            collectionMethod: 'SYSTEM_POLICY_UPDATE',
            reason: `Material privacy notice update v${created.version}`,
            actorId: adminUser.id,
            timestamp: now,
          },
        },
      }
    );
    flaggedForReconsent = updateRes.modifiedCount || 0;
  }

  await AuditLog.create({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: adminUser.collegeId || null,
    action: 'PRIVACY_NOTICE_PUBLISHED',
    targetType: 'PRIVACY_NOTICE',
    targetId: String(created._id),
    reason: `Published notice v${created.version} (reconsent=${Boolean(
      payload.materialChangeRequiredReconsent
    )})`,
    metadata: {
      version: created.version,
      flaggedForReconsent,
    },
  });

  return {
    notice: sanitizePrivacyNotice(created),
    flaggedForReconsent,
  };
}

export async function listUserConsents(userId) {
  await ensureDefaultPrivacySeed();
  const currentNotice = await PrivacyNotice.findOne({ isCurrent: true }).sort({ effectiveFrom: -1 });
  const records = await ConsentRecord.find({ userId }).sort({ purposeKey: 1 });
  const recordMap = new Map(records.map((r) => [r.purposeKey, sanitizeConsentRecord(r)]));
  const purposes = currentNotice?.purposes || [];

  const merged = purposes.map((p) => {
    const existing = recordMap.get(p.purposeKey) || null;
    return {
      purposeKey: p.purposeKey,
      title: p.title,
      description: p.description,
      servicesEnabled: p.servicesEnabled,
      dataCategories: p.dataCategories,
      legalBasis: p.legalBasis,
      requiredForCoreService: Boolean(p.requiredForCoreService),
      withdrawable: Boolean(p.withdrawable),
      withdrawalImpact: p.withdrawalImpact || '',
      currentNoticeVersion: currentNotice?.version || '1.0.0',
      record: existing,
      status: existing?.status || (p.withdrawable ? 'NOT_RECORDED' : 'MANDATORY_SAFEGUARD'),
      needsReconsent:
        existing?.status === 'RECONSENT_REQUIRED' ||
        (Boolean(currentNotice?.materialChangeRequiredReconsent) &&
          existing?.status === 'GRANTED' &&
          existing?.noticeVersion !== currentNotice?.version &&
          Boolean(p.reconsentOnMaterialChange)),
    };
  });

  return {
    notice: sanitizePrivacyNotice(currentNotice),
    consents: merged,
  };
}

export async function recordConsentChoices({
  user,
  choices = [],
  noticeVersion = null,
  collectionMethod = 'PRIVACY_CENTER',
  reason = '',
}) {
  await ensureDefaultPrivacySeed();
  const currentNotice = await PrivacyNotice.findOne({ isCurrent: true }).sort({ effectiveFrom: -1 });
  const resolvedVersion = noticeVersion || currentNotice?.version || '1.0.0';

  const hasPositiveGrant = choices.some((c) => Boolean(c.granted));
  if (noticeVersion && currentNotice && noticeVersion !== currentNotice.version) {
    const matched = await PrivacyNotice.findOne({ version: noticeVersion });
    if (!matched) {
      throw new ApiError(400, 'Referenced privacy notice version was not found.', 'INVALID_NOTICE_VERSION');
    }
    if (hasPositiveGrant) {
      throw new ApiError(
        409,
        `Consent grants must reference the active privacy notice version (${currentNotice.version}) instead of superseded version (${noticeVersion}).`,
        'STALE_NOTICE_VERSION_FOR_CONSENT'
      );
    }
  }

  const now = new Date();
  const updatedRecords = [];
  let coreGranted = false;

  for (const choice of choices) {
    if (!ALL_DPDP_PURPOSE_KEYS.includes(choice.purposeKey)) {
      throw new ApiError(400, `Unsupported consent purpose: ${choice.purposeKey}`, 'INVALID_CONSENT_PURPOSE');
    }
    const granted = Boolean(choice.granted);

    if (!granted && MANDATORY_SAFEGUARD_PURPOSES.has(choice.purposeKey)) {
      throw new ApiError(
        400,
        'Security, fraud-prevention, and dispute safeguards cannot be opted out while holding an account.',
        'MANDATORY_SAFEGUARD_REQUIRED'
      );
    }

    const nextStatus = granted ? 'GRANTED' : 'WITHDRAWN';
    const doc = await ConsentRecord.findOneAndUpdate(
      { userId: user.id, purposeKey: choice.purposeKey },
      {
        $set: {
          collegeId: user.collegeId || null,
          noticeVersion: resolvedVersion,
          status: nextStatus,
          collectionMethod,
          ...(granted ? { consentedAt: now, reconsentRequiredAt: null } : { withdrawnAt: now }),
        },
        $push: {
          events: {
            action: nextStatus,
            noticeVersion: resolvedVersion,
            collectionMethod,
            reason: (reason || '').trim().slice(0, 300),
            actorId: user.id,
            timestamp: now,
          },
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    if (choice.purposeKey === DPDP_PURPOSE_KEYS.CORE_ACCOUNT && granted) {
      coreGranted = true;
    }

    updatedRecords.push(sanitizeConsentRecord(doc));
  }

  if (coreGranted) {
    await User.updateOne(
      { _id: user.id },
      { $set: { 'privacyPreferences.essentialNoticeVersion': resolvedVersion } }
    );
  }

  await AuditLog.create({
    actorId: user.id,
    actorRole: user.role || 'STUDENT',
    collegeId: user.collegeId || null,
    action: 'PRIVACY_CONSENTS_UPDATED',
    targetType: 'USER',
    targetId: String(user.id),
    reason: `Recorded ${updatedRecords.length} consent choice(s) for notice v${resolvedVersion}`,
    metadata: {
      noticeVersion: resolvedVersion,
      collectionMethod,
      purposes: updatedRecords.map((r) => ({ purposeKey: r.purposeKey, status: r.status })),
    },
  });

  return listUserConsents(user.id);
}

export async function withdrawConsent({ user, purposeKey, reason = '' }) {
  if (!ALL_DPDP_PURPOSE_KEYS.includes(purposeKey)) {
    throw new ApiError(400, `Unsupported consent purpose: ${purposeKey}`, 'INVALID_CONSENT_PURPOSE');
  }
  if (MANDATORY_SAFEGUARD_PURPOSES.has(purposeKey)) {
    throw new ApiError(
      400,
      'Security audit logs, fraud moderation, and dispute preservation are mandatory statutory/safety controls and cannot be withdrawn while maintaining an account. Use Account Deletion to request full erasure subject to legal holds.',
      'MANDATORY_SAFEGUARD_CANNOT_BE_WITHDRAWN'
    );
  }

  return recordConsentChoices({
    user,
    choices: [{ purposeKey, granted: false }],
    collectionMethod: 'PRIVACY_CENTER',
    reason: reason || 'User withdrew consent via Privacy Center',
  });
}

/**
 * Checks whether an active processing block applies due to explicit WITHDRAWN or RECONSENT_REQUIRED state.
 * For optional purposes (like PUBLIC_REPUTATION_PROFILE), if user explicitly withdrew consent, returns false / throws.
 */
export async function getConsentState(userId, purposeKey) {
  const rec = await ConsentRecord.findOne({ userId, purposeKey }).lean();
  if (!rec) return { recorded: false, status: 'NOT_RECORDED', allowed: true };
  return {
    recorded: true,
    status: rec.status,
    allowed: rec.status === 'GRANTED',
  };
}

export async function assertConsentNotWithdrawn(userId, purposeKey, customMessage = null) {
  const state = await getConsentState(userId, purposeKey);
  if (state.recorded && !state.allowed) {
    throw new ApiError(
      403,
      customMessage ||
        `Processing for ${purposeKey} is paused because consent is ${state.status.toLowerCase()}. Update your consent in the Privacy Center to resume.`,
      'CONSENT_WITHDRAWN_OR_REQUIRED'
    );
  }
}
