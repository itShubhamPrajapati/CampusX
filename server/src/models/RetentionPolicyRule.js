import mongoose from 'mongoose';

const retentionPolicyRuleSchema = new mongoose.Schema(
  {
    categoryKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    modelNames: {
      type: [String],
      default: [],
    },
    retentionDays: {
      type: Number,
      required: true,
      min: 1,
      max: 36500,
    },
    legalMinimumDays: {
      type: Number,
      required: true,
      min: 0,
      max: 36500,
    },
    statutoryBasis: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    actionOnExpiry: {
      type: String,
      enum: ['PERMANENT_DELETE', 'ANONYMIZE', 'ARCHIVE_LOCKED'],
      required: true,
    },
    preNoticeHours: {
      type: Number,
      default: 48,
      min: 0,
      max: 720,
    },
    autoRunEnabled: {
      type: Boolean,
      default: false,
    },
    legalHoldExempt: {
      type: Boolean,
      default: false,
    },
    lastEvaluatedAt: {
      type: Date,
      default: null,
    },
    updatedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

export function sanitizeRetentionPolicyRule(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    categoryKey: obj.categoryKey,
    displayName: obj.displayName,
    modelNames: Array.isArray(obj.modelNames) ? obj.modelNames : [],
    retentionDays: obj.retentionDays,
    legalMinimumDays: obj.legalMinimumDays,
    statutoryBasis: obj.statutoryBasis,
    actionOnExpiry: obj.actionOnExpiry,
    preNoticeHours: obj.preNoticeHours,
    autoRunEnabled: Boolean(obj.autoRunEnabled),
    legalHoldExempt: Boolean(obj.legalHoldExempt),
    lastEvaluatedAt: obj.lastEvaluatedAt ?? null,
    updatedAt: obj.updatedAt,
  };
}

export const RetentionPolicyRule = mongoose.model(
  'RetentionPolicyRule',
  retentionPolicyRuleSchema
);
