import mongoose from 'mongoose';

const parentalEventSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, trim: true, maxlength: 400, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const parentalConsentRecordSchema = new mongoose.Schema(
  {
    childUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    parentName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    parentEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 160,
    },
    relationship: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    verificationMethod: {
      type: String,
      enum: ['PENDING_LEGAL_WORKFLOW', 'GUARDIAN_OTP_STAGED', 'ADMIN_VERIFIED'],
      default: 'PENDING_LEGAL_WORKFLOW',
    },
    status: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'REVOKED', 'REJECTED'],
      default: 'PENDING',
    },
    consentVersion: {
      type: String,
      required: true,
      trim: true,
    },
    // DPDP Section 9(3): Strict prohibition on tracking, behavioral monitoring & targeted ads for children
    trackingProhibited: {
      type: Boolean,
      default: true,
      immutable: true,
    },
    behavioralMonitoringProhibited: {
      type: Boolean,
      default: true,
      immutable: true,
    },
    targetedAdsProhibited: {
      type: Boolean,
      default: true,
      immutable: true,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    auditEvents: {
      type: [parentalEventSchema],
      default: [],
    },
  },
  { timestamps: true }
);

export function sanitizeParentalConsentRecord(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    childUserId: String(obj.childUserId),
    parentName: obj.parentName,
    parentEmail: obj.parentEmail,
    relationship: obj.relationship,
    verificationMethod: obj.verificationMethod,
    status: obj.status,
    consentVersion: obj.consentVersion,
    trackingProhibited: true,
    behavioralMonitoringProhibited: true,
    targetedAdsProhibited: true,
    verifiedAt: obj.verifiedAt ?? null,
    revokedAt: obj.revokedAt ?? null,
    auditEvents: Array.isArray(obj.auditEvents) ? obj.auditEvents : [],
    updatedAt: obj.updatedAt,
    createdAt: obj.createdAt,
  };
}

export const ParentalConsentRecord = mongoose.model(
  'ParentalConsentRecord',
  parentalConsentRecordSchema
);
