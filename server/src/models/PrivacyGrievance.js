import mongoose from 'mongoose';

export const GRIEVANCE_CATEGORIES = [
  'CONSENT_ISSUE',
  'NOTICE_CLARITY',
  'UNAUTHORIZED_PROCESSING',
  'RIGHTS_DELAY',
  'DATA_ACCURACY',
  'BREACH_CONCERN',
  'CHILD_DATA_CONCERN',
  'OTHER',
];

export const GRIEVANCE_STATUSES = [
  'OPEN',
  'ACKNOWLEDGED',
  'INVESTIGATING',
  'RESOLVED',
  'CLOSED',
  'ESCALATED_TO_DPBI',
];

const grievanceActionSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    fromStatus: { type: String, default: null },
    toStatus: { type: String, required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const privacyGrievanceSchema = new mongoose.Schema(
  {
    grievanceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    collegeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'College',
      default: null,
      index: true,
    },
    category: {
      type: String,
      enum: GRIEVANCE_CATEGORIES,
      required: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    relatedRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DataPrincipalRequest',
      default: null,
    },
    status: {
      type: String,
      enum: GRIEVANCE_STATUSES,
      default: 'OPEN',
      index: true,
    },
    assignedOfficerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    slaDays: {
      type: Number,
      required: true,
      min: 1,
      max: 90,
    },
    dueAt: {
      type: Date,
      required: true,
      index: true,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolutionSummary: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    closureReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    dpbiEscalationNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    actionHistory: {
      type: [grievanceActionSchema],
      default: [],
    },
  },
  { timestamps: true }
);

privacyGrievanceSchema.index({ userId: 1, createdAt: -1 });
privacyGrievanceSchema.index({ status: 1, dueAt: 1 });

export function sanitizePrivacyGrievance(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    grievanceNumber: obj.grievanceNumber,
    userId: obj.userId?._id ? String(obj.userId._id) : String(obj.userId),
    user: obj.userId?._id ? { id: String(obj.userId._id), fullName: obj.userId.fullName } : null,
    collegeId: obj.collegeId ? String(obj.collegeId) : null,
    category: obj.category,
    subject: obj.subject,
    description: obj.description,
    relatedRequestId: obj.relatedRequestId ? String(obj.relatedRequestId) : null,
    status: obj.status,
    assignedOfficerId: obj.assignedOfficerId?._id
      ? String(obj.assignedOfficerId._id)
      : obj.assignedOfficerId
        ? String(obj.assignedOfficerId)
        : null,
    assignedOfficer: obj.assignedOfficerId?._id
      ? { id: String(obj.assignedOfficerId._id), fullName: obj.assignedOfficerId.fullName }
      : null,
    slaDays: obj.slaDays,
    dueAt: obj.dueAt,
    acknowledgedAt: obj.acknowledgedAt ?? null,
    resolvedAt: obj.resolvedAt ?? null,
    resolutionSummary: obj.resolutionSummary || '',
    closureReason: obj.closureReason || '',
    dpbiEscalationNote: obj.dpbiEscalationNote || '',
    actionHistory: Array.isArray(obj.actionHistory)
      ? obj.actionHistory.map((item) => ({
          action: item.action,
          fromStatus: item.fromStatus || null,
          toStatus: item.toStatus,
          note: item.note || '',
          createdAt: item.createdAt,
        }))
      : [],
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const PrivacyGrievance = mongoose.model('PrivacyGrievance', privacyGrievanceSchema);
