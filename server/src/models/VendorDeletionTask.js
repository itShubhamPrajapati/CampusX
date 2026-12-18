import mongoose from 'mongoose';

const vendorDeletionTaskSchema = new mongoose.Schema(
  {
    vendorKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DataPrincipalRequest',
      default: null,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    resourceType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    externalReferenceId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    status: {
      type: String,
      enum: ['PENDING', 'COMPLETED', 'MANUAL_ACTION_REQUIRED', 'FAILED'],
      default: 'PENDING',
      index: true,
    },
    attemptedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    resultNote: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
  },
  { timestamps: true }
);

vendorDeletionTaskSchema.index({ vendorKey: 1, externalReferenceId: 1, status: 1 });

export function sanitizeVendorDeletionTask(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    vendorKey: obj.vendorKey,
    requestId: obj.requestId ? String(obj.requestId) : null,
    userId: obj.userId ? String(obj.userId) : null,
    resourceType: obj.resourceType,
    externalReferenceId: obj.externalReferenceId,
    status: obj.status,
    attemptedAt: obj.attemptedAt ?? null,
    completedAt: obj.completedAt ?? null,
    resultNote: obj.resultNote || '',
    createdAt: obj.createdAt,
  };
}

export const VendorDeletionTask = mongoose.model('VendorDeletionTask', vendorDeletionTaskSchema);
