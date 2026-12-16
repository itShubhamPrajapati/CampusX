import mongoose from 'mongoose';

export const DPDP_REQUEST_TYPES = [
  'ACCESS',
  'CORRECTION',
  'ERASURE',
  'ACCOUNT_DELETION',
  'NOMINATION',
];

export const DPDP_REQUEST_STATUSES = [
  'SUBMITTED',
  'IDENTITY_VERIFICATION',
  'IN_REVIEW',
  'ACTION_REQUIRED',
  'PARTIALLY_FULFILLED',
  'COMPLETED',
  'REJECTED',
  'ESCALATED',
];

const requestActionSchema = new mongoose.Schema(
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

const dataPrincipalRequestSchema = new mongoose.Schema(
  {
    requestNumber: {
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
    requestType: {
      type: String,
      enum: DPDP_REQUEST_TYPES,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: DPDP_REQUEST_STATUSES,
      default: 'SUBMITTED',
      index: true,
    },
    identityVerifiedAt: {
      type: Date,
      default: null,
    },
    identityVerificationMethod: {
      type: String,
      trim: true,
      default: 'AUTHENTICATED_SESSION',
    },
    assignedReviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    dueAt: {
      type: Date,
      required: true,
      index: true,
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    legalHoldBlocked: {
      type: Boolean,
      default: false,
    },
    preservedCategories: {
      type: [String],
      default: [],
    },
    responseSummary: {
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
    escalatedAt: {
      type: Date,
      default: null,
    },
    escalationNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    completedAt: {
      type: Date,
      default: null,
    },
    actionHistory: {
      type: [requestActionSchema],
      default: [],
    },
  },
  { timestamps: true }
);

dataPrincipalRequestSchema.index({ userId: 1, createdAt: -1 });
dataPrincipalRequestSchema.index({ status: 1, dueAt: 1 });

function formatRef(val) {
  if (!val) return null;
  if (typeof val === 'object' && val._id) {
    return {
      id: String(val._id),
      fullName: val.fullName || null,
      role: val.role || null,
    };
  }
  return { id: String(val) };
}

export function sanitizeDataPrincipalRequest(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    requestNumber: obj.requestNumber,
    userId: obj.userId?._id ? String(obj.userId._id) : String(obj.userId),
    user: obj.userId?._id ? formatRef(obj.userId) : null,
    collegeId: obj.collegeId ? String(obj.collegeId) : null,
    requestType: obj.requestType,
    status: obj.status,
    identityVerifiedAt: obj.identityVerifiedAt ?? null,
    identityVerificationMethod: obj.identityVerificationMethod || null,
    assignedReviewerId: obj.assignedReviewerId?._id
      ? String(obj.assignedReviewerId._id)
      : obj.assignedReviewerId
        ? String(obj.assignedReviewerId)
        : null,
    assignedReviewer: obj.assignedReviewerId?._id ? formatRef(obj.assignedReviewerId) : null,
    dueAt: obj.dueAt,
    details: obj.details || {},
    legalHoldBlocked: Boolean(obj.legalHoldBlocked),
    preservedCategories: Array.isArray(obj.preservedCategories) ? obj.preservedCategories : [],
    responseSummary: obj.responseSummary || '',
    closureReason: obj.closureReason || '',
    escalatedAt: obj.escalatedAt ?? null,
    escalationNote: obj.escalationNote || '',
    completedAt: obj.completedAt ?? null,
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

export const DataPrincipalRequest = mongoose.model(
  'DataPrincipalRequest',
  dataPrincipalRequestSchema
);
