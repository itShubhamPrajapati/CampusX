import mongoose from 'mongoose';

const retentionCategoryResultSchema = new mongoose.Schema(
  {
    categoryKey: { type: String, required: true, trim: true },
    evaluatedCount: { type: Number, default: 0 },
    deletedCount: { type: Number, default: 0 },
    anonymizedCount: { type: Number, default: 0 },
    skippedLegalHoldCount: { type: Number, default: 0 },
    filesDeletedCount: { type: Number, default: 0 },
    vendorTasksCreatedCount: { type: Number, default: 0 },
    notes: { type: String, default: '', trim: true, maxlength: 400 },
  },
  { _id: false }
);

const retentionJobRunSchema = new mongoose.Schema(
  {
    runId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    trigger: {
      type: String,
      enum: ['SCHEDULED', 'MANUAL_DRY_RUN', 'MANUAL_EXECUTE', 'USER_ERASURE'],
      required: true,
    },
    dryRun: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['RUNNING', 'COMPLETED', 'FAILED'],
      default: 'RUNNING',
    },
    triggeredById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    finishedAt: {
      type: Date,
      default: null,
    },
    results: {
      type: [retentionCategoryResultSchema],
      default: [],
    },
    errorSummary: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
  },
  { timestamps: true }
);

retentionJobRunSchema.index({ createdAt: -1 });

export function sanitizeRetentionJobRun(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    runId: obj.runId,
    trigger: obj.trigger,
    dryRun: Boolean(obj.dryRun),
    status: obj.status,
    startedAt: obj.startedAt,
    finishedAt: obj.finishedAt ?? null,
    results: Array.isArray(obj.results) ? obj.results : [],
    errorSummary: obj.errorSummary || '',
    createdAt: obj.createdAt,
  };
}

export const RetentionJobRun = mongoose.model('RetentionJobRun', retentionJobRunSchema);
