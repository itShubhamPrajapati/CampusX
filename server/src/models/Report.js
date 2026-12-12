import mongoose from 'mongoose';

const { Schema } = mongoose;

export const REPORT_TARGET_TYPES = ['USER', 'MESSAGE', 'REVIEW'];
export const REPORT_REASONS = [
  'HARASSMENT',
  'SPAM',
  'SCAM_ATTEMPT',
  'INAPPROPRIATE_CONTENT',
  'ABUSIVE_REVIEW',
  'OFF_PLATFORM_SOLICITATION',
  'OTHER',
];
export const REPORT_STATUSES = ['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'];

const moderationAuditSchema = new Schema(
  {
    action: { type: String, required: true, trim: true, maxlength: 80 },
    fromStatus: { type: String, enum: [...REPORT_STATUSES, null], default: null },
    toStatus: { type: String, enum: REPORT_STATUSES, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    createdAt: { type: Date, default: Date.now, required: true },
  },
  { _id: true }
);

const reportSchema = new Schema(
  {
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    targetType: {
      type: String,
      enum: REPORT_TARGET_TYPES,
      required: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    reportedUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    reason: {
      type: String,
      enum: REPORT_REASONS,
      required: true,
    },
    description: {
      type: String,
      required: [true, 'Report description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [1000, 'Description must not exceed 1000 characters'],
    },
    targetSnapshot: {
      type: Schema.Types.Mixed,
      default: null,
    },
    status: {
      type: String,
      enum: REPORT_STATUSES,
      default: 'OPEN',
      required: true,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    auditLog: {
      type: [moderationAuditSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

reportSchema.index({ collegeId: 1, status: 1, createdAt: -1 });
reportSchema.index({ status: 1, createdAt: -1 });
reportSchema.index({ reporterId: 1, createdAt: -1 });
reportSchema.index({ targetType: 1, targetId: 1 });
reportSchema.index(
  { reporterId: 1, targetType: 1, targetId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['OPEN', 'UNDER_REVIEW'] },
    },
  }
);

export function sanitizeReport(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const formatUser = (u) => {
    if (!u) return null;
    if (typeof u === 'object' && u._id) {
      return {
        id: u._id.toString(),
        fullName: u.fullName,
        department: u.department || '',
      };
    }
    return u.toString();
  };

  const reporter = formatUser(obj.reporterId);
  const reportedUser = formatUser(obj.reportedUserId);
  const reviewer = formatUser(obj.reviewedBy);

  return {
    id: obj._id.toString(),
    reporterId: reporter && typeof reporter === 'object' ? reporter.id : reporter,
    reporter: reporter && typeof reporter === 'object' ? reporter : null,
    targetType: obj.targetType,
    targetId: obj.targetId?.toString(),
    reportedUserId:
      reportedUser && typeof reportedUser === 'object' ? reportedUser.id : reportedUser,
    reportedUser: reportedUser && typeof reportedUser === 'object' ? reportedUser : null,
    collegeId: obj.collegeId?.toString(),
    reason: obj.reason,
    description: obj.description,
    targetSnapshot: obj.targetSnapshot ?? null,
    status: obj.status,
    reviewedBy: reviewer && typeof reviewer === 'object' ? reviewer.id : reviewer,
    reviewer: reviewer && typeof reviewer === 'object' ? reviewer : null,
    reviewedAt: obj.reviewedAt ?? null,
    resolutionNote: obj.resolutionNote || '',
    auditLog: Array.isArray(obj.auditLog)
      ? obj.auditLog.map((entry) => ({
          id: entry._id?.toString(),
          action: entry.action,
          fromStatus: entry.fromStatus ?? null,
          toStatus: entry.toStatus,
          actorId: entry.actorId?.toString(),
          note: entry.note || '',
          createdAt: entry.createdAt,
        }))
      : [],
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const Report = mongoose.model('Report', reportSchema);
