import mongoose from 'mongoose';

export const CONSENT_STATUSES = ['GRANTED', 'WITHDRAWN', 'RECONSENT_REQUIRED'];

export const CONSENT_COLLECTION_METHODS = [
  'SIGNUP_NOTICE',
  'PRIVACY_CENTER',
  'FEATURE_PROMPT',
  'RECONSENT_MODAL',
  'SYSTEM_POLICY_UPDATE',
];

const consentEventSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ['GRANTED', 'WITHDRAWN', 'RECONSENT_REQUIRED'],
      required: true,
    },
    noticeVersion: {
      type: String,
      required: true,
      trim: true,
    },
    collectionMethod: {
      type: String,
      enum: CONSENT_COLLECTION_METHODS,
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const consentRecordSchema = new mongoose.Schema(
  {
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
    purposeKey: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    noticeVersion: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: CONSENT_STATUSES,
      required: true,
      default: 'GRANTED',
    },
    collectionMethod: {
      type: String,
      enum: CONSENT_COLLECTION_METHODS,
      required: true,
    },
    consentedAt: {
      type: Date,
      default: null,
    },
    withdrawnAt: {
      type: Date,
      default: null,
    },
    reconsentRequiredAt: {
      type: Date,
      default: null,
    },
    events: {
      type: [consentEventSchema],
      default: [],
    },
  },
  { timestamps: true }
);

consentRecordSchema.index({ userId: 1, purposeKey: 1 }, { unique: true });

export function sanitizeConsentRecord(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    userId: String(obj.userId),
    purposeKey: obj.purposeKey,
    noticeVersion: obj.noticeVersion,
    status: obj.status,
    collectionMethod: obj.collectionMethod,
    consentedAt: obj.consentedAt ?? null,
    withdrawnAt: obj.withdrawnAt ?? null,
    reconsentRequiredAt: obj.reconsentRequiredAt ?? null,
    events: Array.isArray(obj.events)
      ? obj.events.map((evt) => ({
          action: evt.action,
          noticeVersion: evt.noticeVersion,
          collectionMethod: evt.collectionMethod,
          reason: evt.reason || '',
          timestamp: evt.timestamp,
        }))
      : [],
    updatedAt: obj.updatedAt,
  };
}

export const ConsentRecord = mongoose.model('ConsentRecord', consentRecordSchema);
