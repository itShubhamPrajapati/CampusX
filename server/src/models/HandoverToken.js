import mongoose from 'mongoose';

const { Schema } = mongoose;

export const HANDOVER_TYPES = ['PICKUP', 'RETURN'];
export const HANDOVER_TOKEN_STATUSES = ['ACTIVE', 'CONSUMED', 'REVOKED', 'EXPIRED'];

const handoverTokenSchema = new Schema(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    type: {
      type: String,
      enum: HANDOVER_TYPES,
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
      trim: true,
      select: false,
    },
    tokenHint: {
      type: String,
      trim: true,
      default: '',
    },
    manualCodeHash: {
      type: String,
      trim: true,
      default: null,
      select: false,
    },
    manualCodeExpiresAt: {
      type: Date,
      default: null,
    },
    manualAttemptCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    manualMaxAttempts: {
      type: Number,
      default: 5,
      min: 1,
    },
    manualLockedAt: {
      type: Date,
      default: null,
    },
    issuedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expectedConsumerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    consumedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    status: {
      type: String,
      enum: HANDOVER_TOKEN_STATUSES,
      default: 'ACTIVE',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    consumedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 250,
    },
  },
  {
    timestamps: true,
  }
);

handoverTokenSchema.index({ tokenHash: 1 }, { unique: true });
handoverTokenSchema.index({ bookingId: 1, type: 1, status: 1, createdAt: -1 });
handoverTokenSchema.index({ expectedConsumerId: 1, type: 1, status: 1, createdAt: -1 });
handoverTokenSchema.index({ expiresAt: 1 });

export function sanitizeHandoverToken(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const maxAttempts = obj.manualMaxAttempts ?? 5;
  const attemptCount = obj.manualAttemptCount ?? 0;
  return {
    id: obj._id.toString(),
    bookingId: obj.bookingId?.toString(),
    type: obj.type,
    tokenHint: obj.tokenHint || '',
    issuedById: obj.issuedById?.toString(),
    expectedConsumerId: obj.expectedConsumerId?.toString(),
    consumedById: obj.consumedById ? obj.consumedById.toString() : null,
    status: obj.status,
    expiresAt: obj.expiresAt,
    manualCodeExpiresAt: obj.manualCodeExpiresAt ?? null,
    manualAttemptCount: attemptCount,
    manualMaxAttempts: maxAttempts,
    manualAttemptsRemaining: Math.max(0, maxAttempts - attemptCount),
    manualLockedAt: obj.manualLockedAt ?? null,
    hasManualCode: Boolean(obj.manualCodeExpiresAt),
    consumedAt: obj.consumedAt ?? null,
    revokedAt: obj.revokedAt ?? null,
    createdAt: obj.createdAt,
  };
}

export const HandoverToken = mongoose.model('HandoverToken', handoverTokenSchema);
