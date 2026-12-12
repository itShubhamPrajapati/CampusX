import mongoose from 'mongoose';

const { Schema } = mongoose;

export const DEPOSIT_HOLD_STATUSES = [
  'NOT_REQUIRED',
  'HELD',
  'WITHHELD_PENDING_REVIEW',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
  'FORFEITED',
];

function isNonNegativeSafeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

const paiseField = (defaultValue = 0) => ({
  type: Number,
  required: true,
  default: defaultValue,
  validate: {
    validator: isNonNegativeSafeInteger,
    message: 'Amount in paise must be a non-negative integer',
  },
});

const depositHoldSchema = new Schema(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
    },
    paymentId: {
      type: Schema.Types.ObjectId,
      ref: 'Payment',
      required: true,
    },
    renterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    currency: {
      type: String,
      default: 'INR',
      immutable: true,
      required: true,
    },
    heldAmountPaise: paiseField(0),
    refundedAmountPaise: paiseField(0),
    forfeitedAmountPaise: paiseField(0),
    status: {
      type: String,
      enum: DEPOSIT_HOLD_STATUSES,
      required: true,
    },
    heldAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    releasedAt: {
      type: Date,
      default: null,
    },
    resolutionNote: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    resolvedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    version: {
      type: Number,
      default: 0,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

depositHoldSchema.pre('validate', function validateBalanceInvariant() {
  if (this.refundedAmountPaise + this.forfeitedAmountPaise > this.heldAmountPaise) {
    throw new Error(
      'DepositHold invariant failed: refunded + forfeited cannot exceed heldAmountPaise'
    );
  }
});

depositHoldSchema.index({ bookingId: 1 }, { unique: true });
depositHoldSchema.index({ renterId: 1, createdAt: -1 });
depositHoldSchema.index({ ownerId: 1, createdAt: -1 });
depositHoldSchema.index({ collegeId: 1, status: 1, createdAt: -1 });

export function sanitizeDepositHold(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const formatRef = (val) => {
    if (!val) return null;
    if (typeof val === 'object' && val._id) {
      return {
        ...val,
        id: val._id.toString(),
      };
    }
    return val.toString();
  };

  return {
    id: obj._id.toString(),
    bookingId: formatRef(obj.bookingId),
    paymentId: formatRef(obj.paymentId),
    renterId: formatRef(obj.renterId),
    ownerId: formatRef(obj.ownerId),
    collegeId: formatRef(obj.collegeId),
    currency: obj.currency,
    heldAmountPaise: obj.heldAmountPaise,
    refundedAmountPaise: obj.refundedAmountPaise,
    forfeitedAmountPaise: obj.forfeitedAmountPaise,
    remainingBalancePaise: Math.max(
      0,
      obj.heldAmountPaise - obj.refundedAmountPaise - obj.forfeitedAmountPaise
    ),
    status: obj.status,
    heldAt: obj.heldAt ?? null,
    releasedAt: obj.releasedAt ?? null,
    resolutionNote: obj.resolutionNote || '',
    resolvedById: formatRef(obj.resolvedById),
    version: obj.version,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const DepositHold = mongoose.model('DepositHold', depositHoldSchema);
