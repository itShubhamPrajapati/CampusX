import mongoose from 'mongoose';

const { Schema } = mongoose;

export const LEDGER_EVENT_TYPES = [
  'DEPOSIT_NOT_REQUIRED',
  'DEPOSIT_HELD',
  'DEPOSIT_DISPUTE_HOLD',
  'DEPOSIT_FULL_REFUND',
  'DEPOSIT_PARTIAL_REFUND',
  'DEPOSIT_FORFEIT_TO_OWNER',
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

const depositLedgerEntrySchema = new Schema(
  {
    depositHoldId: {
      type: Schema.Types.ObjectId,
      ref: 'DepositHold',
      required: true,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
    },
    paymentId: {
      type: Schema.Types.ObjectId,
      ref: 'Payment',
      default: null,
    },
    disputeId: {
      type: Schema.Types.ObjectId,
      ref: 'Dispute',
      default: null,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    eventType: {
      type: String,
      enum: LEDGER_EVENT_TYPES,
      required: true,
    },
    currency: {
      type: String,
      default: 'INR',
      immutable: true,
      required: true,
    },
    amountPaise: paiseField(0),
    heldBalanceAfterPaise: paiseField(0),
    refundedTotalAfterPaise: paiseField(0),
    forfeitedTotalAfterPaise: paiseField(0),
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    actorRole: {
      type: String,
      required: true,
      trim: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
      required: true,
    },
  },
  {
    timestamps: false,
  }
);

function rejectLedgerMutation() {
  throw new Error('DepositLedgerEntry is append-only and cannot be modified or deleted.');
}

depositLedgerEntrySchema.pre('updateOne', rejectLedgerMutation);
depositLedgerEntrySchema.pre('updateMany', rejectLedgerMutation);
depositLedgerEntrySchema.pre('findOneAndUpdate', rejectLedgerMutation);
depositLedgerEntrySchema.pre('deleteOne', rejectLedgerMutation);
depositLedgerEntrySchema.pre('deleteMany', rejectLedgerMutation);
depositLedgerEntrySchema.pre('findOneAndDelete', rejectLedgerMutation);

depositLedgerEntrySchema.index({ bookingId: 1, createdAt: 1, _id: 1 });
depositLedgerEntrySchema.index({ depositHoldId: 1, createdAt: 1, _id: 1 });
depositLedgerEntrySchema.index({ collegeId: 1, createdAt: -1 });
depositLedgerEntrySchema.index(
  { depositHoldId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      idempotencyKey: { $type: 'string', $gt: '' },
    },
  }
);

export function sanitizeLedgerEntry(doc) {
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
    depositHoldId: formatRef(obj.depositHoldId),
    bookingId: formatRef(obj.bookingId),
    paymentId: formatRef(obj.paymentId),
    disputeId: formatRef(obj.disputeId),
    collegeId: formatRef(obj.collegeId),
    eventType: obj.eventType,
    currency: obj.currency,
    amountPaise: obj.amountPaise,
    heldBalanceAfterPaise: obj.heldBalanceAfterPaise,
    refundedTotalAfterPaise: obj.refundedTotalAfterPaise,
    forfeitedTotalAfterPaise: obj.forfeitedTotalAfterPaise,
    actorId: formatRef(obj.actorId),
    actorRole: obj.actorRole,
    note: obj.note || '',
    createdAt: obj.createdAt,
  };
}

export const DepositLedgerEntry = mongoose.model('DepositLedgerEntry', depositLedgerEntrySchema);
