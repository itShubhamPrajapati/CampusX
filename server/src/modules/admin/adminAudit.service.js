import { AuditLog, sanitizeAuditLog } from '../../models/AuditLog.js';
import { localDateToUtcMidnight } from '../../utils/dateHelpers.js';
import { applyScopeMatch, resolveAdminCollegeScope } from './adminScope.js';

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const SENSITIVE_META_KEYS = new Set([
  'password',
  'passwordhash',
  'otphash',
  'otp',
  'refreshtoken',
  'token',
  'accesstoken',
  'secret',
  'jwt',
  'cvv',
  'pin',
]);

function sanitizeAuditMetadata(value, depth = 0) {
  if (value === null || value === undefined) return null;
  if (depth > 3) return '[truncated]';
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeAuditMetadata(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_META_KEYS.has(k.toLowerCase())) continue;
      out[k] = sanitizeAuditMetadata(v, depth + 1);
    }
    return out;
  }
  if (typeof value === 'string') {
    return value.slice(0, 400);
  }
  return value;
}

export async function recordAuditLog({
  actorUser,
  actorId,
  actorRole,
  action,
  targetType,
  targetId = null,
  collegeId = null,
  reason = '',
  metadata = null,
  session = null,
}) {
  const resolvedActorId = actorUser?.id || actorUser?._id || actorId;
  const resolvedActorRole = actorUser?.role || actorRole || 'ADMIN';
  const resolvedCollegeId =
    collegeId !== undefined ? collegeId : actorUser?.collegeId || null;

  if (!resolvedActorId || !action || !targetType) {
    return null;
  }

  const payload = {
    actorId: resolvedActorId,
    actorRole: resolvedActorRole,
    collegeId: resolvedCollegeId || null,
    action: String(action).trim().toUpperCase().slice(0, 100),
    targetType,
    targetId: targetId ? String(targetId).slice(0, 100) : null,
    reason: String(reason || '').trim().slice(0, 500),
    metadata: sanitizeAuditMetadata(metadata),
  };

  if (session) {
    const [created] = await AuditLog.create([payload], { session });
    return created;
  }

  return AuditLog.create(payload);
}

export async function listAuditLogs(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  let filter = applyScopeMatch({}, scope);

  if (query.action) {
    const cleanAction = String(query.action).trim();
    if (cleanAction) {
      filter.action = new RegExp(escapeRegex(cleanAction), 'i');
    }
  }
  if (query.targetType && query.targetType !== 'ALL') {
    filter.targetType = query.targetType;
  }
  if (query.actorId) {
    filter.actorId = query.actorId;
  }
  if (query.fromDate || query.toDate) {
    const tz = 'Asia/Kolkata';
    filter.createdAt = {};
    if (query.fromDate) {
      filter.createdAt.$gte = localDateToUtcMidnight(query.fromDate, tz);
    }
    if (query.toDate) {
      const endStart = localDateToUtcMidnight(query.toDate, tz);
      filter.createdAt.$lt = new Date(endStart.getTime() + 24 * 60 * 60 * 1000);
    }
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('actorId', 'fullName role')
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    auditLogs: docs.map(sanitizeAuditLog),
    scope: {
      isGlobal: scope.isGlobal,
      collegeId: scope.collegeIdStr,
    },
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
